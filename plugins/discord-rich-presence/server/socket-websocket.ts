import { createHash, randomBytes } from "node:crypto";
import { connect, type Socket } from "node:net";

const WEBSOCKET_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_HANDSHAKE_BYTES = 16 * 1024;

const OP_CONTINUATION = 0x0;
const OP_TEXT = 0x1;
const OP_BINARY = 0x2;
const OP_CLOSE = 0x8;
const OP_PING = 0x9;
const OP_PONG = 0xa;

const CONNECTING = 0;
const OPEN = 1;
const CLOSING = 2;
const CLOSED = 3;

type Listeners = {
  open: (() => void)[];
  message: ((event: { data: unknown }) => void)[];
  error: (() => void)[];
  close: ((event: { reason: string }) => void)[];
};

/** A client frame: always masked, as RFC 6455 requires of every client. */
function encodeFrame(op: number, payload: Buffer): Buffer {
  let header: Buffer;
  if (payload.length < 126) {
    header = Buffer.from([0x80 | op, 0x80 | payload.length]);
  } else if (payload.length < 0x10000) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | op;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | op;
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  const mask = randomBytes(4);
  const masked = Buffer.alloc(payload.length);
  for (let index = 0; index < payload.length; index += 1) masked[index] = payload[index]! ^ mask[index % 4]!;
  return Buffer.concat([header, mask, masked]);
}

type Frame = { fin: boolean; op: number; payload: Buffer };

/** Takes the complete frames off the front of `buffer`, unmasking any a server masked anyway. */
export function decodeFrames(buffer: Buffer): { frames: Frame[]; rest: Buffer } {
  const frames: Frame[] = [];
  let offset = 0;
  while (buffer.length - offset >= 2) {
    const first = buffer[offset]!;
    const second = buffer[offset + 1]!;
    const masked = (second & 0x80) !== 0;
    let length = second & 0x7f;
    let cursor = offset + 2;
    if (length === 126) {
      if (buffer.length < cursor + 2) break;
      length = buffer.readUInt16BE(cursor);
      cursor += 2;
    } else if (length === 127) {
      if (buffer.length < cursor + 8) break;
      length = Number(buffer.readBigUInt64BE(cursor));
      cursor += 8;
    }
    const maskEnd = cursor + (masked ? 4 : 0);
    if (buffer.length < maskEnd + length) break;
    let payload = buffer.subarray(maskEnd, maskEnd + length);
    if (masked) {
      const mask = buffer.subarray(cursor, maskEnd);
      payload = Buffer.from(payload.map((byte, index) => byte ^ mask[index % 4]!));
    }
    frames.push({ fin: (first & 0x80) !== 0, op: first & 0x0f, payload: Buffer.from(payload) });
    offset = maskEnd + length;
  }
  return { frames, rest: buffer.subarray(offset) };
}

/**
 * The slice of the WebSocket API that `PaseoSocket` uses, spoken over a Unix socket or named pipe.
 * `globalThis.WebSocket` dials only TCP, and the `ws` package is CommonJS, which the daemon's compiler breaks.
 */
export class SocketWebSocket {
  readyState = CONNECTING;
  private readonly socket: Socket;
  private readonly key = randomBytes(16).toString("base64");
  private readonly listeners: Listeners = { open: [], message: [], error: [], close: [] };
  private handshake: Buffer | null = Buffer.alloc(0);
  private pending: Buffer = Buffer.alloc(0);
  private fragments: { op: number; parts: Buffer[] } | null = null;
  private closeReason = "";

