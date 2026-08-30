import { randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { aiModels, creditLedger, db, generationJobs, mediaAssets, users } from "@workspace/db";
import {
  ApinetError,
  createApinetMediaGeneration,
  getApinetMediaTask,
  type ApinetMediaResult,
} from "./apinet";
import { logger } from "./logger";
import { createReadUrl, deleteObject, storeGeneratedObject } from "./objectStorage";
import { createTogetherVideoGeneration, getTogetherVideoTask } from "./together";
import { isTogetherVideoModel } from "./videoModels";

type ClaimedJob = typeof generationJobs.$inferSelect;
type GeneratedContentType = "image/png" | "image/jpeg" | "image/webp" | "video/mp4" | "video/webm";
type MediaProvider = "apinet" | "together";

const POLL_DELAY_MS = 4_000;
const MAX_TASK_POLLS = 150;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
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

function contentTypeFor(value: string | null, kind: "image" | "video"): GeneratedContentType {
  const normalized = value?.split(";")[0]?.trim().toLowerCase();
  if (
    normalized === "image/png"
    || normalized === "image/jpeg"
    || normalized === "image/webp"
    || normalized === "video/mp4"
    || normalized === "video/webm"
  ) {
    if (kind === "image" && normalized.startsWith("image/")) return normalized;
    if (kind === "video" && normalized.startsWith("video/")) return normalized;
  }
  if (!normalized || normalized === "application/octet-stream") {
    return kind === "image" ? "image/png" : "video/mp4";
  }
  throw new ApinetError("APInet returned an unsupported media type", 502, "AI_PROVIDER_INVALID_RESPONSE");
}

function extensionFor(contentType: GeneratedContentType): string {
  if (contentType === "image/jpeg") return "jpg";
  if (contentType === "image/webp" || contentType === "video/webm") return "webm";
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
  kind: "image" | "video",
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
  const maxBytes = kind === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  const declaredSize = Number(response.headers.get("content-length") ?? 0);
  if (Number.isFinite(declaredSize) && declaredSize > maxBytes) {
    throw new ApinetError("Generated media exceeds the permitted size", 502, "AI_PROVIDER_INVALID_RESPONSE");
  }
  const data = await readResponseWithLimit(response, maxBytes);
  return { data, contentType: contentTypeFor(response.headers.get("content-type"), kind) };
}

export async function materializeProviderResult(
  result: ApinetMediaResult,
  kind: "image" | "video",
  signal: AbortSignal,
  provider: MediaProvider = "apinet",
) {
  if (result.base64Data) {
    const data = new Uint8Array(Buffer.from(result.base64Data, "base64"));
    const maxBytes = kind === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
    if (data.byteLength < 1 || data.byteLength > maxBytes) {
      throw new ApinetError("Generated media exceeds the permitted size", 502, "AI_PROVIDER_INVALID_RESPONSE");
    }
    return { data, contentType: contentTypeFor(result.contentType, kind) };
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
      RETURNING job.*
    `);
    return (result.rows[0] as ClaimedJob | undefined) ?? null;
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
        result = job.kind === "video" && isTogetherVideoModel(job.settings.modelId ?? "")
          ? await getTogetherVideoTask({
              providerTaskId: result.providerTaskId,
              signal,
            })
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
    if (job.kind !== "image" && job.kind !== "video") {
      throw new ApinetError("Unsupported generation kind", 400, "AI_PROVIDER_INVALID_RESPONSE");
    }
    const claimToken = job.claimToken;
    if (!claimToken) throw new Error("Claimed generation job is missing a claim token");
    const settings = job.settings;
    const modelId = settings.modelId;
    if (!modelId) throw new ApinetError("Generation job has no model", 400, "AI_PROVIDER_INVALID_RESPONSE");
    if (job.kind === "video" && isTogetherVideoModel(modelId)) {
      const [localModel] = await db.select({ enabled: aiModels.enabled })
        .from(aiModels)
        .where(and(
          eq(aiModels.provider, "together"),
          eq(aiModels.providerModelId, modelId),
        ))
        .limit(1);
      if (localModel?.enabled === false) {
        throw new ApinetError(
          "Together AI video model is disabled",
          404,
          "AI_PROVIDER_MODEL_UNAVAILABLE",
        );
      }
    }

    let referenceUrl: string | undefined;
    let togetherMedia: import("./together").TogetherVideoMedia | undefined;
    if (job.kind === "video" && isTogetherVideoModel(modelId)) {
      const frameIds = [
        ...(job.sourceAssetId ? [job.sourceAssetId] : []),
        ...(settings.frameImageAssetIds ?? []),
      ];
      const imageIds = settings.referenceImageAssetIds ?? [];
      const videoIds = settings.referenceVideoAssetIds ?? [];
      const audioIds = settings.referenceAudioAssetIds ?? [];
      const ids = [...frameIds, ...imageIds, ...videoIds, ...audioIds];
      const sources = ids.length
        ? await db.select().from(mediaAssets).where(and(
            inArray(mediaAssets.id, ids),
            eq(mediaAssets.ownerId, job.ownerId),
            eq(mediaAssets.status, "ready"),
          ))
        : [];
      const byId = new Map(sources.map((source) => [source.id, source]));
      if (byId.size !== ids.length) {
        throw new ApinetError("Source media is not available", 400, "AI_PROVIDER_INVALID_RESPONSE");
      }
      const readUrls = new Map<string, string>();
      for (const id of ids) readUrls.set(id, await createReadUrl(byId.get(id)!.objectPath));
      togetherMedia = {
        ...(frameIds.length ? {
          frameImages: frameIds.map((id, index) => ({
            inputImage: readUrls.get(id)!,
            frame: index === 0 ? "first" as const : "last" as const,
          })),
        } : {}),
        ...(imageIds.length ? { referenceImages: imageIds.map((id) => readUrls.get(id)!) } : {}),
        ...(videoIds.length ? { referenceVideos: videoIds.map((id) => readUrls.get(id)!) } : {}),
        ...(audioIds.length ? { referenceAudios: audioIds.map((id) => readUrls.get(id)!) } : {}),
      };
    } else if (job.sourceAssetId) {
      const [source] = await db.select().from(mediaAssets)
        .where(and(
          eq(mediaAssets.id, job.sourceAssetId),
          eq(mediaAssets.ownerId, job.ownerId),
          eq(mediaAssets.status, "ready"),
        ))
        .limit(1);
      if (!source) throw new ApinetError("Source media is not available", 400, "AI_PROVIDER_INVALID_RESPONSE");
      if (!source.contentType.startsWith("image/")) {
        throw new ApinetError("Generation references must be images", 400, "AI_PROVIDER_INVALID_RESPONSE");
      }
      referenceUrl = await createReadUrl(source.objectPath);
    }

    const created = job.providerTaskId
      ? {
        state: "pending" as const,
        providerTaskId: job.providerTaskId,
        contentType: null,
        base64Data: null,
        downloadUrl: null,
      }
      : job.kind === "video" && isTogetherVideoModel(modelId)
        ? await createTogetherVideoGeneration({
            model: modelId,
            prompt: job.prompt,
            durationSeconds: settings.durationSeconds ?? 5,
            resolution: settings.resolution ?? "720p",
            media: togetherMedia,
            idempotencyKey: job.id,
            signal,
          })
        : await createApinetMediaGeneration({
            kind: job.kind,
            model: modelId,
            prompt: job.prompt,
            quality: settings.quality,
             size: settings.size,
             background: settings.background,
             outputFormat: settings.outputFormat,
             outputCompression: settings.outputCompression,
             moderation: settings.moderation,
            durationSeconds: job.kind === "video"
              ? settings.durationSeconds === 10 ? 10 : 5
              : undefined,
            referenceUrl,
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
    const media = await materializeProviderResult(
      completed,
      job.kind,
      signal,
      job.kind === "video" && isTogetherVideoModel(modelId) ? "together" : "apinet",
    );
    const stored = await storeGeneratedObject({
      ownerId: job.ownerId,
      contentType: media.contentType,
      data: media.data,
      maxBytes: job.kind === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES,
    });
    try {
      await db.transaction(async (tx) => {
        const [asset] = await tx.insert(mediaAssets).values({
          ownerId: job.ownerId,
          projectId: job.projectId,
          objectPath: stored.objectPath,
          contentType: media.contentType,
          originalName: `meduha-${job.kind}-${job.id}.${extensionFor(media.contentType)}`,
          sizeBytes: String(stored.sizeBytes),
          kind: job.kind,
          status: "ready",
        }).returning({ id: mediaAssets.id });
        const [updated] = await tx.update(generationJobs)
          .set({
            status: "completed",
            resultAssetId: asset.id,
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
      await deleteObject(stored.objectPath);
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