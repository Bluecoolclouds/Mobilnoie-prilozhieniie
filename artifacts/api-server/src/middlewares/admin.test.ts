import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { after, before, test } from "node:test";
import { eq, inArray } from "drizzle-orm";
import express, {
  type Request,
  type RequestHandler,
} from "express";
import { type Storage } from "@google-cloud/storage";
import sharp from "sharp";
import { adminBootstrap, db, pool, videoTemplates } from "@workspace/db";
import {
  attemptAdminBootstrap,
  isBootstrapCodeConfigured,
  isBootstrapCodeValid,
} from "./admin";
import adminRouter from "../routes/admin";
import { setObjectStorageClientForTests } from "../lib/objectStorage";

const testSlotId = Number(process.env.ADMIN_BOOTSTRAP_TEST_SLOT_ID);
const expectedCode = "test-bootstrap-code-with-at-least-sixteen-characters";
let server: Server;
let baseUrl: string;
const previousBootstrapCode = process.env.ADMIN_BOOTSTRAP_TOKEN;
const previousAdminIds = process.env.ADMIN_CLERK_USER_IDS;
const createdTemplateIds: string[] = [];
const storedObjects = new Map<string, { data: Buffer; contentType: string }>();
const objectDeletionFailures = new Set<string>();
const loggedErrors: Array<{ data: unknown; message?: string }> = [];

const objectStorageClient = {
  bucket: () => ({
    file: (name: string) => ({
      exists: async () => [storedObjects.has(name)],
      getMetadata: async () => {
        const object = storedObjects.get(name);
        if (!object) throw new Error(`Missing test object: ${name}`);
        return [{ size: String(object.data.byteLength), contentType: object.contentType }];
      },
      download: async () => {
        const object = storedObjects.get(name);
        if (!object) throw new Error(`Missing test object: ${name}`);
        return [object.data];
      },
      save: async (data: Uint8Array, options: { metadata?: { contentType?: string } }) => {
        storedObjects.set(name, {
          data: Buffer.from(data),
          contentType: options.metadata?.contentType ?? "",
        });
      },
      delete: async () => {
        if (objectDeletionFailures.has(name)) {
          throw new Error(`Test deletion failure: ${name}`);
        }
        storedObjects.delete(name);
      },
    }),
  }),
} as unknown as Storage;

function objectName(objectPath: string): string {
  return `private/${objectPath.replace(/^\/objects\//, "")}`;
}

function uploadPath(userId: string): string {
  return `/objects/media/admin-template-${userId}/uploads/${randomUUID()}`;
}

function putTestObject(objectPath: string, data: Buffer, contentType: string): void {
  storedObjects.set(objectName(objectPath), { data, contentType });
}

function templateBody(userId: string, poster: Record<string, string> | undefined) {
  const videoPath = uploadPath(userId);
  const sourcePath = uploadPath(userId);
  putTestObject(videoPath, Buffer.from("test mp4"), "video/mp4");
  putTestObject(sourcePath, Buffer.from("source image"), "image/png");
  return {
    title: `Template ${randomUUID()}`,
    prompt: "Create a test clip",
    status: "draft",
    video: {
      objectPath: videoPath,
      originalName: "clip.mp4",
      contentType: "video/mp4",
      sizeBytes: "1",
    },
    ...(poster ? { poster } : {}),
    sourceImages: [{
      objectPath: sourcePath,
      originalName: "source.png",
      contentType: "image/png",
      sizeBytes: "1",
    }],
  };
}

async function clearTestSlot(): Promise<void> {
  await db.delete(adminBootstrap).where(eq(adminBootstrap.id, testSlotId));
}

const attachTestAuth: RequestHandler = (req, _res, next) => {
  const userId = req.header("x-test-clerk-user") ?? `test_${randomUUID()}`;
  req.id = req.header("x-test-request-id") ?? randomUUID();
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
  (req as unknown as { log: { error: (data: unknown, message?: string) => void; warn: () => void } }).log = {
    error: (data, message) => {
      loggedErrors.push({ data, message });
    },
    warn: () => undefined,
  };
  next();
};

async function request(
  path: string,
  userId: string,
  options: RequestInit = {},
): Promise<Response> {
  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      "x-test-clerk-user": userId,
      ...options.headers,
    },
  });
}

