import pino from "pino";
import { pool } from "@workspace/db";

const isProduction = process.env.NODE_ENV === "production";
export const TEMPLATE_COMPENSATION_ALERT_THRESHOLD = 3;
export const TEMPLATE_COMPENSATION_ALERT_WINDOW_MS = 10 * 60 * 1000;

type ErrorLogger = {
  error(bindings: Record<string, unknown>, message: string): void;
};

type CompensationFailure = {
  log: ErrorLogger;
  objectType: string;
  requestId: unknown;
  errorType: string;
  now?: number;
};

type AggregateFailure = (input: {
  objectType: string;
  now: number;
}) => Promise<{ shouldAlert: boolean }>;

const SAFE_OBJECT_TYPES = new Set([
  "optimized_poster",
  "video",
  "uploaded_poster",
  "source_image",
]);

function safeObjectType(objectType: string): string {
  return SAFE_OBJECT_TYPES.has(objectType) ? objectType : "unknown";
}

export async function aggregateCompensationFailure({
  objectType,
  now,
}: {
  objectType: string;
  now: number;
}): Promise<{ shouldAlert: boolean }> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO operational_alert_windows
         (category, window_start, failure_count, alerted, updated_at)
       VALUES ($1, $2, 0, false, $2)
       ON CONFLICT (category) DO NOTHING`,
      [objectType, new Date(now)],
    );
    const current = await client.query<{
      window_start: Date;
      failure_count: number;
      alerted: boolean;
    }>(
      `SELECT window_start, failure_count, alerted
       FROM operational_alert_windows
       WHERE category = $1
       FOR UPDATE`,
      [objectType],
    );
    const state = current.rows[0];
    const windowExpired =
      now - state.window_start.getTime() >= TEMPLATE_COMPENSATION_ALERT_WINDOW_MS;
    const failureCount = windowExpired ? 1 : state.failure_count + 1;
    const shouldAlert =
      failureCount >= TEMPLATE_COMPENSATION_ALERT_THRESHOLD &&
      (windowExpired || !state.alerted);
    await client.query(
      `UPDATE operational_alert_windows
       SET window_start = $2, failure_count = $3, alerted = $4, updated_at = $5
       WHERE category = $1`,
      [
        objectType,
        windowExpired ? new Date(now) : state.window_start,
        failureCount,
        windowExpired ? shouldAlert : state.alerted || shouldAlert,
        new Date(now),
      ],
    );
    await client.query("COMMIT");
    return { shouldAlert };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export function createTemplateCompensationFailureReporter(
  aggregateFailure: AggregateFailure = aggregateCompensationFailure,
) {

  return async ({
    log,
    objectType,
    requestId,
    errorType,
    now = Date.now(),
  }: CompensationFailure): Promise<void> => {
    const safeCategory = safeObjectType(objectType);
    const safeRequestId =
      typeof requestId === "string" || typeof requestId === "number"
        ? requestId
        : "unknown";
    log.error(
      {
        event: "template_compensation_delete_failed",
        objectType: safeCategory,
        requestId: safeRequestId,
        errorType,
      },
      "Template compensation delete failed",
    );

    let shouldAlert = false;
    try {
      ({ shouldAlert } = await aggregateFailure({
        objectType: safeCategory,
        now,
      }));
    } catch {
      log.error(
        {
          event: "template_compensation_alert_aggregation_failed",
          objectType: safeCategory,
          requestId: safeRequestId,
        },
        "Template compensation alert aggregation failed",
      );
      return;
    }
    if (shouldAlert) {
      log.error(
        {
          event: "template_compensation_delete_alert",
          objectType: safeCategory,
          requestId: safeRequestId,
        },
        "Repeated template compensation delete failures require team attention",
      );
    }
  };
}

export const recordTemplateCompensationDeleteFailure =
  createTemplateCompensationFailureReporter();

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    "res.headers['set-cookie']",
  ],
  ...(isProduction
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: { colorize: true },
        },
      }),
});
