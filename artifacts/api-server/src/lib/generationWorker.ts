import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { aiModels, creditLedger, db, generationJobs, mediaAssets, users } from "@workspace/db";
import {
  ApinetError,
  createApinetMediaGeneration,
  getApinetMediaTask,
  type ApinetMediaResult,
} from "./apinet";
import { logger } from "./logger";
import { createSunoMusic, getSunoMusicTask, SUNO_MODEL_ID } from "./suno";
import { DEFAULT_VIDEO_TEXT_MODEL_ID } from "./videoModels";
import { createReadUrl, deleteObject, readImageForEditing, storeGeneratedObject } from "./objectStorage";
import { imageProviderModelId, NANO_BANANA_2_MODEL_ID, NANO_BANANA_PRO_4K_MODEL_ID } from "./imageModels";

type ClaimedJob = typeof generationJobs.$inferSelect;
type GeneratedContentType = "image/png" | "image/jpeg" | "image/webp" | "video/mp4" | "video/webm" | "audio/mpeg";
type MediaProvider = "apinet" | "together" | "apinet-seedance" | "suno";

const POLL_DELAY_MS = 4_000;
const MAX_TASK_POLLS = 150;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_AUDIO_BYTES = 100 * 1024 * 1024;
const MAX_MEDIA_REDIRECTS = 3;

function workerEnabled(): boolean {
  return process.env.NODE_ENV !== "test" && process.env.MEDUHA_GENERATION_WORKER_ENABLED !== "false";
}

function getAttemptCount(job: ClaimedJob): number {
  const parsed = Number(job.attemptCount);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

function errorCode(error: unknown): string {
  if (!(error instanceof ApinetError)) return "provider_unavailable";
  if (error.providerCode === "AI_PROVIDER_NOT_CONFIGURED") return "provider_not_configured";
  if (error.providerCode === "AI_PROVIDER_INVALID_RESPONSE") return "invalid_response";
  if (error.status === 401 || error.status === 403) return "provider_auth_failed";
  if (error.status === 402) return "provider_insufficient_balance";
  if (error.status === 404) return "model_unavailable";
  if (error.providerCode === "AI_PROVIDER_MEDIA_FAILED") return "provider_media_failed";
  return "provider_unavailable";
}

function contentTypeFor(value: string | null, kind: "image" | "video" | "music"): GeneratedContentType {
  const normalized = value?.split(";")[0]?.trim().toLowerCase();
  if (
    normalized === "image/png"
    || normalized === "image/jpeg"
    || normalized === "image/webp"
    || normalized === "video/mp4"
    || normalized === "video/webm"
    || normalized === "audio/mpeg"
    || normalized === "audio/mp3"
  ) {
    if (kind === "image" && (normalized === "image/png" || normalized === "image/jpeg" || normalized === "image/webp")) return normalized;
    if (kind === "video" && (normalized === "video/mp4" || normalized === "video/webm")) return normalized;
    if (kind === "music" && (normalized === "audio/mpeg" || normalized === "audio/mp3")) return "audio/mpeg";
  }
  if (!normalized || normalized === "application/octet-stream") {
    return kind === "image" ? "image/png" : kind === "video" ? "video/mp4" : "audio/mpeg";
  }
  throw new ApinetError("APInet returned an unsupported media type", 502, "AI_PROVIDER_INVALID_RESPONSE");
}

function extensionFor(contentType: GeneratedContentType): string {
  if (contentType === "audio/mpeg") return "mp3";
  if (contentType === "image/jpeg") return "jpg";
  if (contentType === "image/webp") return "webp";
  if (contentType === "video/webm") return "webm";
  if (contentType === "video/mp4") return "mp4";
  return "png";
}

async function pause(ms: number, signal: AbortSignal): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("Generation worker stopped", "AbortError"));
    }, { once: true });
  });
}

function allowedMediaHosts(provider: MediaProvider): string[] {
  if (provider === "suno") return ["suno.day", "*.suno.day", "suno.ai", "*.suno.ai"];
  // APInet Seedance returns an api.together.ai short link. Keep this exception
  // scoped to the verified video route, not all APInet-generated media.
  if (provider === "apinet-seedance") return ["api.together.ai"];
  const configured = (
    provider === "together"
      ? process.env.TOGETHER_MEDIA_HOSTS
      : process.env.APINET_MEDIA_HOSTS
  )?.split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
  if (configured?.length) return configured;
  return provider === "together"
    ? [
        "together.ai",
        "*.together.ai",
        "together.xyz",
        "*.together.xyz",
        "together-video.s3.amazonaws.com",
      ]
    : [
        "apinet.cloud",
        "*.apinet.cloud",
        "oaidalleapiprodscus.blob.core.windows.net",
      ];
}

