import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { FakeDaemon } from "./fake-daemon.ts";
import { PaseoSocket, type PaseoSocketOptions } from "./paseo-socket.ts";

let daemon: FakeDaemon;
let url: string;
let socket: PaseoSocket | null;
let updates: number;
let lost: string[];

function open(options: Partial<PaseoSocketOptions> = {}): PaseoSocket {
  socket = new PaseoSocket({
    url,
    clientId: "test",
    onUpdate: () => (updates += 1),
    onLost: (error) => lost.push(error.message),
    ...options,
  });
  return socket;
}

function settle(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

beforeEach(async () => {
  daemon = new FakeDaemon();
  url = `ws://${await daemon.listen()}/ws`;
  updates = 0;
  lost = [];
  socket = null;
});

afterEach(() => {
  socket?.close();
  daemon.stop();
});

test("is ready once the daemon accepts the hello", async () => {
  daemon.onEnvelope = () => daemon.acceptHello();
  await open({ auth: { kind: "password", password: "not a token" } }).ready;
  const hello = daemon.received[0]!;
  assert.equal(hello.type, "hello");
  assert.equal(hello.clientId, "test");
  assert.deepEqual(hello.auth, { kind: "password", password: "not a token" });
});

test("asks for the workspaces that belong to no project", async () => {
  daemon.onEnvelope = () => daemon.acceptHello();
  await open().ready;
  const capabilities = daemon.received[0]!.capabilities as Record<string, unknown>;
  assert.equal(capabilities.projectless_workspaces, true);
});

test("sends no credential without one", async () => {
  daemon.onEnvelope = () => daemon.acceptHello();
  await open().ready;
  assert.equal("auth" in daemon.received[0]!, false);
});

test("names the reason the daemon refuses the hello", async () => {
  daemon.onEnvelope = () => daemon.send({ type: "hello.rejected", reason: "incorrect_password" });
  await assert.rejects(open().ready, /Incorrect password/);
  assert.deepEqual(lost, ["Incorrect password"]);
});

test("gives up on a daemon that never answers the hello", async () => {
  await assert.rejects(open({ connectTimeoutMs: 50 }).ready, /did not answer in time/);
});

test("fails when nothing listens at the address", async () => {
  daemon.stop();
  await assert.rejects(open().ready, /Could not reach Paseo/);
  assert.equal(lost.length, 1);
});

test("matches each answer to its request", async () => {
  const asked: { type: string; requestId: string }[] = [];
  daemon.onEnvelope = (envelope) => {
    if (envelope.type === "hello") return daemon.acceptHello();
    asked.push(envelope.message as { type: string; requestId: string });
    if (asked.length < 2) return;
    for (const { type, requestId } of asked.reverse()) daemon.sendMessage("answer", { requestId, type });
  };
  const connection = open();
  await connection.ready;
  const [first, second] = await Promise.all([connection.request("first"), connection.request("second")]);
  assert.equal(first.type, "first");
  assert.equal(second.type, "second");
});

test("rejects a request the daemon reports an error for, and stays connected", async () => {
  daemon.onEnvelope = (envelope) => {
    if (envelope.type === "hello") return daemon.acceptHello();
    const { requestId } = envelope.message as { requestId: string };
    daemon.sendMessage("rpc_error", { requestId, error: "no such list" });
  };
  const connection = open();
  await connection.ready;
  await assert.rejects(connection.request("anything"), /no such list/);
  assert.deepEqual(lost, []);
});

test("rejects a request the daemon does not answer", async () => {
  daemon.onEnvelope = (envelope) => envelope.type === "hello" && daemon.acceptHello();
  const connection = open({ requestTimeoutMs: 50 });
  await connection.ready;
  await assert.rejects(connection.request("anything"), /did not answer anything in time/);
});

test("rejects open requests when the connection drops", async () => {
  daemon.onEnvelope = (envelope) => (envelope.type === "hello" ? daemon.acceptHello() : daemon.dropClient());
  const connection = open();
  await connection.ready;
  await assert.rejects(connection.request("anything"));
  assert.equal(lost.length, 1);
});

test("reports workspace and agent updates, and nothing else", async () => {
  daemon.onEnvelope = () => daemon.acceptHello();
  await open().ready;
  daemon.sendMessage("workspace_update", {});
  daemon.sendMessage("agent_update", {});
  daemon.sendMessage("something_else", {});
  await settle(50);
  assert.equal(updates, 2);
});

test("ignores frames it cannot read", async () => {
  daemon.onEnvelope = () => {
    daemon.send([] as unknown as Record<string, unknown>);
    daemon.send({ type: "session" });
    daemon.acceptHello();
  };
  await open().ready;
  assert.deepEqual(lost, []);
});

test("drops a daemon that stops answering pings", async () => {
  daemon.onEnvelope = (envelope) => envelope.type === "hello" && daemon.acceptHello();
  await open({ heartbeatIntervalMs: 30 }).ready;
  await settle(150);
  assert.deepEqual(lost, ["Paseo stopped answering"]);
});

test("keeps a daemon that answers pings", async () => {
  daemon.onEnvelope = (envelope) => (envelope.type === "hello" ? daemon.acceptHello() : daemon.send({ type: "pong" }));
  await open({ heartbeatIntervalMs: 30 }).ready;
  await settle(200);
  assert.deepEqual(lost, []);
});

test("does not report a close of its own as a loss", async () => {
  daemon.onEnvelope = () => daemon.acceptHello();
  const connection = open();
  await connection.ready;
  connection.close();
  await settle(50);
  assert.deepEqual(lost, []);
  await assert.rejects(connection.request("anything"), /Not connected/);
});
