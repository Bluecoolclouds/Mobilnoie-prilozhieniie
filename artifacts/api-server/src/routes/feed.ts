import { alias } from "drizzle-orm/pg-core";
import { desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { db, generationJobs, mediaAssets } from "@workspace/db";
import { serializeGenerationJob } from "../lib/generationResponse";
import { getOrCreateUser } from "../lib/users";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();
const secondAsset = alias(mediaAssets, "second_asset");
const sourceAsset = alias(mediaAssets, "source_asset");

router.get("/feed", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const rows = await db.select({ job: generationJobs, asset: mediaAssets, secondAsset, sourceAsset })
      .from(generationJobs)
      .leftJoin(mediaAssets, eq(generationJobs.resultAssetId, mediaAssets.id))
      .leftJoin(secondAsset, eq(generationJobs.secondResultAssetId, secondAsset.id))
      .leftJoin(sourceAsset, eq(generationJobs.sourceAssetId, sourceAsset.id))
      .where(eq(generationJobs.ownerId, user.id))
      .orderBy(desc(generationJobs.createdAt))
      .limit(30);
    const data = await Promise.all(rows.map(({ job, asset, secondAsset, sourceAsset }) => serializeGenerationJob(job, asset, secondAsset, sourceAsset)));
    res.json({ data, nextCursor: null });
  } catch (error) {
    next(error);
  }
});

export default router;