export function isAllowedMediaUrl(url: URL, provider: MediaProvider = "apinet"): boolean {
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  return allowedMediaHosts(provider).some((allowed) => (
    allowed.startsWith("*.") ? host.endsWith(allowed.slice(1)) : host === allowed
  ));
}

async function readResponseWithLimit(response: Response, maxBytes: number): Promise<Uint8Array> {
  if (!response.body) throw new ApinetError("Generated media download had no body", 502, "AI_PROVIDER_INVALID_RESPONSE");
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = response.body.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new ApinetError("Generated media exceeds the permitted size", 502, "AI_PROVIDER_INVALID_RESPONSE");
    }
    chunks.push(value);
  }
  if (total < 1) throw new ApinetError("Generated media was empty", 502, "AI_PROVIDER_INVALID_RESPONSE");
  const data = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return data;
}

async function fetchRemoteMedia(
  url: string,
  kind: "image" | "video" | "music",
  provider: MediaProvider,
  signal: AbortSignal,
) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ApinetError("APInet returned an invalid media URL", 502, "AI_PROVIDER_INVALID_RESPONSE");
  }
  let response: Response;
  for (let redirectCount = 0; redirectCount <= MAX_MEDIA_REDIRECTS; redirectCount += 1) {
    if (!isAllowedMediaUrl(parsed, provider)) {
      throw new ApinetError("APInet returned a media URL outside its approved hosts", 502, "AI_PROVIDER_INVALID_RESPONSE");
    }
    try {
      response = await fetch(parsed, { signal, redirect: "manual" });
    } catch {
      throw new ApinetError("Generated media is not available for download", null, "AI_PROVIDER_UNAVAILABLE");
    }
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const redirectTarget = response.headers.get("location");
    if (!redirectTarget || redirectCount === MAX_MEDIA_REDIRECTS) {
      throw new ApinetError("Generated media redirect is invalid", 502, "AI_PROVIDER_INVALID_RESPONSE");
    }
    try {
      parsed = new URL(redirectTarget, parsed);
    } catch {
      throw new ApinetError("Generated media redirect is invalid", 502, "AI_PROVIDER_INVALID_RESPONSE");
    }
  }
  if (!response!) throw new ApinetError("Generated media download failed", 502, "AI_PROVIDER_INVALID_RESPONSE");
  if (!response.ok) {
    throw new ApinetError("Generated media download failed", response.status, "AI_PROVIDER_UNAVAILABLE");
  }
  const maxBytes = kind === "image" ? MAX_IMAGE_BYTES : kind === "video" ? MAX_VIDEO_BYTES : MAX_AUDIO_BYTES;
  const declaredSize = Number(response.headers.get("content-length") ?? 0);
  if (Number.isFinite(declaredSize) && declaredSize > maxBytes) {
    throw new ApinetError("Generated media exceeds the permitted size", 502, "AI_PROVIDER_INVALID_RESPONSE");
  }
  const data = await readResponseWithLimit(response, maxBytes);
  return { data, contentType: contentTypeFor(response.headers.get("content-type"), kind) };
}

export async function materializeProviderResult(
  result: ApinetMediaResult,
  kind: "image" | "video" | "music",
  signal: AbortSignal,
  provider: MediaProvider = "apinet",
) {
  if (result.base64Data) {
    const data = new Uint8Array(Buffer.from(result.base64Data, "base64"));
    const maxBytes = kind === "image" ? MAX_IMAGE_BYTES : kind === "video" ? MAX_VIDEO_BYTES : MAX_AUDIO_BYTES;
    if (data.byteLength < 1 || data.byteLength > maxBytes) {
      throw new ApinetError("Generated media exceeds the permitted size", 502, "AI_PROVIDER_INVALID_RESPONSE");
    }
    const detectedImageType = kind === "image"
      ? data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff ? "image/jpeg"
        : data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47 ? "image/png"
          : Buffer.from(data.subarray(0, 4)).toString() === "RIFF" && Buffer.from(data.subarray(8, 12)).toString() === "WEBP" ? "image/webp"
            : null
      : null;
    if (kind === "image" && !detectedImageType) {
      throw new ApinetError("APInet returned unrecognized image bytes", 502, "AI_PROVIDER_INVALID_RESPONSE");
    }
    return { data, contentType: detectedImageType ?? contentTypeFor(result.contentType, kind) };
  }
  if (result.downloadUrl) return fetchRemoteMedia(result.downloadUrl, kind, provider, signal);
  throw new ApinetError("APInet returned no completed media", 502, "AI_PROVIDER_INVALID_RESPONSE");
}

