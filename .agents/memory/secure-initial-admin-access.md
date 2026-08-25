---
name: Secure initial admin access
description: The security boundary for assigning Meduha's first administrator.
---

The first administrator must be an authenticated user who supplies the protected one-time owner code. A merely authenticated first visitor must never receive administrative access. Once claimed, the assigned Clerk account remains the only bootstrap administrator; an explicit administrator allowlist, when configured, takes precedence.

**Why:** The mobile product and the operational console share Clerk authentication, so any signed-in product user can technically reach an admin endpoint. “First login wins” would let a normal user permanently seize operational access.

**How to apply:** Preserve a server-side, constant-time code check before the atomic one-time claim. Keep tests for an invalid code, repeat claim by the administrator, and concurrent claims. Do not reintroduce automatic first-user promotion.