before(async () => {
  assert.equal(Number.isInteger(testSlotId), true);
  process.env.ADMIN_BOOTSTRAP_TOKEN = expectedCode;
  delete process.env.ADMIN_CLERK_USER_IDS;
  process.env.PRIVATE_OBJECT_DIR = "/test-bucket/private";
  setObjectStorageClientForTests(objectStorageClient);
  await clearTestSlot();

  const app = express();
  app.use(express.json());
  app.use(attachTestAuth);
  app.use("/api", adminRouter);
  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Test server did not expose a TCP address");
  }
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (createdTemplateIds.length > 0) {
    await db.delete(videoTemplates).where(inArray(videoTemplates.id, createdTemplateIds));
  }
  setObjectStorageClientForTests(null);
  storedObjects.clear();
  objectDeletionFailures.clear();
  loggedErrors.length = 0;
  delete process.env.PRIVATE_OBJECT_DIR;
  await clearTestSlot();
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  if (previousBootstrapCode === undefined) {
    delete process.env.ADMIN_BOOTSTRAP_TOKEN;
  } else {
    process.env.ADMIN_BOOTSTRAP_TOKEN = previousBootstrapCode;
  }
  if (previousAdminIds === undefined) {
    delete process.env.ADMIN_CLERK_USER_IDS;
  } else {
    process.env.ADMIN_CLERK_USER_IDS = previousAdminIds;
  }
  await pool.end();
});

test("keeps an ordinary authenticated user out until the protected code is submitted", async () => {
  const regularUserId = `regular_${randomUUID()}`;
  const overview = await request("/api/admin/overview", regularUserId);
  assert.equal(overview.status, 428);

  const deniedClaim = await request("/api/admin/bootstrap", regularUserId, {
    method: "POST",
    body: JSON.stringify({ code: "wrong-bootstrap-code-with-at-least-sixteen-characters" }),
  });
  assert.equal(deniedClaim.status, 403);

  const assigned = await db
    .select()
    .from(adminBootstrap)
    .where(eq(adminBootstrap.id, testSlotId));
  assert.equal(assigned.length, 0);
});

test("persists the approved claimant and denies other authenticated users", async () => {
  const administratorId = `admin_${randomUUID()}`;

  const claim = await request("/api/admin/bootstrap", administratorId, {
    method: "POST",
    body: JSON.stringify({ code: expectedCode }),
  });
  assert.equal(claim.status, 200);
  assert.deepEqual(await claim.json(), { status: "granted" });

  assert.equal((await request("/api/admin/overview", administratorId)).status, 200);
  assert.equal((await request("/api/admin/overview", `regular_${randomUUID()}`)).status, 403);

  const [assigned] = await db
    .select({ clerkUserId: adminBootstrap.clerkUserId })
    .from(adminBootstrap)
    .where(eq(adminBootstrap.id, testSlotId));
  assert.equal(assigned?.clerkUserId, administratorId);
});

test("gives an explicit allowlist precedence over a prior bootstrap claim", async () => {
  const allowlistedUserId = `allowlisted_${randomUUID()}`;
  process.env.ADMIN_CLERK_USER_IDS = allowlistedUserId;

  assert.equal((await request("/api/admin/overview", allowlistedUserId)).status, 200);
  assert.equal((await request("/api/admin/overview", `other_${randomUUID()}`)).status, 403);
  assert.equal(
    (await request("/api/admin/bootstrap", allowlistedUserId, {
      method: "POST",
      body: JSON.stringify({ code: expectedCode }),
    })).status,
    409,
  );

  delete process.env.ADMIN_CLERK_USER_IDS;
});


test("allows exactly one concurrent correct-code claim", async () => {
  await clearTestSlot();
  const userIds = Array.from({ length: 6 }, () => `admin_${randomUUID()}`);
  const results = await Promise.all(userIds.map((userId) => (
    attemptAdminBootstrap({
      userId,
      submittedCode: expectedCode,
      expectedCode,
      slotId: testSlotId,
    })
  )));

  assert.equal(results.filter((result) => result === "granted").length, 1);
  assert.equal(results.filter((result) => result === "claimed-by-another-user").length, 5);

  const [assigned] = await db
    .select({ clerkUserId: adminBootstrap.clerkUserId })
    .from(adminBootstrap)
    .where(eq(adminBootstrap.id, testSlotId));
  assert.ok(assigned);
  assert.ok(userIds.includes(assigned.clerkUserId));
});

test("uses exact, length-safe bootstrap code comparisons", () => {
  assert.equal(isBootstrapCodeValid(expectedCode, expectedCode), true);
  assert.equal(isBootstrapCodeValid(`${expectedCode}x`, expectedCode), false);
  assert.equal(isBootstrapCodeValid("short", expectedCode), false);
  assert.equal(isBootstrapCodeValid("wrong-bootstrap-code-with-at-least-sixteen-characters", expectedCode), false);
});

