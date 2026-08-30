import { ApinetError, type ApinetMediaResult } from "./apinet";

export const DEFAULT_TOGETHER_BASE_URL = "https://api.together.ai";
export const TOGETHER_SEEDANCE_MODEL_ID = "ByteDance/Seedance-2.5";

export type TogetherVideoMedia = {
  frameImages?: Array<{ inputImage: string; frame: "first" | "last" }>;
  referenceImages?: string[];
  referenceVideos?: string[];
  referenceAudios?: string[];
};

type TogetherVideoRequest = {
  model: string;
  prompt: string;
  durationSeconds: number;
  resolution: "480p" | "720p";
  media?: TogetherVideoMedia;
  idempotencyKey?: string;
  signal?: AbortSignal;
};

function recordOf(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function stringAt(record: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function parseErrorCode(payload: unknown): string | undefined {
  const root = recordOf(payload);
  const error = recordOf(root.error);
  return stringAt(error, "code", "type") ?? undefined;
}

export function getTogetherConfig() {
  const baseUrl = (process.env.TOGETHER_BASE_URL ?? DEFAULT_TOGETHER_BASE_URL).replace(/\/+$/, "");
  const apiKey = process.env.TOGETHER_API_KEY;
  return {
    baseUrl,
    apiKey,
    configured: Boolean(apiKey),
    videoEnabled: Boolean(apiKey) && process.env.TOGETHER_VIDEO_GENERATION_ENABLED !== "false",
  };
}

async function togetherFetch(path: string, init?: RequestInit): Promise<Response> {
  const config = getTogetherConfig();
  if (!config.apiKey) {
    throw new ApinetError("Together AI API key is not configured", null, "AI_PROVIDER_NOT_CONFIGURED");
  }

  try {
    return await fetch(`${config.baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
      signal: init?.signal ?? AbortSignal.timeout(30_000),
    });
  } catch (error) {
    if (error instanceof ApinetError) throw error;
    throw new ApinetError("Together AI is temporarily unavailable", null, "AI_PROVIDER_UNAVAILABLE");
  }
}

async function parseProviderError(response: Response): Promise<ApinetError> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }
  return new ApinetError(
    "Together AI request failed",
    response.status,
    parseErrorCode(payload),
  );
}

export function parseTogetherVideoResult(payload: unknown, responseStatus: number): ApinetMediaResult {
  const root = recordOf(payload);
  const outputs = recordOf(root.outputs);
  const output = recordOf(root.output);
  const providerTaskId = stringAt(root, "id", "request_id");
  const downloadUrl = stringAt(outputs, "video_url", "url")
    ?? stringAt(output, "video_url", "url")
    ?? stringAt(root, "video_url");
  const status = stringAt(root, "status")?.toLowerCase() ?? "";

  if (downloadUrl) {
    return {
      state: "completed",
      providerTaskId,
      contentType: "video/mp4",
      base64Data: null,
      downloadUrl,
    };
  }
  if (["failed", "failure", "cancelled", "canceled", "error"].includes(status)) {
    throw new ApinetError("Together AI video task failed", responseStatus, "AI_PROVIDER_MEDIA_FAILED");
  }
  if (["completed", "complete", "succeeded", "success", "done"].includes(status)) {
    throw new ApinetError(
      "Together AI completed a video task without an output",
      responseStatus,
      "AI_PROVIDER_INVALID_RESPONSE",
    );
  }
  if (
    providerTaskId
    && (!status || ["queued", "pending", "processing", "running", "in_progress"].includes(status))
  ) {
    return {
      state: "pending",
      providerTaskId,
      contentType: null,
      base64Data: null,
      downloadUrl: null,
    };
  }
  throw new ApinetError(
    "Together AI returned an invalid video response",
    responseStatus,
    "AI_PROVIDER_INVALID_RESPONSE",
  );
}

async function parseVideoResponse(response: Response): Promise<ApinetMediaResult> {
  if (!response.ok) throw await parseProviderError(response);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApinetError(
      "Together AI returned an invalid video response",
      response.status,
      "AI_PROVIDER_INVALID_RESPONSE",
    );
  }
  return parseTogetherVideoResult(payload, response.status);
}

export async function createTogetherVideoGeneration(
  input: TogetherVideoRequest,
): Promise<ApinetMediaResult> {
  if (input.model !== TOGETHER_SEEDANCE_MODEL_ID) {
    throw new ApinetError("Together AI video model is not supported", 404, "AI_PROVIDER_MODEL_UNAVAILABLE");
  }
  if (!Number.isInteger(input.durationSeconds) || input.durationSeconds < 4 || input.durationSeconds > 30) {
    throw new ApinetError("Together AI video duration is invalid", 400, "AI_PROVIDER_INVALID_RESPONSE");
  }
  const frameImages = input.media?.frameImages ?? [];
  const referenceImages = input.media?.referenceImages ?? [];
  const referenceVideos = input.media?.referenceVideos ?? [];
  const referenceAudios = input.media?.referenceAudios ?? [];
  if (frameImages.length > 2 || referenceImages.length > 30 || referenceVideos.length > 10 || referenceAudios.length > 10) {
    throw new ApinetError("Together AI media limits were exceeded", 400, "AI_PROVIDER_INVALID_RESPONSE");
  }
  if (frameImages.length && (referenceImages.length || referenceVideos.length || referenceAudios.length)) {
    throw new ApinetError("Together AI frame images cannot be combined with references", 400, "AI_PROVIDER_INVALID_RESPONSE");
  }
  const media = {
    ...(frameImages.length ? {
      frame_images: frameImages.map((item) => ({
        input_image: item.inputImage,
        frame: item.frame,
      })),
    } : {}),
    ...(referenceImages.length ? { reference_images: referenceImages } : {}),
    ...(referenceVideos.length ? {
      reference_videos: referenceVideos.map((video) => ({ video })),
    } : {}),
    ...(referenceAudios.length ? { reference_audios: referenceAudios } : {}),
  };
  const response = await togetherFetch("/v2/videos", {
    method: "POST",
    body: JSON.stringify({
      model: input.model,
      prompt: input.prompt,
      resolution: input.resolution,
      seconds: String(input.durationSeconds),
      ...(Object.keys(media).length ? { media } : {}),
    }),
    headers: input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : undefined,
    signal: input.signal ?? AbortSignal.timeout(120_000),
  });
  return parseVideoResponse(response);
}

export async function getTogetherVideoTask(input: {
  providerTaskId: string;
  signal?: AbortSignal;
}): Promise<ApinetMediaResult> {
  const response = await togetherFetch(
    `/v2/videos/${encodeURIComponent(input.providerTaskId)}`,
    { method: "GET", signal: input.signal ?? AbortSignal.timeout(30_000) },
  );
  return parseVideoResponse(response);
}