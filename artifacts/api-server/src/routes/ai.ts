import { Router, type IRouter } from "express";
import { z } from "zod";
import { createApinetChatCompletion, calculateEstimatedCost, getActiveApinetModel, ApinetError } from "../lib/apinet";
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

router.post("/ai/chat", requireAuth, async (req, res, next) => {
  try {
    const input = bodySchema.parse(req.body);
    const authenticatedRequest = req as AuthenticatedRequest;
    if (!await enforceAiChatRateLimit(authenticatedRequest, res)) return;

    const user = await getOrCreateUser(authenticatedRequest.userId);
    const { modelId, localModel } = await getActiveApinetModel();
    const startedAt = Date.now();
    const recordFailure = async (errorCode: string) => {
      try {
        await recordAiUsage({
          userId: user.id,
          modelId,
          scenario: "ai_chat",
          latencyMs: Date.now() - startedAt,
          status: "failed",
          errorCode,
        });
      } catch (usageError) {
        req.log.error({ err: usageError, modelId }, "Failed to record AI usage");
      }
    };

    try {
      const providerResult = await createApinetChatCompletion({
        model: modelId,
        messages: [
          {
            role: "system",
            content: [
              "Ты — гид Meduha по созданию медиа.",
              "Отвечай на русском языке и только json-объектом с полями reply, mode, nextAction и generation.",
              "mode должен быть ровно одним из: Фото, Видео, Музыка.",
              "generation должен быть null, если пользователь не просит явно создать или запустить результат прямо сейчас.",
              "Если пользователь явно просит создать или запустить фото либо видео, верни generation с kind: image или video, точным готовым prompt и settings: для image только quality standard или hd; для video только durationSeconds 5 или 10.",
              "nextAction для generation должен быть коротким подтверждением, например: Запустить генерацию фото. Генерация не начнётся без нажатия пользователя.",
              "Музыка пока недоступна: если просят музыку, честно сообщи об этом и верни generation: null.",
              "Если замысел недостаточно ясен, задай один полезный вопрос и верни generation: null.",
              "Если hasReference равно true, референс будет передан на запуск; не утверждай, что ты визуально проанализировал файл.",
            ].join(" "),
          },
          ...(input.history ?? []).map((turn) => ({
            role: turn.role,
            content: turn.message,
          })),
          {
            role: "user",
            content: JSON.stringify({
              message: input.message,
              currentMode: input.mode ?? null,
              hasReference: input.hasReference === true,
            }),
          },
        ],
      });

      let parsed: unknown;
      try {
        parsed = JSON.parse(providerResult.content.replace(/^```json\s*/i, "").replace(/\s*```$/, ""));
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

      try {
        await recordAiUsage({
          userId: user.id,
          modelId,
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
        req.log.error({ err: usageError, modelId }, "Failed to record AI usage");
      }

      res.json(result.data);
    } catch (error) {
      const providerError = error instanceof ApinetError
        ? error
        : new ApinetError("APInet request failed", null, "AI_PROVIDER_UNAVAILABLE");
      const errorCode = providerError.providerCode ?? "AI_PROVIDER_UNAVAILABLE";
      await recordFailure(errorCode);
      req.log.warn({
        providerStatus: providerError.status,
        providerCode: providerError.providerCode,
        modelId,
      }, "APInet chat request failed");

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
  } catch (error) {
    next(error);
  }
});

export default router;