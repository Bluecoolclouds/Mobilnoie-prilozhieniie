---
name: Web template video compatibility
description: Web preview decoding requirements for bundled animated template media.
---

Use WebM (VP9/Opus) sources for template videos on Expo web, while keeping H.264/AAC MP4 sources for native iOS and Android.

**Why:** The Chromium build used by the Replit Expo web preview can serve H.264 MP4 assets correctly but cannot decode them, leaving `VideoView` at `readyState = 0` with `DEMUXER_ERROR_NO_SUPPORTED_STREAMS`.

**How to apply:** When adding or replacing an animated template, provide both formats and select WebM only when `Platform.OS === "web"`. Verify a visible browser video advances `currentTime` and reaches a ready state before considering the template working.