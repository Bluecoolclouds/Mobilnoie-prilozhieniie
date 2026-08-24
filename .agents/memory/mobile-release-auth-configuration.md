---
name: Mobile release auth configuration
description: Preview and production Clerk networking have different valid proxy configurations.
---

Keep the Clerk proxy unset in Replit preview and require it for production release builds.

**Why:** The production proxy route is not available through the preview path, so passing it to the web/preview client causes Clerk requests to fail. A standalone Android build, on the other hand, must have explicit API and Clerk URLs and must not infer them from Replit preview domains.

**How to apply:** Treat preview defaults as development-only. Validate every required production public URL before generating a release bundle, and reject preview hosts in the production profile.