import { Router, type IRouter, type Response } from "express";
import { z } from "zod";
import {
  ApinetError,
  calculateEstimatedCost,
  createApinetChatCompletion,
  getActiveApinetModel,
  getApinetConfig,
  getLocalApinetModel,
  isApinetChatFallbackEligible,
} from "../lib/apinet";
import { recordAiUsage } from "../lib/aiUsage";
import { getOrCreateUser } from "../lib/users";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";
import { enforceAiChatRateLimit } from "../middlewares/rateLimit";

const router: IRouter = Router();

const bodySchema = z.object({
  message: z.string().trim().min(1).max(1_200),
  mode: z.enum(["Фото", "Видео", "Музыка"]).optional(),
  hasReference: z.boolean().optional(),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    message: z.string().trim().min(1).max(1_200),
  })).max(12).optional(),
});

const generationProposalSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("image"),
    prompt: z.string().trim().min(3).max(2_000),
    settings: z.object({ quality: z.enum(["standard", "hd"]) }).strict(),
  }).strict(),
  z.object({
    kind: z.literal("video"),
    prompt: z.string().trim().min(3).max(2_000),
    settings: z.object({ durationSeconds: z.union([z.literal(5), z.literal(10)]) }).strict(),
  }).strict(),
  z.object({
    kind: z.literal("music"),
    prompt: z.string().trim().min(3).max(2_000),
    settings: z.object({ genre: z.enum(["cinematic-pop", "electronic", "lo-fi"]) }).strict(),
  }).strict(),
]);

export const aiChatResponseSchema = z.object({
  reply: z.string().trim().min(1),
  mode: z.enum(["Фото", "Видео", "Музыка"]),
  nextAction: z.string().trim().min(1),
  generation: generationProposalSchema.nullable(),
}).strict();

const chatSystemPrompt = [
  "Ты — гид Meduha по созданию медиа.",
  "Отвечай на русском языке и только json-объектом с полями reply, mode, nextAction и generation.",
  "mode должен быть ровно одним из: Фото, Видео, Музыка.",
  "generation должен быть null, если пользователь не просит явно создать или запустить результат прямо сейчас.",
  "Если пользователь явно просит создать или запустить фото либо видео, верни generation с kind: image или video, точным готовым prompt и settings: для image только quality standard или hd; для video только durationSeconds 5 или 10.",
  "nextAction для generation должен быть коротким подтверждением, например: Запустить генерацию фото. Генерация не начнётся без нажатия пользователя.",
  "Музыка пока недоступна: если просят музыку, честно сообщи об этом и верни generation: null.",
  "Если замысел недостаточно ясен, задай один полезный вопрос и верни generation: null.",
  "Если hasReference равно true, референс будет передан на запуск; не утверждай, что ты визуально проанализировал файл.",
].join(" ");

function normalizeProviderError(error: unknown): ApinetError {
  return error instanceof ApinetError
    ? error
    : new ApinetError("APInet request failed", null, "AI_PROVIDER_UNAVAILABLE");
}

function parseChatResponse(content: string): z.infer<typeof aiChatResponseSchema> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content.replace(/^```json\s*/i, "").replace(/\s*```$/, ""));
  } catch {
    throw new ApinetError(
      "APInet returned an invalid JSON response",
      502,
      "AI_PROVIDER_INVALID_RESPONSE",
    );
  }
  const result = aiChatResponseSchema.safeParse(parsed);
  if (!result.success) {
    throw new ApinetError(
      "APInet returned an incomplete response",
      502,
      "AI_PROVIDER_INVALID_RESPONSE",
    );
  }
  return result.data;
}

function chatErrorResponse(
  res: Response,
  providerError: ApinetError,
  usedFallback: boolean,
): void {
  const errorCode = providerError.providerCode ?? "AI_PROVIDER_UNAVAILABLE";
  if (usedFallback) {
    res.status(502).json({
      error: "Основная и резервная AI-модели временно недоступны",
      code: "AI_PROVIDER_FALLBACK_FAILED",
    });
    return;
  }
  if (errorCode === "AI_PROVIDER_NOT_CONFIGURED") {
    res.status(503).json({
      error: "AI-провайдер не настроен",
      code: errorCode,
    });
    return;
  }
  if (providerError.status === 402) {
    res.status(402).json({
      error: "На балансе APInet недостаточно средств",
      code: "AI_PROVIDER_INSUFFICIENT_BALANCE",
    });
    return;
  }
  if (providerError.status === 429) {
    res.status(429).json({
      error: "APInet временно ограничил запросы",
      code: "AI_PROVIDER_RATE_LIMITED",
    });
    return;
  }
  if (providerError.status === 401 || providerError.status === 403) {
    res.status(503).json({
      error: "Доступ к APInet не настроен",
      code: "AI_PROVIDER_AUTH_FAILED",
    });
    return;
  }
  if (providerError.status === 404) {
    res.status(502).json({
      error: "Выбранная AI-модель недоступна",
      code: "AI_PROVIDER_MODEL_UNAVAILABLE",
    });
    return;
  }
  res.status(502).json({
    error: "AI-провайдер временно недоступен",
    code: errorCode,
  });
}

