---
name: APInet model routing
description: The selected APInet model roles and fallback policy for Meduha.
---

Use `gpt-5.4` for guided text chat and `gpt-image-2` for image generation. Keep the fallback model intentionally empty until a separate fallback policy is approved.

**Why:** Both identifiers were confirmed in the live APInet model catalogue. Guided chat needs structured Russian planning responses, while image generation is a separate media capability and should not share the chat route by accident.

**How to apply:** Configure model routing by scenario. A missing or unavailable primary model must surface a provider error rather than silently selecting a different model while fallback remains unset.