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
  mediaAssets,
  aiModels,
  pool,
  projects,
  users,
} from "@workspace/db";
import feedRouter from "./feed";
import assetsRouter from "./assets";
import generationsRouter from "./generations";
import {
  finalizeGenerationFailure,
  isAllowedMediaUrl,
  materializeProviderResult,
} from "../lib/generationWorker";
import { ApinetError, createApinetMediaGeneration, parseApinetMediaResult } from "../lib/apinet";
import { parseTogetherVideoResult } from "../lib/together";
import { imageCreditCost, imageProviderModelId } from "../lib/imageModels";

const APINET_SEEDANCE_MODEL_ID = "ByteDance/Seedance-2.5";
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
      settings: {
        quality: "high",
        modelId: "gpt-image-2",
        size: "1536x1024",
        background: "opaque",
        outputFormat: "webp",
        outputCompression: 85,
        moderation: "auto",
      },
    }),
  });
}

before(async () => {
  process.env.MEDUHA_GENERATION_ENABLED = "true";
  process.env.APINET_API_KEY = "test-apinet-key";
  const [user] = await db
    .insert(users)
    .values({ clerkUserId, creditsBalance: 30 })
    .returning({ id: users.id });
  databaseUserId = user.id;

  const app = express();
  app.use(express.json());
  app.use(attachTestAuth);
  app.use("/api", generationsRouter);
  app.use("/api", feedRouter);
  app.use("/api", assetsRouter);

  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Test server did not expose a TCP address");
  }
  baseUrl = `http://127.0.0.1:${address.port}`;
  process.env.APINET_BASE_URL = `${baseUrl}/mock-apinet`;
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await db.delete(users).where(eq(users.id, databaseUserId));
  delete process.env.MEDUHA_GENERATION_ENABLED;
  delete process.env.APINET_API_KEY;
  delete process.env.APINET_BASE_URL;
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
  const expectedSettings = {
    quality: "high",
    modelId: "gpt-image-2",
    size: "1536x1024",
    background: "opaque",
    outputFormat: "webp",
    outputCompression: 85,
    moderation: "auto",
  };
  assert.deepEqual(bodies[0].settings, expectedSettings);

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
  assert.deepEqual(storedJobs[0].settings, expectedSettings);
  assert.equal(storedUser.creditsBalance, 28);
});

