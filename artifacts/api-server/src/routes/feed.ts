import { desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { db, generationJobs, mediaAssets } from "@workspace/db";
import { createReadUrl } from "../lib/objectStorage";
import { getOrCreateUser } from "../lib/users";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/feed", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const rows = await db.select({ job: generationJobs, asset: mediaAssets })
      .from(generationJobs)
      .leftJoin(mediaAssets, eq(generationJobs.resultAssetId, mediaAssets.id))
      .where(eq(generationJobs.ownerId, user.id))
      .orderBy(desc(generationJobs.createdAt))
      .limit(30);
    const data = await Promise.all(rows.map(async ({ job, asset }) => ({
      id: job.id,
      kind: job.kind,
      prompt: job.prompt,
      status: job.status,
      createdAt: job.createdAt,
      media: asset?.status === "ready" ? {
        assetId: asset.id,
        contentType: asset.contentType,
        url: await createReadUrl(asset.objectPath),
        expiresInSec: 600,
      } : null,
    })));
    res.json({ data, nextCursor: null });
  } catch (error) {
    next(error);
  }
});

export default router;