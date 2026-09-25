import assert from "node:assert/strict";
import { after, test } from "node:test";
import { ApinetError } from "./apinet";
import { createSunoMusic, getSunoMusicTask, isSunoAvailable } from "./suno";

const originalFetch = globalThis.fetch;
const originalKey = process.env.APINET_API_KEY;
const originalBase = process.env.APINET_BASE_URL;
process.env.APINET_API_KEY = "test-key";
process.env.APINET_BASE_URL = "https://apinet.example/v1";

after(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.APINET_API_KEY;
  else process.env.APINET_API_KEY = originalKey;
  if (originalBase === undefined) delete process.env.APINET_BASE_URL;
  else process.env.APINET_BASE_URL = originalBase;
});

test("submits Suno via the root NewAPI route with style and instrumental setting", async () => {
  assert.equal(isSunoAvailable(), true);
  globalThis.fetch = async (input, init) => {
    assert.equal(new URL(String(input)).pathname, "/suno/submit/music");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.make_instrumental, false);
    assert.equal(body.gpt_description_prompt, "lo fi: Мягкий ритм");
    assert.equal(init?.headers && (init.headers as Record<string, string>).Authorization, "Bearer test-key");
    return Response.json({ code: "success", data: "task_0123456789" });
  };
  const result = await createSunoMusic({ prompt: "Мягкий ритм", genre: "lo-fi", instrumental: false });
  assert.equal(result.state, "pending");
  assert.equal(result.providerTaskId, "task_0123456789");
});

test("polls pending and completed Suno clips without exposing streamed partial audio", async () => {
  globalThis.fetch = async () => Response.json({
    code: "success",
    data: { status: "IN_PROGRESS", data: [{ status: "streaming", audio_url: "https://suno.day/partial" }] },
  });
  assert.equal((await getSunoMusicTask("task_0123456789")).state, "pending");
  globalThis.fetch = async () => Response.json({
    code: "success",
    data: {
      status: "SUCCESS",
      data: [
        { status: "complete", audio_url: "https://suno.day/complete.mp3" },
        { status: "streaming", audio_url: "https://suno.day/partial" },
      ],
    },
  });
  assert.equal((await getSunoMusicTask("task_0123456789")).state, "pending");
  globalThis.fetch = async () => Response.json({
    code: "success",
    data: {
      status: "SUCCESS",
      data: [
        { status: "complete", audio_url: "https://suno.day/complete.mp3" },
        { status: "complete", audio_url: "https://suno.day/second.mp3" },
      ],
    },
  });
  const result = await getSunoMusicTask("task_0123456789");
  assert.equal(result.state, "completed");
  assert.equal(result.downloadUrl, "https://suno.day/complete.mp3");
  assert.deepEqual(result.downloadUrls, ["https://suno.day/complete.mp3", "https://suno.day/second.mp3"]);
});

test("accepts a genuinely single-clip terminal response", async () => {
  globalThis.fetch = async () => Response.json({
    code: "success",
    data: { status: "SUCCESS", data: [{ status: "complete", audio_url: "https://suno.day/only.mp3" }] },
  });
  const result = await getSunoMusicTask("task_0123456789");
  assert.equal(result.state, "completed");
  assert.deepEqual(result.downloadUrls, ["https://suno.day/only.mp3"]);
});

test("does not accept a failed or empty Suno result", async () => {
  globalThis.fetch = async () => Response.json({ code: "success", data: { status: "FAIL" } });
  await assert.rejects(getSunoMusicTask("task_0123456789"), (error: unknown) =>
    error instanceof ApinetError && error.providerCode === "AI_PROVIDER_MEDIA_FAILED");
  globalThis.fetch = async () => Response.json({ code: "success", data: { status: "SUCCESS", data: [] } });
  await assert.rejects(getSunoMusicTask("task_0123456789"), (error: unknown) =>
    error instanceof ApinetError && error.providerCode === "AI_PROVIDER_INVALID_RESPONSE");
});

test("deduplicates repeated completed clip URLs from a Suno poll", async () => {
  globalThis.fetch = async () => Response.json({
    code: "success",
    data: { status: "SUCCESS", data: [
      { status: "complete", audio_url: "https://suno.day/first.mp3" },
      { status: "complete", audio_url: "https://suno.day/first.mp3" },
      { status: "complete", audio_url: "https://suno.day/second.mp3" },
    ] },
  });
  const result = await getSunoMusicTask("task_0123456789");
  assert.deepEqual(result.downloadUrls, ["https://suno.day/first.mp3", "https://suno.day/second.mp3"]);
});