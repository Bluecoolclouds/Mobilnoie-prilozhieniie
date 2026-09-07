import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isOwnedUploadPath,
  PosterOptimizationCapacityError,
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