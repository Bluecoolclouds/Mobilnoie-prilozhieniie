import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { pool } from "@workspace/db";
import {
  aggregateCompensationFailure,
  assertOperationalAlertingConfigured,
  createTemplateCompensationFailureReporter,
  notifyPagerDutyOfAggregationFailure,
  TEMPLATE_COMPENSATION_AGGREGATION_MONITOR_KEY,
  TEMPLATE_COMPENSATION_ALERT_THRESHOLD,
  TEMPLATE_COMPENSATION_ALERT_WINDOW_MS,
} from "./logger";

function sharedAggregator() {
  const states = new Map<
    string,
    { windowStart: number; count: number; alerted: boolean }
  >();
  return async ({ objectType, now }: { objectType: string; now: number }) => {
    const previous = states.get(objectType);
    const expired =
      !previous ||
      now - previous.windowStart >= TEMPLATE_COMPENSATION_ALERT_WINDOW_MS;
    const state = expired
      ? { windowStart: now, count: 1, alerted: false }
      : { ...previous, count: previous.count + 1 };
    const shouldAlert =
      state.count >= TEMPLATE_COMPENSATION_ALERT_THRESHOLD && !state.alerted;
    state.alerted ||= shouldAlert;
    states.set(objectType, state);
    return { shouldAlert };
  };
}

test("alerts once after distributed failures and process restarts", async () => {
  const entries: Array<{ bindings: Record<string, unknown>; message: string }> =
    [];
  const log = {
    error(bindings: Record<string, unknown>, message: string) {
      entries.push({ bindings, message });
    },
  };
  const aggregate = sharedAggregator();
  const firstServer = createTemplateCompensationFailureReporter(aggregate);
  const restartedServer = createTemplateCompensationFailureReporter(aggregate);

  for (let index = 0; index < 4; index += 1) {
    await (index < 2 ? firstServer : restartedServer)({
      log,
      objectType: "source_image",
      requestId: `request-${index}`,
      errorType: "StorageError",
      now: index * 1000,
    });
  }

  const alerts = entries.filter(
    ({ bindings }) => bindings.event === "template_compensation_delete_alert",
  );
  assert.equal(alerts.length, 1);
  assert.deepEqual(alerts[0].bindings, {
    event: "template_compensation_delete_alert",
    objectType: "source_image",
    requestId: "request-2",
  });
  assert.equal(JSON.stringify(alerts[0]).includes("/objects/"), false);
});

test("aggregates compensation failures separately by safe object category and time window", async () => {
  const entries: Array<{ bindings: Record<string, unknown>; message: string }> =
    [];
  const log = {
    error(bindings: Record<string, unknown>, message: string) {
      entries.push({ bindings, message });
    },
  };
  const report = createTemplateCompensationFailureReporter(sharedAggregator());

  await report({
    log,
    objectType: "video",
    requestId: 1,
    errorType: "Error",
    now: 0,
  });
  await report({
    log,
    objectType: "video",
    requestId: 2,
    errorType: "Error",
    now: 1,
  });
  await report({
    log,
    objectType: "source_image",
    requestId: 3,
    errorType: "Error",
    now: 2,
  });
  await report({
    log,
    objectType: "video",
    requestId: 4,
    errorType: "Error",
    now: TEMPLATE_COMPENSATION_ALERT_WINDOW_MS + 1,
  });

  assert.equal(
    entries.some(
      ({ bindings }) => bindings.event === "template_compensation_delete_alert",
    ),
    false,
  );
});

test("replaces unsafe alert metadata before emitting a team alert", async () => {
  const entries: Array<{ bindings: Record<string, unknown>; message: string }> =
    [];
  const log = {
    error(bindings: Record<string, unknown>, message: string) {
      entries.push({ bindings, message });
    },
  };
  const report = createTemplateCompensationFailureReporter(sharedAggregator());

  for (let index = 0; index < 3; index += 1) {
    await report({
      log,
      objectType: index === 2 ? "/objects/private-poster" : "unknown",
      requestId: { privatePath: "/objects/private-poster" },
      errorType: "Error",
      now: index,
    });
  }

  const alert = entries.find(
    ({ bindings }) => bindings.event === "template_compensation_delete_alert",
  );
  assert.ok(alert);
  assert.equal(alert.bindings.objectType, "unknown");
  assert.equal(alert.bindings.requestId, "unknown");
  assert.equal(JSON.stringify(alert).includes("private-poster"), false);
});

