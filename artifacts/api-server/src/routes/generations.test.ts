import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { after, before, test } from "node:test";
import express, { type Request, type Response, type NextFunction } from "express";
import { and, eq } from "drizzle-orm";
import {
  creditLedger,
  db,
  generationJobs,
  pool,
  projects,
  users,
} from "@workspace/db";
import feedRouter from "./feed";
import generationsRouter from "./generations";

const clerkUserId = `test_${randomUUID()}`;
    const idempotencyKey = `generation_${randomUUID()}`;
let databaseUserId: string;
let server: Server;
let baseUrl: string;

type GenerationResponse = {
  id: string;
  projectId: string | null;
  creditsCost: string;
  settings: { quality?: "standard" | "hd"; modelId?: string; durationSeconds?: 5 | 10; genre?: "cinematic-pop" | "electronic" | "lo-fi" };
};

function attachTestAuth(req: Request, _res: Response, next: NextFunction) {
  const authObject = {
    tokenType: "session_token" as const,
    userId: clerkUserId,
    sessionClaims: { userId: clerkUserId },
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
  next();
}

async function requestGeneration() {
  return fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": idempotencyKey,
    },
    body: JSON.stringify({
      project: {
        title: "Слабое соединение",
        description: "Регрессионный тест идемпотентного запуска",
      },
      kind: "image",
      prompt: "Создай обложку для теста",
      settings: { quality: "hd", modelId: "gpt-image-2" },
    }),
  });
}

before(async () => {
  process.env.MEDUHA_GENERATION_ENABLED = "true";
  const [user] = await db
    .insert(users)
    .values({ clerkUserId, creditsBalance: 20 })
    .returning({ id: users.id });
  databaseUserId = user.id;

  const app = express();
  app.use(express.json());
  app.use(attachTestAuth);
  app.use("/api", generationsRouter);
  app.use("/api", feedRouter);

  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Test server did not expose a TCP address");
  }
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await db.delete(users).where(eq(users.id, databaseUserId));
  delete process.env.MEDUHA_GENERATION_ENABLED;
  await pool.end();
});

test("replaying a generation request creates one project, job, and charge", async () => {
  const responses = await Promise.all([
    requestGeneration(),
    requestGeneration(),
  ]);
  const bodies = await Promise.all(
    responses.map(async (response) => (
      await response.json() as GenerationResponse
    )),
  );

  assert.deepEqual(
    responses.map((response) => response.status).sort(),
    [200, 202],
  );
  assert.equal(bodies[0].id, bodies[1].id);
  assert.equal(bodies[0].projectId, bodies[1].projectId);
  assert.equal(bodies[0].creditsCost, "2");
  assert.deepEqual(bodies[0].settings, { quality: "hd", modelId: "gpt-image-2" });

  const storedProjects = await db
    .select()
    .from(projects)
    .where(eq(projects.ownerId, databaseUserId));
  const storedJobs = await db
    .select()
    .from(generationJobs)
    .where(
      and(
        eq(generationJobs.ownerId, databaseUserId),
        eq(generationJobs.idempotencyKey, idempotencyKey),
      ),
    );
  const storedLedger = await db
    .select()
    .from(creditLedger)
    .where(eq(creditLedger.userId, databaseUserId));
  const [storedUser] = await db
    .select({ creditsBalance: users.creditsBalance })
    .from(users)
    .where(eq(users.id, databaseUserId));

  assert.equal(storedProjects.length, 1);
  assert.equal(storedJobs.length, 1);
  assert.equal(storedLedger.length, 1);
  assert.equal(storedLedger[0].amount, -2);
  assert.equal(storedLedger[0].reason, "generation_reserved");
  assert.equal(storedLedger[0].referenceId, storedJobs[0].id);
  assert.equal(storedJobs[0].projectId, storedProjects[0].id);
  assert.deepEqual(storedJobs[0].settings, { quality: "hd", modelId: "gpt-image-2" });
  assert.equal(storedUser.creditsBalance, 18);
});

test("lists catalog models but only permits verified photo models", async () => {
  const catalogResponse = await fetch(`${baseUrl}/api/image-models`);
  const catalog = await catalogResponse.json() as {
    data: Array<{ id: string; name: string; role: string; verificationStatus: string }>;
    defaultModelId: string;
  };
  assert.equal(catalogResponse.status, 200);
  assert.equal(catalog.defaultModelId, "gpt-image-2");
  assert.equal(catalog.data.length, 12);
  assert.deepEqual(catalog.data[0], {
    id: "gpt-image-2",
    name: "GPT Image 2",
    role: "Основная модель",
    verificationStatus: "tested",
  });
  assert.deepEqual(catalog.data.find((model) => model.id === "google/imagen-4.0-ultra"), {
    id: "google/imagen-4.0-ultra",
    name: "Imagen 4 Ultra",
    role: "Максимальное качество",
    verificationStatus: "unavailable",
  });

  const [userBefore] = await db
    .select({ creditsBalance: users.creditsBalance })
    .from(users)
    .where(eq(users.id, databaseUserId));

  for (const modelId of ["google/imagen-4.0-ultra", "black-forest-labs/FLUX.2-max"]) {
    const response = await fetch(`${baseUrl}/api/generations`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `generation_${randomUUID()}`,
      },
      body: JSON.stringify({
        project: { title: "Непроверенная модель" },
        kind: "image",
        prompt: "Модель не должна попасть в оплачиваемую очередь",
        settings: { quality: "standard", modelId },
      }),
    });
    assert.equal(response.status, 400);
  }

  const [userAfter] = await db
    .select({ creditsBalance: users.creditsBalance })
    .from(users)
    .where(eq(users.id, databaseUserId));
  assert.equal(userAfter.creditsBalance, userBefore.creditsBalance);
});

