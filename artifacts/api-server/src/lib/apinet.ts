import { and, eq } from "drizzle-orm";
import { aiModels, db } from "@workspace/db";
import { NANO_BANANA_2_MODEL_ID, NANO_BANANA_PRO_4K_MODEL_ID } from "./imageModels";

export const DEFAULT_APINET_BASE_URL = "https://apinet.cloud/v1";

export type ApinetModel = {
  id: string;
  ownedBy: string | null;
  description: string | null;
  capabilities: string[];
};

export type ApinetUsage = {
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  providerCostUsd: number | null;
};

export type ApinetChatResult = {
  content: string;
  providerRequestId: string | null;
  usage: ApinetUsage;
};

export type ApinetMediaRequest = {
  kind: "image" | "video";
  model: string;
  prompt: string;
  quality?: "standard" | "hd" | "low" | "medium" | "high" | "auto";
  size?: string;
  background?: "transparent" | "opaque" | "auto";
  outputFormat?: "png" | "jpeg" | "webp";
  outputCompression?: number;
  moderation?: "low" | "auto";
  durationSeconds?: number;
  resolution?: "480p" | "720p";
  referenceUrl?: string;
  referenceImage?: { data: Uint8Array; contentType: "image/png" | "image/jpeg" | "image/webp" };
  idempotencyKey?: string;
  signal?: AbortSignal;
};

export type ApinetMediaResult = {
  state: "completed" | "pending";
  providerTaskId: string | null;
  contentType: string | null;
  base64Data: string | null;
  downloadUrl: string | null;
  downloadUrls?: string[];
};

export type ApinetModelScenario = "chat" | "image";

export class ApinetError extends Error {
  constructor(
    message: string,
    public readonly status: number | null,
    public readonly providerCode?: string,
  ) {
    super(message);
    this.name = "ApinetError";
  }
}

function normalizeModelId(value: string | undefined): string | null {
  const normalized = value?.trim();
  return normalized || null;
}

export function getApinetConfig() {
  const baseUrl = (
    process.env.APINET_BASE_URL
    ?? process.env.AI_INTEGRATIONS_OPENAI_BASE_URL
    ?? DEFAULT_APINET_BASE_URL
  ).replace(/\/+$/, "");
  const apiKey = process.env.APINET_API_KEY ?? process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  const chatModel = normalizeModelId(process.env.APINET_CHAT_MODEL)
    ?? normalizeModelId(process.env.APINET_MODEL)
    ?? normalizeModelId(process.env.AI_MODEL)
    ?? "gpt-5.4";
  const imageModel = normalizeModelId(process.env.APINET_IMAGE_MODEL) ?? "gpt-image-2";
  const fallbackModel = normalizeModelId(process.env.APINET_FALLBACK_MODEL) ?? "claude-sonnet-5";

  return {
    baseUrl,
    apiKey,
    defaultModel: chatModel,
    chatModel,
    imageModel,
    fallbackModel,
    configured: Boolean(apiKey),
  };
}

