import assert from "node:assert/strict";
import { test } from "node:test";
import { DaemonReader, type PaseoApi } from "./daemon.ts";

type ListCall = { kind: "workspaces" | "agents"; subscribed: boolean };

function stubPaseo() {
  const state = {
    calls: [] as ListCall[],
    released: 0,
    listeners: [] as (() => void)[],
    failProjects: false,
  };
  const subscription = { release: () => void state.released++ };
  const listen = (listener: () => void) => {
    state.listeners.push(listener);
    return () => {
      state.listeners = state.listeners.filter((other) => other !== listener);
    };
  };
  const paseo = {
    workspaces: {
      subscribe: listen,
      list: async (options: { subscribe?: object }) => {
        state.calls.push({ kind: "workspaces", subscribed: options.subscribe !== undefined });
        const entries = [{ id: "w1", name: "main", status: "running", projectId: "p1", projectRootPath: "/repo", projectDisplayName: "repo" }];
        return options.subscribe ? { entries, subscription } : { entries };
      },
    },
    agents: {
      subscribe: listen,
      list: async (options: { subscribe?: object }) => {
        state.calls.push({ kind: "agents", subscribed: options.subscribe !== undefined });
        const entries = [{ agent: { workspaceId: "w1", status: "running", archivedAt: null, requiresAttention: false } }];
        return options.subscribe ? { entries, subscription } : { entries };
      },
    },
    projects: {
      list: async () => {
        if (state.failProjects) throw new Error("project list failed");
        return { projects: [{ projectId: "p1", projectKey: "remote:github.com/o/repo", projectRootPath: "/repo", projectDisplayName: "repo" }] };
      },
    },
  };
  return { paseo: paseo as unknown as PaseoApi, state };
}

test("reads the workspaces, agents and projects", async () => {
  const { paseo } = stubPaseo();
  const reader = new DaemonReader(paseo, () => {});

  const snapshot = await reader.snapshot();

  assert.deepEqual(reader.currentState(), { status: "connected" });
  assert.equal(snapshot?.workspaces[0]?.projectKey, "remote:github.com/o/repo");
  assert.deepEqual(snapshot?.agents, [{ workspaceId: "w1", running: true, waiting: false, needsAttention: false }]);
  assert.equal(snapshot?.projects[0]?.key, "remote:github.com/o/repo");
});

test("asks the daemon to stream updates with the first lists only", async () => {
  const { paseo, state } = stubPaseo();
  const reader = new DaemonReader(paseo, () => {});

  await reader.snapshot();
  await reader.snapshot();

  assert.deepEqual(
    state.calls.map(({ subscribed }) => subscribed),
    [true, true, false, false],
  );
});

test("has no snapshot when the project list fails, since a hidden project could show without its key", async () => {
  const { paseo, state } = stubPaseo();
  const reader = new DaemonReader(paseo, () => {});
  state.failProjects = true;

  assert.equal(await reader.snapshot(), null);
  assert.deepEqual(reader.currentState(), { status: "failed", error: "project list failed" });
});

test("subscribes again after a failed read, which may have lost the stream", async () => {
  const { paseo, state } = stubPaseo();
  const reader = new DaemonReader(paseo, () => {});
  state.failProjects = true;
  await reader.snapshot();
  state.failProjects = false;
  state.calls = [];

  await reader.snapshot();

  assert.equal(state.released, 2);
  assert.deepEqual(
    state.calls.map(({ subscribed }) => subscribed),
    [true, true],
  );
});

test("calls back on workspace and agent updates until it is stopped", async () => {
  const { paseo, state } = stubPaseo();
  let updates = 0;
  const reader = new DaemonReader(paseo, () => void updates++);
  await reader.snapshot();

  state.listeners.forEach((listener) => listener());
  reader.stop();

  assert.equal(updates, 2);
  assert.equal(state.listeners.length, 0);
  assert.equal(state.released, 2);
});
