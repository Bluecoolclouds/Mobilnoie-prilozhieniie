---
name: APInet model routing
description: The selected APInet model roles and fallback policy for Meduha.
---

Use `gpt-5.4` for guided text chat and `gpt-image-2` for image generation. Chat may retry once through `claude-sonnet-5` only when the primary provider/model is unavailable; other scenarios must not inherit this fallback.

**Why:** Guided chat needs structured Russian planning responses, while image generation is a separate media capability and should not share the chat route by accident. The fallback was explicitly approved to preserve chat availability, but must remain transparent in the usage audit and respect an administrator disabling the fallback model. A model being present in APInet `/models` does not prove it works with a media route: `gpt-image-2` returned an image successfully, while `google/imagen-4.0-ultra` was rejected by the image endpoint as an invalid AIR identifier. APInet’s NewAPI video contract uses the singular `/v1/video/generations`; catalogued WAN and Seedance Lite models can still be unavailable when the account group has no mapped provider channel.

**How to apply:** Configure model routing by scenario. Smoke-test every candidate against the actual media endpoint before allowing a media worker to execute it; show unverified or unavailable catalog choices transparently, but prevent their selection and execution. Retry `claude-sonnet-5` only for chat provider/model outages, record each attempt independently, and do not retry for balance, rate-limit, authentication, or invalid-response failures.