test("lists catalog models but only permits verified photo models", async () => {
  const catalogResponse = await fetch(`${baseUrl}/api/image-models`);
  const catalog = await catalogResponse.json() as {
    data: Array<{ id: string; name: string; role: string; verificationStatus: string }>;
    defaultModelId: string;
  };
  assert.equal(catalogResponse.status, 200);
  assert.equal(catalog.defaultModelId, "gpt-image-2");
  assert.equal(catalog.data.length, 13);
  assert.equal(catalog.data[0].id, "nano-banana-2");
  assert.deepEqual(catalog.data.find((model) => model.id === "gpt-image-2"), {
    id: "gpt-image-2",
    name: "GPT Image 2",
    role: "Основная модель",
    verificationStatus: "tested",
    credits: 2,
    supportsSourceImage: true,
  });
  assert.deepEqual(catalog.data.find((model) => model.id === "nano-banana-pro-4k"), {
    id: "nano-banana-pro-4k",
    name: "Nano Banana Pro 4K",
    role: "4096×4096 · генерация и правка по фото",
    verificationStatus: "tested",
    credits: 6,
    supportsSourceImage: true,
  });
  assert.deepEqual(catalog.data.find((model) => model.id === "nano-banana-2"), {
    id: "nano-banana-2",
    name: "Nano Banana 2",
    role: "Выберите качество: 1K, 2K или 4K",
    verificationStatus: "tested",
    credits: 3,
    supportsSourceImage: true,
    qualityOptions: [
      { quality: "standard", label: "1K", credits: 3 },
      { quality: "medium", label: "2K", credits: 4 },
      { quality: "high", label: "4K", credits: 6 },
    ],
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

test("charges Nano Banana Pro 4K at its own rate and rejects unverified quality options", async () => {
  const before = await db.select({ creditsBalance: users.creditsBalance })
    .from(users).where(eq(users.id, databaseUserId));
  const request = (quality: string) => fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": `nano_${randomUUID()}` },
    body: JSON.stringify({
      kind: "image", prompt: "Нарисуй большой зелёный квадрат",
      settings: { modelId: "nano-banana-pro-4k", quality },
    }),
  });
  const rejected = await request("high");
  assert.equal(rejected.status, 400);
  const accepted = await request("standard");
  assert.equal(accepted.status, 202);
  const job = await accepted.json() as GenerationResponse;
  assert.equal(job.creditsCost, "6");
  assert.equal(job.settings.modelId, "nano-banana-pro-4k");
  const after = await db.select({ creditsBalance: users.creditsBalance })
    .from(users).where(eq(users.id, databaseUserId));
  assert.equal(after[0].creditsBalance, before[0].creditsBalance - 6);
});

test("routes Nano Banana 2 quality through verified IDs and charges each tier once", async () => {
  const [original] = await db.select({ creditsBalance: users.creditsBalance })
    .from(users).where(eq(users.id, databaseUserId));
  await db.update(users).set({ creditsBalance: 30 }).where(eq(users.id, databaseUserId));
  try {
    for (const [quality, expectedModel, expectedCredits] of [
      ["standard", "nano-banana-2", 3],
      ["medium", "nano-banana-2-2k", 4],
      ["high", "nano-banana-2-4k", 6],
    ] as const) {
      assert.equal(imageProviderModelId("nano-banana-2", quality), expectedModel);
      assert.equal(imageCreditCost("nano-banana-2", quality), expectedCredits);
      const key = `nano2_${randomUUID()}`;
      const request = () => fetch(`${baseUrl}/api/generations`, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key },
        body: JSON.stringify({ kind: "image", prompt: "Красный круг на белом фоне", settings: { modelId: "nano-banana-2", quality } }),
      });
      const accepted = await request();
      assert.equal(accepted.status, 202);
      const job = await accepted.json() as GenerationResponse;
      assert.equal(job.creditsCost, String(expectedCredits));
      assert.equal(job.settings.modelId, "nano-banana-2");
      assert.equal(job.settings.quality, quality);
      assert.equal((await request()).status, 200);
    }
    for (const settings of [
      { modelId: "nano-banana-2", quality: "low" },
      { modelId: "nano-banana-2-4k", quality: "standard" },
    ]) {
      const denied = await fetch(`${baseUrl}/api/generations`, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": `nano2_${randomUUID()}` },
        body: JSON.stringify({ kind: "image", prompt: "Красный круг на белом фоне", settings }),
      });
      assert.equal(denied.status, 400);
    }
    const [after] = await db.select({ creditsBalance: users.creditsBalance })
      .from(users).where(eq(users.id, databaseUserId));
    assert.equal(after.creditsBalance, 17);
  } finally {
    await db.update(users).set({ creditsBalance: original.creditsBalance }).where(eq(users.id, databaseUserId));
  }
});

