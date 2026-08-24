---
name: Generation response contract
description: Every generation endpoint exposes one canonical job shape, including an explicit media field.
---

All endpoints that return a generation job must use the same complete response shape, including `creditsCost`, timestamps, ownership fields, and `media` set to either a signed preview or `null`.

**Why:** The personal feed and history share a client model. A shortened feed payload silently leaves UI fields undefined and breaks schema-level contract validation.

**How to apply:** When adding a generation endpoint or replaying an idempotent creation request, serialize it through the canonical server-side response formatter and regenerate the OpenAPI clients if the shape changes.