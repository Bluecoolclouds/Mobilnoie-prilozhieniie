import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { after, before, test } from "node:test";
import { inArray } from "drizzle-orm";
import express, {
  type NextFunction,
  type Request,
  type Response as ExpressResponse,
} from "express";
import {
  aiModels,
  aiUsageEvents,
  db,
  pool,
  users,
} from "@workspace/db";
import adminAiRouter from "./admin-ai";

const fixtureId = randomUUID();
const administratorId = `admin_ai_tokens_${fixtureId}`;
const invalidFilterAdministratorId = `admin_ai_invalid_filters_${fixtureId}`;
const regularUserId = `regular_ai_tokens_${fixtureId}`;
const modelAlpha = `ai_tokens_${fixtureId}_alpha`;
const modelBeta = `ai_tokens_${fixtureId}_beta`;
const previousAdminIds = process.env.ADMIN_CLERK_USER_IDS;
let server: Server;
let baseUrl: string;
let userIds: string[] = [];

type TokenAnalytics = {
  summary: {
    requests: number;
    successfulRequests: number;
    failedRequests: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  byModel: Array<{ key: string; totalTokens: number }>;
  byUser: Array<{ userName: string; totalTokens: number }>;
};

type CostAnalytics = {
  from: string;
  to: string;
  summary: {
    requests: number;
    successfulRequests: number;
    failedRequests: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    estimatedCostUsd: number;
    providerCostUsd: number;
  };
  byModel: Array<{
    key: string;
    requests: number;
    totalTokens: number;
    estimatedCostUsd: number;
    providerCostUsd: number;
  }>;
  byScenario: Array<{
    key: string;
    requests: number;
    totalTokens: number;
    estimatedCostUsd: number;
    providerCostUsd: number;
  }>;
  data: Array<{
    userName: string;
    modelId: string;
    scenario: string;
    status: string;
    estimatedCostUsd: number | null;
    providerCostUsd: number | null;
  }>;
};

type ModelsResponse = {
  data: Array<{
    provider: string;
    providerModelId: string;
    displayName: string;
  }>;
};

function attachTestAuth(req: Request, _res: ExpressResponse, next: NextFunction): void {
  const userId = req.header("x-test-clerk-user") ?? regularUserId;
  const authObject = {
    tokenType: "session_token" as const,
    userId,
    sessionClaims: { userId },
    isAuthenticated: true,
    sessionId: "session_test",
    sessionStatus: "active",
    actor: null,
    orgId: null,
    orgRole: null,
    orgSlug: null,
    orgPermissions: null,
    factorVerificationAge: null,
    getToken: async () => null,
    has: () => false,
    debug: () => ({}),
  };
  const auth = Object.assign(
    () => authObject,
    { [Symbol.for("@clerk/express.auth")]: true },
  );
  (req as Request & { auth: typeof auth }).auth = auth;
  (req as unknown as { log: { error: () => void; warn: () => void } }).log = {
    error: () => undefined,
    warn: () => undefined,
  };
  next();
}

async function requestTokens(
  query: string,
  userId = administratorId,
): Promise<Response> {
  return fetch(`${baseUrl}/api/admin/ai/tokens?${query}`, {
    headers: { "x-test-clerk-user": userId },
  });
}

async function requestCosts(
  query: string,
  userId = administratorId,
): Promise<Response> {
  return fetch(`${baseUrl}/api/admin/ai/costs?${query}`, {
    headers: { "x-test-clerk-user": userId },
  });
}

async function costs(query: string): Promise<CostAnalytics> {
  const response = await requestCosts(query);
  assert.equal(response.status, 200);
  return response.json() as Promise<CostAnalytics>;
}

async function requestModels(userId = administratorId): Promise<Response> {
  return fetch(`${baseUrl}/api/admin/ai/models`, {
    headers: { "x-test-clerk-user": userId },
  });
}

async function analytics(
  query: string,
): Promise<TokenAnalytics> {
  const response = await requestTokens(query);
  assert.equal(response.status, 200);
  return response.json() as Promise<TokenAnalytics>;
}

function assertSummary(
  result: TokenAnalytics,
  expected: Pick<TokenAnalytics["summary"], "requests" | "promptTokens" | "completionTokens" | "totalTokens">,
): void {
  assert.equal(result.summary.requests, expected.requests);
  assert.equal(result.summary.promptTokens, expected.promptTokens);
  assert.equal(result.summary.completionTokens, expected.completionTokens);
  assert.equal(result.summary.totalTokens, expected.totalTokens);
}

function assertCostSummary(
  result: CostAnalytics,
  expected: Pick<
    CostAnalytics["summary"],
    | "requests"
    | "successfulRequests"
    | "failedRequests"
    | "estimatedCostUsd"
    | "providerCostUsd"
  >,
): void {
  assert.equal(result.summary.requests, expected.requests);
  assert.equal(result.summary.successfulRequests, expected.successfulRequests);
  assert.equal(result.summary.failedRequests, expected.failedRequests);
  assert.equal(result.summary.estimatedCostUsd, expected.estimatedCostUsd);
  assert.equal(result.summary.providerCostUsd, expected.providerCostUsd);
}

async function cleanFixture(): Promise<void> {
  if (userIds.length > 0) {
    await db.delete(aiUsageEvents).where(inArray(aiUsageEvents.userId, userIds));
    await db.delete(users).where(inArray(users.id, userIds));
  }
  await db.delete(aiModels).where(inArray(aiModels.providerModelId, [modelAlpha, modelBeta]));
  userIds = [];
}

before(async () => {
  process.env.ADMIN_CLERK_USER_IDS = `${administratorId},${invalidFilterAdministratorId}`;
  await cleanFixture();

  const [alpha, beta] = await db.insert(users).values([
    {
      clerkUserId: `clerk_alpha_${fixtureId}`,
      displayName: `E2E Token Alpha ${fixtureId}`,
    },
    {
      clerkUserId: `clerk_beta_${fixtureId}`,
      displayName: `E2E Token Beta ${fixtureId}`,
    },
  ]).returning({ id: users.id });
  userIds = [alpha.id, beta.id];

  await db.insert(aiModels).values([
    {
      providerModelId: modelAlpha,
      displayName: `E2E Alpha ${fixtureId}`,
      enabled: true,
    },
    {
      providerModelId: modelBeta,
      displayName: `E2E Beta ${fixtureId}`,
      enabled: true,
    },
  ]);

  const now = Date.now();
  await db.insert(aiUsageEvents).values([
    {
      userId: alpha.id,
      modelId: modelAlpha,
      scenario: "chat",
      promptTokens: 1200,
      completionTokens: 800,
      totalTokens: 2000,
      status: "completed",
      estimatedCostUsd: "0.01230000",
      providerCostUsd: "0.01000000",
      createdAt: new Date(now - 60_000),
    },
    {
      userId: beta.id,
      modelId: modelBeta,
      scenario: "generation",
      promptTokens: 300,
      completionTokens: 100,
      totalTokens: 400,
      status: "failed",
      estimatedCostUsd: "0.00450000",
      providerCostUsd: null,
      createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
    },
    {
      userId: alpha.id,
      modelId: modelAlpha,
      scenario: "chat",
      promptTokens: 500,
      completionTokens: 200,
      totalTokens: 700,
      status: "completed",
      estimatedCostUsd: "0.00770000",
      providerCostUsd: "0.00650000",
      createdAt: new Date(now - 10 * 24 * 60 * 60 * 1000),
    },
    {
      userId: beta.id,
      modelId: modelBeta,
      scenario: "chat",
      promptTokens: 900,
      completionTokens: 600,
      totalTokens: 1500,
      status: "completed",
      estimatedCostUsd: "0.01550000",
      providerCostUsd: "0.02000000",
      createdAt: new Date(now - 40 * 24 * 60 * 60 * 1000),
    },
  ]);

  const app = express();
  app.use(attachTestAuth);
  app.use("/api", adminAiRouter);
  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Test server did not expose a TCP address");
  }
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await cleanFixture();
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  if (previousAdminIds === undefined) {
    delete process.env.ADMIN_CLERK_USER_IDS;
  } else {
    process.env.ADMIN_CLERK_USER_IDS = previousAdminIds;
  }
  await pool.end();
});

