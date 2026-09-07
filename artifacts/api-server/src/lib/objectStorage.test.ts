import assert from "node:assert/strict";
import { test } from "node:test";
import { isOwnedUploadPath } from "./objectStorage";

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