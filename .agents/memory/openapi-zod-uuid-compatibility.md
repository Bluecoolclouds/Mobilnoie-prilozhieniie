---
name: OpenAPI Zod UUID compatibility
description: Orval generation in this workspace is incompatible with some OpenAPI types under Zod 3.
---

Avoid OpenAPI `format: uuid` for request parameters until the Zod/codegen combination is upgraded; validate UUIDs in the route instead.

Bounded non-enum `integer` fields have the same compatibility problem: Orval emits `zod.int()`, which is not available. Describe them as bounded numbers in OpenAPI and enforce integer semantics at the route boundary.

**Why:** The generated server schema uses `zod.uuid()`, which is unavailable in the workspace's installed Zod 3.x API and breaks the shared-library typecheck.

**How to apply:** Use plain strings for UUID-bearing request values and bounded numbers for non-enum integers in OpenAPI, then enforce UUID/integer semantics at the Express boundary with supported Zod syntax.