test("queues source-photo edits for every Nano Banana 2 tier and reserves the matching credits once", async () => {
  const [original] = await db.select({ creditsBalance: users.creditsBalance })
    .from(users).where(eq(users.id, databaseUserId));
  const [source] = await db.insert(mediaAssets).values({
    ownerId: databaseUserId,
    objectPath: `/objects/media/${databaseUserId}/uploaded/${randomUUID()}`,
    contentType: "image/png",
    kind: "image",
    originalName: "source.png",
    sizeBytes: "1024",
    status: "ready",
  }).returning({ id: mediaAssets.id });
  await db.update(users).set({ creditsBalance: 30 }).where(eq(users.id, databaseUserId));
  try {
    let firstJobId = "";
    for (const [quality, cost] of [["standard", 3], ["medium", 4], ["high", 6]] as const) {
      const key = `nano2_edit_${randomUUID()}`;
      const submit = () => fetch(`${baseUrl}/api/generations`, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key },
        body: JSON.stringify({
          kind: "image", prompt: "Добавить звезду на фото", sourceAssetId: source.id,
          settings: { modelId: "nano-banana-2", quality },
        }),
      });
      const response = await submit();
      assert.equal(response.status, 202);
      const job = await response.json() as GenerationResponse & { sourceMedia: { assetId: string; url: string } | null; mediaVariants: unknown[] };
      if (!firstJobId) firstJobId = job.id;
      assert.equal(job.creditsCost, String(cost));
      assert.equal(job.settings.quality, quality);
      assert.equal(job.sourceMedia?.assetId, source.id);
      assert.ok(job.sourceMedia?.url.startsWith("https://"));
      assert.deepEqual(job.mediaVariants, []);
      const [stored] = await db.select().from(generationJobs).where(eq(generationJobs.id, job.id));
      assert.equal(stored.sourceAssetId, source.id);
      const replay = await submit();
      assert.equal(replay.status, 200);
      assert.equal(((await replay.json()) as typeof job).sourceMedia?.assetId, source.id);
    }
    const [result] = await db.insert(mediaAssets).values({
      ownerId: databaseUserId,
      objectPath: `/objects/media/${databaseUserId}/generated/${randomUUID()}`,
      contentType: "image/png",
      kind: "image",
      originalName: "edited.png",
      sizeBytes: "1024",
      status: "ready",
    }).returning({ id: mediaAssets.id });
    await db.update(generationJobs).set({ status: "completed", resultAssetId: result.id })
      .where(eq(generationJobs.id, firstJobId));
    for (const endpoint of ["/api/generations", "/api/feed"]) {
      const response = await fetch(`${baseUrl}${endpoint}`);
      assert.equal(response.status, 200);
      const body = await response.json() as { data: Array<{ id: string; media: { assetId: string }; sourceMedia: { assetId: string; url: string }; mediaVariants: Array<{ assetId: string }> }> };
      const edited = body.data.find((item) => item.id === firstJobId);
      assert.equal(edited?.sourceMedia.assetId, source.id);
      assert.ok(edited?.sourceMedia.url.startsWith("https://"));
      assert.equal(edited?.media.assetId, result.id);
      assert.deepEqual(edited?.mediaVariants.map((media) => media.assetId), [result.id]);
    }
    const deleteSource = await fetch(`${baseUrl}/api/assets/${source.id}`, { method: "DELETE" });
    assert.equal(deleteSource.status, 409);
    const [after] = await db.select({ creditsBalance: users.creditsBalance })
      .from(users).where(eq(users.id, databaseUserId));
    assert.equal(after.creditsBalance, 17);
  } finally {
    await db.update(users).set({ creditsBalance: original.creditsBalance }).where(eq(users.id, databaseUserId));
  }
});

