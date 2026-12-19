import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { DaemonConnection } from "./daemon.ts";
import { FakeDaemon } from "./fake-daemon.ts";

let daemon: FakeDaemon;
let connection: DaemonConnection;
let updates: number;
let failing: Set<string>;
let address: string;
let homes: string[];
let owners: FakeDaemon[];

const TOKEN = "a".repeat(40) + "_-9";

async function paseoHome(files: {
  listen?: string;
  credential?: string;
  pid?: Record<string, unknown>;
  workerRecord?: Record<string, unknown>;
}): Promise<string> {
  const home = await mkdtemp(path.join(tmpdir(), "discord-rich-presence-"));
  homes.push(home);
  if (files.listen || files.pid) await writeFile(path.join(home, "paseo.pid"), JSON.stringify({ pid: 1, listen: files.listen, ...files.pid }));
  if (files.credential !== undefined) await writeFile(path.join(home, "local-credential"), files.credential);
  if (files.workerRecord) await writeFile(path.join(home, "worker-owner-endpoint.json"), JSON.stringify(files.workerRecord));
  return home;
}

/** A second fake daemon on a Unix socket, standing in for the owner socket next to the TCP listener. */
async function ownerDaemon(): Promise<{ daemon: FakeDaemon; socketPath: string }> {
  const directory = await mkdtemp(path.join(tmpdir(), "drp-owner-"));
  homes.push(directory);
  const owner = new FakeDaemon();
  owners.push(owner);
  owner.onEnvelope = (envelope) => {
    if (envelope.type === "hello") owner.acceptHello();
  };
  return { daemon: owner, socketPath: await owner.listen(path.join(directory, "owner.sock")) };
}

function connectWith(env: Record<string, string>): void {
  connection.stop();
  connection = new DaemonConnection({ env, onUpdate: () => (updates += 1) });
}

function hellos(): unknown[] {
  return daemon.received.filter((envelope) => envelope.type === "hello").map((hello) => hello.auth);
}

