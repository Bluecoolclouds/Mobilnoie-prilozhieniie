import { and, desc, eq, gte, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { z } from "zod";
import { ListImageModelsResponse } from "@workspace/api-zod";
import { aiModels, creditLedger, db, generationJobs, mediaAssets, projects, users } from "@workspace/db";
import { serializeGenerationJob } from "../lib/generationResponse";
import {
  DEFAULT_IMAGE_MODEL_ID,
  IMAGE_MODEL_CATALOG,
  isSupportedImageModel,
} from "../lib/imageModels";
import {
  DEFAULT_VIDEO_REFERENCE_MODEL_ID,
  DEFAULT_VIDEO_TEXT_MODEL_ID,
  isVideoGenerationAvailable,
  isSupportedVideoModel,
  isTogetherVideoModel,
} from "../lib/videoModels";
import { getOrCreateUser } from "../lib/users";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();
const generationSettingsSchema = z.object({
  quality: z.enum(["standard", "hd"]).optional(),
  modelId: z.string().trim().min(1).max(160).optional(),
  durationSeconds: z.union([z.literal(5), z.literal(10)]).optional(),
  genre: z.enum(["cinematic-pop", "electronic", "lo-fi"]).optional(),
}).strict();

function defaultSettingsFor(kind: "image" | "video" | "music") {
  if (kind === "image") {
    return {
      quality: "standard" as const,
      modelId: DEFAULT_IMAGE_MODEL_ID,
    };
  }
  if (kind === "video") return { durationSeconds: 5 as const, modelId: DEFAULT_VIDEO_TEXT_MODEL_ID };
  return { genre: "cinematic-pop" as const };
}

const bodySchema = z.object({
  projectId: z.string().uuid().optional(),
  project: z.object({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(1000).optional(),
  }).optional(),
  sourceAssetId: z.string().uuid().optional(),
  kind: z.enum(["image", "video", "music"]),
  prompt: z.string().trim().min(3).max(2_000),
  settings: generationSettingsSchema.optional(),
}).refine((input) => !(input.projectId && input.project), {
  message: "Укажите существующий проект или данные нового проекта, но не оба варианта",
  path: ["project"],
}).superRefine((input, ctx) => {
  if (!input.settings) return;
  const allowedSettings = input.kind === "image"
    ? ["quality", "modelId"]
    : input.kind === "video"
      ? ["durationSeconds", "modelId"]
      : ["genre"];
  const requiredSetting = allowedSettings[0];
  const providedSettings = Object.keys(input.settings);
  if (
    providedSettings.length < 1
    || providedSettings.some((setting) => !allowedSettings.includes(setting))
    || !providedSettings.includes(requiredSetting)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["settings"],
      message: `Для ${input.kind} укажите только допустимые параметры: ${allowedSettings.join(", ")}`,
    });
  }
  if (input.kind === "image" && input.settings.modelId && !isSupportedImageModel(input.settings.modelId)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["settings", "modelId"],
      message: "Выберите проверенную модель, доступную для запуска",
    });
  }
  if (
    input.kind === "video"
    && input.settings.modelId
    && !isSupportedVideoModel(input.settings.modelId, Boolean(input.sourceAssetId))
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["settings", "modelId"],
      message: "Выберите модель видео, подходящую для текста или референса",
    });
  }
});

class IdempotencyRaceError extends Error {}

function costFor(kind: "image" | "video" | "music") {
  return kind === "image" ? 2 : 3;
}

router.get("/image-models", requireAuth, (_req, res) => {
  res.json(ListImageModelsResponse.parse({
    data: IMAGE_MODEL_CATALOG,
    defaultModelId: DEFAULT_IMAGE_MODEL_ID,
  }));
});

