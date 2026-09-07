import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  BootstrapAdminBody,
  BootstrapAdminResponse,
  GetAdminOverviewResponse,
  ListAdminActivityQueryParams,
  ListAdminActivityResponse,
  ListAdminAssetsQueryParams,
  ListAdminAssetsResponse,
  ListAdminCreditsQueryParams,
  ListAdminCreditsResponse,
  ListAdminGenerationsQueryParams,
  ListAdminGenerationsResponse,
  ListAdminProjectsQueryParams,
  ListAdminProjectsResponse,
  ListAdminUsersQueryParams,
  ListAdminUsersResponse,
  ListAdminVideoTemplatesResponse,
  CreateAdminVideoTemplateBody,
  CreateAdminVideoTemplateResponse,
  CreateAdminVideoTemplateUploadBody,
  CreateAdminVideoTemplateUploadResponse,
  UpdateAdminVideoTemplateBody,
  UpdateAdminVideoTemplateParams,
  UpdateAdminVideoTemplateResponse,
} from "@workspace/api-zod";
import {
  creditLedger,
  db,
  generationJobs,
  mediaAssets,
  projects,
  users,
  videoTemplates,
} from "@workspace/db";
import {
  attemptAdminBootstrap,
  ADMIN_BOOTSTRAP_CODE_MAX_LENGTH,
  ADMIN_BOOTSTRAP_CODE_MIN_LENGTH,
  hasConfiguredAdminIds,
  requireAdmin,
} from "../middlewares/admin";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";
import {
  createReadUrl,
  createUploadUrl,
  deleteObject,
  isOwnedUploadPath,
  optimizeUploadedPoster,
  PosterOptimizationCapacityError,
  verifyUploadedObject,
} from "../lib/objectStorage";

const router: IRouter = Router();

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function getPagination(input: { page?: number; pageSize?: number }) {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(input.pageSize ?? 25)));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

