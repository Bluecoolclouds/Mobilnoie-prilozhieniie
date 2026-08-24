---
name: Development admin access
description: The deliberate split between the permissive development admin mode and production allowlist protection.
---

The owner explicitly chose `all-authenticated` access for the **development** admin preview while they are its sole authenticated user. This is an environment-specific convenience, not the default security model.

**Why:** It allows the owner to enter the private preview immediately without locating a Clerk ID, while preserving the safer allowlist model for any published app.

**How to apply:** Keep `ADMIN_ACCESS_MODE=all-authenticated` only in the development environment. Do not set it in shared or production configuration. Production access continues to require `ADMIN_CLERK_USER_IDS`.