import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Router, type IRouter } from "express";
import { z } from "zod";
import { ListImageModelsResponse } from "@workspace/api-zod";
import { aiModels, creditLedger, db, generationJobs, mediaAssets, projects, users } from "@workspace/db";
import { serializeGenerationJob } from "../lib/generationResponse";
import {
  DEFAULT_IMAGE_MODEL_ID,
  IMAGE_MODEL_CATALOG,
  NANO_BANANA_2_MODEL_ID,
  NANO_BANANA_PRO_4K_MODEL_ID,
  imageCreditCost,
  isSupportedImageModel,
} from "../lib/imageModels";
import {
  DEFAULT_VIDEO_REFERENCE_MODEL_ID,
  DEFAULT_VIDEO_TEXT_MODEL_ID,
  isVideoGenerationAvailable,
  isSupportedVideoModel,
} from "../lib/videoModels";
import { getOrCreateUser } from "../lib/users";
import { seedanceCreditOptions, videoCreditCost } from "../lib/videoPricing";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";
import { isSunoAvailable, SUNO_MODEL_ID } from "../lib/suno";

const router: IRouter = Router();
const secondAsset = alias(mediaAssets, "second_asset");
const sourceAsset = alias(mediaAssets, "source_asset");
const generationSettingsSchema = z.object({
  quality: z.enum(["standard", "hd", "low", "medium", "high", "auto"]).optional(),
  modelId: z.string().trim().min(1).max(160).optional(),
  size: z.string().regex(/^(auto|\d+x\d+)$/).optional(),
  background: z.enum(["transparent", "opaque", "auto"]).optional(),
  outputFormat: z.enum(["png", "jpeg", "webp"]).optional(),
  outputCompression: z.number().int().min(0).max(100).optional(),
  moderation: z.enum(["low", "auto"]).optional(),
  durationSeconds: z.number().int().min(4).max(30).optional(),
  resolution: z.enum(["480p", "720p"]).optional(),
  frameImageAssetIds: z.array(z.string().uuid()).max(2).optional(),
  referenceImageAssetIds: z.array(z.string().uuid()).max(30).optional(),
  referenceVideoAssetIds: z.array(z.string().uuid()).max(10).optional(),
  referenceAudioAssetIds: z.array(z.string().uuid()).max(10).optional(),
  genre: z.enum(["cinematic-pop", "electronic", "lo-fi"]).optional(),
  instrumental: z.boolean().optional(),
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
  if (input.kind === "music" && input.sourceAssetId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["sourceAssetId"], message: "Suno пока не поддерживает исходные файлы в этом режиме" });
  }
  if (!input.settings) return;
  const allowedSettings = input.kind === "image"
     ? ["quality", "modelId", "size", "background", "outputFormat", "outputCompression", "moderation"]
    : input.kind === "video"
      ? [
          "durationSeconds",
          "modelId",
          "resolution",
          "frameImageAssetIds",
          "referenceImageAssetIds",
          "referenceVideoAssetIds",
          "referenceAudioAssetIds",
        ]
      : ["genre", "instrumental"];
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
   if (input.kind === "image" && input.settings.modelId === NANO_BANANA_PRO_4K_MODEL_ID
     && input.settings.quality && input.settings.quality !== "standard") {
     ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["settings", "quality"], message: "Для Nano Banana Pro 4K проверен только стандартный режим без настроек качества" });
   }
   if (input.kind === "image" && input.settings.modelId === NANO_BANANA_2_MODEL_ID) {
     if (input.settings.quality && !["standard", "medium", "high"].includes(input.settings.quality)) {
       ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["settings", "quality"], message: "Для Nano Banana 2 выберите качество 1K, 2K или 4K" });
     }
   }
  if (input.kind === "image" && (input.settings.modelId ?? DEFAULT_IMAGE_MODEL_ID) === "gpt-image-2") {
    const size = input.settings.size;
    if (size && size !== "auto") {
      const match = /^(\d+)x(\d+)$/.exec(size);
      const width = match ? Number(match[1]) : 0;
      const height = match ? Number(match[2]) : 0;
      if (!match || !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 16 || height < 16 || width % 16 !== 0 || height % 16 !== 0 || width / height < 1 / 3 || width / height > 3 || width > 3840 || height > 2160) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["settings", "size"], message: "Размер должен иметь стороны, кратные 16, и соотношение от 1:3 до 3:1" });
      }
    }
    if (input.settings.background === "transparent" && input.settings.outputFormat === "jpeg") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["settings", "outputFormat"], message: "Прозрачный фон доступен только в PNG или WebP" });
    }
    if (input.settings.outputCompression !== undefined && input.settings.outputFormat !== "jpeg" && input.settings.outputFormat !== "webp") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["settings", "outputCompression"], message: "Сжатие доступно только для JPEG или WebP" });
    }
  } else if (input.kind === "image" && (
    input.settings.size
    || input.settings.background
    || input.settings.outputFormat
    || input.settings.outputCompression !== undefined
    || input.settings.moderation
  )) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["settings"], message: "Расширенные параметры доступны только для GPT Image 2" });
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
  if (input.kind === "video") {
    const modelId = input.settings.modelId
      ?? (input.sourceAssetId ? DEFAULT_VIDEO_REFERENCE_MODEL_ID : DEFAULT_VIDEO_TEXT_MODEL_ID);
    const frameIds = input.settings.frameImageAssetIds ?? [];
    const referenceIds = [
      ...(input.settings.referenceImageAssetIds ?? []),
      ...(input.settings.referenceVideoAssetIds ?? []),
      ...(input.settings.referenceAudioAssetIds ?? []),
    ];
    const allInputIds = [
      ...(input.sourceAssetId ? [input.sourceAssetId] : []),
      ...frameIds,
      ...referenceIds,
    ];
    if (new Set(allInputIds).size !== allInputIds.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["settings"], message: "Каждый исходный файл можно использовать только в одной роли" });
    }
    if (frameIds.length && referenceIds.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["settings"], message: "Ключевые кадры нельзя объединять с reference-медиа" });
    }
    if (input.sourceAssetId && frameIds.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["settings", "frameImageAssetIds"], message: "Используйте sourceAssetId или keyframes, но не оба варианта" });
    }
    if (frameIds.length || referenceIds.length || input.sourceAssetId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["settings"], message: "Референсы для видео через APINet игнорируются провайдером; запуск с ними отключён во избежание списания кредитов" });
    }
    if (modelId === DEFAULT_VIDEO_TEXT_MODEL_ID && input.settings.resolution === "480p") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["settings", "resolution"], message: "Пока проверено только разрешение 720p" });
    }
  }
});

