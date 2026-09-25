import { generationJobs, mediaAssets } from "@workspace/db";
import { DEFAULT_IMAGE_MODEL_ID } from "./imageModels";
import { createReadUrl } from "./objectStorage";
import { DEFAULT_VIDEO_TEXT_MODEL_ID } from "./videoModels";
import { SUNO_MODEL_ID } from "./suno";

type GenerationJobRow = typeof generationJobs.$inferSelect;
type MediaAssetRow = typeof mediaAssets.$inferSelect;

type EffectiveGenerationSettings = {
  quality?: "standard" | "hd" | "low" | "medium" | "high" | "auto";
  modelId?: string;
  size?: string;
  background?: "transparent" | "opaque" | "auto";
  outputFormat?: "png" | "jpeg" | "webp";
  outputCompression?: number;
  moderation?: "low" | "auto";
  durationSeconds?: number;
  resolution?: "480p" | "720p";
  frameImageAssetIds?: string[];
  referenceImageAssetIds?: string[];
  referenceVideoAssetIds?: string[];
  referenceAudioAssetIds?: string[];
  genre?: "cinematic-pop" | "electronic" | "lo-fi";
  instrumental?: boolean;
};

function effectiveSettings(kind: string, settings: EffectiveGenerationSettings | null | undefined): EffectiveGenerationSettings {
  if (kind === "image") {
    const quality = settings?.quality;
    return {
      quality: quality === "hd"
        || quality === "low"
        || quality === "medium"
        || quality === "high"
        || quality === "auto"
        ? quality
        : "standard",
      modelId: settings?.modelId ?? DEFAULT_IMAGE_MODEL_ID,
      ...(settings?.size ? { size: settings.size } : {}),
      ...(settings?.background ? { background: settings.background } : {}),
      ...(settings?.outputFormat ? { outputFormat: settings.outputFormat } : {}),
      ...(settings?.outputCompression !== undefined ? { outputCompression: settings.outputCompression } : {}),
      ...(settings?.moderation ? { moderation: settings.moderation } : {}),
    };
  }
  if (kind === "video") {
    const durationSeconds = Number.isInteger(settings?.durationSeconds)
      && settings!.durationSeconds! >= 4
      && settings!.durationSeconds! <= 30
      ? settings!.durationSeconds!
      : 5;
    return {
      durationSeconds,
      modelId: settings?.modelId ?? DEFAULT_VIDEO_TEXT_MODEL_ID,
      ...(settings?.resolution ? { resolution: settings.resolution } : {}),
      ...(settings?.frameImageAssetIds?.length ? { frameImageAssetIds: settings.frameImageAssetIds } : {}),
      ...(settings?.referenceImageAssetIds?.length ? { referenceImageAssetIds: settings.referenceImageAssetIds } : {}),
      ...(settings?.referenceVideoAssetIds?.length ? { referenceVideoAssetIds: settings.referenceVideoAssetIds } : {}),
      ...(settings?.referenceAudioAssetIds?.length ? { referenceAudioAssetIds: settings.referenceAudioAssetIds } : {}),
    };
  }
  return {
    genre: settings?.genre === "electronic" || settings?.genre === "lo-fi" ? settings.genre : "cinematic-pop",
    instrumental: settings?.instrumental ?? true,
    modelId: settings?.modelId ?? SUNO_MODEL_ID,
  };
}

export async function serializeGenerationJob(
  job: GenerationJobRow,
  asset: MediaAssetRow | null,
  secondAsset: MediaAssetRow | null = null,
  sourceAsset: MediaAssetRow | null = null,
) {
  const { claimToken: _claimToken, claimedAt: _claimedAt, attemptCount: _attemptCount, providerTaskId: _providerTaskId, ...publicJob } = job;
  const media = await Promise.all([asset, secondAsset]
    .filter((entry): entry is MediaAssetRow => entry?.status === "ready")
    .map(async (entry) => ({
      assetId: entry.id,
      contentType: entry.contentType,
      url: await createReadUrl(entry.objectPath),
      expiresInSec: 600,
    })));
  const sourceMedia = job.kind === "image" && sourceAsset?.id === job.sourceAssetId && sourceAsset.status === "ready"
    ? {
        assetId: sourceAsset.id,
        contentType: sourceAsset.contentType,
        url: await createReadUrl(sourceAsset.objectPath),
        expiresInSec: 600,
      }
    : null;
  return {
    ...publicJob,
    settings: effectiveSettings(job.kind, job.settings),
    media: media[0] ?? null,
    mediaVariants: media,
    sourceMedia,
  };
}