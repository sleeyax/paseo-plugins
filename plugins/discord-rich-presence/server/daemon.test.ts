import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { DaemonConnection } from "./daemon.ts";
import { FakeDaemon } from "./fake-daemon.ts";

let daemon: FakeDaemon;
let connection: DaemonConnection;
let updates: number;
let failing: Set<string>;

async function until(condition: () => boolean): Promise<void> {
  for (let waited = 0; !condition(); waited += 20) {
    if (waited > 5_000) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

const ANSWERS: Record<string, Record<string, unknown>> = {
  fetch_workspaces_request: { entries: [{ id: "w", projectRootPath: "/p", name: "main", status: "running" }] },
  fetch_agents_request: { entries: [{ agent: { workspaceId: "w", status: "running" } }] },
  "project.list.request": { projects: [{ projectRootPath: "/p", projectDisplayName: "P" }] },
};

beforeEach(async () => {
  updates = 0;
  failing = new Set();
  daemon = new FakeDaemon();
  daemon.onEnvelope = (envelope) => {
    if (envelope.type === "hello") return daemon.acceptHello();
    if (envelope.type !== "session") return;
    const { type, requestId } = envelope.message as { type: string; requestId: string };
    if (failing.has(type)) daemon.sendMessage("rpc_error", { requestId, error: `${type} failed` });
    else daemon.sendMessage("answer", { requestId, ...ANSWERS[type] });
  };
  connection = new DaemonConnection({
    env: { PASEO_HOST: await daemon.listen(), PASEO_HOME: "/nonexistent" },
    onUpdate: () => (updates += 1),
  });
});

afterEach(() => {
  connection.stop();
  daemon.stop();
});

test("has no snapshot before it is connected", async () => {
  assert.equal(await connection.snapshot(), null);
});

test("reads the workspaces, agents and projects", async () => {
  await connection.start();
  assert.deepEqual(connection.currentState(), { status: "connected" });
  assert.equal(updates, 1);
  const snapshot = await connection.snapshot();
  assert.equal(snapshot?.workspaces[0]?.status, "running");
  assert.equal(snapshot?.agents[0]?.running, true);
  assert.equal(snapshot?.projects[0]?.displayName, "P");
});

test("subscribes with the first list of a connection only", async () => {
  await connection.start();
  await connection.snapshot();
  await connection.snapshot();
  const subscribed = daemon.requests("fetch_agents_request").map((request) => "subscribe" in request);
  assert.deepEqual(subscribed, [true, false]);
});

test("keeps the snapshot when only the project list fails", async () => {
  failing.add("project.list.request");
  await connection.start();
  const snapshot = await connection.snapshot();
  assert.deepEqual(snapshot?.projects, []);
  assert.equal(snapshot?.workspaces.length, 1);
});

test("connects and subscribes again after the daemon goes away", async () => {
  await connection.start();
  await connection.snapshot();
  daemon.dropClient();
  await until(() => connection.currentState().status === "failed");
  await until(() => connection.currentState().status === "connected");
  assert.equal(daemon.connections, 2);
  await connection.snapshot();
  assert.equal("subscribe" in daemon.requests("fetch_agents_request").at(-1)!, true);
});

test("reconnects after a list fails", async () => {
  failing.add("fetch_agents_request");
  await connection.start();
  assert.equal(await connection.snapshot(), null);
  assert.deepEqual(connection.currentState(), { status: "failed", error: "fetch_agents_request failed" });
  failing.clear();
  await until(() => connection.currentState().status === "connected");
  assert.notEqual(await connection.snapshot(), null);
});

test("does not come back after it is stopped", async () => {
  await connection.start();
  connection.stop();
  await new Promise((resolve) => setTimeout(resolve, 1_300));
  assert.equal(daemon.connections, 1);
});

test("stops while it is still connecting", async () => {
  daemon.onEnvelope = () => {};
  const started = connection.start();
  await until(() => daemon.received.length === 1);
  connection.stop();
  await started;
  await new Promise((resolve) => setTimeout(resolve, 1_300));
  assert.equal(daemon.connections, 1);
});
