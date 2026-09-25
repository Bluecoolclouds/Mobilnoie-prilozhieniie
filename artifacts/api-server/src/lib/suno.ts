import { ApinetError, getApinetConfig, type ApinetMediaResult } from "./apinet";

export const SUNO_MODEL_ID = "suno_music";

export function isSunoAvailable(): boolean {
  return process.env.MEDUHA_GENERATION_ENABLED !== "false"
    && process.env.MEDUHA_MUSIC_ENABLED !== "false"
    && getApinetConfig().configured;
}

async function sunoRequest(path: string, init: RequestInit = {}): Promise<unknown> {
  const config = getApinetConfig();
  if (!config.apiKey) {
    throw new ApinetError("APInet is not configured", null, "AI_PROVIDER_NOT_CONFIGURED");
  }
  // APInet exposes NewAPI's Suno routes at the root, not under /v1.
  const base = new URL(config.baseUrl);
  const url = new URL(path, base.origin);
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
      signal: init.signal ?? AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ApinetError("Suno is temporarily unavailable", null, "AI_PROVIDER_UNAVAILABLE");
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || !payload || typeof payload !== "object" || !("code" in payload) || payload.code !== "success") {
    throw new ApinetError("Suno request failed", response.status, "AI_PROVIDER_UNAVAILABLE");
  }
  return payload;
}

function resultData(payload: unknown): unknown {
  return payload && typeof payload === "object" && "data" in payload ? payload.data : undefined;
}

export async function createSunoMusic(input: {
  prompt: string;
  genre: string;
  instrumental: boolean;
  signal?: AbortSignal;
}): Promise<ApinetMediaResult> {
  const payload = await sunoRequest("/suno/submit/music", {
    method: "POST",
    body: JSON.stringify({
      gpt_description_prompt: `${input.genre.replaceAll("-", " ")}: ${input.prompt}`,
      make_instrumental: input.instrumental,
    }),
    signal: input.signal ?? AbortSignal.timeout(40_000),
  });
  const taskId = resultData(payload);
  if (typeof taskId !== "string" || !/^[A-Za-z0-9_-]{8,160}$/.test(taskId)) {
    throw new ApinetError("Suno returned an invalid task id", 502, "AI_PROVIDER_INVALID_RESPONSE");
  }
  return { state: "pending", providerTaskId: taskId, contentType: null, base64Data: null, downloadUrl: null };
}

export async function getSunoMusicTask(taskId: string, signal?: AbortSignal): Promise<ApinetMediaResult> {
  if (!/^[A-Za-z0-9_-]{8,160}$/.test(taskId)) {
    throw new ApinetError("Invalid Suno task id", 400, "AI_PROVIDER_INVALID_RESPONSE");
  }
  const payload = await sunoRequest(`/suno/fetch/${taskId}`, { signal });
  const task = resultData(payload);
  if (!task || typeof task !== "object" || !("status" in task) || typeof task.status !== "string") {
    throw new ApinetError("Suno returned an invalid task", 502, "AI_PROVIDER_INVALID_RESPONSE");
  }
  const status = task.status.toUpperCase();
  if (["FAIL", "FAILED", "ERROR", "CANCELLED"].includes(status)) {
    throw new ApinetError("Suno music generation failed", 502, "AI_PROVIDER_MEDIA_FAILED");
  }
  if (status !== "SUCCESS") {
    if (!["NOT_START", "PENDING", "IN_PROGRESS", "RUNNING", "QUEUED"].includes(status)) {
      throw new ApinetError("Suno returned an unknown task status", 502, "AI_PROVIDER_INVALID_RESPONSE");
    }
    return { state: "pending", providerTaskId: taskId, contentType: null, base64Data: null, downloadUrl: null };
  }
  const clips = "data" in task ? task.data : null;
  if (!Array.isArray(clips)) {
    throw new ApinetError("Suno returned no completed audio", 502, "AI_PROVIDER_INVALID_RESPONSE");
  }
  // Suno may report SUCCESS before both variants finish streaming. A truly
  // single-clip response is terminal, but an unfinished second clip is not.
  if (clips.some((clip: unknown) => clip && typeof clip === "object"
    && "status" in clip && clip.status !== "complete")) {
    return { state: "pending", providerTaskId: taskId, contentType: null, base64Data: null, downloadUrl: null };
  }
  const urls = clips.filter((value: unknown) => value && typeof value === "object"
    && "audio_url" in value && typeof value.audio_url === "string"
    && (!("status" in value) || value.status === "complete"))
    .map((clip) => clip.audio_url as string);
  const distinctUrls = [...new Set(urls)];
  if (distinctUrls.length < 1 || distinctUrls.length > 2) {
    throw new ApinetError("Suno returned no completed audio", 502, "AI_PROVIDER_INVALID_RESPONSE");
  }
  return {
    state: "completed",
    providerTaskId: taskId,
    contentType: "audio/mpeg",
    base64Data: null,
    downloadUrl: distinctUrls[0],
    downloadUrls: distinctUrls,
  };
}