function pageResponse(page: number, pageSize: number, total: number) {
  return {
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

async function listRecentActivity(limit: number) {
  const [jobs, assets, credits] = await Promise.all([
    db.select({
      id: generationJobs.id,
      kind: generationJobs.kind,
      status: generationJobs.status,
      createdAt: generationJobs.createdAt,
    }).from(generationJobs).orderBy(desc(generationJobs.createdAt)).limit(limit),
    db.select({
      id: mediaAssets.id,
      kind: mediaAssets.kind,
      status: mediaAssets.status,
      originalName: mediaAssets.originalName,
      createdAt: mediaAssets.createdAt,
    }).from(mediaAssets).orderBy(desc(mediaAssets.createdAt)).limit(limit),
    db.select({
      id: creditLedger.id,
      amount: creditLedger.amount,
      reason: creditLedger.reason,
      createdAt: creditLedger.createdAt,
    }).from(creditLedger).orderBy(desc(creditLedger.createdAt)).limit(limit),
  ]);

  return [
    ...jobs.map((job) => ({
      id: `generation:${job.id}`,
      type: "generation",
      title: `Генерация ${job.kind}`,
      detail: job.status === "failed" ? "Генерация завершилась с ошибкой" : "Создана новая задача генерации",
      status: job.status,
      createdAt: job.createdAt,
    })),
    ...assets.map((asset) => ({
      id: `asset:${asset.id}`,
      type: "asset",
      title: `Файл ${asset.kind}`,
      detail: asset.originalName,
      status: asset.status,
      createdAt: asset.createdAt,
    })),
    ...credits.map((credit) => ({
      id: `credit:${credit.id}`,
      type: "credit",
      title: credit.amount > 0 ? "Начисление кредитов" : "Списание кредитов",
      detail: credit.reason,
      status: null,
      createdAt: credit.createdAt,
    })),
  ].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime()).slice(0, limit);
}

router.post("/admin/bootstrap", requireAuth, async (req, res): Promise<void> => {
  const input = BootstrapAdminBody.safeParse(req.body);
  if (!input.success) {
    req.log.warn({ errors: input.error.message }, "Invalid administrator bootstrap request");
    res.status(400).json({
      error: `Код должен содержать от ${ADMIN_BOOTSTRAP_CODE_MIN_LENGTH} до ${ADMIN_BOOTSTRAP_CODE_MAX_LENGTH} символов`,
    });
    return;
  }

  if (hasConfiguredAdminIds()) {
    res.status(409).type("application/problem+json").json({
      type: "https://meduha.app/problems/admin-already-configured",
      title: "Администраторы уже настроены",
      status: 409,
      requestId: req.id,
    });
    return;
  }

  const result = await attemptAdminBootstrap({
    userId: (req as AuthenticatedRequest).userId,
    submittedCode: input.data.code,
    expectedCode: process.env.ADMIN_BOOTSTRAP_TOKEN,
  });

  if (result === "granted") {
    res.json(BootstrapAdminResponse.parse({ status: "granted" }));
    return;
  }

  if (result === "not-configured") {
    req.log.error("Administrator bootstrap was requested without ADMIN_BOOTSTRAP_TOKEN");
    res.status(503).type("application/problem+json").json({
      type: "https://meduha.app/problems/admin-bootstrap-not-configured",
      title: "Код первоначальной настройки не задан",
      status: 503,
      requestId: req.id,
    });
    return;
  }

  res.status(403).type("application/problem+json").json({
    type: "https://meduha.app/problems/admin-bootstrap-denied",
    title: "Не удалось назначить администратора",
    status: 403,
    requestId: req.id,
  });
});

router.get("/admin/overview", requireAdmin, async (_req, res): Promise<void> => {
  const [
    [userTotals],
    [projectTotals],
    [assetTotals],
    [generationTotals],
    [creditTotals],
    generationStatuses,
    assetStatuses,
    recentActivity,
  ] = await Promise.all([
    db.select({ count: count(users.id) }).from(users),
    db.select({ count: count(projects.id) }).from(projects),
    db.select({
      count: count(mediaAssets.id),
      storageBytes: sql<number>`coalesce(sum(${mediaAssets.sizeBytes}::bigint), 0)::double precision`,
    }).from(mediaAssets),
    db.select({ count: count(generationJobs.id) }).from(generationJobs),
    db.select({
      credits: sql<number>`coalesce(sum(${creditLedger.amount}), 0)::integer`,
    }).from(creditLedger),
    db.select({
      status: generationJobs.status,
      count: count(generationJobs.id),
    }).from(generationJobs).groupBy(generationJobs.status),
    db.select({
      status: mediaAssets.status,
      count: count(mediaAssets.id),
    }).from(mediaAssets).groupBy(mediaAssets.status),
    listRecentActivity(12),
  ]);

  res.json(GetAdminOverviewResponse.parse({
    generatedAt: new Date(),
    health: { status: "ok", database: "ok" },
    metrics: {
      users: userTotals.count,
      projects: projectTotals.count,
      assets: assetTotals.count,
      generations: generationTotals.count,
      credits: creditTotals.credits,
      storageBytes: assetTotals.storageBytes,
    },
    generationStatuses,
    assetStatuses,
    recentActivity,
  }));
});

router.get("/admin/users", requireAdmin, async (req, res): Promise<void> => {
  const input = ListAdminUsersQueryParams.safeParse(req.query);
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  const { page, pageSize, offset } = getPagination(input.data);
  const search = input.data.search?.trim();
  const condition = search
    ? ilike(users.displayName, `%${escapeLike(search)}%`)
    : undefined;
  const [data, [{ total }]] = await Promise.all([
    db.select({
      id: users.id,
      displayName: users.displayName,
      creditsBalance: users.creditsBalance,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    }).from(users).where(condition).orderBy(desc(users.createdAt)).limit(pageSize).offset(offset),
    db.select({ total: count(users.id) }).from(users).where(condition),
  ]);

  res.json(ListAdminUsersResponse.parse({ data, pagination: pageResponse(page, pageSize, total) }));
});

router.get("/admin/generations", requireAdmin, async (req, res): Promise<void> => {
  const input = ListAdminGenerationsQueryParams.safeParse(req.query);
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  const { page, pageSize, offset } = getPagination(input.data);
  const search = input.data.search?.trim();
  const condition = and(
    input.data.status ? eq(generationJobs.status, input.data.status) : undefined,
    input.data.kind ? eq(generationJobs.kind, input.data.kind) : undefined,
    search ? or(
      ilike(generationJobs.prompt, `%${escapeLike(search)}%`),
      ilike(users.displayName, `%${escapeLike(search)}%`),
    ) : undefined,
  );
  const [data, [{ total }]] = await Promise.all([
    db.select({
      id: generationJobs.id,
      ownerId: generationJobs.ownerId,
      ownerName: users.displayName,
      projectId: generationJobs.projectId,
      kind: generationJobs.kind,
      prompt: generationJobs.prompt,
      status: generationJobs.status,
      creditsCost: generationJobs.creditsCost,
      failureCode: generationJobs.failureCode,
      createdAt: generationJobs.createdAt,
      updatedAt: generationJobs.updatedAt,
    }).from(generationJobs).innerJoin(users, eq(generationJobs.ownerId, users.id))
      .where(condition).orderBy(desc(generationJobs.createdAt)).limit(pageSize).offset(offset),
    db.select({ total: count(generationJobs.id) }).from(generationJobs)
      .innerJoin(users, eq(generationJobs.ownerId, users.id)).where(condition),
  ]);

  res.json(ListAdminGenerationsResponse.parse({ data, pagination: pageResponse(page, pageSize, total) }));
});

router.get("/admin/assets", requireAdmin, async (req, res): Promise<void> => {
  const input = ListAdminAssetsQueryParams.safeParse(req.query);
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  const { page, pageSize, offset } = getPagination(input.data);
  const condition = and(
    input.data.status ? eq(mediaAssets.status, input.data.status) : undefined,
    input.data.kind ? eq(mediaAssets.kind, input.data.kind) : undefined,
  );
  const [data, [{ total }]] = await Promise.all([
    db.select({
      id: mediaAssets.id,
      ownerId: mediaAssets.ownerId,
      ownerName: users.displayName,
      originalName: mediaAssets.originalName,
      contentType: mediaAssets.contentType,
      sizeBytes: mediaAssets.sizeBytes,
      kind: mediaAssets.kind,
      status: mediaAssets.status,
      projectId: mediaAssets.projectId,
      createdAt: mediaAssets.createdAt,
      updatedAt: mediaAssets.updatedAt,
    }).from(mediaAssets).innerJoin(users, eq(mediaAssets.ownerId, users.id))
      .where(condition).orderBy(desc(mediaAssets.createdAt)).limit(pageSize).offset(offset),
    db.select({ total: count(mediaAssets.id) }).from(mediaAssets)
      .innerJoin(users, eq(mediaAssets.ownerId, users.id)).where(condition),
  ]);

  res.json(ListAdminAssetsResponse.parse({ data, pagination: pageResponse(page, pageSize, total) }));
});

router.get("/admin/video-templates", requireAdmin, async (_req, res): Promise<void> => {
  const templates = await db.select().from(videoTemplates).orderBy(desc(videoTemplates.createdAt));
  const data = await Promise.all(templates.map(async (template) => ({
    ...template,
    video: {
      ...template.video,
      url: await createReadUrl(template.video.objectPath),
    },
    poster: {
      ...template.poster,
      url: await createReadUrl(template.poster.objectPath),
    },
    sourceImages: await Promise.all(template.sourceImages.map(async (asset) => ({
      ...asset,
      url: await createReadUrl(asset.objectPath),
    }))),
  })));
  res.json(ListAdminVideoTemplatesResponse.parse({ data }));
});

router.post("/admin/video-templates/upload-url", requireAdmin, async (req, res): Promise<void> => {
  const input = CreateAdminVideoTemplateUploadBody.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  const upload = await createUploadUrl(
    `admin-template-${(req as AuthenticatedRequest).userId}`,
    input.data.contentType,
  );
  res.status(201).json(CreateAdminVideoTemplateUploadResponse.parse(upload));
});

router.post("/admin/video-templates", requireAdmin, async (req, res): Promise<void> => {
  const input = CreateAdminVideoTemplateBody.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  if (input.data.video.contentType !== "video/mp4") {
    res.status(400).json({ error: "Итоговый файл должен быть MP4-видео" });
    return;
  }
  if (!input.data.poster.contentType.startsWith("image/")) {
    res.status(400).json({ error: "Постер должен быть изображением" });
    return;
  }
  if (input.data.sourceImages.some((asset) => !asset.contentType.startsWith("image/"))) {
    res.status(400).json({ error: "Исходные материалы должны быть изображениями" });
    return;
  }
  const uploadOwnerId = `admin-template-${(req as AuthenticatedRequest).userId}`;
  const uploadedAssets = [input.data.video, input.data.poster, ...input.data.sourceImages];
  if (uploadedAssets.some((asset) => !isOwnedUploadPath(asset.objectPath, uploadOwnerId))) {
    res.status(400).json({ error: "Файл не относится к текущей загрузке администратора" });
    return;
  }

  const [videoCheck, posterCheck, ...imageChecks] = await Promise.all([
    verifyUploadedObject(input.data.video.objectPath, {
      contentType: input.data.video.contentType,
      maxBytes: 500 * 1024 * 1024,
    }),
    verifyUploadedObject(input.data.poster.objectPath, {
      contentType: input.data.poster.contentType,
      maxBytes: 25 * 1024 * 1024,
    }),
    ...input.data.sourceImages.map((asset) => verifyUploadedObject(asset.objectPath, {
      contentType: asset.contentType,
      maxBytes: 25 * 1024 * 1024,
    })),
  ]);
  if (!videoCheck.valid || !posterCheck.valid || imageChecks.some((result) => !result.valid)) {
    res.status(400).json({ error: "Один или несколько файлов не загружены или имеют неверный формат" });
    return;
  }

  let optimizedPoster: Awaited<ReturnType<typeof optimizeUploadedPoster>>;
  try {
    optimizedPoster = await optimizeUploadedPoster({
      objectPath: input.data.poster.objectPath,
      originalName: input.data.poster.originalName,
      ownerId: uploadOwnerId,
    });
  } catch (error) {
    if (error instanceof PosterOptimizationCapacityError) {
      req.log.warn("Video template poster optimization capacity exhausted");
      res.setHeader("Retry-After", "5");
      res.status(503).type("application/problem+json").json({
        type: "https://meduha.app/problems/poster-optimization-busy",
        title: "Сервис обработки постеров временно занят",
        status: 503,
        detail: "Повторите загрузку через несколько секунд.",
        requestId: req.id,
      });
      return;
    }
    req.log.warn({ err: error }, "Video template poster optimization failed");
    res.status(422).json({
      error: "Не удалось обработать постер. Загрузите исправное изображение меньшего разрешения.",
    });
    return;
  }

  const status = input.data.status;
  let created;
  try {
    await deleteObject(input.data.poster.objectPath);
    [created] = await db.insert(videoTemplates).values({
      title: input.data.title.trim(),
      description: input.data.description?.trim() || null,
      prompt: input.data.prompt.trim(),
      status,
      video: {
        ...input.data.video,
        sizeBytes: String(videoCheck.size),
      },
      poster: {
        objectPath: optimizedPoster.objectPath,
        originalName: optimizedPoster.originalName,
        contentType: optimizedPoster.contentType,
        sizeBytes: optimizedPoster.sizeBytes,
      },
      sourceImages: input.data.sourceImages.map((asset, index) => ({
        ...asset,
        sizeBytes: String(imageChecks[index].valid ? imageChecks[index].size : 0),
      })),
      createdBy: (req as AuthenticatedRequest).userId,
      publishedAt: status === "published" ? new Date() : null,
    }).returning();
  } catch (error) {
    const cleanupObjects = [
      { objectPath: optimizedPoster.objectPath, objectType: "optimized_poster" },
      { objectPath: input.data.video.objectPath, objectType: "video" },
      { objectPath: input.data.poster.objectPath, objectType: "uploaded_poster" },
      ...input.data.sourceImages.map((asset) => ({
        objectPath: asset.objectPath,
        objectType: "source_image",
      })),
    ] as const;
    await Promise.all(cleanupObjects.map(async ({ objectPath, objectType }) => {
      await deleteObject(objectPath).catch((cleanupError) => {
        req.log.error(
          {
            event: "template_compensation_delete_failed",
            objectType,
            requestId: req.id,
            errorType: cleanupError instanceof Error ? cleanupError.name : "UnknownError",
          },
          "Template compensation delete failed",
        );
      });
    }));
    throw error;
  }

  res.status(201).json(CreateAdminVideoTemplateResponse.parse(created));
});

router.patch("/admin/video-templates/:templateId", requireAdmin, async (req, res): Promise<void> => {
  const params = UpdateAdminVideoTemplateParams.safeParse(req.params);
  const input = UpdateAdminVideoTemplateBody.safeParse(req.body);
  if (!params.success || !input.success) {
    res.status(400).json({ error: "Некорректные данные шаблона" });
    return;
  }
  const [existing] = await db.select().from(videoTemplates)
    .where(eq(videoTemplates.id, params.data.templateId)).limit(1);
  if (!existing) {
    res.status(404).json({ error: "Шаблон не найден" });
    return;
  }

  const nextStatus = input.data.status ?? existing.status;
  const [updated] = await db.update(videoTemplates).set({
    ...input.data,
    description: input.data.description === undefined ? existing.description : input.data.description,
    publishedAt: nextStatus === "published" ? (existing.publishedAt ?? new Date()) : null,
    updatedAt: new Date(),
  }).where(eq(videoTemplates.id, existing.id)).returning();

  res.json(UpdateAdminVideoTemplateResponse.parse(updated));
});

router.get("/admin/projects", requireAdmin, async (req, res): Promise<void> => {
  const input = ListAdminProjectsQueryParams.safeParse(req.query);
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  const { page, pageSize, offset } = getPagination(input.data);
  const search = input.data.search?.trim();
  const condition = search
    ? or(
      ilike(projects.title, `%${escapeLike(search)}%`),
      ilike(users.displayName, `%${escapeLike(search)}%`),
    )
    : undefined;
  const [data, [{ total }]] = await Promise.all([
    db.select({
      id: projects.id,
      ownerId: projects.ownerId,
      ownerName: users.displayName,
      title: projects.title,
      description: projects.description,
      createdAt: projects.createdAt,
      updatedAt: projects.updatedAt,
    }).from(projects).innerJoin(users, eq(projects.ownerId, users.id))
      .where(condition).orderBy(desc(projects.updatedAt)).limit(pageSize).offset(offset),
    db.select({ total: count(projects.id) }).from(projects)
      .innerJoin(users, eq(projects.ownerId, users.id)).where(condition),
  ]);

  res.json(ListAdminProjectsResponse.parse({ data, pagination: pageResponse(page, pageSize, total) }));
});

router.get("/admin/credits", requireAdmin, async (req, res): Promise<void> => {
  const input = ListAdminCreditsQueryParams.safeParse(req.query);
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  const { page, pageSize, offset } = getPagination(input.data);
  const reason = input.data.reason?.trim();
  const condition = reason
    ? ilike(creditLedger.reason, `%${escapeLike(reason)}%`)
    : undefined;
  const [data, [{ total }]] = await Promise.all([
    db.select({
      id: creditLedger.id,
      userId: creditLedger.userId,
      userName: users.displayName,
      amount: creditLedger.amount,
      reason: creditLedger.reason,
      referenceId: creditLedger.referenceId,
      createdAt: creditLedger.createdAt,
    }).from(creditLedger).innerJoin(users, eq(creditLedger.userId, users.id))
      .where(condition).orderBy(desc(creditLedger.createdAt)).limit(pageSize).offset(offset),
    db.select({ total: count(creditLedger.id) }).from(creditLedger)
      .innerJoin(users, eq(creditLedger.userId, users.id)).where(condition),
  ]);

  res.json(ListAdminCreditsResponse.parse({ data, pagination: pageResponse(page, pageSize, total) }));
});

router.get("/admin/activity", requireAdmin, async (req, res): Promise<void> => {
  const input = ListAdminActivityQueryParams.safeParse(req.query);
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  const limit = Math.min(50, Math.max(1, Math.floor(input.data.limit ?? 12)));
  res.json(ListAdminActivityResponse.parse({ data: await listRecentActivity(limit) }));
});

export default router;