import { generationJobs, mediaAssets } from "@workspace/db";
import { createReadUrl } from "./objectStorage";

type GenerationJobRow = typeof generationJobs.$inferSelect;
type MediaAssetRow = typeof mediaAssets.$inferSelect;

export async function serializeGenerationJob(
  job: GenerationJobRow,
  asset: MediaAssetRow | null,
) {
  return {
    ...job,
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