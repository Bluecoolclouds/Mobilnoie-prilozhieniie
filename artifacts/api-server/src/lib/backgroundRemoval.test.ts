import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { validateTransparentPng } from "./backgroundRemoval";

test("accepts a real transparent cutout and rejects opaque or empty results", async () => {
  const cutout = await sharp(Buffer.from([0, 0, 0, 0, 255, 80, 50, 255]), {
    raw: { width: 2, height: 1, channels: 4 },
  }).png().toBuffer();
  await validateTransparentPng(cutout);

  const opaque = await sharp({ create: { width: 2, height: 2, channels: 4, background: "#ffffffff" } }).png().toBuffer();
  await assert.rejects(validateTransparentPng(opaque), /нет вырезанного объекта/);
  await assert.rejects(validateTransparentPng(Buffer.from("not a png")), /повреждён/);
});