test("routes Nano Banana edits as multipart bytes, not ignored image_url on generations", async () => {
  const received: Array<{ path: string; contentType: string; body: string }> = [];
  const provider = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    received.push({
      path: req.url ?? "",
      contentType: req.headers["content-type"] ?? "",
      body: Buffer.concat(chunks).toString("latin1"),
    });
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ data: [{ b64_json: "aGVsbG8=" }] }));
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("Provider mock did not listen");
  const originalBaseUrl = process.env.APINET_BASE_URL;
  process.env.APINET_BASE_URL = `http://127.0.0.1:${address.port}`;
  try {
    const image = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00]);
    for (const model of ["nano-banana-pro-4k", "nano-banana-2", "nano-banana-2-2k", "nano-banana-2-4k"]) {
      await createApinetMediaGeneration({
        kind: "image", model, prompt: "Add a star",
        referenceImage: { contentType: "image/png", data: image },
      });
    }
    await createApinetMediaGeneration({
      kind: "image", model: "nano-banana-pro-4k", prompt: "Add a star",
    });
    for (const [index, model] of ["nano-banana-pro-4k", "nano-banana-2", "nano-banana-2-2k", "nano-banana-2-4k"].entries()) {
      assert.equal(received[index].path, "/images/edits");
      assert.match(received[index].contentType, /^multipart\/form-data; boundary=/);
      assert.match(received[index].body, /name="image"; filename="source.png"/);
      assert.match(received[index].body, new RegExp(`name="model"\\r\\n\\r\\n${model}`));
      assert.doesNotMatch(received[index].body, /name="quality"/);
    }
    assert.equal(received[4].path, "/images/generations");
    assert.equal(received[4].contentType, "application/json");
    assert.equal(JSON.parse(received[4].body).image_url, undefined);
    assert.equal(JSON.parse(received[4].body).quality, undefined);
  } finally {
    process.env.APINET_BASE_URL = originalBaseUrl;
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
});

test("persists a selected video duration and its routed model", async () => {
  const response = await fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": `generation_${randomUUID()}`,
    },
    body: JSON.stringify({
      project: { title: "Настройки видео" },
      kind: "video",
      prompt: "Сделай короткий динамичный ролик",
      settings: { durationSeconds: 10 },
    }),
  });
  const body = await response.json() as GenerationResponse;
  assert.equal(response.status, 202);
  assert.deepEqual(body.settings, { durationSeconds: 10, modelId: APINET_SEEDANCE_MODEL_ID });

  const [storedJob] = await db
    .select({ settings: generationJobs.settings })
    .from(generationJobs)
    .where(eq(generationJobs.id, body.id));
  assert.deepEqual(storedJob.settings, { durationSeconds: 10, modelId: APINET_SEEDANCE_MODEL_ID });
});

test("accepts APInet Seedance 2.5 for text-to-video without source assets", async () => {
  const textResponse = await fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": `generation_${randomUUID()}`,
    },
    body: JSON.stringify({
      kind: "video",
      prompt: "Сделай динамичный ролик с синхронным звуком",
      settings: { durationSeconds: 5, resolution: "720p", modelId: APINET_SEEDANCE_MODEL_ID },
    }),
  });
  const textBody = await textResponse.json() as GenerationResponse;
  assert.equal(textResponse.status, 202);
  assert.deepEqual(textBody.settings, {
    durationSeconds: 5,
    resolution: "720p",
    modelId: APINET_SEEDANCE_MODEL_ID,
  });
});

test("rejects every video reference role before charging while APInet silently ignores media inputs", async () => {
  const [before] = await db.select({ creditsBalance: users.creditsBalance })
    .from(users).where(eq(users.id, databaseUserId));
  const roles = [
    { sourceAssetId: randomUUID() },
    { settings: { frameImageAssetIds: [randomUUID()] } },
    { settings: { referenceImageAssetIds: [randomUUID()] } },
    { settings: { referenceVideoAssetIds: [randomUUID()] } },
    { settings: { referenceAudioAssetIds: [randomUUID()] } },
  ];
  for (const input of roles) {
    const response = await fetch(`${baseUrl}/api/generations`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `generation_${randomUUID()}`,
      },
      body: JSON.stringify({
        kind: "video",
        prompt: "Не создавать видео без учёта референса",
        ...input,
        settings: { durationSeconds: 5, modelId: APINET_SEEDANCE_MODEL_ID, ...input.settings },
      }),
    });
    assert.equal(response.status, 400);
  }
  const [after] = await db.select({ creditsBalance: users.creditsBalance })
    .from(users).where(eq(users.id, databaseUserId));
  assert.equal(after.creditsBalance, before.creditsBalance);
});

