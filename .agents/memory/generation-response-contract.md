---
name: Generation response contract
description: Every generation endpoint exposes one canonical job shape, including an explicit media field.
---

All endpoints that return a generation job must use the same complete response shape, including `creditsCost`, timestamps, ownership fields, and `media` set to either a signed preview or `null`.

**Why:** The personal feed and history share a client model. A shortened feed payload silently leaves UI fields undefined and breaks schema-level contract validation.

**How to apply:** When adding a generation endpoint or replaying an idempotent creation request, serialize it through the canonical server-side response formatter and regenerate the OpenAPI clients if the shape changes.

Generation settings are additive at request time: older clients may omit them, but the API normalizes a mode-specific default before persistence. Every returned job still includes its effective settings.

**Why:** Mobile releases and the API do not update atomically; making new creative controls mandatory would break a previously shipped creator flow.

**How to apply:** Keep input compatibility when extending generation controls, validate supplied settings strictly for their media type, and use the stored effective settings for history, feed, retries, and eventual processing.