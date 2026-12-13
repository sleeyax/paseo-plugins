import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PluginNotificationSendInput, PluginNotificationSendResult } from "@getpaseo/plugin/server";
import type { RunResult } from "../shared/contracts.ts";
import { createSweepAnnouncer, notificationsOf, sweepNotification } from "./sweep-announcer.ts";

const archived = (...names: string[]): RunResult["archived"] =>
  names.map((name) => ({ id: name, name, project: "Project", branch: name, directoryLeftBehind: null }));

const run = (entries: RunResult["archived"]): RunResult => ({ at: "2026-12-13T12:00:00Z", source: "auto", archived: entries, skipped: [], failed: [] });

function setup(options: { enabled?: boolean; result?: PluginNotificationSendResult | Error } = {}) {
  const sent: PluginNotificationSendInput[] = [];
  const logs: string[] = [];
  const announce = createSweepAnnouncer({
    notifications: {
      send: async (input) => {
        sent.push(input);
        if (options.result instanceof Error) throw options.result;
        return options.result ?? { status: "sent", notificationId: "n1" };
      },
    },
    enabled: () => options.enabled ?? true,
    log: (message) => logs.push(message),
  });
  return { announce, sent, logs };
}

describe("sweepNotification", () => {
  it("counts the archived workspaces and names them", () => {
    assert.deepEqual(sweepNotification(archived("a")), { title: "Auto-archived 1 workspace", body: "Project / a" });
    assert.deepEqual(sweepNotification(archived("a", "b")), { title: "Auto-archived 2 workspaces", body: "Project / a, Project / b" });
  });

  it("is null when nothing was archived", () => {
    assert.equal(sweepNotification([]), null);
  });

  it("counts the names that do not fit instead of letting Paseo cut the body", () => {
    const names = Array.from({ length: 60 }, (_, index) => `workspace-${index}`);
    const notification = sweepNotification(archived(...names));
    assert.ok(notification);
    assert.ok(notification.body.length <= 500);
    assert.match(notification.body, /^Project \/ workspace-0, .* and \d+ more$/);
  });
});

describe("createSweepAnnouncer", () => {
  it("sends one notification keyed by the sweep", async () => {
    const { announce, sent } = setup();
    await announce(run(archived("a", "b")), "auto-sweep:1");
    assert.deepEqual(sent, [{ title: "Auto-archived 2 workspaces", body: "Project / a, Project / b", key: "auto-sweep:1" }]);
  });

  it("sends nothing when the sweep archived nothing or Notify is off", async () => {
    const empty = setup();
    await empty.announce(run([]), "auto-sweep:1");
    assert.deepEqual(empty.sent, []);
    const off = setup({ enabled: false });
    await off.announce(run(archived("a")), "auto-sweep:1");
    assert.deepEqual(off.sent, []);
  });

  it("logs a rate limit or a failed send without throwing", async () => {
    const limited = setup({ result: { status: "rate_limited" } });
    await limited.announce(run(archived("a")), "auto-sweep:1");
    assert.match(limited.logs.join("\n"), /rate-limited/);
    const failed = setup({ result: new Error("offline") });
    await failed.announce(run(archived("a")), "auto-sweep:1");
    assert.match(failed.logs.join("\n"), /could not send the auto-sweep notification: Error: offline/);
  });

  it("stays quiet when Paseo drops a retried sweep as deduplicated", async () => {
    const { announce, logs } = setup({ result: { status: "deduplicated" } });
    await announce(run(archived("a")), "auto-sweep:1");
    assert.deepEqual(logs, []);
  });
});

describe("notificationsOf", () => {
  it("is null on a host without server-side notifications", () => {
    assert.equal(notificationsOf({}), null);
    const notifications = { send: async () => ({ status: "deduplicated" }) as const };
    assert.equal(notificationsOf({ notifications }), notifications);
  });
});