test("requires the protected configuration to use the same supported length", () => {
  assert.equal(isBootstrapCodeConfigured("short"), false);
  assert.equal(isBootstrapCodeConfigured(expectedCode), true);
  assert.equal(isBootstrapCodeConfigured("x".repeat(128)), true);
  assert.equal(isBootstrapCodeConfigured("x".repeat(129)), false);
});

test("returns a clear validation error for a short submitted code without exposing the secret", async () => {
  await clearTestSlot();
  const response = await request("/api/admin/bootstrap", `regular_${randomUUID()}`, {
    method: "POST",
    body: JSON.stringify({ code: "short" }),
  });

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: "Код должен содержать от 16 до 128 символов",
  });
});

test("treats a malformed protected configuration as unavailable", async () => {
  await clearTestSlot();
  process.env.ADMIN_BOOTSTRAP_TOKEN = "short";
  const userId = `regular_${randomUUID()}`;

  assert.equal((await request("/api/admin/overview", userId)).status, 503);
  assert.equal(
    (await request("/api/admin/bootstrap", userId, {
      method: "POST",
      body: JSON.stringify({ code: expectedCode }),
    })).status,
    503,
  );

  process.env.ADMIN_BOOTSTRAP_TOKEN = expectedCode;
});

test("reports missing bootstrap configuration without exposing a claim path", async () => {
  await clearTestSlot();
  delete process.env.ADMIN_BOOTSTRAP_TOKEN;
  const userId = `regular_${randomUUID()}`;

  const overview = await request("/api/admin/overview", userId);
  assert.equal(overview.status, 503);
  assert.equal(
    (await overview.json() as { type: string }).type,
    "https://meduha.app/problems/admin-not-configured",
  );

  const bootstrap = await request("/api/admin/bootstrap", userId, {
    method: "POST",
    body: JSON.stringify({ code: expectedCode }),
  });
  assert.equal(bootstrap.status, 503);

  process.env.ADMIN_BOOTSTRAP_TOKEN = expectedCode;
});

test("rejects creating a video template without a poster", async () => {
  const userId = `template_admin_${randomUUID()}`;
  process.env.ADMIN_CLERK_USER_IDS = userId;

  const response = await request("/api/admin/video-templates", userId, {
    method: "POST",
    body: JSON.stringify(templateBody(userId, undefined)),
  });

  assert.equal(response.status, 400);
  delete process.env.ADMIN_CLERK_USER_IDS;
});

test("rejects video and unsupported MIME types as a poster", async () => {
  const userId = `template_admin_${randomUUID()}`;
  process.env.ADMIN_CLERK_USER_IDS = userId;

  for (const contentType of ["video/mp4", "image/gif"]) {
    const posterPath = uploadPath(userId);
    const response = await request("/api/admin/video-templates", userId, {
      method: "POST",
      body: JSON.stringify(templateBody(userId, {
        objectPath: posterPath,
        originalName: contentType === "video/mp4" ? "poster.mp4" : "poster.gif",
        contentType,
        sizeBytes: "1",
      })),
    });
    assert.equal(response.status, 400);
  }

  delete process.env.ADMIN_CLERK_USER_IDS;
});

test("rejects a poster path whose object was never uploaded", async () => {
  const userId = `template_admin_${randomUUID()}`;
  process.env.ADMIN_CLERK_USER_IDS = userId;
  const missingPosterPath = uploadPath(userId);

  const response = await request("/api/admin/video-templates", userId, {
    method: "POST",
    body: JSON.stringify(templateBody(userId, {
      objectPath: missingPosterPath,
      originalName: "missing.png",
      contentType: "image/png",
      sizeBytes: "1",
    })),
  });

  assert.equal(response.status, 400);
  delete process.env.ADMIN_CLERK_USER_IDS;
});

