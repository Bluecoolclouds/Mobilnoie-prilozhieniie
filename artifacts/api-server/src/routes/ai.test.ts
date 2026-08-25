import assert from "node:assert/strict";
import test from "node:test";
import { aiChatResponseSchema } from "./ai";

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