function parseNumeric(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseErrorCode(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const error = "error" in payload ? payload.error : undefined;
  if (!error || typeof error !== "object") return undefined;
  const code = "code" in error ? error.code : undefined;
  return typeof code === "string" ? code : undefined;
}

async function providerFetch(path: string, init?: RequestInit): Promise<Response> {
  const config = getApinetConfig();
  if (!config.apiKey) {
    throw new ApinetError("APInet API key is not configured", null, "AI_PROVIDER_NOT_CONFIGURED");
  }

  try {
    return await fetch(`${config.baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        ...(!(init?.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers ?? {}),
      },
      signal: init?.signal ?? AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ApinetError("APInet is temporarily unavailable", null, "AI_PROVIDER_UNAVAILABLE");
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
    "APInet request failed",
    response.status,
    parseErrorCode(payload),
  );
}

export async function listApinetModels(): Promise<ApinetModel[]> {
  const response = await providerFetch("/models", { method: "GET" });
  if (!response.ok) throw await parseProviderError(response);

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApinetError("APInet returned an invalid models response", response.status, "AI_PROVIDER_INVALID_RESPONSE");
  }

  const rawModels = payload && typeof payload === "object" && "data" in payload
    ? payload.data
    : [];
  if (!Array.isArray(rawModels)) {
    throw new ApinetError("APInet returned an invalid models response", response.status, "AI_PROVIDER_INVALID_RESPONSE");
  }

  return rawModels.flatMap((model): ApinetModel[] => {
    if (!model || typeof model !== "object" || !("id" in model) || typeof model.id !== "string") return [];
    const ownedBy = "owned_by" in model && typeof model.owned_by === "string" ? model.owned_by : null;
    const description = "description" in model && typeof model.description === "string" ? model.description : null;
    const capabilities = "capabilities" in model && Array.isArray(model.capabilities)
      ? model.capabilities.filter((value: unknown): value is string => typeof value === "string")
      : [];
    return [{ id: model.id, ownedBy, description, capabilities }];
  });
}

export async function getActiveApinetModel(
  scenario: ApinetModelScenario = "chat",
): Promise<{ modelId: string; localModel: typeof aiModels.$inferSelect | null }> {
  const config = getApinetConfig();
  const configuredModelId = scenario === "image" ? config.imageModel : config.chatModel;
  const [configuredModel] = configuredModelId
    ? await db
      .select()
      .from(aiModels)
      .where(and(
        eq(aiModels.provider, "apinet"),
        eq(aiModels.enabled, true),
        eq(aiModels.providerModelId, configuredModelId),
      ))
      .limit(1)
    : [];
  const [defaultModel] = await db
    .select()
    .from(aiModels)
    .where(and(eq(aiModels.provider, "apinet"), eq(aiModels.enabled, true), eq(aiModels.isDefault, true)))
    .limit(1);

  return {
    modelId: configuredModel?.providerModelId ?? configuredModelId ?? defaultModel?.providerModelId ?? config.defaultModel,
    localModel: configuredModel ?? (scenario === "chat" ? defaultModel ?? null : null),
  };
}

export async function getLocalApinetModel(modelId: string): Promise<typeof aiModels.$inferSelect | null> {
  const [model] = await db
    .select()
    .from(aiModels)
    .where(and(eq(aiModels.provider, "apinet"), eq(aiModels.providerModelId, modelId)))
    .limit(1);
  return model ?? null;
}

export function isApinetChatFallbackEligible(error: ApinetError): boolean {
  if (error.providerCode === "AI_PROVIDER_UNAVAILABLE" || error.providerCode === "AI_PROVIDER_MODEL_UNAVAILABLE") {
    return true;
  }
  if (
    error.providerCode === "AI_PROVIDER_INVALID_RESPONSE"
    || error.providerCode === "AI_PROVIDER_NOT_CONFIGURED"
  ) {
    return false;
  }
  return error.status === null || error.status === 404 || error.status >= 500;
}

export async function createApinetChatCompletion(input: {
  model: string;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
}): Promise<ApinetChatResult> {
  const response = await providerFetch("/chat/completions", {
    method: "POST",
    body: JSON.stringify({
      model: input.model,
      max_completion_tokens: 512,
      messages: input.messages,
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw await parseProviderError(response);

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApinetError("APInet returned an invalid chat response", response.status, "AI_PROVIDER_INVALID_RESPONSE");
  }

  const record = payload && typeof payload === "object" ? payload : {};
  const choices = "choices" in record && Array.isArray(record.choices) ? record.choices : [];
  const firstChoice = choices[0];
  const content = firstChoice && typeof firstChoice === "object"
    && "message" in firstChoice && firstChoice.message && typeof firstChoice.message === "object"
    && "content" in firstChoice.message && typeof firstChoice.message.content === "string"
    ? firstChoice.message.content
    : null;
  if (!content) {
    throw new ApinetError("APInet returned an empty chat response", response.status, "AI_PROVIDER_INVALID_RESPONSE");
  }

  const usage = record && "usage" in record && record.usage && typeof record.usage === "object"
    ? record.usage
    : {};
  const providerCost = usage && "cost" in usage ? parseNumeric(usage.cost) : null;
  const providerRequestId = "id" in record && typeof record.id === "string" ? record.id : null;

  return {
    content,
    providerRequestId,
    usage: {
      promptTokens: "prompt_tokens" in usage ? parseNumeric(usage.prompt_tokens) : null,
      completionTokens: "completion_tokens" in usage ? parseNumeric(usage.completion_tokens) : null,
      totalTokens: "total_tokens" in usage ? parseNumeric(usage.total_tokens) : null,
      providerCostUsd: providerCost,
    },
  };
}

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

export function parseApinetMediaResult(payload: unknown, responseStatus: number): ApinetMediaResult {
  const root = recordOf(payload);
  const data = Array.isArray(root.data) ? root.data[0] : root.data;
  const primary = recordOf(data);
  const nested = recordOf(primary.data);
  const candidates = [
    primary,
    nested,
    recordOf(nested.outputs),
    recordOf(nested.output),
    recordOf(primary.outputs),
    recordOf(primary.output),
    recordOf(primary.result),
    recordOf(root.output),
    recordOf(root.result),
    root,
  ];
  for (const candidate of candidates) {
    const base64Data = stringAt(candidate, "b64_json", "base64", "base64_data");
    const downloadUrl = stringAt(candidate, "url", "output_url", "video_url", "result_url", "file_url");
    if (base64Data || downloadUrl) {
      return {
        state: "completed",
        providerTaskId: stringAt(primary, "task_id", "id") ?? stringAt(root, "task_id", "id"),
        contentType: stringAt(candidate, "content_type", "mime_type", "mimeType")
          ?? stringAt(primary, "content_type", "mime_type", "mimeType")
          ?? stringAt(root, "content_type", "mime_type", "mimeType"),
        base64Data,
        downloadUrl,
      };
    }
  }

  const status = candidates
    .map((candidate) => stringAt(candidate, "status", "state"))
    .find((value): value is string => Boolean(value))
    ?.toLowerCase() ?? "";
  if (["failed", "failure", "cancelled", "canceled", "error"].includes(status)) {
    throw new ApinetError("APInet media task failed", responseStatus, "AI_PROVIDER_MEDIA_FAILED");
  }
  if (["completed", "complete", "succeeded", "success", "done"].includes(status)) {
    throw new ApinetError("APInet completed a media task without an output", responseStatus, "AI_PROVIDER_INVALID_RESPONSE");
  }
  const providerTaskId = stringAt(primary, "task_id", "id", "request_id")
    ?? stringAt(root, "id", "task_id", "request_id");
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
  throw new ApinetError("APInet returned an invalid media response", responseStatus, "AI_PROVIDER_INVALID_RESPONSE");
}

async function parseMediaResponse(response: Response): Promise<ApinetMediaResult> {
  if (!response.ok) throw await parseProviderError(response);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApinetError("APInet returned an invalid media response", response.status, "AI_PROVIDER_INVALID_RESPONSE");
  }
  return parseApinetMediaResult(payload, response.status);
}

export async function createApinetMediaGeneration(input: ApinetMediaRequest): Promise<ApinetMediaResult> {
  if (input.kind === "image" && input.referenceImage && (
    input.model === NANO_BANANA_PRO_4K_MODEL_ID
    || input.model === NANO_BANANA_2_MODEL_ID
    || input.model === "nano-banana-2-2k"
    || input.model === "nano-banana-2-4k"
  )) {
    const form = new FormData();
    form.set("model", input.model);
    form.set("prompt", input.prompt);
    form.set("response_format", "b64_json");
    const extension = input.referenceImage.contentType === "image/jpeg" ? "jpg" : input.referenceImage.contentType.split("/")[1];
    form.set("image", new Blob([new Uint8Array(input.referenceImage.data)], { type: input.referenceImage.contentType }), `source.${extension}`);
    const response = await providerFetch("/images/edits", {
      method: "POST",
      body: form,
      headers: input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : undefined,
      signal: input.signal ?? AbortSignal.timeout(120_000),
    });
    return parseMediaResponse(response);
  }
  const body = input.kind === "image"
    ? input.model === NANO_BANANA_PRO_4K_MODEL_ID ? {
        model: input.model,
        prompt: input.prompt,
        response_format: "b64_json",
      } : {
      model: input.model,
      prompt: input.prompt,
      quality: input.quality ?? "standard",
      response_format: "b64_json",
      ...(input.size ? { size: input.size } : {}),
      ...(input.background ? { background: input.background } : {}),
      ...(input.outputFormat ? { output_format: input.outputFormat } : {}),
      ...(input.outputCompression !== undefined ? { output_compression: input.outputCompression } : {}),
      ...(input.moderation ? { moderation: input.moderation } : {}),
      ...(input.referenceUrl ? { image_url: input.referenceUrl } : {}),
    }
    : {
      model: input.model,
      prompt: input.prompt,
      duration: input.durationSeconds ?? 5,
      response_format: "url",
      ...(input.resolution ? { resolution: input.resolution } : {}),
      ...(input.referenceUrl ? { image_url: input.referenceUrl } : {}),
    };
  const response = await providerFetch(
      input.kind === "image" ? "/images/generations" : "/video/generations",
    {
      method: "POST",
      body: JSON.stringify(body),
      headers: input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : undefined,
      signal: input.signal ?? AbortSignal.timeout(input.kind === "image" ? 90_000 : 120_000),
    },
  );
  return parseMediaResponse(response);
}

export async function getApinetMediaTask(input: {
  kind: "image" | "video";
  providerTaskId: string;
  signal?: AbortSignal;
}): Promise<ApinetMediaResult> {
  const encodedTaskId = encodeURIComponent(input.providerTaskId);
  const response = await providerFetch(
    input.kind === "image"
      ? `/images/generations/${encodedTaskId}`
      : `/video/generations/${encodedTaskId}`,
    { method: "GET", signal: input.signal ?? AbortSignal.timeout(30_000) },
  );
  return parseMediaResponse(response);
}

export function calculateEstimatedCost(
  usage: ApinetUsage,
  model: typeof aiModels.$inferSelect | null,
): number | null {
  if (!model) return null;
  const inputRate = parseNumeric(model.inputPricePerMillion);
  const outputRate = parseNumeric(model.outputPricePerMillion);
  if (inputRate === null && outputRate === null) return null;

  const promptTokens = usage.promptTokens ?? 0;
  const completionTokens = usage.completionTokens ?? 0;
  return Number((
    (promptTokens / 1_000_000) * (inputRate ?? 0)
    + (completionTokens / 1_000_000) * (outputRate ?? 0)
  ).toFixed(8));
}