test("returns filtered token analytics and rankings and stays stable after reload", async () => {
  const now = new Date();
  const to = encodeURIComponent(now.toISOString());
  const allTime = await analytics(`all=true&to=${to}`);
  assertSummary(allTime, {
    requests: 4,
    promptTokens: 2900,
    completionTokens: 1700,
    totalTokens: 4600,
  });
  assert.equal(allTime.summary.successfulRequests, 3);
  assert.equal(allTime.summary.failedRequests, 1);
  assert.deepEqual(
    allTime.byModel.map(({ key, totalTokens }) => ({ key, totalTokens })),
    [
      { key: modelAlpha, totalTokens: 2700 },
      { key: modelBeta, totalTokens: 1900 },
    ],
  );
  assert.deepEqual(
    allTime.byUser.map(({ userName, totalTokens }) => ({ userName, totalTokens })),
    [
      { userName: `E2E Token Alpha ${fixtureId}`, totalTokens: 2700 },
      { userName: `E2E Token Beta ${fixtureId}`, totalTokens: 1900 },
    ],
  );

  const reloaded = await analytics(`all=true&to=${to}`);
  assert.deepEqual(reloaded, allTime);

  const modelsResponse = await requestModels();
  assert.equal(modelsResponse.status, 200);
  const models = await modelsResponse.json() as ModelsResponse;
  assert.deepEqual(
    models.data
      .filter(({ providerModelId }) => [modelAlpha, modelBeta].includes(providerModelId))
      .map(({ providerModelId, displayName }) => ({ providerModelId, displayName })),
    [
      { providerModelId: modelAlpha, displayName: `E2E Alpha ${fixtureId}` },
      { providerModelId: modelBeta, displayName: `E2E Beta ${fixtureId}` },
    ],
  );
  const seedance = models.data.find(({ providerModelId }) => providerModelId === "ByteDance/Seedance-2.5");
  assert.deepEqual(seedance && {
    provider: seedance.provider,
    providerModelId: seedance.providerModelId,
    displayName: seedance.displayName,
  }, {
    provider: "together",
    providerModelId: "ByteDance/Seedance-2.5",
    displayName: "Seedance 2.5",
  });

  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const sevenDaysAgo = new Date(todayStart);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const thirtyDaysAgo = new Date(todayStart);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  assertSummary(
    await analytics(`from=${encodeURIComponent(todayStart.toISOString())}&to=${to}`),
    { requests: 1, promptTokens: 1200, completionTokens: 800, totalTokens: 2000 },
  );
  assertSummary(
    await analytics(`from=${encodeURIComponent(sevenDaysAgo.toISOString())}&to=${to}`),
    { requests: 2, promptTokens: 1500, completionTokens: 900, totalTokens: 2400 },
  );
  assertSummary(
    await analytics(`from=${encodeURIComponent(thirtyDaysAgo.toISOString())}&to=${to}`),
    { requests: 3, promptTokens: 2000, completionTokens: 1100, totalTokens: 3100 },
  );
  assertSummary(
    await analytics(`all=true&modelId=${encodeURIComponent(modelAlpha)}`),
    { requests: 2, promptTokens: 1700, completionTokens: 1000, totalTokens: 2700 },
  );
  assertSummary(
    await analytics("all=true&scenario=chat"),
    { requests: 3, promptTokens: 2600, completionTokens: 1600, totalTokens: 4200 },
  );
  assertSummary(
    await analytics("all=true&status=failed"),
    { requests: 1, promptTokens: 300, completionTokens: 100, totalTokens: 400 },
  );
});

