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
    }),
  });
}

before(async () => {
  const [user] = await db
    .insert(users)
    .values({ clerkUserId, creditsBalance: 8 })
    .returning({ id: users.id });
  databaseUserId = user.id;

  const app = express();
  app.use(express.json());
  app.use(attachTestAuth);
  app.use("/api", generationsRouter);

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
  assert.equal(storedUser.creditsBalance, 6);
});