test("downscales a large uploaded poster and persists the optimized object in the response and database", async () => {
  const userId = `template_admin_${randomUUID()}`;
  process.env.ADMIN_CLERK_USER_IDS = userId;
  const posterPath = uploadPath(userId);
  const posterData = await sharp({
    create: {
      width: 2160,
      height: 2700,
      channels: 3,
      background: { r: 120, g: 40, b: 200 },
    },
  }).png().toBuffer();
  putTestObject(posterPath, posterData, "image/png");

  const response = await request("/api/admin/video-templates", userId, {
    method: "POST",
    body: JSON.stringify(templateBody(userId, {
      objectPath: posterPath,
      originalName: "cover.png",
      contentType: "image/png",
      sizeBytes: "1",
    })),
  });
  assert.equal(response.status, 201);
  const body = await response.json() as {
    id: string;
    poster: {
      objectPath: string;
      originalName: string;
      contentType: string;
      sizeBytes: string;
    };
  };
  createdTemplateIds.push(body.id);

  const [created] = await db.select().from(videoTemplates)
    .where(eq(videoTemplates.id, body.id)).limit(1);
  assert.ok(created);
  assert.notEqual(body.poster.objectPath, posterPath);
  assert.equal(body.poster.contentType, "image/webp");
  assert.equal(body.poster.originalName, "cover.webp");
  assert.deepEqual(body.poster, created.poster);
  assert.equal(created.poster.contentType, "image/webp");
  assert.equal(created.poster.originalName, "cover.webp");
  assert.match(created.poster.objectPath, new RegExp(
    `^/objects/media/admin-template-${userId}/posters/[0-9a-f-]+\\.webp$`,
  ));
  assert.equal(Number(created.poster.sizeBytes) > 0, true);
  const storedPoster = storedObjects.get(objectName(created.poster.objectPath));
  assert.ok(storedPoster);
  assert.equal(storedPoster.contentType, "image/webp");
  assert.equal(created.poster.sizeBytes, String(storedPoster.data.byteLength));
  const optimizedMetadata = await sharp(storedPoster.data).metadata();
  assert.equal(optimizedMetadata.format, "webp");
  assert.equal((optimizedMetadata.width ?? 0) <= 1080, true);
  assert.equal((optimizedMetadata.height ?? 0) <= 1350, true);
  assert.equal(storedObjects.has(objectName(posterPath)), false);
  assert.equal(storedObjects.has(objectName(created.video.objectPath)), true);
  assert.equal(
    created.sourceImages.every((asset) =>
      storedObjects.has(objectName(asset.objectPath))
    ),
    true,
  );

  delete process.env.ADMIN_CLERK_USER_IDS;
});

test("removes every unsaved template object without replacing the persistence error", async () => {
  const userId = `template_admin_${randomUUID()}`;
  process.env.ADMIN_CLERK_USER_IDS = userId;
  const posterPath = uploadPath(userId);
  const posterData = await sharp({
    create: {
      width: 640,
      height: 800,
      channels: 3,
      background: { r: 30, g: 90, b: 140 },
    },
  }).png().toBuffer();
  putTestObject(posterPath, posterData, "image/png");
  objectDeletionFailures.add(objectName(posterPath));
  const requestBody = templateBody(userId, {
    objectPath: posterPath,
    originalName: "cleanup.png",
    contentType: "image/png",
    sizeBytes: "1",
  });

  const response = await request("/api/admin/video-templates", userId, {
    method: "POST",
    body: JSON.stringify(requestBody),
  });
  assert.equal(response.status, 500);

  const matchingTemplates = await db.select({ id: videoTemplates.id })
    .from(videoTemplates)
    .where(eq(videoTemplates.title, requestBody.title));
  assert.equal(matchingTemplates.length, 0);
  assert.equal(storedObjects.has(objectName(posterPath)), true);
  assert.equal(storedObjects.has(objectName(requestBody.video.objectPath)), false);
  assert.equal(
    requestBody.sourceImages.every((asset) =>
      !storedObjects.has(objectName(asset.objectPath))
    ),
    true,
  );
  assert.equal(
    [...storedObjects.keys()].some((name) =>
      name.startsWith(`private/media/admin-template-${userId}/posters/`)
    ),
    false,
  );

  objectDeletionFailures.delete(objectName(posterPath));
  delete process.env.ADMIN_CLERK_USER_IDS;
});

