import assert from "node:assert/strict";
import test from "node:test";
import { aiChatResponseSchema } from "./ai";
import { ApinetError, isApinetChatFallbackEligible } from "../lib/apinet";
import { getDailyChartStart, parseAllTimeQueryFlag } from "../lib/tokenAnalytics";

test("accepts a validated direct image generation proposal", () => {
  const result = aiChatResponseSchema.safeParse({
    reply: "Готовлю выразительный студийный кадр. Подтвердите запуск.",
    mode: "Фото",
    nextAction: "Запустить генерацию фото",
    generation: {
      kind: "image",
      prompt: "Белые кроссовки на мокром сланце, утренний свет, кинематографичный крупный план",
      settings: { quality: "hd" },
    },
  });

  assert.equal(result.success, true);
});

test("rejects malformed proposal settings before they reach mobile", () => {
  const result = aiChatResponseSchema.safeParse({
    reply: "Запускаю.",
    mode: "Фото",
    nextAction: "Запустить генерацию фото",
    generation: {
      kind: "image",
      prompt: "Белые кроссовки на мокром сланце",
      settings: { durationSeconds: 10 },
    },
  });

  assert.equal(result.success, false);
});

test("accepts an ordinary guided response without a generation", () => {
  const result = aiChatResponseSchema.safeParse({
    reply: "Какое настроение важнее: спокойное или энергичное?",
    mode: "Музыка",
    nextAction: "Уточнить настроение",
    generation: null,
  });

  assert.equal(result.success, true);
});

test("uses the chat fallback only for unavailable provider or model failures", () => {
  assert.equal(
    isApinetChatFallbackEligible(new ApinetError("temporary outage", null, "AI_PROVIDER_UNAVAILABLE")),
    true,
  );
  assert.equal(
    isApinetChatFallbackEligible(new ApinetError("missing model", 404)),
    true,
  );
  assert.equal(
    isApinetChatFallbackEligible(new ApinetError("upstream outage", 503)),
    true,
  );
});

test("does not retry chat through the fallback for billing, rate limit, or invalid output", () => {
  assert.equal(
    isApinetChatFallbackEligible(new ApinetError("insufficient balance", 402)),
    false,
  );
  assert.equal(
    isApinetChatFallbackEligible(new ApinetError("rate limited", 429)),
    false,
  );
  assert.equal(
    isApinetChatFallbackEligible(new ApinetError("malformed answer", 502, "AI_PROVIDER_INVALID_RESPONSE")),
    false,
  );
});

test("parses the all-time analytics flag strictly and bounds daily chart points", () => {
  assert.equal(parseAllTimeQueryFlag(undefined), false);
  assert.equal(parseAllTimeQueryFlag("false"), false);
  assert.equal(parseAllTimeQueryFlag("true"), true);
  assert.equal(parseAllTimeQueryFlag("yes"), null);
  assert.equal(parseAllTimeQueryFlag(true), null);

  const chartStart = getDailyChartStart(new Date("1970-01-01T00:00:00.000Z"), new Date("2026-08-26T00:00:00.000Z"));
  assert.equal(chartStart.toISOString(), "2025-08-27T00:00:00.000Z");
});