import { and, count, desc, eq, gte, lte, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { Router, type IRouter } from "express";
import {
  GetAdminAiCostsQueryParams,
  GetAdminAiCostsResponse,
  GetAdminAiTokensQueryParams,
  GetAdminAiTokensResponse,
  ListAdminAiModelsResponse,
  SyncAdminAiModelsResponse,
  UpdateAdminAiModelBody,
  UpdateAdminAiModelParams,
  UpdateAdminAiModelResponse,
} from "@workspace/api-zod";
import { aiModels, aiUsageEvents, db, users } from "@workspace/db";
import { ApinetError, getApinetConfig, listApinetModels } from "../lib/apinet";
import { getTogetherConfig } from "../lib/together";
import { getDailyChartStart, parseAllTimeQueryFlag } from "../lib/tokenAnalytics";
import { requireAdmin } from "../middlewares/admin";

const router: IRouter = Router();

function toNumber(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toNullableNumber(value: string | null): number | null {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function serializeModel(model: typeof aiModels.$inferSelect) {
  return {
    id: model.id,
    provider: model.provider,
    providerModelId: model.providerModelId,
    displayName: model.displayName,
    description: model.description,
    ownedBy: model.ownedBy,
    capabilities: model.capabilities,
    enabled: model.enabled,
    isDefault: model.isDefault,
    inputPricePerMillion: toNullableNumber(model.inputPricePerMillion),
    outputPricePerMillion: toNullableNumber(model.outputPricePerMillion),
    lastSeenAt: model.lastSeenAt,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
  };
}

async function getModelsResponse() {
  const config = getApinetConfig();
  const togetherConfig = getTogetherConfig();
  const models = await db
    .select()
    .from(aiModels)
    .orderBy(desc(aiModels.isDefault), desc(aiModels.enabled), aiModels.providerModelId);
  const lastSyncedAt = models.reduce<Date | null>((latest, model) => {
    if (!model.lastSeenAt) return latest;
    return !latest || model.lastSeenAt > latest ? model.lastSeenAt : latest;
  }, null);

  return {
    provider: "multiple",
    baseUrl: config.baseUrl,
    configured: config.configured || togetherConfig.configured,
    lastSyncedAt,
    data: models.map(serializeModel),
  };
}

function parseIsoDate(value: string | undefined, fallback: Date): Date | null {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

router.get("/admin/ai/models", requireAdmin, async (_req, res, next) => {
  try {
    res.json(ListAdminAiModelsResponse.parse(await getModelsResponse()));
  } catch (error) {
    next(error);
  }
});

router.post("/admin/ai/models/sync", requireAdmin, async (req, res, next) => {
  try {
    const config = getApinetConfig();
    if (!config.configured) {
      res.status(503).json({
        error: "Добавьте APINET_API_KEY в Secrets, чтобы синхронизировать модели",
        code: "AI_PROVIDER_NOT_CONFIGURED",
      });
      return;
    }

    const providerModels = await listApinetModels();
    const now = new Date();
    const [currentDefault] = await db
      .select({ id: aiModels.id })
      .from(aiModels)
      .where(and(eq(aiModels.provider, "apinet"), eq(aiModels.isDefault, true)))
      .limit(1);
    const preferredDefault = providerModels.find((model) => model.id === config.defaultModel) ?? providerModels[0];

    await db.transaction(async (tx) => {
      for (const model of providerModels) {
        await tx.insert(aiModels).values({
          provider: "apinet",
          providerModelId: model.id,
          displayName: model.id,
          description: model.description,
          ownedBy: model.ownedBy,
          capabilities: model.capabilities,
          enabled: true,
          isDefault: !currentDefault && preferredDefault?.id === model.id,
          lastSeenAt: now,
          updatedAt: now,
        }).onConflictDoUpdate({
          target: aiModels.providerModelId,
          set: {
            displayName: model.id,
            description: model.description,
            ownedBy: model.ownedBy,
            capabilities: model.capabilities,
            lastSeenAt: now,
            updatedAt: now,
          },
        });
      }
    });

    res.json(SyncAdminAiModelsResponse.parse(await getModelsResponse()));
  } catch (error) {
    if (error instanceof ApinetError) {
      req.log.warn({
        providerStatus: error.status,
        providerCode: error.providerCode,
      }, "APInet model sync failed");
      res.status(error.providerCode === "AI_PROVIDER_NOT_CONFIGURED" ? 503 : 502).json({
        error: error.providerCode === "AI_PROVIDER_NOT_CONFIGURED"
          ? "APInet не настроен"
          : "Не удалось синхронизировать модели APInet",
        code: error.providerCode ?? "AI_PROVIDER_UNAVAILABLE",
      });
      return;
    }
    next(error);
  }
});

router.patch("/admin/ai/models/:modelId", requireAdmin, async (req, res, next) => {
  try {
    const { modelId } = UpdateAdminAiModelParams.parse(req.params);
    const input = UpdateAdminAiModelBody.parse(req.body);
    if (Object.keys(input).length === 0) {
      res.status(400).json({ error: "Передайте хотя бы одно изменяемое поле" });
      return;
    }

    const [current] = await db.select().from(aiModels).where(eq(aiModels.id, modelId)).limit(1);
    if (!current) {
      res.status(404).json({ error: "AI-модель не найдена" });
      return;
    }
    if (input.enabled === false && (current.isDefault || input.isDefault === true)) {
      res.status(400).json({ error: "Сначала назначьте другую активную модель по умолчанию" });
      return;
    }
    if (input.isDefault === true && input.enabled === false) {
      res.status(400).json({ error: "Модель по умолчанию должна быть активна" });
      return;
    }

    const [updated] = await db.transaction(async (tx) => {
      if (input.isDefault === true) {
        await tx.update(aiModels)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(and(eq(aiModels.provider, current.provider), eq(aiModels.isDefault, true)));
      }

      const nextValues: Partial<typeof aiModels.$inferInsert> = { updatedAt: new Date() };
      if (input.enabled !== undefined) nextValues.enabled = input.enabled;
      if (input.isDefault !== undefined) nextValues.isDefault = input.isDefault;
      if (input.inputPricePerMillion !== undefined) {
        nextValues.inputPricePerMillion = input.inputPricePerMillion?.toFixed(8) ?? null;
      }
      if (input.outputPricePerMillion !== undefined) {
        nextValues.outputPricePerMillion = input.outputPricePerMillion?.toFixed(8) ?? null;
      }

      return tx.update(aiModels)
        .set(nextValues)
        .where(eq(aiModels.id, modelId))
        .returning();
    });

    res.json(UpdateAdminAiModelResponse.parse(serializeModel(updated)));
  } catch (error) {
    next(error);
  }
});

router.get("/admin/ai/costs", requireAdmin, async (req, res, next) => {
  try {
    const input = GetAdminAiCostsQueryParams.parse(req.query);
    const to = parseIsoDate(input.to, new Date());
    const from = parseIsoDate(input.from, new Date(to?.getTime() ?? Date.now() - 30 * 24 * 60 * 60 * 1000));
    if (!from || !to || from > to) {
      res.status(400).json({ error: "Укажите корректный диапазон дат" });
      return;
    }
    if (!input.from) from.setDate(from.getDate() - 30);

    const conditions = [
      gte(aiUsageEvents.createdAt, from),
      lte(aiUsageEvents.createdAt, to),
      input.modelId ? eq(aiUsageEvents.modelId, input.modelId) : undefined,
      input.scenario ? eq(aiUsageEvents.scenario, input.scenario) : undefined,
      input.status ? eq(aiUsageEvents.status, input.status) : undefined,
    ];
    const where = and(...conditions);
    const sum = (column: AnyPgColumn) => sql<unknown>`coalesce(sum(${column}), 0)`;

    const [[summary], byModel, byScenario, events] = await Promise.all([
      db.select({
        requests: count(aiUsageEvents.id),
        successfulRequests: sql<unknown>`count(*) filter (where ${aiUsageEvents.status} = 'completed')`,
        failedRequests: sql<unknown>`count(*) filter (where ${aiUsageEvents.status} <> 'completed')`,
        promptTokens: sum(aiUsageEvents.promptTokens),
        completionTokens: sum(aiUsageEvents.completionTokens),
        totalTokens: sum(aiUsageEvents.totalTokens),
        estimatedCostUsd: sum(aiUsageEvents.estimatedCostUsd),
        providerCostUsd: sum(aiUsageEvents.providerCostUsd),
      }).from(aiUsageEvents).where(where),
      db.select({
        key: aiUsageEvents.modelId,
        requests: count(aiUsageEvents.id),
        totalTokens: sum(aiUsageEvents.totalTokens),
        estimatedCostUsd: sum(aiUsageEvents.estimatedCostUsd),
        providerCostUsd: sum(aiUsageEvents.providerCostUsd),
      }).from(aiUsageEvents).where(where).groupBy(aiUsageEvents.modelId).orderBy(desc(count(aiUsageEvents.id))),
      db.select({
        key: aiUsageEvents.scenario,
        requests: count(aiUsageEvents.id),
        totalTokens: sum(aiUsageEvents.totalTokens),
        estimatedCostUsd: sum(aiUsageEvents.estimatedCostUsd),
        providerCostUsd: sum(aiUsageEvents.providerCostUsd),
      }).from(aiUsageEvents).where(where).groupBy(aiUsageEvents.scenario).orderBy(desc(count(aiUsageEvents.id))),
      db.select({
        event: aiUsageEvents,
        userName: users.displayName,
      }).from(aiUsageEvents)
        .innerJoin(users, eq(aiUsageEvents.userId, users.id))
        .where(where)
        .orderBy(desc(aiUsageEvents.createdAt))
        .limit(100),
    ]);

    res.json(GetAdminAiCostsResponse.parse({
      from,
      to,
      summary: {
        requests: toNumber(summary?.requests),
        successfulRequests: toNumber(summary?.successfulRequests),
        failedRequests: toNumber(summary?.failedRequests),
        promptTokens: toNumber(summary?.promptTokens),
        completionTokens: toNumber(summary?.completionTokens),
        totalTokens: toNumber(summary?.totalTokens),
        estimatedCostUsd: toNumber(summary?.estimatedCostUsd),
        providerCostUsd: toNumber(summary?.providerCostUsd),
      },
      byModel: byModel.map((row) => ({
        key: row.key,
        requests: toNumber(row.requests),
        totalTokens: toNumber(row.totalTokens),
        estimatedCostUsd: toNumber(row.estimatedCostUsd),
        providerCostUsd: toNumber(row.providerCostUsd),
      })),
      byScenario: byScenario.map((row) => ({
        key: row.key,
        requests: toNumber(row.requests),
        totalTokens: toNumber(row.totalTokens),
        estimatedCostUsd: toNumber(row.estimatedCostUsd),
        providerCostUsd: toNumber(row.providerCostUsd),
      })),
      data: events.map(({ event, userName }) => ({
        id: event.id,
        userId: event.userId,
        userName,
        provider: event.provider,
        modelId: event.modelId,
        scenario: event.scenario,
        providerRequestId: event.providerRequestId,
        promptTokens: event.promptTokens,
        completionTokens: event.completionTokens,
        totalTokens: event.totalTokens,
        latencyMs: event.latencyMs,
        status: event.status,
        errorCode: event.errorCode,
        estimatedCostUsd: toNullableNumber(event.estimatedCostUsd),
        providerCostUsd: toNullableNumber(event.providerCostUsd),
        createdAt: event.createdAt,
      })),
    }));
  } catch (error) {
    next(error);
  }
});

router.get("/admin/ai/tokens", requireAdmin, async (req, res, next) => {
  try {
    const allTime = parseAllTimeQueryFlag(req.query.all);
    if (allTime === null) {
      res.status(400).json({ error: "Параметр all должен быть true или false" });
      return;
    }
    const input = GetAdminAiTokensQueryParams.parse({ ...req.query, all: allTime });
    const to = parseIsoDate(input.to, new Date());
    const from = allTime
      ? new Date(0)
      : parseIsoDate(
        input.from,
        new Date((to?.getTime() ?? Date.now()) - 30 * 24 * 60 * 60 * 1000),
      );
    if (!from || !to || from > to) {
      res.status(400).json({ error: "Укажите корректный диапазон дат" });
      return;
    }

    const conditions = [
      gte(aiUsageEvents.createdAt, from),
      lte(aiUsageEvents.createdAt, to),
      input.modelId ? eq(aiUsageEvents.modelId, input.modelId) : undefined,
      input.scenario ? eq(aiUsageEvents.scenario, input.scenario) : undefined,
      input.status ? eq(aiUsageEvents.status, input.status) : undefined,
    ];
    const where = and(...conditions);
    const chartFrom = getDailyChartStart(from, to);
    const chartWhere = and(
      gte(aiUsageEvents.createdAt, chartFrom),
      lte(aiUsageEvents.createdAt, to),
      input.modelId ? eq(aiUsageEvents.modelId, input.modelId) : undefined,
      input.scenario ? eq(aiUsageEvents.scenario, input.scenario) : undefined,
      input.status ? eq(aiUsageEvents.status, input.status) : undefined,
    );
    const sum = (column: AnyPgColumn) => sql<unknown>`coalesce(sum(${column}), 0)`;
    const dailyKey = sql<string>`to_char(date_trunc('day', ${aiUsageEvents.createdAt} at time zone 'UTC'), 'YYYY-MM-DD')`;

    const [[summary], byModel, byUser, byDay] = await Promise.all([
      db.select({
        requests: count(aiUsageEvents.id),
        successfulRequests: sql<unknown>`count(*) filter (where ${aiUsageEvents.status} = 'completed')`,
        failedRequests: sql<unknown>`count(*) filter (where ${aiUsageEvents.status} <> 'completed')`,
        promptTokens: sum(aiUsageEvents.promptTokens),
        completionTokens: sum(aiUsageEvents.completionTokens),
        totalTokens: sum(aiUsageEvents.totalTokens),
        estimatedCostUsd: sum(aiUsageEvents.estimatedCostUsd),
        providerCostUsd: sum(aiUsageEvents.providerCostUsd),
      }).from(aiUsageEvents).where(where),
      db.select({
        key: aiUsageEvents.modelId,
        requests: count(aiUsageEvents.id),
        promptTokens: sum(aiUsageEvents.promptTokens),
        completionTokens: sum(aiUsageEvents.completionTokens),
        totalTokens: sum(aiUsageEvents.totalTokens),
        estimatedCostUsd: sum(aiUsageEvents.estimatedCostUsd),
        providerCostUsd: sum(aiUsageEvents.providerCostUsd),
      }).from(aiUsageEvents)
        .where(where)
        .groupBy(aiUsageEvents.modelId)
        .orderBy(desc(sum(aiUsageEvents.totalTokens))),
      db.select({
        userId: aiUsageEvents.userId,
        userName: users.displayName,
        requests: count(aiUsageEvents.id),
        promptTokens: sum(aiUsageEvents.promptTokens),
        completionTokens: sum(aiUsageEvents.completionTokens),
        totalTokens: sum(aiUsageEvents.totalTokens),
        estimatedCostUsd: sum(aiUsageEvents.estimatedCostUsd),
        providerCostUsd: sum(aiUsageEvents.providerCostUsd),
      }).from(aiUsageEvents)
        .innerJoin(users, eq(aiUsageEvents.userId, users.id))
        .where(where)
        .groupBy(aiUsageEvents.userId, users.displayName)
        .orderBy(desc(sum(aiUsageEvents.totalTokens)))
        .limit(100),
      db.select({
        key: dailyKey,
        requests: count(aiUsageEvents.id),
        promptTokens: sum(aiUsageEvents.promptTokens),
        completionTokens: sum(aiUsageEvents.completionTokens),
        totalTokens: sum(aiUsageEvents.totalTokens),
        estimatedCostUsd: sum(aiUsageEvents.estimatedCostUsd),
        providerCostUsd: sum(aiUsageEvents.providerCostUsd),
      }).from(aiUsageEvents)
        .where(chartWhere)
        .groupBy(dailyKey)
        .orderBy(dailyKey),
    ]);

    const serializeTokenGroup = (row: {
      requests: unknown;
      promptTokens: unknown;
      completionTokens: unknown;
      totalTokens: unknown;
      estimatedCostUsd: unknown;
      providerCostUsd: unknown;
    }) => ({
      requests: toNumber(row.requests),
      promptTokens: toNumber(row.promptTokens),
      completionTokens: toNumber(row.completionTokens),
      totalTokens: toNumber(row.totalTokens),
      estimatedCostUsd: toNumber(row.estimatedCostUsd),
      providerCostUsd: toNumber(row.providerCostUsd),
    });

    res.json(GetAdminAiTokensResponse.parse({
      from,
      to,
      chartFrom,
      summary: {
        ...serializeTokenGroup(summary ?? {}),
        successfulRequests: toNumber(summary?.successfulRequests),
        failedRequests: toNumber(summary?.failedRequests),
      },
      byModel: byModel.map((row) => ({
        key: row.key,
        ...serializeTokenGroup(row),
      })),
      byUser: byUser.map((row) => ({
        userId: row.userId,
        userName: row.userName,
        ...serializeTokenGroup(row),
      })),
      byDay: byDay.map((row) => ({
        key: row.key,
        ...serializeTokenGroup(row),
      })),
    }));
  } catch (error) {
    next(error);
  }
});

export default router;