---
name: Mobile auth SDK compatibility
description: Keep Expo's pinned React release when using Clerk on this project.
---

Use Expo SDK 54's pinned React 19.1.0 for the mobile artifact. Clerk's React peer declaration omits that patch despite React Native 0.81 accepting it, so the workspace explicitly permits the Expo release through pnpm peer rules.

**Why:** Updating React to satisfy Clerk's narrow peer range causes Expo's own runtime compatibility warning; the managed Expo version is the authoritative mobile constraint.

**How to apply:** Preserve the peer-dependency rule when updating Clerk, and validate both the mobile typecheck and iOS/Android static production bundles after an auth SDK upgrade.