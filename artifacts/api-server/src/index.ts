import app from "./app";
import { logger } from "./lib/logger";
import { pool } from "@workspace/db";
import { createGenerationWorker } from "./lib/generationWorker";

const rawPort = process.env["PORT"];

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
const server = app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  generationWorker.start();
});

async function shutdown(signal: string) {
  logger.info({ signal }, "Shutting down");
  await generationWorker.stop();
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
