---
name: Expo preview API diagnosis
description: Avoid misdiagnosing browser-only authenticated API failures in the Expo preview.
---

The Replit Expo browser preview host routes `/api` to the shared backend. Prefer that same-origin route for preview browser requests; native and release clients still need their configured API URL. Do not treat a 204 cross-origin preflight, a shell request, or a guest screenshot as proof that the user's signed-in browser completed its API request. One failed account query also does not prove that the whole server is offline.

**Why:** Authenticated browser calls produced cross-origin preflights without subsequent API GETs, despite successful shell/browser checks in the workspace. The Expo host itself was confirmed to route API requests, so same-origin calls avoid that failure path. The exact cause in the user's browser was not established; its preflights did not request Private Network Access.

**How to apply:** Check whether the preview host serves API paths before changing CORS. Validate an actual signed-in browser session separately from guest previews and shell requests. Keep capability failures separate from account/auth failures in the mobile UI; do not present an unverified CORS/PNA hypothesis as a confirmed fix.