export class GenerationWorker {
  private timer: NodeJS.Timeout | null = null;
  private started = false;
  private stopping = false;
  private readonly controllers = new Set<AbortController>();
  private readonly active = new Set<Promise<void>>();

  start() {
    if (this.started || !workerEnabled()) return;
    this.started = true;
    logger.info("Generation worker started");
    this.schedule(0);
  }

  async stop() {
    if (!this.started || this.stopping) return;
    this.stopping = true;
    if (this.timer) clearTimeout(this.timer);
    for (const controller of this.controllers) controller.abort();
    await Promise.race([
      Promise.allSettled([...this.active]),
      new Promise<void>((resolve) => setTimeout(resolve, 10_000)),
    ]);
    logger.info("Generation worker stopped");
  }

  private schedule(delayMs: number) {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      const execution = this.runOne().catch((error) => {
        logger.error({ err: error }, "Generation worker cycle failed");
      }).finally(() => {
        this.active.delete(execution);
        this.schedule(this.stopping ? 0 : 1_000);
      });
      this.active.add(execution);
    }, delayMs);
  }

  private async claimNext(): Promise<ClaimedJob | null> {
    const claimToken = randomUUID();
    const result = await db.execute(sql`
      WITH candidate AS (
        SELECT id
        FROM generation_jobs
        WHERE status = 'queued'
          OR (
            status = 'running'
            AND (claimed_at IS NULL OR claimed_at < now() - interval '20 minutes')
          )
        ORDER BY created_at
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      UPDATE generation_jobs AS job
      SET status = 'running',
          claim_token = ${claimToken}::uuid,
          claimed_at = now(),
          attempt_count = (job.attempt_count::integer + 1)::text,
          updated_at = now()
      FROM candidate
      WHERE job.id = candidate.id
      RETURNING job.id
    `);
    const claimedId = result.rows[0]?.id;
    if (typeof claimedId !== "string") return null;
    // Raw SQL returns snake_case column names; Drizzle's typed select maps
    // them back to claimToken, providerTaskId, settings, etc.
    const [claimed] = await db.select().from(generationJobs)
      .where(eq(generationJobs.id, claimedId)).limit(1);
    return claimed ?? null;
  }

  private async runOne() {
    const job = await this.claimNext();
    if (!job) return;
    const controller = new AbortController();
    this.controllers.add(controller);
    try {
      await this.process(job, controller.signal);
    } catch (error) {
      if (this.stopping && controller.signal.aborted) {
        await this.releaseForRecovery(job);
        logger.info({ jobId: job.id }, "Released generation job for recovery during shutdown");
        return;
      }
      await this.fail(job, errorCode(error));
      logger.warn({
        jobId: job.id,
        kind: job.kind,
        attempt: getAttemptCount(job),
        failureCode: errorCode(error),
      }, "Generation job failed");
    } finally {
      this.controllers.delete(controller);
    }
  }

  private async pollTask(job: ClaimedJob, initial: ApinetMediaResult, signal: AbortSignal): Promise<ApinetMediaResult> {
    let result = initial;
    for (let poll = 0; result.state === "pending" && poll < MAX_TASK_POLLS; poll += 1) {
      if (!result.providerTaskId) {
        throw new ApinetError("APInet returned a task without an id", 502, "AI_PROVIDER_INVALID_RESPONSE");
      }
      await pause(POLL_DELAY_MS, signal);
      try {
        result = job.kind === "music"
          ? await getSunoMusicTask(result.providerTaskId, signal)
          : await getApinetMediaTask({
            kind: job.kind as "image" | "video",
            providerTaskId: result.providerTaskId,
            signal,
          });
      } catch (error) {
        if (!(error instanceof ApinetError) || (error.status !== null && error.status < 500)) throw error;
        if (poll >= 2) throw error;
      }
    }
    if (result.state !== "completed") {
      throw new ApinetError("APInet media task timed out", 504, "AI_PROVIDER_UNAVAILABLE");
    }
    return result;
  }

  private async process(job: ClaimedJob, signal: AbortSignal) {
    if (job.kind !== "image" && job.kind !== "video" && job.kind !== "music") {
      throw new ApinetError("Unsupported generation kind", 400, "AI_PROVIDER_INVALID_RESPONSE");
    }
    const claimToken = job.claimToken;
    if (!claimToken) throw new Error("Claimed generation job is missing a claim token");
    const settings = job.settings;
    const modelId = settings.modelId;
    if (!modelId) throw new ApinetError("Generation job has no model", 400, "AI_PROVIDER_INVALID_RESPONSE");
    if (job.kind === "music" && modelId !== SUNO_MODEL_ID) {
      throw new ApinetError("Unsupported music model", 400, "AI_PROVIDER_INVALID_RESPONSE");
    }
    if (job.kind === "video") {
      const [localModel] = await db.select({ enabled: aiModels.enabled })
        .from(aiModels)
        .where(and(
          eq(aiModels.provider, "apinet"),
          eq(aiModels.providerModelId, modelId),
        ))
        .limit(1);
      if (localModel?.enabled === false) {
        throw new ApinetError(
          "APInet video model is disabled",
          404,
          "AI_PROVIDER_MODEL_UNAVAILABLE",
        );
      }
    }

    let referenceUrl: string | undefined;
    let referenceImage: { data: Uint8Array; contentType: "image/png" | "image/jpeg" | "image/webp" } | undefined;
    if (job.kind === "video" && (job.sourceAssetId || settings.frameImageAssetIds?.length
      || settings.referenceImageAssetIds?.length || settings.referenceVideoAssetIds?.length
      || settings.referenceAudioAssetIds?.length)) {
      throw new ApinetError("Video references are not supported on the verified APInet route", 400, "AI_PROVIDER_INVALID_RESPONSE");
    }
    if (job.kind === "image" && job.sourceAssetId) {
      if (modelId === NANO_BANANA_2_MODEL_ID) {
        throw new ApinetError("Nano Banana 2 source edits are not verified", 400, "AI_PROVIDER_INVALID_RESPONSE");
      }
      const [source] = await db.select().from(mediaAssets)
        .where(and(
          eq(mediaAssets.id, job.sourceAssetId),
          eq(mediaAssets.ownerId, job.ownerId),
          eq(mediaAssets.status, "ready"),
        ))
        .limit(1);
      if (!source) throw new ApinetError("Source media is not available", 400, "AI_PROVIDER_INVALID_RESPONSE");
      if (!["image/png", "image/jpeg", "image/webp"].includes(source.contentType)) {
        throw new ApinetError("Generation references must be images", 400, "AI_PROVIDER_INVALID_RESPONSE");
      }
      if (modelId === NANO_BANANA_PRO_4K_MODEL_ID) {
        referenceImage = {
          data: await readImageForEditing(source.objectPath),
          contentType: source.contentType as "image/png" | "image/jpeg" | "image/webp",
        };
      } else {
        referenceUrl = await createReadUrl(source.objectPath);
      }
    }

    const created = job.providerTaskId
      ? {
        state: "pending" as const,
        providerTaskId: job.providerTaskId,
        contentType: null,
        base64Data: null,
        downloadUrl: null,
      }
      : job.kind === "music"
        ? await createSunoMusic({
          prompt: job.prompt,
          genre: settings.genre ?? "cinematic-pop",
          instrumental: settings.instrumental ?? true,
          signal,
        })
        : await createApinetMediaGeneration({
            kind: job.kind,
            model: job.kind === "image" ? imageProviderModelId(modelId, settings.quality) : modelId,
            prompt: job.prompt,
            quality: job.kind === "image" && modelId === NANO_BANANA_2_MODEL_ID
              ? "standard"
              : settings.quality,
             size: settings.size,
             background: settings.background,
             outputFormat: settings.outputFormat,
             outputCompression: settings.outputCompression,
             moderation: settings.moderation,
            durationSeconds: job.kind === "video" ? settings.durationSeconds ?? 4 : undefined,
            resolution: job.kind === "video" ? "720p" : undefined,
            referenceUrl,
             referenceImage,
            idempotencyKey: job.id,
            signal,
          });
    if (created.providerTaskId) {
      await db.update(generationJobs)
        .set({ providerTaskId: created.providerTaskId, updatedAt: new Date() })
        .where(and(
          eq(generationJobs.id, job.id),
          eq(generationJobs.status, "running"),
          eq(generationJobs.claimToken, claimToken),
        ));
    }
    const completed = await this.pollTask(job, created, signal);
    const results: ApinetMediaResult[] = job.kind === "music" && completed.downloadUrls
      ? completed.downloadUrls.map((downloadUrl) => ({ ...completed, downloadUrl }))
      : [completed];
    const storedResults: { objectPath: string; sizeBytes: number; contentType: GeneratedContentType }[] = [];
    try {
      for (const result of results) {
        const media = await materializeProviderResult(
          result,
          job.kind,
          signal,
          job.kind === "music" ? "suno" : job.kind === "video" && modelId === DEFAULT_VIDEO_TEXT_MODEL_ID ? "apinet-seedance" : "apinet",
        );
        const stored = await storeGeneratedObject({
          ownerId: job.ownerId,
          contentType: media.contentType,
          data: media.data,
          maxBytes: job.kind === "image" ? MAX_IMAGE_BYTES : job.kind === "video" ? MAX_VIDEO_BYTES : MAX_AUDIO_BYTES,
        });
        storedResults.push({ ...stored, contentType: media.contentType });
      }
      await db.transaction(async (tx) => {
        const assets = await tx.insert(mediaAssets).values(storedResults.map((stored, index) => ({
          ownerId: job.ownerId,
          projectId: job.projectId,
          objectPath: stored.objectPath,
          contentType: stored.contentType,
          originalName: `meduha-${job.kind}-${job.id}${results.length > 1 ? `-${index + 1}` : ""}.${extensionFor(stored.contentType)}`,
          sizeBytes: String(stored.sizeBytes),
          kind: job.kind === "music" ? "audio" : job.kind,
          status: "ready",
        }))).returning({ id: mediaAssets.id });
        const [updated] = await tx.update(generationJobs)
          .set({
            status: "completed",
            resultAssetId: assets[0].id,
            secondResultAssetId: assets[1]?.id ?? null,
            failureCode: null,
            claimToken: null,
            claimedAt: null,
            updatedAt: new Date(),
          })
          .where(and(
            eq(generationJobs.id, job.id),
            eq(generationJobs.status, "running"),
            eq(generationJobs.claimToken, claimToken),
          ))
          .returning({ id: generationJobs.id });
        if (!updated) throw new Error("Generation claim was lost before completion");
      });
    } catch (error) {
      await Promise.allSettled(storedResults.map((stored) => deleteObject(stored.objectPath)));
      throw error;
    }
    logger.info({ jobId: job.id, kind: job.kind }, "Generation job completed");
  }

  private async fail(job: ClaimedJob, failureCode: string) {
    await finalizeGenerationFailure(job, failureCode);
  }

  private async releaseForRecovery(job: ClaimedJob) {
    if (!job.claimToken) return;
    await db.update(generationJobs)
      .set({ status: "queued", claimToken: null, claimedAt: null, updatedAt: new Date() })
      .where(and(
        eq(generationJobs.id, job.id),
        eq(generationJobs.status, "running"),
        eq(generationJobs.claimToken, job.claimToken),
      ));
  }
}

