---
name: AI chat provider setup
description: Configuration behavior for the guided-creation chat AI endpoint.
---

The guided-creation chat may be deployed before an AI provider is provisioned. In that case, the API must return a distinct unavailable-configuration response and the client must preserve the user's local draft and reference instead of inventing an assistant reply.

**Why:** A believable canned response conceals a production dependency failure and can send a creator into the wrong workflow.

**How to apply:** Keep the explicit setup state whenever the provider is unavailable; do not replace it with local prompt heuristics.