test("returns isolated cost totals, groupings, and filters for an administrator", async () => {
  const now = new Date();
  const to = encodeURIComponent(now.toISOString());
  const from = encodeURIComponent(new Date(now.getTime() - 45 * 24 * 60 * 60 * 1000).toISOString());
  const allTime = await costs(`from=${from}&to=${to}`);

  assertCostSummary(allTime, {
    requests: 4,
    successfulRequests: 3,
    failedRequests: 1,
    estimatedCostUsd: 0.04,
    providerCostUsd: 0.0365,
  });
  assert.deepEqual(
    allTime.byModel
      .map(({ key, requests, totalTokens, estimatedCostUsd, providerCostUsd }) => ({
        key,
        requests,
        totalTokens,
        estimatedCostUsd,
        providerCostUsd,
      }))
      .sort((left, right) => left.key.localeCompare(right.key)),
    [
      {
        key: modelAlpha,
        requests: 2,
        totalTokens: 2700,
        estimatedCostUsd: 0.02,
        providerCostUsd: 0.0165,
      },
      {
        key: modelBeta,
        requests: 2,
        totalTokens: 1900,
        estimatedCostUsd: 0.02,
        providerCostUsd: 0.02,
      },
    ],
  );
  assert.deepEqual(
    allTime.byScenario
      .map(({ key, requests, totalTokens, estimatedCostUsd, providerCostUsd }) => ({
        key,
        requests,
        totalTokens,
        estimatedCostUsd,
        providerCostUsd,
      }))
      .sort((left, right) => left.key.localeCompare(right.key)),
    [
      {
        key: "chat",
        requests: 3,
        totalTokens: 4200,
        estimatedCostUsd: 0.0355,
        providerCostUsd: 0.0365,
      },
      {
        key: "generation",
        requests: 1,
        totalTokens: 400,
        estimatedCostUsd: 0.0045,
        providerCostUsd: 0,
      },
    ],
  );
  assert.deepEqual(
    allTime.data.map(({ modelId, scenario, status, estimatedCostUsd, providerCostUsd }) => ({
      modelId,
      scenario,
      status,
      estimatedCostUsd,
      providerCostUsd,
    })),
    [
      {
        modelId: modelAlpha,
        scenario: "chat",
        status: "completed",
        estimatedCostUsd: 0.0123,
        providerCostUsd: 0.01,
      },
      {
        modelId: modelBeta,
        scenario: "generation",
        status: "failed",
        estimatedCostUsd: 0.0045,
        providerCostUsd: null,
      },
      {
        modelId: modelAlpha,
        scenario: "chat",
        status: "completed",
        estimatedCostUsd: 0.0077,
        providerCostUsd: 0.0065,
      },
      {
        modelId: modelBeta,
        scenario: "chat",
        status: "completed",
        estimatedCostUsd: 0.0155,
        providerCostUsd: 0.02,
      },
    ],
  );

  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const sevenDaysAgo = new Date(todayStart);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const thirtyDaysAgo = new Date(todayStart);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  assertCostSummary(
    await costs(`from=${encodeURIComponent(todayStart.toISOString())}&to=${to}`),
    {
      requests: 1,
      successfulRequests: 1,
      failedRequests: 0,
      estimatedCostUsd: 0.0123,
      providerCostUsd: 0.01,
    },
  );
  assertCostSummary(
    await costs(`from=${encodeURIComponent(sevenDaysAgo.toISOString())}&to=${to}`),
    {
      requests: 2,
      successfulRequests: 1,
      failedRequests: 1,
      estimatedCostUsd: 0.0168,
      providerCostUsd: 0.01,
    },
  );
  assertCostSummary(
    await costs(`from=${encodeURIComponent(thirtyDaysAgo.toISOString())}&to=${to}`),
    {
      requests: 3,
      successfulRequests: 2,
      failedRequests: 1,
      estimatedCostUsd: 0.0245,
      providerCostUsd: 0.0165,
    },
  );
  assertCostSummary(
    await costs(`from=${from}&to=${to}&modelId=${encodeURIComponent(modelAlpha)}`),
    {
      requests: 2,
      successfulRequests: 2,
      failedRequests: 0,
      estimatedCostUsd: 0.02,
      providerCostUsd: 0.0165,
    },
  );
  assertCostSummary(
    await costs(`from=${from}&to=${to}&scenario=chat`),
    {
      requests: 3,
      successfulRequests: 3,
      failedRequests: 0,
      estimatedCostUsd: 0.0355,
      providerCostUsd: 0.0365,
    },
  );
  assertCostSummary(
    await costs(`from=${from}&to=${to}&status=failed`),
    {
      requests: 1,
      successfulRequests: 0,
      failedRequests: 1,
      estimatedCostUsd: 0.0045,
      providerCostUsd: 0,
    },
  );
});

