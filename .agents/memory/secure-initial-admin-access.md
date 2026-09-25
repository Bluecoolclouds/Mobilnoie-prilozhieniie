---
name: First registered admin policy
description: The user-approved rule for assigning Meduha's first administrator.
---

Assign the administrator to the earliest registered Clerk user, even if a different user first opens the admin page. Existing administrator assignments remain intact; an explicit administrator allowlist, when configured, takes precedence. No owner code is required.

**Why:** This product deliberately prioritizes Clerk registration order over a supplied owner email. The earliest existing account may belong to a different person; the user accepted that security risk.

**How to apply:** Determine registration order from Clerk, not the order of database/API requests. Keep assignment stable across concurrent requests and honor any earlier assignment or explicit allowlist. Avoid reintroducing an owner-code prompt without a new request.