test("does not reserve credits when APInet Seedance is disabled or APInet is not configured", async () => {
  const [before] = await db.select({ creditsBalance: users.creditsBalance })
    .from(users).where(eq(users.id, databaseUserId));
  await db.update(aiModels)
    .set({ enabled: false })
    .where(eq(aiModels.providerModelId, APINET_SEEDANCE_MODEL_ID));
  try {
    const disabledResponse = await fetch(`${baseUrl}/api/generations`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `generation_${randomUUID()}`,
      },
      body: JSON.stringify({
        kind: "video",
        prompt: "Отключённая модель не должна списывать кредиты",
        settings: { durationSeconds: 5, resolution: "720p", modelId: APINET_SEEDANCE_MODEL_ID },
      }),
    });
    assert.equal(disabledResponse.status, 503);
  } finally {
    await db.update(aiModels)
      .set({ enabled: true })
      .where(eq(aiModels.providerModelId, APINET_SEEDANCE_MODEL_ID));
  }

  delete process.env.APINET_API_KEY;
  try {
    const missingKeyResponse = await fetch(`${baseUrl}/api/generations`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `generation_${randomUUID()}`,
      },
      body: JSON.stringify({
        kind: "video",
        prompt: "Без ключа задача не должна попасть в очередь",
        settings: { durationSeconds: 5, resolution: "720p", modelId: APINET_SEEDANCE_MODEL_ID },
      }),
    });
    assert.equal(missingKeyResponse.status, 503);
  } finally {
    process.env.APINET_API_KEY = "test-apinet-key";
  }

  const [after] = await db.select({ creditsBalance: users.creditsBalance })
    .from(users).where(eq(users.id, databaseUserId));
  assert.equal(after.creditsBalance, before.creditsBalance);
});

test("keeps APInet Seedance unavailable when generation is explicitly disabled", async () => {
  const before = await db.select({ creditsBalance: users.creditsBalance })
    .from(users).where(eq(users.id, databaseUserId)).limit(1);
  process.env.MEDUHA_GENERATION_ENABLED = "false";
  try {
    const response = await fetch(`${baseUrl}/api/generations`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `generation_${randomUUID()}`,
      },
      body: JSON.stringify({
        project: { title: "Недоступное видео" },
        kind: "video",
        prompt: "Не создавать задачу без канала",
        settings: { durationSeconds: 5, modelId: APINET_SEEDANCE_MODEL_ID },
      }),
    });
    const body = await response.json() as { code?: string };
    assert.equal(response.status, 503);
    assert.equal(body.code, "VIDEO_GENERATION_UNAVAILABLE");
    const after = await db.select({ creditsBalance: users.creditsBalance })
      .from(users).where(eq(users.id, databaseUserId)).limit(1);
    assert.equal(after[0]?.creditsBalance, before[0]?.creditsBalance);
  } finally {
    process.env.MEDUHA_GENERATION_ENABLED = "true";
  }
});

test("keeps music unavailable without reserving a credit when disabled", async () => {
  process.env.MEDUHA_MUSIC_ENABLED = "false";
  try {
  const [before] = await db.select({ creditsBalance: users.creditsBalance })
    .from(users).where(eq(users.id, databaseUserId));
  const response = await fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": `generation_${randomUUID()}`,
    },
    body: JSON.stringify({
      kind: "music",
      prompt: "Создай мягкий вечерний трек",
      settings: { genre: "lo-fi" },
    }),
  });
  assert.equal(response.status, 503);
  const body = await response.json() as { code?: string };
  assert.equal(body.code, "MUSIC_GENERATION_UNAVAILABLE");
  const [after] = await db.select({ creditsBalance: users.creditsBalance })
    .from(users).where(eq(users.id, databaseUserId));
  assert.equal(after.creditsBalance, before.creditsBalance);
  } finally {
    delete process.env.MEDUHA_MUSIC_ENABLED;
  }
});

