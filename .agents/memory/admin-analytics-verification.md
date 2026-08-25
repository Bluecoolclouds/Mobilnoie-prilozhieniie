---
name: Admin analytics verification
description: Durable guidance for validating Meduha's protected token analytics with meaningful data.
---

Protected analytics cannot be meaningfully validated against an empty development dataset: an empty response proves access and rendering, but not aggregation, filtering, or ranking.

**Why:** Period, model, scenario, and status filters can all return the same empty shape while being miswired. A non-empty fixture with distinct dates, models, scenarios, statuses, and users exposes those contract errors.

**How to apply:** In development-only browser checks, create uniquely namespaced usage events and matching users/models, assert expected totals and rankings through the UI and authenticated API responses, then delete only the fixture rows.