async function until(condition: () => boolean): Promise<void> {
  for (let waited = 0; !condition(); waited += 20) {
    if (waited > 5_000) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

const ANSWERS: Record<string, Record<string, unknown>> = {
  fetch_workspaces_request: { entries: [{ id: "w", projectId: "prj_p", projectRootPath: "/p", name: "main", status: "running" }] },
  fetch_agents_request: { entries: [{ agent: { workspaceId: "w", status: "running" } }] },
  "project.list.request": {
    projects: [{ projectId: "prj_p", projectKey: "remote:github.com/owner/p", projectRootPath: "/p", projectDisplayName: "P" }],
  },
};

beforeEach(async () => {
  updates = 0;
  failing = new Set();
  homes = [];
  owners = [];
  daemon = new FakeDaemon();
  daemon.onEnvelope = (envelope) => {
    if (envelope.type === "hello") return daemon.acceptHello();
    if (envelope.type !== "session") return;
    const { type, requestId } = envelope.message as { type: string; requestId: string };
    if (failing.has(type)) daemon.sendMessage("rpc_error", { requestId, error: `${type} failed` });
    else daemon.sendMessage("answer", { requestId, ...ANSWERS[type] });
  };
  address = await daemon.listen();
  connection = new DaemonConnection({
    env: { PASEO_HOST: address, PASEO_HOME: "/nonexistent" },
    onUpdate: () => (updates += 1),
  });
});

afterEach(async () => {
  connection.stop();
  daemon.stop();
  for (const owner of owners) owner.stop();
  await Promise.all(homes.map((home) => rm(home, { recursive: true, force: true })));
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
  assert.equal(snapshot?.workspaces[0]?.projectKey, "remote:github.com/owner/p");
});

test("subscribes with the first list of a connection only", async () => {
  await connection.start();
  await connection.snapshot();
  await connection.snapshot();
  const subscribed = daemon.requests("fetch_agents_request").map((request) => "subscribe" in request);
  assert.deepEqual(subscribed, [true, false]);
});

test("has no snapshot when the project list fails, since a hidden project could show without its key", async () => {
  failing.add("project.list.request");
  await connection.start();
  assert.equal(await connection.snapshot(), null);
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

test("signs in with the local credential of the daemon in the pid file", async () => {
  connectWith({ PASEO_HOME: await paseoHome({ listen: address, credential: `${TOKEN}\n` }), PASEO_PASSWORD: "hunter2" });
  await connection.start();
  assert.deepEqual(hellos(), [{ kind: "localCredential", token: TOKEN }]);
});

test("matches the pid file's address however either side writes it", async () => {
  const port = address.split(":")[1];
  const home = await paseoHome({ listen: `0.0.0.0:${port}`, credential: TOKEN });
  connectWith({ PASEO_HOST: `tcp://127.0.0.1:${port}`, PASEO_HOME: home });
  await connection.start();
  assert.deepEqual(hellos(), [{ kind: "localCredential", token: TOKEN }]);
});

test("keeps the local credential from a daemon other than the one in the pid file", async () => {
  const home = await paseoHome({ listen: "127.0.0.1:1", credential: TOKEN });
  connectWith({ PASEO_HOST: address, PASEO_HOME: home, PASEO_PASSWORD: "hunter2" });
  await connection.start();
  assert.deepEqual(hellos(), [{ kind: "password", password: "hunter2" }]);
});

test("falls back to the password without a valid local credential", async () => {
  for (const credential of [undefined, "", "a".repeat(42), `${TOKEN}=`, `${TOKEN}\n${TOKEN}`]) {
    connectWith({ PASEO_HOME: await paseoHome({ listen: address, credential }), PASEO_PASSWORD: "hunter2" });
    await connection.start();
  }
  assert.deepEqual(hellos(), Array(5).fill({ kind: "password", password: "hunter2" }));
});

test("sends no credential when it has neither", async () => {
  connectWith({ PASEO_HOME: await paseoHome({ listen: address }) });
  await connection.start();
  assert.deepEqual(hellos(), [undefined]);
});

test("reads the local credential again for each connection", async () => {
  const home = await paseoHome({ listen: address, credential: TOKEN });
  connectWith({ PASEO_HOME: home });
  await connection.start();
  const renewed = "b".repeat(43);
  await writeFile(path.join(home, "local-credential"), renewed);
  daemon.dropClient();
  await until(() => daemon.connections === 2 && connection.currentState().status === "connected");
  assert.deepEqual(hellos(), [
    { kind: "localCredential", token: TOKEN },
    { kind: "localCredential", token: renewed },
  ]);
});

test("dials the owner socket of the daemon in the pid file, without a credential", async () => {
  const owner = await ownerDaemon();
  const home = await paseoHome({ listen: address, credential: TOKEN, pid: { ownerEndpoint: owner.socketPath } });
  connectWith({ PASEO_HOME: home, PASEO_PASSWORD: "hunter2" });
  await connection.start();
  assert.deepEqual(connection.currentState(), { status: "connected" });
  assert.equal(daemon.connections, 0);
  assert.deepEqual(owner.daemon.upgradePaths, ["/ws"]);
  const hello = owner.daemon.received.find((envelope) => envelope.type === "hello")!;
  assert.equal("auth" in hello, false);
});

test("dials an explicit PASEO_HOST rather than the owner socket", async () => {
  const owner = await ownerDaemon();
  const home = await paseoHome({ listen: address, pid: { ownerEndpoint: owner.socketPath } });
  connectWith({ PASEO_HOST: address, PASEO_HOME: home, PASEO_PASSWORD: "hunter2" });
  await connection.start();
  assert.equal(owner.daemon.connections, 0);
  assert.deepEqual(hellos(), [{ kind: "password", password: "hunter2" }]);
});

test("takes the owner socket a worker published under an older supervisor", async () => {
  const owner = await ownerDaemon();
  const pid = { pid: 4242, serverId: "srv_a" };
  const record = { pid: process.pid, supervisorPid: 4242, serverId: "srv_a", ownerEndpoint: owner.socketPath, startedAt: "2026-12-19T00:00:00Z" };
  connectWith({ PASEO_HOME: await paseoHome({ listen: address, pid, workerRecord: record }) });
  await connection.start();
  assert.equal(owner.daemon.connections, 1);
  assert.equal(daemon.connections, 0);
});

test("ignores a worker's owner socket from another supervisor or server", async () => {
  const owner = await ownerDaemon();
  const pid = { pid: 4242, serverId: "srv_a" };
  const record = { pid: process.pid, ownerEndpoint: owner.socketPath, startedAt: "2026-12-19T00:00:00Z" };
  for (const mismatch of [{ supervisorPid: 1, serverId: "srv_a" }, { supervisorPid: 4242, serverId: "srv_b" }]) {
    connectWith({ PASEO_HOME: await paseoHome({ listen: address, credential: TOKEN, pid, workerRecord: { ...record, ...mismatch } }) });
    await connection.start();
  }
  assert.equal(owner.daemon.connections, 0);
  assert.deepEqual(hellos(), Array(2).fill({ kind: "localCredential", token: TOKEN }));
});

test("dials a daemon that listens on a Unix socket", async () => {
  const owner = await ownerDaemon();
  connectWith({ PASEO_HOME: await paseoHome({ listen: owner.socketPath }), PASEO_PASSWORD: "hunter2" });
  await connection.start();
  assert.deepEqual(connection.currentState(), { status: "connected" });
  const hello = owner.daemon.received.find((envelope) => envelope.type === "hello")!;
  assert.deepEqual(hello.auth, { kind: "password", password: "hunter2" });
});
