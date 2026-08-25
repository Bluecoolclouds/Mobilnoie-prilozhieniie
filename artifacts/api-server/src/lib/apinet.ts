import { and, eq } from "drizzle-orm";
import { aiModels, db } from "@workspace/db";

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
  const fallbackModel = normalizeModelId(process.env.APINET_FALLBACK_MODEL);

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
        "Content-Type": "application/json",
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

export async function createApinetChatCompletion(input: {
  model: string;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
}): Promise<ApinetChatResult> {
  const response = await providerFetch("/chat/completions", {
    method: "POST",
    body: JSON.stringify({
      model: input.model,
      max_completion_tokens: 512,
      response_format: { type: "json_object" },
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