test("logs safe metadata for every failed template compensation delete", async () => {
  const userId = `template_admin_${randomUUID()}`;
  const requestId = `request_${randomUUID()}`;
  process.env.ADMIN_CLERK_USER_IDS = userId;
  const posterPath = uploadPath(userId);
  const posterData = await sharp({
    create: {
      width: 640,
      height: 800,
      channels: 3,
      background: { r: 80, g: 120, b: 160 },
    },
  }).png().toBuffer();
  putTestObject(posterPath, posterData, "image/png");
  const requestBody = templateBody(userId, {
    objectPath: posterPath,
    originalName: "private-cleanup-name.png",
    contentType: "image/png",
    sizeBytes: "1",
  });
  const failedCleanupObjects = [
    { objectPath: posterPath, objectType: "uploaded_poster" },
    { objectPath: requestBody.video.objectPath, objectType: "video" },
    { objectPath: requestBody.sourceImages[0].objectPath, objectType: "source_image" },
  ] as const;
  for (const { objectPath } of failedCleanupObjects) {
    objectDeletionFailures.add(objectName(objectPath));
  }
  loggedErrors.length = 0;

  const response = await request("/api/admin/video-templates", userId, {
    method: "POST",
    headers: { "x-test-request-id": requestId },
    body: JSON.stringify(requestBody),
  });
  assert.equal(response.status, 500);

  assert.deepEqual(
    loggedErrors.map((entry) => entry.data).sort((left, right) =>
      String((left as { objectType?: string }).objectType).localeCompare(
        String((right as { objectType?: string }).objectType),
      )
    ),
    failedCleanupObjects.map(({ objectType }) => ({
      event: "template_compensation_delete_failed",
      objectType,
      requestId,
      errorType: "Error",
    })).sort((left, right) => left.objectType.localeCompare(right.objectType)),
  );
  assert.equal(
    loggedErrors.every((entry) => entry.message === "Template compensation delete failed"),
    true,
  );
  const serializedEvents = JSON.stringify(loggedErrors);
  for (const { objectPath } of failedCleanupObjects) {
    assert.equal(serializedEvents.includes(objectPath), false);
    assert.equal(serializedEvents.includes(objectName(objectPath)), false);
  }
  for (const privateValue of [
    requestBody.video.originalName,
    requestBody.poster!.originalName,
    ...requestBody.sourceImages.map((asset) => asset.originalName),
  ]) {
    assert.equal(serializedEvents.includes(privateValue), false);
  }

  for (const { objectPath } of failedCleanupObjects) {
    objectDeletionFailures.delete(objectName(objectPath));
  }
  delete process.env.ADMIN_CLERK_USER_IDS;
});

test("does not create a published template when the uploaded poster is corrupt", async () => {
  const userId = `template_admin_${randomUUID()}`;
  process.env.ADMIN_CLERK_USER_IDS = userId;
  const posterPath = uploadPath(userId);
  putTestObject(posterPath, Buffer.from("not a decodable image"), "image/png");
  const body = {
    ...templateBody(userId, {
      objectPath: posterPath,
      originalName: "broken.png",
      contentType: "image/png",
      sizeBytes: "1",
    }),
    status: "published",
  };

  const response = await request("/api/admin/video-templates", userId, {
    method: "POST",
    body: JSON.stringify(body),
  });
  assert.equal(response.status, 422);
  assert.deepEqual(await response.json(), {
    error: "Не удалось обработать постер. Загрузите исправное изображение меньшего разрешения.",
  });

  const matchingTemplates = await db.select({ id: videoTemplates.id })
    .from(videoTemplates)
    .where(eq(videoTemplates.title, body.title));
  assert.equal(matchingTemplates.length, 0);

  delete process.env.ADMIN_CLERK_USER_IDS;
});

test("rejects an oversized-pixel poster safely and continues serving template creation", async () => {
  const userId = `template_admin_${randomUUID()}`;
  process.env.ADMIN_CLERK_USER_IDS = userId;
  const oversizedPosterPath = uploadPath(userId);
  const oversizedPoster = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="10000" height="5000"><rect width="1" height="1"/></svg>',
  );
  putTestObject(oversizedPosterPath, oversizedPoster, "image/png");
  const rejectedBody = templateBody(userId, {
    objectPath: oversizedPosterPath,
    originalName: "oversized.png",
    contentType: "image/png",
    sizeBytes: String(oversizedPoster.byteLength),
  });

  const rejectedResponse = await request("/api/admin/video-templates", userId, {
    method: "POST",
    body: JSON.stringify(rejectedBody),
  });
  assert.equal(rejectedResponse.status, 422);
  assert.deepEqual(await rejectedResponse.json(), {
    error: "Не удалось обработать постер. Загрузите исправное изображение меньшего разрешения.",
  });

  const rejectedTemplates = await db.select({ id: videoTemplates.id })
    .from(videoTemplates)
    .where(eq(videoTemplates.title, rejectedBody.title));
  assert.equal(rejectedTemplates.length, 0);

  const validPosterPath = uploadPath(userId);
  const validPoster = await sharp({
    create: {
      width: 2,
      height: 2,
      channels: 3,
      background: { r: 20, g: 40, b: 60 },
    },
  }).png().toBuffer();
  putTestObject(validPosterPath, validPoster, "image/png");
  const validBody = templateBody(userId, {
    objectPath: validPosterPath,
    originalName: "valid.png",
    contentType: "image/png",
    sizeBytes: String(validPoster.byteLength),
  });

  const validResponse = await request("/api/admin/video-templates", userId, {
    method: "POST",
    body: JSON.stringify(validBody),
  });
  assert.equal(validResponse.status, 201);
  const created = await validResponse.json() as { id: string };
  createdTemplateIds.push(created.id);

  delete process.env.ADMIN_CLERK_USER_IDS;
});
