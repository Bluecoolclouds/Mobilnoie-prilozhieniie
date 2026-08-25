---
name: APInet model routing
description: The selected APInet model roles and fallback policy for Meduha.
---

Use `gpt-5.4` for guided text chat and `gpt-image-2` for image generation. Keep the fallback model intentionally empty until a separate fallback policy is approved.

**Why:** Guided chat needs structured Russian planning responses, while image generation is a separate media capability and should not share the chat route by accident. A model being present in APInet `/models` does not prove it works with `/images/generations`: `gpt-image-2` returned an image successfully, while `google/imagen-4.0-ultra` was rejected by that endpoint as an invalid AIR identifier.

**How to apply:** Configure model routing by scenario. Smoke-test every candidate against the actual media endpoint before allowing an image-worker to execute it; show unverified or unavailable catalog choices transparently, but prevent their selection and execution. A missing or unavailable primary model must surface a provider error rather than silently selecting a different model while fallback remains unset.