test("queues Suno music once with selected style and vocals, rejecting source media", async () => {
  await db.update(users).set({ creditsBalance: 20 }).where(eq(users.id, databaseUserId));
  const key = `music_${randomUUID()}`;
  const request = {
    kind: "music",
    prompt: "Нежная поп-мелодия о летнем вечере",
    settings: { genre: "cinematic-pop", instrumental: false },
  };
  const submit = () => fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": key },
    body: JSON.stringify(request),
  });
  const first = await submit();
  assert.equal(first.status, 202);
  const created = await first.json() as GenerationResponse;
  assert.equal(created.settings.modelId, "suno_music");
  assert.deepEqual(created.settings, { ...request.settings, modelId: "suno_music" });
  assert.equal(created.creditsCost, "3");
  const second = await submit();
  assert.equal(second.status, 200);
  assert.equal((await second.json() as GenerationResponse).id, created.id);
  const [balance] = await db.select({ creditsBalance: users.creditsBalance })
    .from(users).where(eq(users.id, databaseUserId));
  assert.equal(balance.creditsBalance, 17);

  const unsupportedSource = await fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": `music_${randomUUID()}` },
    body: JSON.stringify({ ...request, sourceAssetId: randomUUID() }),
  });
  assert.equal(unsupportedSource.status, 400);
});

test("returns both finished music variants in history, feed, and idempotent replay", async () => {
  const key = `music_variants_${randomUUID()}`;
  const request = {
    kind: "music",
    prompt: "Две версии тихой мелодии",
    settings: { genre: "lo-fi", instrumental: true },
  };
  const submit = () => fetch(`${baseUrl}/api/generations`, {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": key },
    body: JSON.stringify(request),
  });
  const first = await submit();
  assert.equal(first.status, 202);
  const created = await first.json() as GenerationResponse & { mediaVariants: unknown[] };
  assert.deepEqual(created.mediaVariants, []);
  const assets = await db.insert(mediaAssets).values([1, 2].map((variant) => ({
    ownerId: databaseUserId,
    objectPath: `/objects/media/${databaseUserId}/generated/${randomUUID()}`,
    contentType: "audio/mpeg",
    originalName: `variant-${variant}.mp3`,
    sizeBytes: "1024",
    kind: "audio",
    status: "ready",
  }))).returning({ id: mediaAssets.id });
  await db.update(generationJobs).set({
    status: "completed",
    resultAssetId: assets[0].id,
    secondResultAssetId: assets[1].id,
  }).where(eq(generationJobs.id, created.id));

  for (const endpoint of ["/api/generations", "/api/feed"]) {
    const response = await fetch(`${baseUrl}${endpoint}`);
    assert.equal(response.status, 200);
    const body = await response.json() as { data: Array<{ id: string; media: { assetId: string }; mediaVariants: Array<{ assetId: string; url: string }> }> };
    const job = body.data.find((item) => item.id === created.id);
    assert.deepEqual(job?.mediaVariants.map((media) => media.assetId), assets.map((asset) => asset.id));
    assert.equal(job?.media.assetId, assets[0].id);
    assert.ok(job?.mediaVariants.every((media) => media.url.startsWith("https://")));
  }
  const replay = await submit();
  assert.equal(replay.status, 200);
  const replayed = await replay.json() as { mediaVariants: Array<{ assetId: string }> };
  assert.deepEqual(replayed.mediaVariants.map((media) => media.assetId), assets.map((asset) => asset.id));
  const ledger = await db.select().from(creditLedger).where(and(
    eq(creditLedger.userId, databaseUserId),
    eq(creditLedger.referenceId, created.id),
  ));
  assert.equal(ledger.length, 1);
});

