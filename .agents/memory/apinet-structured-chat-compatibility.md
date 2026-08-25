---
name: APInet structured chat compatibility
description: How to obtain validated structured replies from the APInet GPT-5.4 upstream.
---

Do not send OpenAI `response_format: { type: "json_object" }` to APInet's GPT-5.4 chat-completions route. Request a json object in the system prompt and validate the returned content server-side instead.

**Why:** The upstream rejected JSON mode with an invalid-request response despite an explicit JSON instruction, while the same model returned valid structured output without the API format flag.

**How to apply:** Keep the Meduha system prompt explicit about the required fields and retain the Zod validation boundary. Treat malformed upstream text as a provider error rather than sending it to the mobile client.