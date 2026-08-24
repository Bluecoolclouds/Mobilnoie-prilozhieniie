---
name: OpenAPI Zod UUID compatibility
description: Orval generation in this workspace is incompatible with format: uuid on request parameters.
---

Avoid OpenAPI `format: uuid` for request parameters until the Zod/codegen combination is upgraded; validate UUIDs in the route instead.

**Why:** The generated server schema uses `zod.uuid()`, which is unavailable in the workspace's installed Zod 3.x API and breaks the shared-library typecheck.

**How to apply:** Use a plain string parameter in the OpenAPI contract, then validate the UUID at the Express boundary with the project's supported Zod syntax when the identifier needs strict validation.