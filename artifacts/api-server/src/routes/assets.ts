import { and, desc, eq, notExists } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { z } from "zod";
import { db, generationJobs, mediaAssets, projects } from "@workspace/db";
import { createReadUrl, createUploadUrl, deleteObject, verifyUploadedObject } from "../lib/objectStorage";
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
          .where(eq(generationJobs.resultAssetId, mediaAssets.id))),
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

router.delete("/assets/:assetId", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const assetId = Array.isArray(req.params.assetId) ? req.params.assetId[0] : req.params.assetId;
    const [deletedAsset] = await db.delete(mediaAssets)
      .where(and(
        eq(mediaAssets.id, assetId),
        eq(mediaAssets.ownerId, user.id),
        notExists(db.select({ id: generationJobs.id }).from(generationJobs)
          .where(eq(generationJobs.resultAssetId, mediaAssets.id))),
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
    res.status(409).json({ error: "Готовый результат нельзя удалить как исходный материал" });
  } catch (error) {
    next(error);
  }
});

export default router;