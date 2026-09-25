import sharp from "sharp";
import { createReadUrl } from "./objectStorage";

const MAX_RESULT_BYTES = 25 * 1024 * 1024;
const MODEL = "fal-ai/bria/background/remove";

export class BackgroundRemovalError extends Error {}

export async function validateTransparentPng(bytes: Buffer): Promise<void> {
  try {
    const image = sharp(bytes, { failOn: "error", limitInputPixels: 40_000_000 });
    const metadata = await image.metadata();
    if (metadata.format !== "png" || !metadata.hasAlpha || !metadata.width || !metadata.height) {
      throw new BackgroundRemovalError("Результат не содержит прозрачный PNG");
    }
    const stats = await image.stats();
    if (!stats.channels[3] || stats.channels[3].min >= 255 || stats.channels[3].max === 0) {
      throw new BackgroundRemovalError("На результате нет вырезанного объекта и прозрачного фона");
    }
  } catch (error) {
    if (error instanceof BackgroundRemovalError) throw error;
    throw new BackgroundRemovalError("Результат повреждён или слишком велик");
  }
}

async function boundedImage(url: string): Promise<Buffer> {
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(30_000) });
  if (!response.ok || !response.body || (response.headers.get("content-length") && Number(response.headers.get("content-length")) > MAX_RESULT_BYTES)) {
    throw new BackgroundRemovalError("Не удалось получить результат обработки");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_RESULT_BYTES) throw new BackgroundRemovalError("Результат слишком большой");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return Buffer.concat(chunks);
}

export async function removeBackground(objectPath: string): Promise<Buffer> {
  const key = process.env.FAL_KEY?.trim();
  if (!key) throw new BackgroundRemovalError("Сервис удаления фона не подключён");
  // Signed read URLs are short-lived and only point to the verified, private source asset.
  const sourceUrl = await createReadUrl(objectPath);
  const response = await fetch(`https://fal.run/${MODEL}`, {
    method: "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ image_url: sourceUrl }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new BackgroundRemovalError("Сервис удаления фона временно недоступен");
  const result = await response.json() as { image?: { url?: string; content_type?: string } };
  const url = result.image?.url;
  if (!url || result.image?.content_type !== "image/png") {
    throw new BackgroundRemovalError("Сервис не вернул прозрачный PNG");
  }
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || !["fal.media", "v3.fal.media"].includes(parsed.hostname)) {
    throw new BackgroundRemovalError("Недопустимый адрес результата");
  }
  const bytes = await boundedImage(url);
  await validateTransparentPng(bytes);
  return bytes;
}