test("emits a stable, safe external-monitoring signal when aggregation fails", async () => {
  const entries: Array<{ bindings: Record<string, unknown>; message: string }> =
    [];
  const log = {
    error(bindings: Record<string, unknown>, message: string) {
      entries.push({ bindings, message });
    },
  };
  const notifications: Array<Record<string, unknown>> = [];
  const report = createTemplateCompensationFailureReporter(
    async () => {
      throw new Error("database unavailable at /objects/private-poster");
    },
    async (notification) => {
      notifications.push(notification);
    },
  );

  await report({
    log,
    objectType: "/objects/private-poster",
    requestId: { privatePath: "/objects/private-poster" },
    errorType: "DatabaseError",
  });

  const signal = entries.find(
    ({ bindings }) =>
      bindings.event === "template_compensation_alert_aggregation_failed",
  );
  assert.ok(signal);
  assert.deepEqual(signal.bindings, {
    event: "template_compensation_alert_aggregation_failed",
    monitorKey: TEMPLATE_COMPENSATION_AGGREGATION_MONITOR_KEY,
    objectType: "unknown",
    requestId: "unknown",
  });
  assert.equal(JSON.stringify(signal).includes("private-poster"), false);
  assert.equal(JSON.stringify(signal).includes("DatabaseError"), false);
  assert.deepEqual(notifications, [
    {
      objectType: "unknown",
      requestId: "unknown",
    },
  ]);
});

test("requires an external on-call route in production", () => {
  assert.throws(
    () => assertOperationalAlertingConfigured({ NODE_ENV: "production" }),
    /PAGERDUTY_ROUTING_KEY is required in production/,
  );
  assert.doesNotThrow(() =>
    assertOperationalAlertingConfigured({
      NODE_ENV: "production",
      PAGERDUTY_ROUTING_KEY: "configured",
    }),
  );
  assert.doesNotThrow(() =>
    assertOperationalAlertingConfigured({ NODE_ENV: "test" }),
  );
});

test("routes aggregation failures to one deduplicated PagerDuty incident with safe details", async () => {
  let requestUrl = "";
  let requestInit: RequestInit | undefined;

  await notifyPagerDutyOfAggregationFailure(
    {
      objectType: "source_image",
      requestId: "request-safe",
    },
    {
      routingKey: "test-routing-key",
      fetchImpl: async (input, init) => {
        requestUrl = String(input);
        requestInit = init;
        return new Response(null, { status: 202 });
      },
    },
  );

  assert.equal(requestUrl, "https://events.pagerduty.com/v2/enqueue");
  assert.equal(requestInit?.method, "POST");
  assert.deepEqual(JSON.parse(String(requestInit?.body)), {
    routing_key: "test-routing-key",
    event_action: "trigger",
    dedup_key: TEMPLATE_COMPENSATION_AGGREGATION_MONITOR_KEY,
    payload: {
      summary: "Template compensation alert aggregation failed",
      source: "api-server",
      severity: "critical",
      custom_details: {
        objectType: "source_image",
        requestId: "request-safe",
      },
    },
  });
});

test("atomically claims one alert across concurrent database aggregators", async () => {
  const category = `test-${randomUUID()}`;
  const now = Date.now();
  try {
    const results = await Promise.all(
      Array.from({ length: TEMPLATE_COMPENSATION_ALERT_THRESHOLD + 2 }, () =>
        aggregateCompensationFailure({ objectType: category, now }),
      ),
    );
    assert.equal(results.filter(({ shouldAlert }) => shouldAlert).length, 1);

    const persisted = await pool.query<{
      failure_count: number;
      alerted: boolean;
    }>(
      `SELECT failure_count, alerted
       FROM operational_alert_windows
       WHERE category = $1`,
      [category],
    );
    assert.equal(
      persisted.rows[0].failure_count,
      TEMPLATE_COMPENSATION_ALERT_THRESHOLD + 2,
    );
    assert.equal(persisted.rows[0].alerted, true);
  } finally {
    await pool.query(
      "DELETE FROM operational_alert_windows WHERE category = $1",
      [category],
    );
  }
});
