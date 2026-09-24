---
name: Mobile release auth configuration
description: Preview and production Clerk networking have different valid proxy configurations.
---

Keep the Clerk proxy unset in Replit preview and require it for production release builds. A published `*.replit.app` host is valid production; `*.replit.dev` is preview-only.

**Why:** The production proxy route is not available through the preview path, so passing it to the web/preview client causes Clerk requests to fail. A standalone Android build, on the other hand, must have explicit API and Clerk URLs and must not infer them from Replit preview domains. Rejecting all Replit hosts also rejects legitimate published API endpoints. Static preview bundles can run Metro with `--no-dev`; `__DEV__` does not distinguish them from native release.

**How to apply:** Treat preview defaults as development-only. Use an explicit native-release build marker for validation, not `__DEV__`. Validate every required production public URL and live Clerk key before generating a native bundle; reject preview hosts, but permit the verified published host.