import pino from "pino";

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

export function createTemplateCompensationFailureReporter() {
  const failuresByObjectType = new Map<string, number[]>();
  const lastAlertByObjectType = new Map<string, number>();

  return ({ log, objectType, requestId, errorType, now = Date.now() }: CompensationFailure): void => {
    const safeRequestId =
      typeof requestId === "string" || typeof requestId === "number"
        ? requestId
        : "unknown";
    log.error(
      {
        event: "template_compensation_delete_failed",
        objectType,
        requestId: safeRequestId,
        errorType,
      },
      "Template compensation delete failed",
    );

    const windowStart = now - TEMPLATE_COMPENSATION_ALERT_WINDOW_MS;
    const recentFailures = (failuresByObjectType.get(objectType) ?? [])
      .filter((timestamp) => timestamp > windowStart);
    recentFailures.push(now);
    failuresByObjectType.set(objectType, recentFailures);

    const lastAlert = lastAlertByObjectType.get(objectType) ?? Number.NEGATIVE_INFINITY;
    if (
      recentFailures.length >= TEMPLATE_COMPENSATION_ALERT_THRESHOLD &&
      now - lastAlert >= TEMPLATE_COMPENSATION_ALERT_WINDOW_MS
    ) {
      log.error(
        {
          event: "template_compensation_delete_alert",
          objectType,
          requestId: safeRequestId,
          failureCount: recentFailures.length,
          windowMs: TEMPLATE_COMPENSATION_ALERT_WINDOW_MS,
        },
        "Repeated template compensation delete failures require team attention",
      );
      lastAlertByObjectType.set(objectType, now);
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
