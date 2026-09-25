import { and, desc, eq, notExists, or, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { z } from "zod";
import { db, generationJobs, mediaAssets, projects } from "@workspace/db";
import { createReadUrl, createUploadUrl, deleteObject, storeBackgroundRemovedPng, verifyUploadedObject } from "../lib/objectStorage";
import { BackgroundRemovalError, removeBackground } from "../lib/backgroundRemoval";
import { getOrCreateUser } from "../lib/users";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();
const uploadSchema = z.object({
  name: z.string().trim().min(1).max(255),
  size: z.number().int().positive().max(500 * 1024 * 1024),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "video/mp4", "audio/mpeg"]),
  projectId: z.string().uuid().optional(),
});

router.get("/assets", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const data = await db.select().from(mediaAssets)
      .where(and(
        eq(mediaAssets.ownerId, user.id),
        notExists(db.select({ id: generationJobs.id }).from(generationJobs)
          .where(or(
            eq(generationJobs.resultAssetId, mediaAssets.id),
            eq(generationJobs.secondResultAssetId, mediaAssets.id),
          ))),
      ))
      .orderBy(desc(mediaAssets.createdAt));
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.post("/assets/upload-url", requireAuth, async (req, res, next) => {
  try {
    const input = uploadSchema.parse(req.body);
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    if (input.projectId) {
      const [project] = await db.select({ id: projects.id }).from(projects)
        .where(and(eq(projects.id, input.projectId), eq(projects.ownerId, user.id))).limit(1);
      if (!project) {
        res.status(404).json({ error: "Проект не найден" });
        return;
      }
    }
    const upload = await createUploadUrl(user.id, input.contentType);
    const [asset] = await db.insert(mediaAssets).values({
      ownerId: user.id,
      projectId: input.projectId,
      objectPath: upload.objectPath,
      contentType: input.contentType,
      originalName: input.name,
      sizeBytes: String(input.size),
      kind: input.contentType.startsWith("video/") ? "video" : input.contentType.startsWith("audio/") ? "audio" : "image",
    }).returning();
    res.status(201).json({ asset, uploadUrl: upload.uploadUrl });
  } catch (error) {
    next(error);
  }
});

router.post("/assets/:assetId/confirm", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const assetId = Array.isArray(req.params.assetId) ? req.params.assetId[0] : req.params.assetId;
    const [asset] = await db.select().from(mediaAssets)
      .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerId, user.id))).limit(1);
    if (!asset) {
      res.status(404).json({ error: "Файл не найден" });
      return;
    }
    const verification = await verifyUploadedObject(asset.objectPath, {
      contentType: asset.contentType,
      maxBytes: Number(asset.sizeBytes),
    });
    if (!verification.valid) {
      res.status(400).json({ error: "Загруженный файл отсутствует или не соответствует заявленным параметрам" });
      return;
    }
    const [updated] = await db.update(mediaAssets)
      .set({ status: "ready", updatedAt: new Date() })
      .where(eq(mediaAssets.id, asset.id))
      .returning();
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

router.get("/assets/:assetId/url", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const assetId = Array.isArray(req.params.assetId) ? req.params.assetId[0] : req.params.assetId;
    const [asset] = await db.select().from(mediaAssets)
      .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerId, user.id))).limit(1);
    if (!asset || asset.status !== "ready") {
      res.status(404).json({ error: "Файл не найден" });
      return;
    }
    res.json({ assetId: asset.id, url: await createReadUrl(asset.objectPath), expiresInSec: 600 });
  } catch (error) {
    next(error);
  }
});

router.post("/assets/:assetId/remove-background", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const assetId = Array.isArray(req.params.assetId) ? req.params.assetId[0] : req.params.assetId;
    if (!z.string().uuid().safeParse(assetId).success) {
      res.status(400).json({ error: "Некорректный идентификатор файла" });
      return;
    }
    const [asset] = await db.select().from(mediaAssets)
      .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerId, user.id))).limit(1);
    if (!asset || asset.status !== "ready") {
      res.status(404).json({ error: "Фото не найдено" });
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(asset.contentType) || Number(asset.sizeBytes) > 10 * 1024 * 1024) {
      res.status(400).json({ error: "Нужно загруженное фото JPG, PNG или WebP до 10 МБ" });
      return;
    }
    if (!process.env.FAL_KEY?.trim()) {
      res.status(503).json({ error: "Сервис удаления фона не подключён" });
      return;
    }
    // Count attempts atomically before calling a paid provider, including failed calls.
    const attempts = await db.execute(sql`
      INSERT INTO rate_limit_buckets (key, window_start, count, updated_at)
      VALUES (${"background-remove:user:" + user.id}, date_trunc('hour', now()), 1, now())
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN rate_limit_buckets.window_start = date_trunc('hour', now())
          THEN rate_limit_buckets.count + 1 ELSE 1 END,
        window_start = date_trunc('hour', now()),
        updated_at = now()
      RETURNING count
    `);
    if (Number(attempts.rows[0]?.count ?? 21) > 20) {
      res.status(429).json({ error: "Лимит обработок за час исчерпан" });
      return;
    }
    const png = await removeBackground(asset.objectPath);
    const stored = await storeBackgroundRemovedPng(user.id, png);
    try {
      const [cutout] = await db.insert(mediaAssets).values({
        ownerId: user.id,
        projectId: asset.projectId,
        objectPath: stored.objectPath,
        contentType: "image/png",
        originalName: `${asset.originalName.replace(/\.[^.]+$/, "").slice(0, 220)}-без-фона.png`,
        sizeBytes: String(stored.sizeBytes),
        kind: "background-cutout",
        status: "ready",
      }).returning();
      res.status(201).json(cutout);
    } catch (error) {
      await deleteObject(stored.objectPath).catch(() => undefined);
      throw error;
    }
  } catch (error) {
    if (error instanceof BackgroundRemovalError) {
      res.status(502).json({ error: error.message });
      return;
    }
    next(error);
  }
});

router.delete("/assets/:assetId", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const assetId = Array.isArray(req.params.assetId) ? req.params.assetId[0] : req.params.assetId;
    const [deletedAsset] = await db.delete(mediaAssets)
      .where(and(
        eq(mediaAssets.id, assetId),
        eq(mediaAssets.ownerId, user.id),
        notExists(db.select({ id: generationJobs.id }).from(generationJobs)
          .where(or(
            eq(generationJobs.resultAssetId, mediaAssets.id),
            eq(generationJobs.secondResultAssetId, mediaAssets.id),
            and(
              eq(generationJobs.kind, "image"),
              eq(generationJobs.status, "completed"),
              eq(generationJobs.sourceAssetId, mediaAssets.id),
            ),
          ))),
      ))
      .returning({ id: mediaAssets.id, objectPath: mediaAssets.objectPath });
    if (deletedAsset) {
      await deleteObject(deletedAsset.objectPath);
      res.status(204).send();
      return;
    }

    const [asset] = await db.select({ id: mediaAssets.id }).from(mediaAssets)
      .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerId, user.id))).limit(1);
    if (!asset) {
      res.status(404).json({ error: "Файл не найден" });
      return;
    }
    res.status(409).json({ error: "Файл используется готовой работой и не может быть удалён" });
  } catch (error) {
    next(error);
  }
});

export default router;