test("persists the selected duration and music genre", async () => {
  const cases = [
    { kind: "video" as const, settings: { durationSeconds: 10 as const }, prompt: "Сделай короткий динамичный ролик" },
    { kind: "music" as const, settings: { genre: "lo-fi" as const }, prompt: "Создай мягкий вечерний трек" },
  ];

  for (const entry of cases) {
    const idempotencyKey = `generation_${randomUUID()}`;
    const response = await fetch(`${baseUrl}/api/generations`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify({
        project: { title: `Настройки ${entry.kind}` },
        kind: entry.kind,
        prompt: entry.prompt,
        settings: entry.settings,
      }),
    });
    const body = await response.json() as GenerationResponse;
    assert.equal(response.status, 202);
    assert.deepEqual(body.settings, entry.settings);

    const [storedJob] = await db
      .select({ settings: generationJobs.settings })
      .from(generationJobs)
      .where(eq(generationJobs.id, body.id));
    assert.deepEqual(storedJob.settings, entry.settings);
  }
});

test("keeps legacy requests working and rejects invalid setting combinations", async () => {
  const legacyResponse = await fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": `generation_${randomUUID()}`,
    },
    body: JSON.stringify({
      project: { title: "Совместимый запуск" },
      kind: "video",
      prompt: "Создай совместимый короткий ролик",
    }),
  });
  const legacyBody = await legacyResponse.json() as GenerationResponse;
  assert.equal(legacyResponse.status, 202);
  assert.deepEqual(legacyBody.settings, { durationSeconds: 5 });

  const legacyImageResponse = await fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": `generation_${randomUUID()}`,
    },
    body: JSON.stringify({
      kind: "image",
      prompt: "Совместимый запуск фотографии",
      settings: { quality: "standard" },
    }),
  });
  const legacyImageBody = await legacyImageResponse.json() as GenerationResponse;
  assert.equal(legacyImageResponse.status, 202);
  assert.deepEqual(legacyImageBody.settings, {
    quality: "standard",
    modelId: "gpt-image-2",
  });

  const invalidSettings = await fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": `generation_${randomUUID()}`,
    },
    body: JSON.stringify({
      kind: "image",
      prompt: "Неверное сочетание параметров",
      settings: { durationSeconds: 10 },
    }),
  });
  assert.equal(invalidSettings.status, 400);

  const unknownSettingsKey = await fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": `generation_${randomUUID()}`,
    },
    body: JSON.stringify({
      kind: "image",
      prompt: "Неизвестный параметр не должен игнорироваться",
      settings: { quality: "hd", unexpected: true },
    }),
  });
  assert.equal(unknownSettingsKey.status, 400);

  const unsupportedModel = await fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": `generation_${randomUUID()}`,
    },
    body: JSON.stringify({
      kind: "image",
      prompt: "Неподдерживаемая модель не должна попасть в очередь",
      settings: { quality: "hd", modelId: "unknown-image-model" },
    }),
  });
  assert.equal(unsupportedModel.status, 400);

  const modelForVideo = await fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": `generation_${randomUUID()}`,
    },
    body: JSON.stringify({
      kind: "video",
      prompt: "Видео не должно принимать image model",
      settings: { durationSeconds: 5, modelId: "gpt-image-2" },
    }),
  });
  assert.equal(modelForVideo.status, 400);

  const bothProjectForms = await fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": `generation_${randomUUID()}`,
    },
    body: JSON.stringify({
      projectId: randomUUID(),
      project: { title: "Нельзя передать оба варианта" },
      kind: "image",
      prompt: "Проверка исключающего выбора проекта",
      settings: { quality: "standard" },
    }),
  });
  assert.equal(bothProjectForms.status, 400);
});

test("normalizes empty legacy settings in generation history and feed", async () => {
  const [legacyJob] = await db.insert(generationJobs).values({
    ownerId: databaseUserId,
    kind: "video",
    prompt: "Старый ролик без сохранённой длительности",
    settings: {},
    creditsCost: "3",
    idempotencyKey: `legacy_${randomUUID()}`,
  }).returning({ id: generationJobs.id });

  const generationsResponse = await fetch(`${baseUrl}/api/generations`);
  const generationsBody = await generationsResponse.json() as { data: Array<GenerationResponse> };
  assert.equal(generationsResponse.status, 200);
  assert.deepEqual(generationsBody.data.find((job) => job.id === legacyJob.id)?.settings, { durationSeconds: 5 });

  const feedResponse = await fetch(`${baseUrl}/api/feed`);
  const feedBody = await feedResponse.json() as { data: Array<GenerationResponse> };
  assert.equal(feedResponse.status, 200);
  assert.deepEqual(feedBody.data.find((job) => job.id === legacyJob.id)?.settings, { durationSeconds: 5 });
});