test("returns a claimed job's reserved credits exactly once after a terminal worker failure", async () => {
  const [refundUser] = await db.insert(users)
    .values({ clerkUserId: `refund_${randomUUID()}`, creditsBalance: 6 })
    .returning({ id: users.id });
  const claimToken = randomUUID();
  const [job] = await db.insert(generationJobs).values({
    ownerId: refundUser.id,
    kind: "image",
    prompt: "Тест финальной ошибки",
    settings: { quality: "standard", modelId: "gpt-image-2" },
    status: "running",
    creditsCost: "2",
    idempotencyKey: `refund_${randomUUID()}`,
    claimToken,
    claimedAt: new Date(),
    attemptCount: "1",
  }).returning();

  await Promise.all([
    finalizeGenerationFailure(job, "provider_unavailable"),
    finalizeGenerationFailure(job, "provider_unavailable"),
  ]);

  const [updatedJob] = await db.select({
    status: generationJobs.status,
    failureCode: generationJobs.failureCode,
  }).from(generationJobs).where(eq(generationJobs.id, job.id));
  const [updatedUser] = await db.select({ creditsBalance: users.creditsBalance })
    .from(users).where(eq(users.id, refundUser.id));
  const refunds = await db.select().from(creditLedger).where(and(
    eq(creditLedger.userId, refundUser.id),
    eq(creditLedger.reason, "generation_refund"),
    eq(creditLedger.referenceId, job.id),
  ));

  assert.equal(updatedJob.status, "failed");
  assert.equal(updatedJob.failureCode, "provider_unavailable");
  assert.equal(updatedUser.creditsBalance, 8);
  assert.equal(refunds.length, 1);
  assert.equal(refunds[0].amount, 2);
  await db.delete(users).where(eq(users.id, refundUser.id));
});

test("parses synchronous and asynchronous APInet media response fixtures without treating a terminal task as pending", () => {
  assert.deepEqual(parseApinetMediaResult({
    data: [{ b64_json: "aGVsbG8=", mime_type: "image/png", id: "image-request" }],
  }, 200), {
    state: "completed",
    providerTaskId: "image-request",
    contentType: "image/png",
    base64Data: "aGVsbG8=",
    downloadUrl: null,
  });
  assert.deepEqual(parseApinetMediaResult({
    id: "video-task",
    status: "queued",
  }, 202), {
    state: "pending",
    providerTaskId: "video-task",
    contentType: null,
    base64Data: null,
    downloadUrl: null,
  });
  assert.deepEqual(parseApinetMediaResult({
    data: {
      id: "video-task",
      status: "completed",
      output: { video_url: "https://apinet.cloud/media/video.mp4", content_type: "video/mp4" },
    },
  }, 200), {
    state: "completed",
    providerTaskId: "video-task",
    contentType: "video/mp4",
    base64Data: null,
    downloadUrl: "https://apinet.cloud/media/video.mp4",
  });
  assert.deepEqual(parseApinetMediaResult({
    data: {
      task_id: "seedance-task-success",
      status: "SUCCESS",
      data: {
        outputs: { video_url: "https://cdn.together.ai/generated/video.mp4" },
      },
    },
  }, 200), {
    state: "completed",
    providerTaskId: "seedance-task-success",
    contentType: null,
    base64Data: null,
    downloadUrl: "https://cdn.together.ai/generated/video.mp4",
  });
  assert.deepEqual(parseApinetMediaResult({
    data: {
      task_id: "seedance-task-pending",
      status: "IN_PROGRESS",
    },
  }, 200), {
    state: "pending",
    providerTaskId: "seedance-task-pending",
    contentType: null,
    base64Data: null,
    downloadUrl: null,
  });
  assert.throws(
    () => parseApinetMediaResult({ id: "broken-task", status: "completed" }, 200),
    (error: unknown) => error instanceof ApinetError && error.providerCode === "AI_PROVIDER_INVALID_RESPONSE",
  );
});