test("denies the token analytics endpoint to an authenticated regular user", async () => {
  const response = await requestTokens("all=true", regularUserId);
  assert.equal(response.status, 403);
  const body = await response.json() as { type: string };
  assert.equal(body.type, "https://meduha.app/problems/admin-forbidden");
  assert.doesNotMatch(JSON.stringify(body), /metric-total-tokens/);
});

test("denies the cost analytics endpoint to an authenticated regular user", async () => {
  const response = await requestCosts("from=2026-08-01T00%3A00%3A00.000Z&to=2026-08-26T23%3A59%3A59.999Z", regularUserId);
  assert.equal(response.status, 403);
  const body = await response.json() as { type: string };
  assert.equal(body.type, "https://meduha.app/problems/admin-forbidden");
  assert.doesNotMatch(JSON.stringify(body), /providerCostUsd|estimatedCostUsd/);
});

test("returns safe validation errors for malformed token analytics filters", async () => {
  const invalidFromResponse = await requestTokens(
    `from=${encodeURIComponent("not-a-date")}&to=${encodeURIComponent(new Date().toISOString())}`,
    invalidFilterAdministratorId,
  );
  assert.equal(invalidFromResponse.status, 400);
  assert.deepEqual(await invalidFromResponse.json(), {
    error: "Укажите корректный диапазон дат",
  });

  const invalidToResponse = await requestTokens(
    `from=${encodeURIComponent(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())}&to=${encodeURIComponent("not-a-date")}`,
    invalidFilterAdministratorId,
  );
  assert.equal(invalidToResponse.status, 400);
  assert.deepEqual(await invalidToResponse.json(), {
    error: "Укажите корректный диапазон дат",
  });

  const reversedRangeResponse = await requestTokens(
    `from=${encodeURIComponent(new Date().toISOString())}&to=${encodeURIComponent(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())}`,
    invalidFilterAdministratorId,
  );
  assert.equal(reversedRangeResponse.status, 400);
  assert.deepEqual(await reversedRangeResponse.json(), {
    error: "Укажите корректный диапазон дат",
  });

  const invalidAllResponse = await requestTokens(
    `all=${encodeURIComponent("sometimes")}`,
    invalidFilterAdministratorId,
  );
  assert.equal(invalidAllResponse.status, 400);
  assert.deepEqual(await invalidAllResponse.json(), {
    error: "Параметр all должен быть true или false",
  });
});

test("returns safe validation errors for malformed cost analytics filters", async () => {
  const invalidFromResponse = await requestCosts(
    `from=${encodeURIComponent("not-a-date")}&to=${encodeURIComponent(new Date().toISOString())}`,
    invalidFilterAdministratorId,
  );
  assert.equal(invalidFromResponse.status, 400);
  assert.deepEqual(await invalidFromResponse.json(), {
    error: "Укажите корректный диапазон дат",
  });

  const invalidToResponse = await requestCosts(
    `from=${encodeURIComponent(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())}&to=${encodeURIComponent("not-a-date")}`,
    invalidFilterAdministratorId,
  );
  assert.equal(invalidToResponse.status, 400);
  assert.deepEqual(await invalidToResponse.json(), {
    error: "Укажите корректный диапазон дат",
  });

  const reversedRangeResponse = await requestCosts(
    `from=${encodeURIComponent(new Date().toISOString())}&to=${encodeURIComponent(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())}`,
    invalidFilterAdministratorId,
  );
  assert.equal(reversedRangeResponse.status, 400);
  assert.deepEqual(await reversedRangeResponse.json(), {
    error: "Укажите корректный диапазон дат",
  });
});
