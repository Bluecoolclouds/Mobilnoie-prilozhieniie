import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { after, test } from "node:test";
import { eq } from "drizzle-orm";
import express, { type NextFunction, type Request, type Response } from "express";
import { creditLedger, db, generationJobs, pool, users } from "@workspace/db";
import { getOrCreateUser } from "./users";
import meRouter from "../routes/me";
import creditsRouter from "../routes/credits";

const ids: string[] = [];
const clerkId = () => `welcome_test_${randomUUID()}`;

async function entries(id: string) {
  return db.select().from(creditLedger).where(eq(creditLedger.userId, id));
}

after(async () => {
  for (const id of ids) await db.delete(users).where(eq(users.id, id));
  await pool.end();
});

test("new account, concurrent provisioning and repeat login have one +8 entry", async () => {
  const key = clerkId();
  const results = await Promise.all(Array.from({ length: 8 }, () => getOrCreateUser(key)));
  ids.push(results[0].id);
  assert.ok(results.every((result) => result.id === results[0].id && result.creditsBalance === 8));
  assert.equal((await getOrCreateUser(key)).creditsBalance, 8);
  assert.deepEqual((await entries(results[0].id)).map(({ amount, reason }) => ({ amount, reason })), [
    { amount: 8, reason: "welcome_grant" },
  ]);
});

test("profile and credit history agree for a newly registered account", async () => {
  const key = clerkId();
  const app = express();
  app.use((req: Request, _res: Response, next: NextFunction) => {
    const authObject = {
      tokenType: "session_token" as const,
      userId: key,
      sessionClaims: { userId: key },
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
    const auth = Object.assign(() => authObject, { [Symbol.for("@clerk/express.auth")]: true });
    (req as Request & { auth: typeof auth }).auth = auth;
    next();
  });
  app.use("/api", meRouter, creditsRouter);
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test server did not listen");
    const url = `http://127.0.0.1:${address.port}`;
    const [profileResponse, creditsResponse] = await Promise.all([
      fetch(`${url}/api/me`), fetch(`${url}/api/credits`),
    ]);
    assert.equal(profileResponse.status, 200);
    assert.equal(creditsResponse.status, 200);
    const profile = await profileResponse.json() as { id: string; creditsBalance: number };
    ids.push(profile.id);
    const credits = await creditsResponse.json() as { balance: number; data: Array<{ amount: number; reason: string }> };
    assert.equal(profile.creditsBalance, 8);
    assert.equal(credits.balance, profile.creditsBalance);
    assert.deepEqual(credits.data.map(({ amount, reason }) => ({ amount, reason })), [{ amount: 8, reason: "welcome_grant" }]);
    const historyResponse = await fetch(`${url}/api/credits/ledger`);
    assert.equal(historyResponse.status, 200);
    const history = await historyResponse.json() as { data: Array<{ amount: number }> };
    assert.equal(history.data.length, 1);
    assert.equal(history.data[0].amount, 8);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("missing grant on untouched zero-balance account is restored once under concurrency", async () => {
  const key = clerkId();
  const [old] = await db.insert(users).values({ clerkUserId: key, creditsBalance: 0 }).returning();
  ids.push(old.id);
  const results = await Promise.all(Array.from({ length: 6 }, () => getOrCreateUser(key)));
  assert.ok(results.every((result) => result.creditsBalance === 8));
  assert.equal((await entries(old.id)).length, 1);
  const [stored] = await db.select().from(users).where(eq(users.id, old.id));
  assert.equal(stored.creditsBalance, 8);
});

test("existing balance without ledger gains only the matching history entry", async () => {
  const key = clerkId();
  const [old] = await db.insert(users).values({ clerkUserId: key }).returning();
  ids.push(old.id);
  assert.equal((await getOrCreateUser(key)).creditsBalance, 8);
  assert.equal((await entries(old.id)).length, 1);
});

test("spent credits, including missing ledger with prior job, never receive another grant", async () => {
  const key = clerkId();
  const [old] = await db.insert(users).values({ clerkUserId: key, creditsBalance: 0 }).returning();
  ids.push(old.id);
  await db.insert(creditLedger).values({ userId: old.id, amount: 8, reason: "welcome_grant", referenceId: old.id });
  await db.insert(creditLedger).values({ userId: old.id, amount: -8, reason: "generation_reserved", referenceId: randomUUID() });
  assert.equal((await getOrCreateUser(key)).creditsBalance, 0);
  assert.equal((await entries(old.id)).length, 2);

  const secondKey = clerkId();
  const [spent] = await db.insert(users).values({ clerkUserId: secondKey, creditsBalance: 0 }).returning();
  ids.push(spent.id);
  await db.insert(generationJobs).values({
    ownerId: spent.id, kind: "image", prompt: "Spent", creditsCost: "8",
    idempotencyKey: randomUUID(),
  });
  assert.equal((await getOrCreateUser(secondKey)).creditsBalance, 0);
  assert.equal((await entries(spent.id)).length, 0);
});