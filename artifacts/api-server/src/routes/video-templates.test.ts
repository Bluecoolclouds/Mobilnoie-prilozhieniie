import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { after, before, test } from "node:test";
import express, { type Request, type RequestHandler } from "express";
import { inArray } from "drizzle-orm";
import { db, pool, videoTemplates } from "@workspace/db";
import videoTemplatesRouter from "./video-templates";

const createdTemplateIds: string[] = [];
const originalFetch = globalThis.fetch;
let server: Server;
let baseUrl: string;

const attachOptionalTestAuth: RequestHandler = (req, _res, next) => {
  const userId = req.header("authorization") === "Bearer test-session"
    ? `gallery_user_${randomUUID()}`
    : null;
  const authObject = {
    tokenType: userId ? "session_token" as const : null,
    userId,
    sessionClaims: userId ? { userId } : null,
    isAuthenticated: Boolean(userId),
    sessionId: userId ? "session_test" : null,
    sessionStatus: userId ? "active" as const : null,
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
};

before(async () => {
  process.env.PRIVATE_OBJECT_DIR = "/test-bucket/private";
  const publishedAt = new Date("2026-09-07T10:00:00.000Z");
  const inserted = await db.insert(videoTemplates).values([
    {
      title: `Published ${randomUUID()}`,
      description: "Visible template",
      prompt: "Published prompt",
      status: "published",
      video: {
        objectPath: "/objects/templates/published.mp4",
        originalName: "published.mp4",
        contentType: "video/mp4",
        sizeBytes: "2048",
      },
      poster: {
        objectPath: "/objects/templates/published-poster.webp",
        originalName: "published-poster.webp",
        contentType: "image/webp",
        sizeBytes: "768",
      },
      sourceImages: [{
        objectPath: "/objects/templates/source.webp",
        originalName: "source.webp",
        contentType: "image/webp",
        sizeBytes: "1024",
      }],
      createdBy: "test-admin",
      publishedAt,
    },
    {
      title: `Draft ${randomUUID()}`,
      description: "Hidden template",
      prompt: "Draft prompt",
      status: "draft",
      video: {
        objectPath: "/objects/templates/draft.mp4",
        originalName: "draft.mp4",
        contentType: "video/mp4",
        sizeBytes: "4096",
      },
      poster: {
        objectPath: "/objects/templates/draft-poster.png",
        originalName: "draft-poster.png",
        contentType: "image/png",
        sizeBytes: "640",
      },
      sourceImages: [{
        objectPath: "/objects/templates/draft-source.png",
        originalName: "draft-source.png",
        contentType: "image/png",
        sizeBytes: "512",
      }],
      createdBy: "test-admin",
      publishedAt: null,
    },
  ]).returning({ id: videoTemplates.id });
  createdTemplateIds.push(...inserted.map(({ id }) => id));

  globalThis.fetch = async (input, init) => {
    if (String(input) === "http://127.0.0.1:1106/object-storage/signed-object-url") {
      const request = JSON.parse(String(init?.body)) as { object_name: string; method: string };
      return Response.json({
        signed_url: `https://signed.example/${request.object_name}?method=${request.method}&expires=test`,
      });
    }
    return originalFetch(input, init);
  };

  const app = express();
  app.use(attachOptionalTestAuth);
  app.use("/api", videoTemplatesRouter);
  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Test server did not expose a TCP address");
  }
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  globalThis.fetch = originalFetch;
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  if (createdTemplateIds.length > 0) {
    await db.delete(videoTemplates).where(inArray(videoTemplates.id, createdTemplateIds));
  }
  delete process.env.PRIVATE_OBJECT_DIR;
  await pool.end();
});

test("requires authentication and exposes only published templates with signed media URLs", async () => {
  const unauthorized = await fetch(`${baseUrl}/api/video-templates`);
  assert.equal(unauthorized.status, 401);

  const authorized = await fetch(`${baseUrl}/api/video-templates`, {
    headers: { authorization: "Bearer test-session" },
  });
  assert.equal(authorized.status, 200);

  const body = await authorized.json() as {
    data: Array<{
      id: string;
      title: string;
      video: { url: string };
      poster: { url: string };
      sourceImages: Array<{ url: string }>;
    }>;
  };
  const taskTemplates = body.data.filter(({ id }) => createdTemplateIds.includes(id));
  assert.equal(taskTemplates.length, 1);
  assert.equal(taskTemplates[0].id, createdTemplateIds[0]);
  assert.match(taskTemplates[0].video.url, /^https:\/\/signed\.example\/private\/templates\/published\.mp4\?/);
  assert.match(taskTemplates[0].poster.url, /^https:\/\/signed\.example\/private\/templates\/published-poster\.webp\?/);
  assert.match(taskTemplates[0].sourceImages[0].url, /^https:\/\/signed\.example\/private\/templates\/source\.webp\?/);
});