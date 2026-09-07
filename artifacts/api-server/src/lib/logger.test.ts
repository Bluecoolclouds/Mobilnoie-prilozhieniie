import assert from "node:assert/strict";
import test from "node:test";
import {
  createTemplateCompensationFailureReporter,
  TEMPLATE_COMPENSATION_ALERT_WINDOW_MS,
} from "./logger";

test("alerts once after repeated compensation failures without exposing object paths", () => {
  const entries: Array<{ bindings: Record<string, unknown>; message: string }> = [];
  const log = {
    error(bindings: Record<string, unknown>, message: string) {
      entries.push({ bindings, message });
    },
  };
  const report = createTemplateCompensationFailureReporter();

  for (let index = 0; index < 4; index += 1) {
    report({
      log,
      objectType: "source_image",
      requestId: `request-${index}`,
      errorType: "StorageError",
      now: index * 1000,
    });
  }

  const alerts = entries.filter(({ bindings }) =>
    bindings.event === "template_compensation_delete_alert"
  );
  assert.equal(alerts.length, 1);
  assert.deepEqual(alerts[0].bindings, {
    event: "template_compensation_delete_alert",
    objectType: "source_image",
    requestId: "request-2",
    failureCount: 3,
    windowMs: TEMPLATE_COMPENSATION_ALERT_WINDOW_MS,
  });
  assert.equal(JSON.stringify(alerts[0]).includes("/objects/"), false);
});

test("aggregates compensation failures separately by safe object category and time window", () => {
  const entries: Array<{ bindings: Record<string, unknown>; message: string }> = [];
  const log = {
    error(bindings: Record<string, unknown>, message: string) {
      entries.push({ bindings, message });
    },
  };
  const report = createTemplateCompensationFailureReporter();

  report({ log, objectType: "video", requestId: 1, errorType: "Error", now: 0 });
  report({ log, objectType: "video", requestId: 2, errorType: "Error", now: 1 });
  report({ log, objectType: "source_image", requestId: 3, errorType: "Error", now: 2 });
  report({
    log,
    objectType: "video",
    requestId: 4,
    errorType: "Error",
    now: TEMPLATE_COMPENSATION_ALERT_WINDOW_MS + 1,
  });

  assert.equal(
    entries.some(({ bindings }) => bindings.event === "template_compensation_delete_alert"),
    false,
  );
});

test("replaces a non-primitive request ID before emitting a team alert", () => {
  const entries: Array<{ bindings: Record<string, unknown>; message: string }> = [];
  const log = {
    error(bindings: Record<string, unknown>, message: string) {
      entries.push({ bindings, message });
    },
  };
  const report = createTemplateCompensationFailureReporter();

  for (let index = 0; index < 3; index += 1) {
    report({
      log,
      objectType: "uploaded_poster",
      requestId: { privatePath: "/objects/private-poster" },
      errorType: "Error",
      now: index,
    });
  }

  const alert = entries.find(({ bindings }) =>
    bindings.event === "template_compensation_delete_alert"
  );
  assert.ok(alert);
  assert.equal(alert.bindings.requestId, "unknown");
  assert.equal(JSON.stringify(alert).includes("private-poster"), false);
});