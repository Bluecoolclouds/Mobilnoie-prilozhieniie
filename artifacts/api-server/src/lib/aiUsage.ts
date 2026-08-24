import { db, aiUsageEvents } from "@workspace/db";

export async function recordAiUsage(input: {
  userId: string;
  modelId: string;
  scenario: string;
  providerRequestId?: string | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  latencyMs?: number | null;
  status: string;
  errorCode?: string | null;
  estimatedCostUsd?: number | null;
  providerCostUsd?: number | null;
}) {
  await db.insert(aiUsageEvents).values({
    userId: input.userId,
    provider: "apinet",
    modelId: input.modelId,
    scenario: input.scenario,
    providerRequestId: input.providerRequestId ?? null,
    promptTokens: input.promptTokens ?? null,
    completionTokens: input.completionTokens ?? null,
    totalTokens: input.totalTokens ?? null,
    latencyMs: input.latencyMs ?? null,
    status: input.status,
    errorCode: input.errorCode ?? null,
    estimatedCostUsd: input.estimatedCostUsd?.toFixed(8) ?? null,
    providerCostUsd: input.providerCostUsd?.toFixed(8) ?? null,
  });
}