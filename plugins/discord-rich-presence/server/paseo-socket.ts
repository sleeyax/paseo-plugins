import { randomUUID } from "node:crypto";
import { SocketWebSocket } from "./socket-websocket.ts";

const CONNECT_TIMEOUT_MS = 15_000;
const REQUEST_TIMEOUT_MS = 60_000;
const HEARTBEAT_INTERVAL_MS = 15_000;
const OPEN = 1;

const CAPABILITIES = {
  hello_rejection: true,
  owned_subscriptions: true,
  explicit_event_subscriptions: true,
  selective_agent_timeline: true,
  workspace_setup_blocked: true,
  // Without it the daemon reports a waiting workspace as running.
  workspace_waiting_status: true,
  // Without it the daemon leaves out agents of providers it thinks the client does not know.
  all_providers: true,
  // Without it the daemon leaves out workspaces that belong to no project, and their agents.
  projectless_workspaces: true,
};

const REJECTIONS: Record<string, string> = {
  password_required: "Password required",
  incorrect_password: "Incorrect password",
  incompatible_protocol: "Incompatible protocol version",
};

type Fields = Record<string, unknown>;

export type DaemonAuth = { kind: "password"; password: string } | { kind: "localCredential"; token: string };

export type PaseoSocketOptions = {
  url: string;
  /** Dials `url` over this Unix socket or named pipe instead of TCP. */
  socketPath?: string;
  clientId: string;
  auth?: DaemonAuth;
  connectTimeoutMs?: number;
  requestTimeoutMs?: number;
  heartbeatIntervalMs?: number;
  /** A workspace or agent that a list call subscribed to has changed. */
  onUpdate: () => void;
  /** The socket is unusable from here on. Not called for a `close()` of our own. */
  onLost: (error: Error) => void;
};

interface WebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(): void;
  addEventListener(type: "open" | "error", listener: () => void): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  addEventListener(type: "close", listener: (event: { reason: string }) => void): void;
}

type Pending = {
  resolve: (payload: Fields) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

function record(value: unknown): Fields | null {
  return typeof value === "object" && value !== null ? (value as Fields) : null;
}

function parseEnvelope(data: unknown): Fields | null {
  if (typeof data !== "string") return null;
  try {
    return record(JSON.parse(data));
  } catch {
    return null;
  }
}

/** One connection to the daemon, for as long as it lasts: a lost one is replaced, not revived. */
export class PaseoSocket {
  /** Settles once the daemon has accepted the hello, or the socket was lost before that. */
  readonly ready: Promise<void>;
  private readonly socket: WebSocketLike;
  private readonly pending = new Map<string, Pending>();
  private readonly options: PaseoSocketOptions;
  private readonly connectTimer: ReturnType<typeof setTimeout>;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private heardSincePing = true;
  private ended = false;
  private accept!: () => void;
  private refuse!: (error: Error) => void;

  constructor(options: PaseoSocketOptions) {
    this.options = options;
    this.ready = new Promise((resolve, reject) => {
      this.accept = resolve;
      this.refuse = reject;
    });
    this.ready.catch(() => undefined);
    this.socket = options.socketPath
      ? new SocketWebSocket(options.socketPath, new URL(options.url).pathname)
      : new WebSocket(options.url);
    this.connectTimer = setTimeout(
      () => this.lose("Paseo did not answer in time"),
      options.connectTimeoutMs ?? CONNECT_TIMEOUT_MS,
    );
    this.socket.addEventListener("open", () => this.sayHello());
    this.socket.addEventListener("message", (event) => this.receive(event.data));
    this.socket.addEventListener("error", () => this.lose(`Could not reach Paseo at ${options.socketPath ?? options.url}`));
    this.socket.addEventListener("close", (event) => this.lose(event.reason || "Paseo closed the connection"));
  }

  /** Resolves with the payload of the daemon's answer to this request. */
  request(type: string, fields: Fields = {}): Promise<Fields> {
    return new Promise((resolve, reject) => {
      if (this.ended || this.socket.readyState !== OPEN) {
        reject(new Error("Not connected to Paseo"));
        return;
      }
      const requestId = randomUUID();
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error(`Paseo did not answer ${type} in time`));
      }, this.options.requestTimeoutMs ?? REQUEST_TIMEOUT_MS);
      this.pending.set(requestId, { resolve, reject, timer });
      this.send({ type: "session", message: { ...fields, type, requestId } });
    });
  }

  close(): void {
    this.end(new Error("The connection to Paseo was closed"));
  }

  private send(envelope: Fields): void {
    this.socket.send(JSON.stringify(envelope));
  }

  private sayHello(): void {
    if (this.ended) return;
    const { clientId, auth } = this.options;
    this.send({
      type: "hello",
      clientId,
      clientType: "cli",
      protocolVersion: 1,
      capabilities: CAPABILITIES,
      ...(auth ? { auth } : {}),
    });
  }

  private receive(data: unknown): void {
    if (this.ended) return;
    this.heardSincePing = true;
    const envelope = parseEnvelope(data);
    if (envelope?.type === "hello.rejected") {
      this.lose(REJECTIONS[String(envelope.reason)] ?? "Paseo refused the connection");
      return;
    }
    const message = envelope?.type === "session" ? record(envelope.message) : null;
    if (message) this.receiveMessage(message);
  }

  private receiveMessage(message: Fields): void {
    const payload = record(message.payload) ?? {};
    if (message.type === "status" && payload.status === "server_info") {
      this.becomeReady();
      return;
    }
    if (message.type === "workspace_update" || message.type === "agent_update") {
      this.options.onUpdate();
      return;
    }
    if (typeof payload.requestId === "string") this.settle(payload.requestId, message.type, payload);
  }

  private settle(requestId: string, type: unknown, payload: Fields): void {
    const pending = this.pending.get(requestId);
    if (!pending) return;
    this.pending.delete(requestId);
    clearTimeout(pending.timer);
    if (type === "rpc_error") pending.reject(new Error(String(payload.error ?? "Paseo could not answer")));
    else pending.resolve(payload);
  }

  private becomeReady(): void {
    clearTimeout(this.connectTimer);
    this.heartbeatTimer ??= setInterval(
      () => this.beat(),
      this.options.heartbeatIntervalMs ?? HEARTBEAT_INTERVAL_MS,
    );
    this.accept();
  }

  private beat(): void {
    if (!this.heardSincePing) {
      this.lose("Paseo stopped answering");
      return;
    }
    if (this.socket.readyState !== OPEN) return;
    this.heardSincePing = false;
    this.send({ type: "ping" });
  }

  private lose(reason: string): void {
    if (this.ended) return;
    const error = new Error(reason);
    this.end(error);
    this.options.onLost(error);
  }

  private end(error: Error): void {
    if (this.ended) return;
    this.ended = true;
    clearTimeout(this.connectTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
    this.refuse(error);
    this.socket.close();
  }
}