class IdempotencyRaceError extends Error {}

function costFor(kind: "image" | "video" | "music", settings?: {
  modelId?: string;
  quality?: string;
  durationSeconds?: number;
  resolution?: "480p" | "720p";
}) {
   if (kind === "image") return imageCreditCost(settings?.modelId ?? DEFAULT_IMAGE_MODEL_ID, settings?.quality);
  if (kind === "video" && settings?.modelId && settings.durationSeconds) {
    return videoCreditCost({
      modelId: settings.modelId,
      durationSeconds: settings.durationSeconds,
      resolution: settings.resolution,
    });
  }
  return 3;
}

router.get("/image-models", requireAuth, (_req, res) => {
  res.json(ListImageModelsResponse.parse({
    data: IMAGE_MODEL_CATALOG,
    defaultModelId: DEFAULT_IMAGE_MODEL_ID,
  }));
});

router.get("/video-models", requireAuth, async (_req, res, next) => {
  try {
    const [model] = await db.select({ enabled: aiModels.enabled })
      .from(aiModels)
      .where(and(
        eq(aiModels.provider, "apinet"),
        eq(aiModels.providerModelId, DEFAULT_VIDEO_TEXT_MODEL_ID),
      ))
      .limit(1);
    res.json({
      data: [{
        id: DEFAULT_VIDEO_TEXT_MODEL_ID,
        name: "Seedance 2.5",
        available: (model?.enabled ?? true) && isVideoGenerationAvailable(DEFAULT_VIDEO_TEXT_MODEL_ID),
        durationMin: 4,
        durationMax: 30,
        resolutions: ["720p"],
        maxFrameImages: 0,
        maxReferenceImages: 0,
        maxReferenceVideos: 0,
        maxReferenceAudios: 0,
        creditOptions: seedanceCreditOptions().filter((option) => option.resolution === "720p"),
      }],
      defaultModelId: DEFAULT_VIDEO_TEXT_MODEL_ID,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/generations", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const rows = await db.select({ job: generationJobs, asset: mediaAssets, secondAsset, sourceAsset })
      .from(generationJobs)
      .leftJoin(mediaAssets, eq(generationJobs.resultAssetId, mediaAssets.id))
      .leftJoin(secondAsset, eq(generationJobs.secondResultAssetId, secondAsset.id))
      .leftJoin(sourceAsset, eq(generationJobs.sourceAssetId, sourceAsset.id))
      .where(eq(generationJobs.ownerId, user.id))
      .orderBy(desc(generationJobs.createdAt));
    const data = await Promise.all(rows.map(({ job, asset, secondAsset, sourceAsset }) => serializeGenerationJob(job, asset, secondAsset, sourceAsset)));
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
    if (input.kind === "music" && !isSunoAvailable()) {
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
         ...(input.settings?.size ? { size: input.settings.size } : {}),
         ...(input.settings?.background ? { background: input.settings.background } : {}),
         ...(input.settings?.outputFormat ? { outputFormat: input.settings.outputFormat } : {}),
         ...(input.settings?.outputCompression !== undefined ? { outputCompression: input.settings.outputCompression } : {}),
         ...(input.settings?.moderation ? { moderation: input.settings.moderation } : {}),
      }
      : input.kind === "video"
        ? {
          durationSeconds: input.settings?.durationSeconds ?? defaults.durationSeconds,
          modelId: input.settings?.modelId
            ?? (input.sourceAssetId ? DEFAULT_VIDEO_REFERENCE_MODEL_ID : DEFAULT_VIDEO_TEXT_MODEL_ID),
          ...(input.settings?.resolution ? { resolution: input.settings.resolution } : {}),
          ...(input.settings?.frameImageAssetIds?.length ? { frameImageAssetIds: input.settings.frameImageAssetIds } : {}),
          ...(input.settings?.referenceImageAssetIds?.length ? { referenceImageAssetIds: input.settings.referenceImageAssetIds } : {}),
          ...(input.settings?.referenceVideoAssetIds?.length ? { referenceVideoAssetIds: input.settings.referenceVideoAssetIds } : {}),
          ...(input.settings?.referenceAudioAssetIds?.length ? { referenceAudioAssetIds: input.settings.referenceAudioAssetIds } : {}),
        }
        : {
          genre: input.settings?.genre ?? defaults.genre,
          instrumental: input.settings?.instrumental ?? true,
          modelId: SUNO_MODEL_ID,
        };
    if (input.kind === "video") {
      const videoModelId = (settings as { modelId: string }).modelId;
      const [localModel] = await db.select({ enabled: aiModels.enabled })
        .from(aiModels)
        .where(and(
          eq(aiModels.provider, "apinet"),
          eq(aiModels.providerModelId, videoModelId),
        ))
        .limit(1);
      const enabledByAdministrator = localModel?.enabled ?? true;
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
    const [existing] = await db.select({ job: generationJobs, asset: mediaAssets, secondAsset, sourceAsset })
      .from(generationJobs)
      .leftJoin(mediaAssets, eq(generationJobs.resultAssetId, mediaAssets.id))
      .leftJoin(secondAsset, eq(generationJobs.secondResultAssetId, secondAsset.id))
      .leftJoin(sourceAsset, eq(generationJobs.sourceAssetId, sourceAsset.id))
      .where(and(
        eq(generationJobs.ownerId, user.id),
        eq(generationJobs.idempotencyKey, idempotencyKey),
      )).limit(1);
    if (existing) {
      res.status(200).json(await serializeGenerationJob(existing.job, existing.asset, existing.secondAsset, existing.sourceAsset));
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
    const videoSettings = input.kind === "video" ? settings as typeof settings & {
      frameImageAssetIds?: string[];
      referenceImageAssetIds?: string[];
      referenceVideoAssetIds?: string[];
      referenceAudioAssetIds?: string[];
      resolution?: "480p" | "720p";
    } : null;
    const requestedAssets = input.kind === "video"
      ? [
          ...(input.sourceAssetId ? [{ id: input.sourceAssetId, role: "frame" as const }] : []),
          ...(videoSettings?.frameImageAssetIds ?? []).map((id) => ({ id, role: "frame" as const })),
          ...(videoSettings?.referenceImageAssetIds ?? []).map((id) => ({ id, role: "image" as const })),
          ...(videoSettings?.referenceVideoAssetIds ?? []).map((id) => ({ id, role: "video" as const })),
          ...(videoSettings?.referenceAudioAssetIds ?? []).map((id) => ({ id, role: "audio" as const })),
        ]
      : input.sourceAssetId ? [{ id: input.sourceAssetId, role: "legacy" as const }] : [];
    if (requestedAssets.length) {
      const assets = await db.select({
        id: mediaAssets.id,
        contentType: mediaAssets.contentType,
        sizeBytes: mediaAssets.sizeBytes,
      }).from(mediaAssets)
        .where(and(
          inArray(mediaAssets.id, requestedAssets.map(({ id }) => id)),
          eq(mediaAssets.ownerId, user.id),
          eq(mediaAssets.status, "ready"),
        ));
      const byId = new Map(assets.map((asset) => [asset.id, asset]));
      if (byId.size !== requestedAssets.length) {
        res.status(404).json({ error: "Один или несколько исходных файлов не готовы" });
        return;
      }
      for (const requested of requestedAssets) {
        const asset = byId.get(requested.id)!;
        const expectedPrefix = requested.role === "frame" || requested.role === "image"
          ? "image/"
          : requested.role === "video"
            ? "video/"
            : requested.role === "audio"
              ? "audio/"
              : null;
        if (expectedPrefix && !asset.contentType.startsWith(expectedPrefix)) {
          res.status(400).json({ error: `Неверный тип файла для роли ${requested.role}` });
          return;
        }
        const maxBytes = requested.role === "audio"
          ? 15 * 1024 * 1024
          : requested.role === "video"
            ? 100 * 1024 * 1024
            : 20 * 1024 * 1024;
        if (requested.role !== "legacy" && Number(asset.sizeBytes) > maxBytes) {
          res.status(400).json({ error: `Файл для роли ${requested.role} превышает допустимый размер` });
          return;
        }
      }
       if (input.kind === "image" && assets.some((asset) => !["image/png", "image/jpeg", "image/webp"].includes(asset.contentType) || Number(asset.sizeBytes) > 20 * 1024 * 1024)) {
        res.status(400).json({ error: "Для фото нужен файл изображения" });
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
    const creditsCost = costFor(input.kind, input.kind === "video" ? videoSettings ?? undefined : settings);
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
      const [racingJob] = await db.select({ job: generationJobs, asset: mediaAssets, secondAsset, sourceAsset })
        .from(generationJobs)
        .leftJoin(mediaAssets, eq(generationJobs.resultAssetId, mediaAssets.id))
        .leftJoin(secondAsset, eq(generationJobs.secondResultAssetId, secondAsset.id))
        .leftJoin(sourceAsset, eq(generationJobs.sourceAssetId, sourceAsset.id))
        .where(and(
          eq(generationJobs.ownerId, user.id),
          eq(generationJobs.idempotencyKey, idempotencyKey),
        )).limit(1);
      if (!racingJob) throw error;
      res.status(200).json(await serializeGenerationJob(racingJob.job, racingJob.asset, racingJob.secondAsset, racingJob.sourceAsset));
      return;
    }
    if (!job) {
      res.status(402).json({ error: "Недостаточно кредитов" });
      return;
    }
    const [createdSource] = job.sourceAssetId
      ? await db.select().from(mediaAssets).where(and(
          eq(mediaAssets.id, job.sourceAssetId),
          eq(mediaAssets.ownerId, user.id),
        )).limit(1)
      : [];
    res.status(202).json(await serializeGenerationJob(job, null, null, createdSource));
  } catch (error) {
    next(error);
  }
});

export default router;
