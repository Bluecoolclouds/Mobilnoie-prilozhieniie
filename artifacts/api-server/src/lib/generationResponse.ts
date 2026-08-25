import { generationJobs, mediaAssets } from "@workspace/db";
import { DEFAULT_IMAGE_MODEL_ID } from "./imageModels";
import { createReadUrl } from "./objectStorage";
import { DEFAULT_VIDEO_TEXT_MODEL_ID } from "./videoModels";

type GenerationJobRow = typeof generationJobs.$inferSelect;
type MediaAssetRow = typeof mediaAssets.$inferSelect;

type EffectiveGenerationSettings = {
  quality?: "standard" | "hd";
  modelId?: string;
  durationSeconds?: 5 | 10;
  genre?: "cinematic-pop" | "electronic" | "lo-fi";
};

function effectiveSettings(kind: string, settings: EffectiveGenerationSettings | null | undefined): EffectiveGenerationSettings {
  if (kind === "image") {
    return {
      quality: settings?.quality === "hd" ? "hd" : "standard",
      modelId: settings?.modelId ?? DEFAULT_IMAGE_MODEL_ID,
    };
  }
  if (kind === "video") {
    return {
      durationSeconds: settings?.durationSeconds === 10 ? 10 : 5,
      modelId: settings?.modelId ?? DEFAULT_VIDEO_TEXT_MODEL_ID,
    };
  }
  return { genre: settings?.genre === "electronic" || settings?.genre === "lo-fi" ? settings.genre : "cinematic-pop" };
}

export async function serializeGenerationJob(
  job: GenerationJobRow,
  asset: MediaAssetRow | null,
) {
  const { claimToken: _claimToken, claimedAt: _claimedAt, attemptCount: _attemptCount, providerTaskId: _providerTaskId, ...publicJob } = job;
  return {
    ...publicJob,
    settings: effectiveSettings(job.kind, job.settings),
    media: asset?.status === "ready"
      ? {
          assetId: asset.id,
          contentType: asset.contentType,
          url: await createReadUrl(asset.objectPath),
          expiresInSec: 600,
        }
      : null,
  };
}