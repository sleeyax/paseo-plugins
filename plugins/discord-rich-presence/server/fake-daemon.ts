import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Duplex } from "node:stream";

type Json = Record<string, unknown>;

const WEBSOCKET_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const OP_TEXT = 1;
const OP_CLOSE = 8;

function encode(op: number, payload: Buffer): Buffer {
  const length =
    payload.length < 126
      ? Buffer.from([payload.length])
      : Buffer.from([126, payload.length >> 8, payload.length & 0xff]);
  return Buffer.concat([Buffer.from([0x80 | op]), length, payload]);
}

/** Takes the complete frames off the front of `buffer`; a browser or Node client always masks them. */
function decode(buffer: Buffer): { frames: { op: number; payload: Buffer }[]; rest: Buffer } {
  const frames: { op: number; payload: Buffer }[] = [];
  let rest = buffer;
  while (rest.length >= 2) {
    const extended = (rest[1]! & 0x7f) === 126;
    const start = extended ? 4 : 2;
    if (rest.length < start + 4) break;
    const length = extended ? rest.readUInt16BE(2) : rest[1]! & 0x7f;
    const end = start + 4 + length;
    if (rest.length < end) break;
    const mask = rest.subarray(start, start + 4);
    const payload = Buffer.from(rest.subarray(start + 4, end).map((byte, index) => byte ^ mask[index % 4]!));
    frames.push({ op: rest[0]! & 0x0f, payload });
    rest = rest.subarray(end);
  }
  return { frames, rest };
}

export class FakeDaemon {
  readonly received: Json[] = [];
  readonly upgradePaths: string[] = [];
  connections = 0;
  onEnvelope: (envelope: Json) => void = () => {};
  private client: Duplex | null = null;
  private readonly server = createServer();

  /** Listens on loopback TCP, or on `socketPath` when given, and resolves with what it listens on. */
  async listen(socketPath?: string): Promise<string> {
    this.server.on("upgrade", (request, stream: Duplex) => {
      const accept = createHash("sha1").update(request.headers["sec-websocket-key"] + WEBSOCKET_GUID).digest("base64");
      stream.write(
        `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
      );
      this.connections += 1;
      this.upgradePaths.push(request.url ?? "");
      this.client = stream;
      this.read(stream);
    });
    if (socketPath) {
      await new Promise<void>((resolve) => this.server.listen(socketPath, resolve));
      return socketPath;
    }
    await new Promise<void>((resolve) => this.server.listen(0, "127.0.0.1", resolve));
    return `127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  private read(stream: Duplex): void {
    let buffer: Buffer = Buffer.alloc(0);
    stream.on("error", () => {});
    stream.on("data", (chunk: Buffer) => {
      const { frames, rest } = decode(Buffer.concat([buffer, chunk]));
      buffer = rest;
      for (const frame of frames) {
        if (frame.op === OP_CLOSE) stream.end(encode(OP_CLOSE, frame.payload));
        if (frame.op !== OP_TEXT) continue;
        const envelope = JSON.parse(frame.payload.toString()) as Json;
        this.received.push(envelope);
        this.onEnvelope(envelope);
      }
    });
  }

  send(envelope: Json): void {
    this.client?.write(encode(OP_TEXT, Buffer.from(JSON.stringify(envelope))));
  }

  sendMessage(type: string, payload: Json): void {
    this.send({ type: "session", message: { type, payload } });
  }

  acceptHello(): void {
    this.sendMessage("status", { status: "server_info" });
  }

  requests(type: string): Json[] {
    return this.received.map((envelope) => (envelope.message ?? {}) as Json).filter((message) => message.type === type);
  }

  dropClient(): void {
    this.client?.destroy();
  }

  stop(): void {
    this.dropClient();
    this.server.close();
  }
}
