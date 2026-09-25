import { randomUUID } from "crypto";
import { Storage } from "@google-cloud/storage";
import sharp from "sharp";

const POSTER_MAX_WIDTH = 1080;
const POSTER_MAX_HEIGHT = 1350;
const POSTER_WEBP_QUALITY = 80;
const POSTER_MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const POSTER_OPTIMIZATION_CONCURRENCY = 2;
const POSTER_OPTIMIZATION_MAX_QUEUE = 4;
const POSTER_OPTIMIZATION_WAIT_MS = 3_000;
export const ABANDONED_UPLOAD_GRACE_MS = 24 * 60 * 60 * 1000;

sharp.concurrency(1);

export class PosterOptimizationCapacityError extends Error {
  constructor() {
    super("Poster optimization capacity is temporarily exhausted");
    this.name = "PosterOptimizationCapacityError";
  }
}

type PosterOptimizationWaiter = {
  grant: () => void;
  reject: (error: PosterOptimizationCapacityError) => void;
  timer: NodeJS.Timeout;
};

let activePosterOptimizations = 0;
const posterOptimizationWaiters: PosterOptimizationWaiter[] = [];

function releasePosterOptimizationSlot(): void {
  const waiter = posterOptimizationWaiters.shift();
  if (waiter) {
    clearTimeout(waiter.timer);
    waiter.grant();
    return;
  }
  activePosterOptimizations -= 1;
}

async function acquirePosterOptimizationSlot(): Promise<() => void> {
  if (activePosterOptimizations < POSTER_OPTIMIZATION_CONCURRENCY) {
    activePosterOptimizations += 1;
    return releasePosterOptimizationSlot;
  }
  if (posterOptimizationWaiters.length >= POSTER_OPTIMIZATION_MAX_QUEUE) {
    throw new PosterOptimizationCapacityError();
  }

  return new Promise<() => void>((resolve, reject) => {
    const waiter: PosterOptimizationWaiter = {
      grant: () => resolve(releasePosterOptimizationSlot),
      reject,
      timer: setTimeout(() => {
        const index = posterOptimizationWaiters.indexOf(waiter);
        if (index >= 0) posterOptimizationWaiters.splice(index, 1);
        reject(new PosterOptimizationCapacityError());
      }, POSTER_OPTIMIZATION_WAIT_MS),
    };
    posterOptimizationWaiters.push(waiter);
  });
}

export async function withPosterOptimizationCapacity<T>(operation: () => Promise<T>): Promise<T> {
  const release = await acquirePosterOptimizationSlot();
  try {
    return await operation();
  } finally {
    release();
  }
}

