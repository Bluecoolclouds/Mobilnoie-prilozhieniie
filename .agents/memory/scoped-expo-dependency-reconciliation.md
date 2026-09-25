---
name: Scoped Expo dependency reconciliation
description: Package manager behavior when an Expo-only dependency is accidentally installed in the workspace root
---

When an Expo dependency belongs only to the mobile package, removing an accidental duplicate from the workspace root through the package callback may also remove the mobile package's installed link and leave an incomplete pnpm lockfile, despite the mobile manifest still listing it.

**Why:** A root-level package removal succeeded but Expo then reported the package missing. A frozen install could not resolve the incomplete lockfile; a filtered non-frozen install reconciled the mobile package and restored the link.

**How to apply:** After removing a duplicate root dependency, verify the mobile package can resolve it and that the lockfile passes a frozen install check. If the link or lock is broken, reconcile the mobile workspace with a filtered non-frozen pnpm install before restarting Expo.