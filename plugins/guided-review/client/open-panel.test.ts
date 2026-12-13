import { PluginWorkspaceUnavailableError } from "@getpaseo/plugin/client";
import assert from "node:assert/strict";
import test from "node:test";
import { goingToPanel, openPanelWhenReady } from "./open-panel.ts";

const noWait = async () => {};

test("opens the panel once the app knows the workspace", async () => {
  let calls = 0;
  const opened = await openPanelWhenReady(
    () => {
      calls += 1;
      if (calls < 3) throw new PluginWorkspaceUnavailableError();
    },
    { sleep: noWait },
  );
  assert.equal(opened, true);
  assert.equal(calls, 3);
});

test("gives up after its attempts", async () => {
  let calls = 0;
  const opened = await openPanelWhenReady(
    () => {
      calls += 1;
      throw new PluginWorkspaceUnavailableError();
    },
    { attempts: 4, sleep: noWait },
  );
  assert.equal(opened, false);
  assert.equal(calls, 4);
});

test("does not retry an error other than an unknown workspace", async (t) => {
  t.mock.method(console, "warn", () => {});
  let calls = 0;
  const opened = await openPanelWhenReady(
    () => {
      calls += 1;
      throw new Error("Panel is not registered");
    },
    { sleep: noWait },
  );
  assert.equal(opened, false);
  assert.equal(calls, 1);
});

test("takes the user to the workspace once the panel opened", () => {
  const steps: string[] = [];
  const go = goingToPanel(
    (workspaceId) => steps.push(`open ${workspaceId}`),
    { openWorkspace: ({ workspaceId }) => steps.push(`go ${workspaceId}`) },
  );
  go("ws-1");
  assert.deepEqual(steps, ["open ws-1", "go ws-1"]);
});

test("does not take the user anywhere when the panel did not open", () => {
  const steps: string[] = [];
  const go = goingToPanel(
    () => {
      throw new PluginWorkspaceUnavailableError();
    },
    { openWorkspace: ({ workspaceId }) => steps.push(`go ${workspaceId}`) },
  );
  assert.throws(() => go("ws-1"), PluginWorkspaceUnavailableError);
  assert.deepEqual(steps, []);
});

test("only opens the panel on a host without navigation", () => {
  const steps: string[] = [];
  goingToPanel((workspaceId) => steps.push(`open ${workspaceId}`), undefined)("ws-1");
  assert.deepEqual(steps, ["open ws-1"]);
});