const sidecarEndpoint = "http://127.0.0.1:1106";
const defaultObjectStorageClient = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${sidecarEndpoint}/token`,
    type: "external_account",
    credential_source: {
      url: `${sidecarEndpoint}/credential`,
      format: { type: "json", subject_token_field_name: "access_token" },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});
let objectStorageClient = defaultObjectStorageClient;

export function setObjectStorageClientForTests(client: Storage | null): void {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("Object Storage client overrides are only available in tests");
  }
  objectStorageClient = client ?? defaultObjectStorageClient;
}

function privateDir(): string {
  const value = process.env.PRIVATE_OBJECT_DIR;
  if (!value?.trim()) throw new Error("PRIVATE_OBJECT_DIR is not configured");
  return value.trim().replace(/\/+$/, "");
}

export function shouldStartUploadCleanup(
  environment: Partial<Pick<NodeJS.ProcessEnv, "NODE_ENV" | "PRIVATE_OBJECT_DIR">> = process.env,
): boolean {
  if (environment.PRIVATE_OBJECT_DIR?.trim()) return true;
  if (environment.NODE_ENV === "production") {
    throw new Error(
      "PRIVATE_OBJECT_DIR is required in production because abandoned upload cleanup cannot run without Object Storage",
    );
  }
  return false;
}

async function signObject(
  objectName: string,
  method: "GET" | "PUT" | "HEAD",
  ttlSec: number,
): Promise<string> {
  const [bucketName, ...parts] = privateDir().replace(/^\//, "").split("/");
  const response = await fetch(`${sidecarEndpoint}/object-storage/signed-object-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bucket_name: bucketName,
      object_name: `${parts.join("/")}/${objectName}`.replace(/^\//, ""),
      method,
      expires_at: new Date(Date.now() + ttlSec * 1000).toISOString(),
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Object Storage signing failed: ${response.status}`);
  const body = (await response.json()) as { signed_url: string };
  return body.signed_url;
}

export async function createUploadUrl(userId: string, contentType: string) {
  const objectKey = `media/${userId}/uploads/${randomUUID()}`;
  return {
    objectPath: `/objects/${objectKey}`,
    uploadUrl: await signObject(objectKey, "PUT", 15 * 60),
    contentType,
  };
}

export function isOwnedUploadPath(objectPath: string, ownerId: string): boolean {
  const prefix = `/objects/media/${ownerId}/uploads/`;
  if (!objectPath.startsWith(prefix)) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    objectPath.slice(prefix.length),
  );
}

export async function createReadUrl(objectPath: string) {
  if (!objectPath.startsWith("/objects/")) throw new Error("Invalid object path");
  return signObject(objectPath.slice("/objects/".length), "GET", 10 * 60);
}

export async function readImageForEditing(objectPath: string, maxBytes = 20 * 1024 * 1024): Promise<Uint8Array> {
  const file = getPrivateFile(objectPath);
  const [metadata] = await file.getMetadata();
  if (Number(metadata.size) < 1 || Number(metadata.size) > maxBytes) {
    throw new Error("Source image exceeds the permitted size");
  }
  const [data] = await file.download();
  if (data.length < 1 || data.length > maxBytes) throw new Error("Source image exceeds the permitted size");
  return data;
}
function getPrivateFile(objectPath: string) {
  if (!objectPath.startsWith("/objects/")) throw new Error("Invalid object path");
  const [bucketName, ...prefix] = privateDir().replace(/^\//, "").split("/");
  const objectName = `${prefix.join("/")}/${objectPath.slice("/objects/".length)}`.replace(/^\//, "");
  return objectStorageClient.bucket(bucketName).file(objectName);
}

export async function deleteObject(objectPath: string) {
  await getPrivateFile(objectPath).delete({ ignoreNotFound: true });
}

export type AbandonedUploadCleanupResult = {
  scanned: number;
  deleted: number;
  protected: number;
  active: number;
};

export async function cleanupAbandonedUploads(input: {
  protectedObjectPaths: ReadonlySet<string>;
  now?: Date;
  graceMs?: number;
}): Promise<AbandonedUploadCleanupResult> {
  const now = input.now ?? new Date();
  const graceMs = input.graceMs ?? ABANDONED_UPLOAD_GRACE_MS;
  if (!Number.isFinite(graceMs) || graceMs < 0) {
    throw new Error("Upload cleanup grace period must be a non-negative number");
  }

  const [bucketName, ...rootParts] = privateDir().replace(/^\//, "").split("/");
  const rootPrefix = rootParts.length > 0 ? `${rootParts.join("/")}/` : "";
  const [files] = await objectStorageClient.bucket(bucketName).getFiles({
    prefix: `${rootPrefix}media/`,
  });
  const result: AbandonedUploadCleanupResult = {
    scanned: 0,
    deleted: 0,
    protected: 0,
    active: 0,
  };

  for (const file of files) {
    const relativeName = file.name.startsWith(rootPrefix)
      ? file.name.slice(rootPrefix.length)
      : file.name;
    if (!/^media\/admin-template-[^/]+\/uploads\/[^/]+$/.test(relativeName)) continue;

    result.scanned += 1;
    const objectPath = `/objects/${relativeName}`;
    if (input.protectedObjectPaths.has(objectPath)) {
      result.protected += 1;
      continue;
    }

    const [metadata] = await file.getMetadata();
    const createdAt = Date.parse(String(metadata.timeCreated ?? ""));
    if (!Number.isFinite(createdAt) || now.getTime() - createdAt <= graceMs) {
      result.active += 1;
      continue;
    }

    await file.delete({ ignoreNotFound: true });
    result.deleted += 1;
  }

  return result;
}

export async function storeGeneratedObject(input: {
  ownerId: string;
  contentType: "image/png" | "image/jpeg" | "image/webp" | "video/mp4" | "video/webm" | "audio/mpeg";
  data: Uint8Array;
  maxBytes: number;
}) {
  if (input.data.byteLength < 1 || input.data.byteLength > input.maxBytes) {
    throw new Error("Generated media exceeds the permitted size");
  }
  const objectPath = `/objects/media/${input.ownerId}/generated/${randomUUID()}`;
  const file = getPrivateFile(objectPath);
  await file.save(input.data, {
    resumable: false,
    metadata: { contentType: input.contentType },
  });
  return { objectPath, sizeBytes: input.data.byteLength };
}

// Keep cutouts in the same private namespace as other generated media.
export async function storeBackgroundRemovedPng(ownerId: string, data: Uint8Array) {
  return storeGeneratedObject({
    ownerId,
    contentType: "image/png",
    data,
    maxBytes: 25 * 1024 * 1024,
  });
}

export async function verifyUploadedObject(
  objectPath: string,
  expected: { contentType: string; maxBytes: number },
) {
  const file = getPrivateFile(objectPath);
  const [exists] = await file.exists();
  if (!exists) return { valid: false as const, reason: "missing" };

  const [metadata] = await file.getMetadata();
  const size = Number(metadata.size ?? 0);
  const contentType = metadata.contentType ?? "";
  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > expected.maxBytes ||
    contentType !== expected.contentType
  ) {
    await file.delete({ ignoreNotFound: true });
    return { valid: false as const, reason: "metadata_mismatch" };
  }
  return { valid: true as const, size, contentType };
}

export async function optimizeUploadedPoster(input: {
  objectPath: string;
  originalName: string;
  ownerId: string;
}) {
  return withPosterOptimizationCapacity(async () => {
    const sourceFile = getPrivateFile(input.objectPath);
    const [source] = await sourceFile.download();
    const optimized = await sharp(source, {
      failOn: "error",
      limitInputPixels: 40_000_000,
    })
      .rotate()
      .resize({
        width: POSTER_MAX_WIDTH,
        height: POSTER_MAX_HEIGHT,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({
        quality: POSTER_WEBP_QUALITY,
        effort: 4,
        smartSubsample: true,
      })
      .toBuffer({ resolveWithObject: true });

    if (
      optimized.info.width < 1 ||
      optimized.info.height < 1 ||
      optimized.data.byteLength < 1 ||
      optimized.data.byteLength > POSTER_MAX_OUTPUT_BYTES
    ) {
      throw new Error("Optimized poster is invalid or exceeds the permitted size");
    }

    const objectPath = `/objects/media/${input.ownerId}/posters/${randomUUID()}.webp`;
    const optimizedFile = getPrivateFile(objectPath);
    await optimizedFile.save(optimized.data, {
      resumable: false,
      metadata: {
        contentType: "image/webp",
        cacheControl: "public, max-age=31536000, immutable",
      },
    });

    return {
      objectPath,
      originalName: input.originalName.replace(/\.[^.]+$/, "") + ".webp",
      contentType: "image/webp" as const,
      sizeBytes: String(optimized.data.byteLength),
      width: optimized.info.width,
      height: optimized.info.height,
    };
  });
}
