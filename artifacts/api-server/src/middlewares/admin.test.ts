import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { after, before, test } from "node:test";
import { eq } from "drizzle-orm";
import express, {
  type Request,
  type RequestHandler,
} from "express";
import { adminBootstrap, db, pool } from "@workspace/db";
import {
  attemptAdminBootstrap,
  isBootstrapCodeConfigured,
  isBootstrapCodeValid,
} from "./admin";
import adminRouter from "../routes/admin";

const testSlotId = Number(process.env.ADMIN_BOOTSTRAP_TEST_SLOT_ID);
const expectedCode = "test-bootstrap-code-with-at-least-sixteen-characters";
let server: Server;
let baseUrl: string;
const previousBootstrapCode = process.env.ADMIN_BOOTSTRAP_TOKEN;
const previousAdminIds = process.env.ADMIN_CLERK_USER_IDS;

async function clearTestSlot(): Promise<void> {
  await db.delete(adminBootstrap).where(eq(adminBootstrap.id, testSlotId));
}

const attachTestAuth: RequestHandler = (req, _res, next) => {
  const userId = req.header("x-test-clerk-user") ?? `test_${randomUUID()}`;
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