export async function finalizeGenerationFailure(job: ClaimedJob, failureCode: string) {
  const claimToken = job.claimToken;
  if (!claimToken) {
    logger.error({ jobId: job.id }, "Claimed generation job is missing a claim token during failure handling");
    return;
  }
  await db.transaction(async (tx) => {
    const [failed] = await tx.update(generationJobs)
      .set({
        status: "failed",
        failureCode: failureCode.slice(0, 80),
        claimToken: null,
        claimedAt: null,
        updatedAt: new Date(),
      })
      .where(and(
        eq(generationJobs.id, job.id),
        eq(generationJobs.status, "running"),
        eq(generationJobs.claimToken, claimToken),
      ))
      .returning({ id: generationJobs.id });
    if (!failed) return;
    const creditAmount = Number(job.creditsCost);
    if (!Number.isSafeInteger(creditAmount) || creditAmount < 1) {
      throw new Error("Generation job has an invalid credit cost");
    }
    await tx.update(users)
      .set({ creditsBalance: sql`${users.creditsBalance} + ${creditAmount}`, updatedAt: new Date() })
      .where(eq(users.id, job.ownerId));
    await tx.insert(creditLedger).values({
      userId: job.ownerId,
      amount: creditAmount,
      reason: "generation_refund",
      referenceId: job.id,
    }).onConflictDoNothing();
  });
}

export function createGenerationWorker() {
  return new GenerationWorker();
}
