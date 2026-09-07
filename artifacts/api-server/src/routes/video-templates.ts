import { and, desc, eq, isNotNull } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { ListVideoTemplatesResponse } from "@workspace/api-zod";
import { db, videoTemplates } from "@workspace/db";
import { createReadUrl } from "../lib/objectStorage";
import { requireAuth } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/video-templates", requireAuth, async (_req, res): Promise<void> => {
  const templates = await db.select().from(videoTemplates)
    .where(and(
      eq(videoTemplates.status, "published"),
      isNotNull(videoTemplates.publishedAt),
    ))
    .orderBy(desc(videoTemplates.publishedAt));

  const data = await Promise.all(templates.map(async (template) => ({
    id: template.id,
    title: template.title,
    description: template.description,
    prompt: template.prompt,
    publishedAt: template.publishedAt!,
    video: {
      originalName: template.video.originalName,
      contentType: template.video.contentType,
      sizeBytes: template.video.sizeBytes,
      url: await createReadUrl(template.video.objectPath),
    },
    poster: {
      originalName: template.poster.originalName,
      contentType: template.poster.contentType,
      sizeBytes: template.poster.sizeBytes,
      url: await createReadUrl(template.poster.objectPath),
    },
    sourceImages: await Promise.all(template.sourceImages.map(async (asset) => ({
      originalName: asset.originalName,
      contentType: asset.contentType,
      sizeBytes: asset.sizeBytes,
      url: await createReadUrl(asset.objectPath),
    }))),
  })));

  res.json(ListVideoTemplatesResponse.parse({ data }));
});

export default router;