router.get("/generations", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const rows = await db.select({ job: generationJobs, asset: mediaAssets })
      .from(generationJobs)
      .leftJoin(mediaAssets, eq(generationJobs.resultAssetId, mediaAssets.id))
      .where(eq(generationJobs.ownerId, user.id))
      .orderBy(desc(generationJobs.createdAt));
    const data = await Promise.all(rows.map(({ job, asset }) => serializeGenerationJob(job, asset)));
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.post("/generations", requireAuth, async (req, res, next) => {
  try {
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Некорректные параметры генерации", details: parsed.error.flatten() });
      return;
    }
    const input = parsed.data;
    if (input.kind === "music") {
      res.status(503).json({
        error: "Генерация музыки пока недоступна: для неё не выбрана подходящая модель",
        code: "MUSIC_GENERATION_UNAVAILABLE",
      });
      return;
    }
    const defaults = defaultSettingsFor(input.kind);
    const settings = input.kind === "image"
      ? {
        quality: input.settings?.quality ?? defaults.quality,
        modelId: input.settings?.modelId ?? DEFAULT_IMAGE_MODEL_ID,
      }
      : input.kind === "video"
        ? {
          durationSeconds: input.settings?.durationSeconds ?? defaults.durationSeconds,
          modelId: input.settings?.modelId
            ?? (input.sourceAssetId ? DEFAULT_VIDEO_REFERENCE_MODEL_ID : DEFAULT_VIDEO_TEXT_MODEL_ID),
        }
        : { genre: input.settings?.genre ?? defaults.genre };
    if (input.kind === "video") {
      const videoModelId = (settings as { modelId: string }).modelId;
      let enabledByAdministrator = true;
      if (isTogetherVideoModel(videoModelId)) {
        const [localModel] = await db.select({ enabled: aiModels.enabled })
          .from(aiModels)
          .where(and(
            eq(aiModels.provider, "together"),
            eq(aiModels.providerModelId, videoModelId),
          ))
          .limit(1);
        enabledByAdministrator = localModel?.enabled ?? true;
      }
      if (!enabledByAdministrator || !isVideoGenerationAvailable(videoModelId)) {
        res.status(503).json({
          error: "Генерация видео временно недоступна: для выбранной модели не подключён рабочий канал провайдера",
          code: "VIDEO_GENERATION_UNAVAILABLE",
        });
        return;
      }
    }
    const idempotencyKey = req.header("idempotency-key");
    if (!idempotencyKey || idempotencyKey.length > 128) {
      res.status(400).json({ error: "Для запуска требуется Idempotency-Key" });
      return;
    }
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const [existing] = await db.select({ job: generationJobs, asset: mediaAssets })
      .from(generationJobs)
      .leftJoin(mediaAssets, eq(generationJobs.resultAssetId, mediaAssets.id))
      .where(and(
        eq(generationJobs.ownerId, user.id),
        eq(generationJobs.idempotencyKey, idempotencyKey),
      )).limit(1);
    if (existing) {
      res.status(200).json(await serializeGenerationJob(existing.job, existing.asset));
      return;
    }
    if (input.projectId) {
      const [project] = await db.select({ id: projects.id }).from(projects)
        .where(and(eq(projects.id, input.projectId), eq(projects.ownerId, user.id))).limit(1);
      if (!project) {
        res.status(404).json({ error: "Проект не найден" });
        return;
      }
    }
    if (input.sourceAssetId) {
      const [asset] = await db.select({
        id: mediaAssets.id,
        contentType: mediaAssets.contentType,
      }).from(mediaAssets)
        .where(and(eq(mediaAssets.id, input.sourceAssetId), eq(mediaAssets.ownerId, user.id), eq(mediaAssets.status, "ready"))).limit(1);
      if (!asset) {
        res.status(404).json({ error: "Исходный файл не готов" });
        return;
      }
      if (input.kind === "image") {
        res.status(400).json({ error: "Генерация фото по референсу ещё не поддерживается выбранной моделью" });
        return;
      }
      if (input.kind === "video" && !asset.contentType.startsWith("image/")) {
        res.status(400).json({ error: "Для видео-референса выберите изображение" });
        return;
      }
    }
    if (
      input.kind === "video"
      && !isSupportedVideoModel(
        (settings as { modelId: string }).modelId,
        Boolean(input.sourceAssetId),
      )
    ) {
      res.status(400).json({ error: "Модель видео не соответствует выбранному типу генерации" });
      return;
    }
    const creditsCost = costFor(input.kind);
    let job;
    try {
      job = await db.transaction(async (tx) => {
        const [reservedUser] = await tx.update(users)
          .set({
            creditsBalance: sql`${users.creditsBalance} - ${creditsCost}`,
            updatedAt: new Date(),
          })
          .where(and(eq(users.id, user.id), gte(users.creditsBalance, creditsCost)))
          .returning({ id: users.id });
        if (!reservedUser) return null;

        let projectId = input.projectId;
        if (input.project) {
          const [project] = await tx.insert(projects).values({
            ownerId: user.id,
            title: input.project.title,
            description: input.project.description,
          }).returning({ id: projects.id });
          projectId = project.id;
        }

        const [created] = await tx.insert(generationJobs).values({
          ownerId: user.id,
          projectId,
          sourceAssetId: input.sourceAssetId,
          kind: input.kind,
          prompt: input.prompt,
          settings,
          creditsCost: String(creditsCost),
          idempotencyKey,
        }).onConflictDoNothing().returning();
        if (!created) throw new IdempotencyRaceError();

        await tx.insert(creditLedger).values({
          userId: user.id,
          amount: -creditsCost,
          reason: "generation_reserved",
          referenceId: created.id,
        });
        return created;
      });
    } catch (error) {
      if (!(error instanceof IdempotencyRaceError)) throw error;
      const [racingJob] = await db.select({ job: generationJobs, asset: mediaAssets })
        .from(generationJobs)
        .leftJoin(mediaAssets, eq(generationJobs.resultAssetId, mediaAssets.id))
        .where(and(
          eq(generationJobs.ownerId, user.id),
          eq(generationJobs.idempotencyKey, idempotencyKey),
        )).limit(1);
      if (!racingJob) throw error;
      res.status(200).json(await serializeGenerationJob(racingJob.job, racingJob.asset));
      return;
    }
    if (!job) {
      res.status(402).json({ error: "Недостаточно кредитов" });
      return;
    }
    res.status(202).json(await serializeGenerationJob(job, null));
  } catch (error) {
    next(error);
  }
});

export default router;