test("keeps APInet and Together media host overrides isolated and rejects untrusted redirects", async () => {
  process.env.APINET_MEDIA_HOSTS = "private-apinet.example";
  process.env.TOGETHER_MEDIA_HOSTS = "private-together.example";
  try {
    assert.equal(isAllowedMediaUrl(new URL("https://private-apinet.example/file"), "apinet"), true);
    assert.equal(isAllowedMediaUrl(new URL("https://apinet.cloud/file"), "apinet"), false);
    assert.equal(isAllowedMediaUrl(new URL("https://private-together.example/file"), "together"), true);
    assert.equal(isAllowedMediaUrl(new URL("https://cdn.together.ai/file"), "together"), false);
    assert.equal(isAllowedMediaUrl(new URL("https://private-apinet.example/file"), "together"), false);
    assert.equal(isAllowedMediaUrl(new URL("https://api.together.ai/generated/video.mp4"), "apinet-seedance"), true);
    assert.equal(isAllowedMediaUrl(new URL("https://cdn.together.ai/generated/video.mp4"), "apinet-seedance"), false);
    assert.equal(isAllowedMediaUrl(new URL("https://apinet.cloud/media/video.mp4"), "apinet-seedance"), false);
    assert.equal(isAllowedMediaUrl(new URL("https://private-apinet.example/file"), "apinet-seedance"), false);
    assert.equal(isAllowedMediaUrl(new URL("https://private-together.example/file"), "apinet-seedance"), false);
    assert.equal(isAllowedMediaUrl(new URL("https://video.together.ai/generated/video.mp4"), "apinet-seedance"), false);

    const originalFetch = globalThis.fetch;
    let requests = 0;
    globalThis.fetch = async () => {
      requests += 1;
      return new Response(null, {
        status: 302,
        headers: { location: "https://cdn.together.ai/untrusted.mp4" },
      });
    };
    try {
      await assert.rejects(
        () => materializeProviderResult({
          state: "completed",
          providerTaskId: "redirect-task",
          contentType: "video/mp4",
          base64Data: null,
          downloadUrl: "https://api.together.ai/video.mp4",
        }, "video", new AbortController().signal, "apinet-seedance"),
        (error: unknown) => error instanceof ApinetError
          && error.providerCode === "AI_PROVIDER_INVALID_RESPONSE",
      );
      assert.equal(requests, 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  } finally {
    delete process.env.APINET_MEDIA_HOSTS;
    delete process.env.TOGETHER_MEDIA_HOSTS;
  }
});

test("rejects terminal Together responses without usable output", () => {
  assert.throws(
    () => parseTogetherVideoResult({ id: "failed-task", status: "failed" }, 200),
    (error: unknown) => error instanceof ApinetError && error.providerCode === "AI_PROVIDER_MEDIA_FAILED",
  );
  assert.throws(
    () => parseTogetherVideoResult({ id: "empty-task", status: "completed", outputs: {} }, 200),
    (error: unknown) => error instanceof ApinetError && error.providerCode === "AI_PROVIDER_INVALID_RESPONSE",
  );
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
  assert.deepEqual(legacyBody.settings, { durationSeconds: 5, modelId: APINET_SEEDANCE_MODEL_ID });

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

  for (const size of ["0x0", "0x1024", "16x0", "1023x1024"]) {
    const invalidSize = await fetch(`${baseUrl}/api/generations`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `generation_${randomUUID()}`,
      },
      body: JSON.stringify({
        kind: "image",
        prompt: "Размер изображения должен быть положительным и кратным 16",
        settings: { modelId: "gpt-image-2", quality: "auto", size },
      }),
    });
    assert.equal(invalidSize.status, 400, `Invalid image size ${size} must be rejected`);
  }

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
  assert.deepEqual(
    generationsBody.data.find((job) => job.id === legacyJob.id)?.settings,
    { durationSeconds: 5, modelId: APINET_SEEDANCE_MODEL_ID },
  );

  const feedResponse = await fetch(`${baseUrl}/api/feed`);
  const feedBody = await feedResponse.json() as { data: Array<GenerationResponse> };
  assert.equal(feedResponse.status, 200);
  assert.deepEqual(
    feedBody.data.find((job) => job.id === legacyJob.id)?.settings,
    { durationSeconds: 5, modelId: APINET_SEEDANCE_MODEL_ID },
  );
});
