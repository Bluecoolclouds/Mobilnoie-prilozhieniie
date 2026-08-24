---
name: Expo auth route guard
description: Route protection for the Expo app's native Clerk flows across web and native targets.
---

Keep the root Expo Router stack able to render both public auth routes and protected routes. Put the signed-in redirect at the entry to the protected tabs group instead of inferring an auth route from a route-group name in the root layout.

**Why:** Expo's web paths omit route-group names, so using those internal names as the root guard condition can redirect an auth route back to itself and leave a blank screen.

**How to apply:** When adding protected mobile routes, gate the protected layout or screen with Clerk's auth state and redirect guests to the concrete sign-in path. Do not make route-group segment names the only way the root layout recognizes public auth pages.