router.post("/ai/chat", requireAuth, async (req, res, next) => {
  try {
    const input = bodySchema.parse(req.body);
    const authenticatedRequest = req as AuthenticatedRequest;
    if (!await enforceAiChatRateLimit(authenticatedRequest, res)) return;

    const user = await getOrCreateUser(authenticatedRequest.userId);
    const { modelId: primaryModelId, localModel: primaryLocalModel } = await getActiveApinetModel();
    const messages = [
      {
        role: "system" as const,
        content: chatSystemPrompt,
      },
      ...(input.history ?? []).map((turn) => ({
        role: turn.role,
        content: turn.message,
      })),
      {
        role: "user" as const,
        content: JSON.stringify({
          message: input.message,
          currentMode: input.mode ?? null,
          hasReference: input.hasReference === true,
        }),
      },
    ];

    const recordFailure = async (
      attemptModelId: string,
      error: ApinetError,
      startedAt: number,
    ) => {
      try {
        await recordAiUsage({
          userId: user.id,
          modelId: attemptModelId,
          scenario: "ai_chat",
          latencyMs: Date.now() - startedAt,
          status: "failed",
          errorCode: error.providerCode ?? "AI_PROVIDER_UNAVAILABLE",
        });
      } catch (usageError) {
        req.log.error({ err: usageError, modelId: attemptModelId }, "Failed to record AI usage");
      }
    };

    const runChatAttempt = async (attemptModelId: string, localModel: typeof primaryLocalModel) => {
      const startedAt = Date.now();
      try {
        const providerResult = await createApinetChatCompletion({
          model: attemptModelId,
          messages,
        });
        const data = parseChatResponse(providerResult.content);
        try {
          await recordAiUsage({
            userId: user.id,
            modelId: attemptModelId,
            scenario: "ai_chat",
            providerRequestId: providerResult.providerRequestId,
            promptTokens: providerResult.usage.promptTokens,
            completionTokens: providerResult.usage.completionTokens,
            totalTokens: providerResult.usage.totalTokens,
            latencyMs: Date.now() - startedAt,
            status: "completed",
            estimatedCostUsd: calculateEstimatedCost(providerResult.usage, localModel),
            providerCostUsd: providerResult.usage.providerCostUsd,
          });
        } catch (usageError) {
          req.log.error({ err: usageError, modelId: attemptModelId }, "Failed to record AI usage");
        }
        return data;
      } catch (error) {
        const providerError = normalizeProviderError(error);
        await recordFailure(attemptModelId, providerError, startedAt);
        throw providerError;
      }
    };

    try {
      const result = await runChatAttempt(primaryModelId, primaryLocalModel);
      res.json(result);
    } catch (error) {
      const primaryError = normalizeProviderError(error);
      req.log.warn({
        providerStatus: primaryError.status,
        providerCode: primaryError.providerCode,
        modelId: primaryModelId,
      }, "APInet primary chat request failed");

      const fallbackModelId = getApinetConfig().fallbackModel;
      if (!isApinetChatFallbackEligible(primaryError) || !fallbackModelId || fallbackModelId === primaryModelId) {
        chatErrorResponse(res, primaryError, false);
        return;
      }

      try {
        const fallbackLocalModel = await getLocalApinetModel(fallbackModelId);
        if (fallbackLocalModel && !fallbackLocalModel.enabled) {
          req.log.warn({
            primaryModelId,
            fallbackModelId,
          }, "Configured APInet fallback model is disabled");
          res.status(502).json({
            error: "Резервная AI-модель отключена в настройках",
            code: "AI_PROVIDER_FALLBACK_DISABLED",
          });
          return;
        }
        const result = await runChatAttempt(fallbackModelId, fallbackLocalModel);
        req.log.info({
          primaryModelId,
          fallbackModelId,
        }, "APInet chat fallback succeeded");
        res.json(result);
      } catch (error) {
        const fallbackError = normalizeProviderError(error);
        req.log.warn({
          primaryStatus: primaryError.status,
          primaryCode: primaryError.providerCode,
          fallbackStatus: fallbackError.status,
          fallbackCode: fallbackError.providerCode,
          primaryModelId,
          fallbackModelId,
        }, "APInet chat fallback failed");
        chatErrorResponse(res, fallbackError, true);
      }
    }
  } catch (error) {
    next(error);
  }
});

export default router;