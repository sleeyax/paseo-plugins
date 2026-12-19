import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { decodeFrames, SocketWebSocket } from "./socket-websocket.ts";

const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

let directory: string;
let socketPath: string;
let server: Server;
let peer: Promise<Socket>;
let client: SocketWebSocket | null;

/** A server frame, unmasked, with the length encoding RFC 6455 picks for its size. */
function frame(op: number, payload: Buffer, fin = true): Buffer {
  const first = (fin ? 0x80 : 0) | op;
  if (payload.length < 126) return Buffer.concat([Buffer.from([first, payload.length]), payload]);
  if (payload.length < 0x10000) {
    const header = Buffer.from([first, 126, 0, 0]);
    header.writeUInt16BE(payload.length, 2);
    return Buffer.concat([header, payload]);
  }
  const header = Buffer.alloc(10);
  header[0] = first;
  header[1] = 127;
  header.writeBigUInt64BE(BigInt(payload.length), 2);
  return Buffer.concat([header, payload]);
}

function listen(answer: (key: string) => string): void {
  server = createServer();
  peer = new Promise((resolve) => {
    server.on("connection", (socket) => {
      let head = "";
      const onData = (chunk: Buffer) => {
        head += chunk.toString("latin1");
        if (!head.includes("\r\n\r\n")) return;
        socket.off("data", onData);
        const key = /Sec-WebSocket-Key: (.+)\r\n/.exec(head)![1]!;
        socket.write(answer(key));
        resolve(socket);
      };
      socket.on("data", onData);
    });
  });
  server.listen(socketPath);
}

function accept(key: string): string {
  const digest = createHash("sha1").update(key + GUID).digest("base64");
  return `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${digest}\r\n\r\n`;
}

function opened(socket: SocketWebSocket): Promise<void> {
  return new Promise((resolve) => socket.addEventListener("open", resolve));
}

function messages(socket: SocketWebSocket, count: number): Promise<unknown[]> {
  const received: unknown[] = [];
  return new Promise((resolve) =>
    socket.addEventListener("message", ({ data }) => {
      received.push(data);
      if (received.length === count) resolve(received);
    }),
  );
}

function readFrames(socket: Socket, count: number): Promise<{ op: number; payload: Buffer }[]> {
  let buffer = Buffer.alloc(0);
  return new Promise((resolve) => {
    socket.on("data", (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      const { frames } = decodeFrames(buffer);
      if (frames.length >= count) resolve(frames);
    });
  });
}

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "drp-ws-"));
  socketPath = path.join(directory, "daemon.sock");
  client = null;
});

afterEach(async () => {
  client?.close();
  server.close();
  await rm(directory, { recursive: true, force: true });
});

test("sends masked text frames once the upgrade is accepted", async () => {
  listen(accept);
  client = new SocketWebSocket(socketPath);
  await opened(client);
  const socket = await peer;
  const large = "x".repeat(70_000);
  const received = readFrames(socket, 2);
  client.send("hello");
  client.send(large);
  const [first, second] = await received;
  assert.deepEqual([first!.op, first!.payload.toString()], [1, "hello"]);
  assert.equal(second!.payload.toString(), large);
});

test("reads short, medium, long and fragmented messages", async () => {
  listen(accept);
  client = new SocketWebSocket(socketPath);
  const received = messages(client, 4);
  await opened(client);
  const socket = await peer;
  const medium = "m".repeat(300);
  const long = "l".repeat(70_000);
  socket.write(Buffer.concat([frame(1, Buffer.from("short")), frame(1, Buffer.from(medium))]));
  socket.write(frame(1, Buffer.from(long)));
  socket.write(Buffer.concat([frame(1, Buffer.from("frag"), false), frame(0, Buffer.from("men"), false)]));
  socket.write(frame(0, Buffer.from("ted")));
  assert.deepEqual(await received, ["short", medium, long, "fragmented"]);
});

test("reads a frame split across chunks and one sent with the handshake", async () => {
  server = createServer((socket) => {
    socket.once("data", (chunk: Buffer) => {
      const key = /Sec-WebSocket-Key: (.+)\r\n/.exec(chunk.toString("latin1"))![1]!;
      const message = frame(1, Buffer.from("together"));
      socket.write(Buffer.concat([Buffer.from(accept(key)), message.subarray(0, 3)]));
      setTimeout(() => socket.write(message.subarray(3)), 20);
    });
  });
  server.listen(socketPath);
  client = new SocketWebSocket(socketPath);
  assert.deepEqual(await messages(client, 1), ["together"]);
});

test("answers a ping with a pong", async () => {
  listen(accept);
  client = new SocketWebSocket(socketPath);
  await opened(client);
  const socket = await peer;
  const answered = readFrames(socket, 1);
  socket.write(frame(9, Buffer.from("beat")));
  const [pong] = await answered;
  assert.deepEqual([pong!.op, pong!.payload.toString()], [10, "beat"]);
});

test("closes with the reason the server gives", async () => {
  listen(accept);
  client = new SocketWebSocket(socketPath);
  await opened(client);
  const socket = await peer;
  const closed = new Promise<string>((resolve) => client!.addEventListener("close", ({ reason }) => resolve(reason)));
  socket.write(frame(8, Buffer.concat([Buffer.from([0x03, 0xe8]), Buffer.from("going away")])));
  socket.on("data", () => socket.end());
  assert.equal(await closed, "going away");
});

test("closes without opening when the upgrade is refused", async () => {
  listen(() => "HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\n\r\n");
  client = new SocketWebSocket(socketPath);
  let didOpen = false;
  client.addEventListener("open", () => (didOpen = true));
  const reason = await new Promise<string>((resolve) => client!.addEventListener("close", (event) => resolve(event.reason)));
  assert.equal(didOpen, false);
  assert.match(reason, /refused/);
});

test("reports an error when nothing listens on the socket", async () => {
  server = createServer();
  client = new SocketWebSocket(path.join(directory, "missing.sock"));
  await new Promise<void>((resolve) => client!.addEventListener("error", resolve));
});
