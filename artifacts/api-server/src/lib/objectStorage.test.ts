import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cleanupAbandonedUploads,
  isOwnedUploadPath,
  PosterOptimizationCapacityError,
  setObjectStorageClientForTests,
  shouldStartUploadCleanup,
  withPosterOptimizationCapacity,
} from "./objectStorage";

test("accepts only newly uploaded objects owned by the expected administrator", () => {
  const ownerId = "admin-template-user_123";
  const uploadPath = `/objects/media/${ownerId}/uploads/550e8400-e29b-41d4-a716-446655440000`;

  assert.equal(isOwnedUploadPath(uploadPath, ownerId), true);
  assert.equal(isOwnedUploadPath(uploadPath, "admin-template-another_user"), false);
  assert.equal(
    isOwnedUploadPath(`/objects/media/${ownerId}/posters/550e8400-e29b-41d4-a716-446655440000.webp`, ownerId),
    false,
  );
  assert.equal(isOwnedUploadPath(`/objects/media/${ownerId}/uploads/not-a-uuid`, ownerId), false);
});

test("disables upload cleanup without storage outside production and fails closed in production", () => {
  assert.equal(shouldStartUploadCleanup({ NODE_ENV: "development" }), false);
  assert.equal(shouldStartUploadCleanup({ NODE_ENV: "test", PRIVATE_OBJECT_DIR: "  " }), false);
  assert.equal(
    shouldStartUploadCleanup({
      NODE_ENV: "production",
      PRIVATE_OBJECT_DIR: "/bucket/private",
    }),
    true,
  );
  assert.throws(
    () => shouldStartUploadCleanup({ NODE_ENV: "production" }),
    /PRIVATE_OBJECT_DIR is required in production/,
  );
});

test("limits poster optimization concurrency and starts queued work after a slot is released", async () => {
  let active = 0;
  let peak = 0;
  let releaseInitial!: () => void;
  const initialGate = new Promise<void>((resolve) => {
    releaseInitial = resolve;
  });
  const operations = Array.from({ length: 4 }, (_, index) =>
    withPosterOptimizationCapacity(async () => {
      active += 1;
      peak = Math.max(peak, active);
      if (index < 2) await initialGate;
      active -= 1;
      return index;
    })
  );

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(active, 2);
  assert.equal(peak, 2);

  releaseInitial();
  const results = await Promise.all(operations);
  assert.deepEqual(results, [0, 1, 2, 3]);
  assert.equal(peak, 2);
});

test("rejects poster optimization work when the bounded queue is full", async () => {
  let releaseActive!: () => void;
  const activeGate = new Promise<void>((resolve) => {
    releaseActive = resolve;
  });
  const accepted = Array.from({ length: 6 }, (_, index) =>
    withPosterOptimizationCapacity(async () => {
      if (index < 2) await activeGate;
    })
  );

  await new Promise((resolve) => setImmediate(resolve));
  await assert.rejects(
    withPosterOptimizationCapacity(async () => undefined),
    PosterOptimizationCapacityError,
  );

  releaseActive();
  await Promise.all(accepted);
});

test("cleans only expired unreferenced uploads and is idempotent", async (t) => {
  const now = new Date("2026-09-07T12:00:00.000Z");
  const deleted = new Set<string>();
  const files = [
    ["private/media/admin-template-admin/uploads/expired", "2026-09-06T11:59:59.999Z"],
    ["private/media/admin-template-admin/uploads/boundary", "2026-09-06T12:00:00.000Z"],
    ["private/media/admin-template-admin/uploads/referenced", "2026-09-01T12:00:00.000Z"],
    ["private/media/user_123/uploads/confirmed-user-asset", "2026-09-01T12:00:00.000Z"],
    ["private/media/admin-template-admin/posters/not-an-upload.webp", "2026-09-01T12:00:00.000Z"],
  ].map(([name, timeCreated]) => ({
    name,
    getMetadata: async () => [{ timeCreated }],
    delete: async () => {
      deleted.add(name);
    },
  }));
  const storageClient = {
    bucket: () => ({
      getFiles: async () => [files.filter((file) => !deleted.has(file.name))],
    }),
  };
  process.env.PRIVATE_OBJECT_DIR = "/bucket/private";
  setObjectStorageClientForTests(storageClient as never);
  t.after(() => setObjectStorageClientForTests(null));

  const protectedObjectPaths = new Set([
    "/objects/media/admin-template-admin/uploads/referenced",
  ]);
  const first = await cleanupAbandonedUploads({ protectedObjectPaths, now });
  assert.deepEqual(first, { scanned: 3, deleted: 1, protected: 1, active: 1 });
  assert.deepEqual([...deleted], ["private/media/admin-template-admin/uploads/expired"]);

  const second = await cleanupAbandonedUploads({ protectedObjectPaths, now });
  assert.deepEqual(second, { scanned: 2, deleted: 0, protected: 1, active: 1 });
});