  constructor(socketPath: string, requestPath = "/ws") {
    this.socket = connect({ path: socketPath });
    this.socket.on("connect", () => {
      this.socket.write(
        [
          `GET ${requestPath} HTTP/1.1`,
          "Host: localhost",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Key: ${this.key}`,
          "Sec-WebSocket-Version: 13",
          "",
          "",
        ].join("\r\n"),
      );
    });
    this.socket.on("data", (chunk: Buffer) => this.receive(chunk));
    this.socket.on("error", () => this.emit("error"));
    this.socket.on("close", () => this.finish());
  }

  addEventListener<Type extends keyof Listeners>(type: Type, listener: Listeners[Type][number]): void {
    (this.listeners[type] as Listeners[Type][number][]).push(listener);
  }

  send(data: string): void {
    if (this.readyState !== OPEN) throw new Error("The socket is not open");
    this.socket.write(encodeFrame(OP_TEXT, Buffer.from(data)));
  }

  close(): void {
    if (this.readyState === CLOSED || this.readyState === CLOSING) return;
    const wasOpen = this.readyState === OPEN;
    this.readyState = CLOSING;
    if (wasOpen) this.socket.end(encodeFrame(OP_CLOSE, Buffer.alloc(0)));
    else this.socket.destroy();
  }

  private emit(type: "open" | "error"): void {
    for (const listener of this.listeners[type]) listener();
  }

  private finish(): void {
    if (this.readyState === CLOSED) return;
    this.readyState = CLOSED;
    for (const listener of this.listeners.close) listener({ reason: this.closeReason });
  }

  private fail(reason: string): void {
    this.closeReason = reason;
    this.socket.destroy();
  }

  private receive(chunk: Buffer): void {
    if (this.handshake !== null) {
      const received: Buffer = Buffer.concat([this.handshake, chunk]);
      const end = received.indexOf("\r\n\r\n");
      if (end === -1) {
        if (received.length > MAX_HANDSHAKE_BYTES) this.fail("Paseo sent an oversized handshake");
        else this.handshake = received;
        return;
      }
      this.handshake = null;
      if (!this.accepts(received.subarray(0, end).toString("latin1"))) {
        this.fail("Paseo refused the websocket upgrade");
        return;
      }
      this.readyState = OPEN;
      this.emit("open");
      chunk = received.subarray(end + 4);
      if (chunk.length === 0) return;
    }
    const { frames, rest } = decodeFrames(Buffer.concat([this.pending, chunk]));
    this.pending = rest;
    for (const frame of frames) this.handle(frame);
  }

  private accepts(head: string): boolean {
    const [status, ...headers] = head.split("\r\n");
    if (!/^HTTP\/1\.1 101\b/.test(status ?? "")) return false;
    const expected = createHash("sha1").update(this.key + WEBSOCKET_GUID).digest("base64");
    return headers.some((line) => {
      const colon = line.indexOf(":");
      return line.slice(0, colon).trim().toLowerCase() === "sec-websocket-accept" && line.slice(colon + 1).trim() === expected;
    });
  }

  private handle(frame: Frame): void {
    if (this.readyState === CLOSED) return;
    switch (frame.op) {
      case OP_PING:
        this.socket.write(encodeFrame(OP_PONG, frame.payload));
        return;
      case OP_PONG:
        return;
      case OP_CLOSE:
        this.closeReason = frame.payload.length > 2 ? frame.payload.subarray(2).toString("utf8") : "";
        if (this.readyState === OPEN) {
          this.readyState = CLOSING;
          this.socket.end(encodeFrame(OP_CLOSE, frame.payload.subarray(0, 2)));
        }
        return;
      case OP_TEXT:
      case OP_BINARY:
        if (frame.fin) this.deliver(frame.op, frame.payload);
        else this.fragments = { op: frame.op, parts: [frame.payload] };
        return;
      case OP_CONTINUATION:
        if (!this.fragments) return;
        this.fragments.parts.push(frame.payload);
        if (frame.fin) {
          const { op, parts } = this.fragments;
          this.fragments = null;
          this.deliver(op, Buffer.concat(parts));
        }
        return;
    }
  }

  private deliver(op: number, payload: Buffer): void {
    const data = op === OP_TEXT ? payload.toString("utf8") : payload;
    for (const listener of this.listeners.message) listener({ data });
  }
}
