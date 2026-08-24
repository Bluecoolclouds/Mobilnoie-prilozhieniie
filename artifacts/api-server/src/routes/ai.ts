import { Router, type IRouter } from "express";
import { z } from "zod";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";
import { enforceAiChatRateLimit } from "../middlewares/rateLimit";

const router: IRouter = Router();

const bodySchema = z.object({
  message: z.string().trim().min(1).max(1_200),
  mode: z.enum(["Фото", "Видео", "Музыка"]).optional(),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    message: z.string().trim().min(1).max(1_200),
  })).max(12).optional(),
});

const responseSchema = z.object({
  reply: z.string().trim().min(1),
  mode: z.enum(["Фото", "Видео", "Музыка"]),
  nextAction: z.string().trim().min(1),
});

const modeSchema = z.enum(["Фото", "Видео", "Музыка"]);

router.post("/ai/chat", requireAuth, async (req, res, next) => {
  try {
    const input = bodySchema.parse(req.body);
    const baseUrl = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL?.replace(/\/+$/, "");
    const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
    if (!baseUrl || !apiKey) {
      res.status(503).json({
        error: "AI-провайдер не настроен",
        code: "AI_PROVIDER_NOT_CONFIGURED",
      });
      return;
    }
    if (!await enforceAiChatRateLimit(req as AuthenticatedRequest, res)) return;

    let providerResponse: Response;
    try {
      providerResponse = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-5.6-terra",
          max_completion_tokens: 512,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: [
                "Ты — гид Meduha по созданию медиа.",
                "Отвечай на русском языке и только JSON-объектом с полями reply, mode и nextAction.",
                "mode должен быть ровно одним из: Фото, Видео, Музыка.",
                "nextAction должен быть коротким понятным действием, например: Открыть создание фото.",
                "Помоги уточнить замысел, выбери наиболее подходящий режим и не запускай генерацию без подтверждения пользователя.",
                "Если пользователь прикрепил референс, он будет передан на шаг создания; не утверждай, что ты визуально проанализировал файл.",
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
              }),
            },
          ],
        }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      req.log.warn({ err: error }, "AI provider transport failed");
      res.status(502).json({
        error: "AI-провайдер временно недоступен",
        code: "AI_PROVIDER_UNAVAILABLE",
      });
      return;
    }

    if (!providerResponse.ok) {
      req.log.warn({ providerStatus: providerResponse.status }, "AI provider request failed");
      res.status(502).json({
        error: "AI-провайдер временно недоступен",
        code: "AI_PROVIDER_UNAVAILABLE",
      });
      return;
    }

    let payload: { choices?: Array<{ message?: { content?: string | null } }> };
    try {
      payload = await providerResponse.json() as typeof payload;
    } catch {
      res.status(502).json({
        error: "AI-провайдер вернул ответ в неподдерживаемом формате",
        code: "AI_PROVIDER_INVALID_RESPONSE",
      });
      return;
    }
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      res.status(502).json({
        error: "AI-провайдер вернул пустой ответ",
        code: "AI_PROVIDER_INVALID_RESPONSE",
      });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(content.replace(/^```json\s*/i, "").replace(/\s*```$/, ""));
    } catch {
      res.status(502).json({
        error: "AI-провайдер вернул ответ в неподдерживаемом формате",
        code: "AI_PROVIDER_INVALID_RESPONSE",
      });
      return;
    }
    const result = responseSchema.safeParse(parsed);
    if (!result.success || !modeSchema.safeParse(result.data.mode).success) {
      res.status(502).json({
        error: "AI-провайдер вернул неполный ответ",
        code: "AI_PROVIDER_INVALID_RESPONSE",
      });
      return;
    }
    res.json(result.data);
  } catch (error) {
    next(error);
  }
});

export default router;