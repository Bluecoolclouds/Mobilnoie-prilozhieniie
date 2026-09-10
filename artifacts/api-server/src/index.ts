import app from "./app";
import { assertOperationalAlertingConfigured, logger } from "./lib/logger";
import { db, pool, videoTemplates } from "@workspace/db";
import { createGenerationWorker } from "./lib/generationWorker";
import {
  cleanupAbandonedUploads,
  shouldStartUploadCleanup,
} from "./lib/objectStorage";

const rawPort = process.env["PORT"];

assertOperationalAlertingConfigured();

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const generationWorker = createGenerationWorker();
const uploadCleanupIntervalMs = 6 * 60 * 60 * 1000;
const uploadCleanupEnabled = shouldStartUploadCleanup();
let uploadCleanupTimer: NodeJS.Timeout | undefined;

if (!uploadCleanupEnabled) {
  logger.warn(
    {
      event: "abandoned_upload_cleanup_disabled",
      reason: "object_storage_not_configured",
    },
    "Abandoned upload cleanup is disabled outside production",
  );
}

async function runUploadCleanup(): Promise<void> {
  try {
    const templates = await db
      .select({
        video: videoTemplates.video,
        poster: videoTemplates.poster,
        sourceImages: videoTemplates.sourceImages,
      })
      .from(videoTemplates);
    const protectedObjectPaths = new Set(
      templates.flatMap((template) => [
        template.video.objectPath,
        template.poster.objectPath,
        ...template.sourceImages.map((asset) => asset.objectPath),
      ]),
    );
    const result = await cleanupAbandonedUploads({ protectedObjectPaths });
    logger.info(result, "Abandoned upload cleanup completed");
  } catch (err) {
    logger.error({ err }, "Abandoned upload cleanup failed");
  }
}

const server = app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  generationWorker.start();
  if (uploadCleanupEnabled) {
    void runUploadCleanup();
    uploadCleanupTimer = setInterval(
      () => void runUploadCleanup(),
      uploadCleanupIntervalMs,
    );
    uploadCleanupTimer.unref();
  }
});

async function shutdown(signal: string) {
  logger.info({ signal }, "Shutting down");
  if (uploadCleanupTimer) clearInterval(uploadCleanupTimer);
  await generationWorker.stop();
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
