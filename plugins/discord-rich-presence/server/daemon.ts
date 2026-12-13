import { promises as fs } from "node:fs";
import {
  isPidFileDaemon,
  parseLocalCredential,
  resolveDaemonPassword,
  resolveDaemonUrl,
  type Env,
} from "../shared/daemon-url.ts";
import type { PresenceSnapshot } from "../shared/presence.ts";
import { toPresenceSnapshot } from "../shared/snapshot.ts";
import { PaseoSocket, type DaemonAuth } from "./paseo-socket.ts";
import { daemonConfigPath, localCredentialPath, pidFilePath } from "./paths.ts";

/** The daemon routes a `plugin:`-prefixed client id to its own plugin session, and that handshake never completes for a websocket. */
const DAEMON_CLIENT_ID = "discord-rich-presence";

const WORKSPACE_PAGE_LIMIT = 50;
const AGENT_PAGE_LIMIT = 100;
const RECONNECT_BASE_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;

export type DaemonState =
  | { status: "connecting" }
  | { status: "connected" }
  | { status: "failed"; error: string };

async function readJsonFile(target: string): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = JSON.parse(await fs.readFile(target, "utf8"));
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function readTextFile(target: string): Promise<string | null> {
  try {
    return await fs.readFile(target, "utf8");
  } catch {
    return null;
  }
}

function stringField(record: Record<string, unknown> | null, key: string): string | null {
  const value = record?.[key];
  return typeof value === "string" ? value : null;
}

function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * The plugin backend's own `paseo` handle only exists inside an RPC call, so a presence that has to
 * be live before anyone opens a panel needs its own connection. The daemon's address and credential
 * come from the same places the CLI reads them, and the subprocess inherits the daemon's environment.
 */
export class DaemonConnection {
  private target: { url: string; host: string } | null = null;
  private socket: PaseoSocket | null = null;
  private state: DaemonState = { status: "connecting" };
  private subscribed = false;
  private stopped = false;
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly env: Env;
  private readonly onUpdate: () => void;

  constructor(options: { env?: Env; onUpdate: () => void }) {
    this.env = options.env ?? process.env;
    this.onUpdate = options.onUpdate;
  }

  currentState(): DaemonState {
    return this.state;
  }

  async start(): Promise<void> {
    if (this.stopped) return;
    const pid = await readJsonFile(pidFilePath(this.env));
    const config = await readJsonFile(daemonConfigPath(this.env));
    if (this.stopped) return;
    const daemonSection = (config?.daemon ?? null) as Record<string, unknown> | null;
    const target = resolveDaemonUrl({
      env: this.env,
      pidListen: stringField(pid, "listen") ?? stringField(pid, "sockPath"),
      configListen: stringField(daemonSection, "listen"),
    });
    if (target.error !== undefined) {
      this.state = { status: "failed", error: target.error };
      return;
    }

    this.target = { url: target.url, host: target.host };
    await this.connect();
  }

  /**
   * The daemon writes a new local credential on every start, so it is read again for each connection.
   * Unlike a password, a session signed in with it survives the password being set or changed from the app.
   */
  private async resolveAuth(host: string): Promise<DaemonAuth | undefined> {
    const listen = stringField(await readJsonFile(pidFilePath(this.env)), "listen");
    if (listen !== null && isPidFileDaemon(host, listen)) {
      const contents = await readTextFile(localCredentialPath(this.env));
      const token = contents === null ? null : parseLocalCredential(contents);
      if (token) return { kind: "localCredential", token };
    }
    const password = resolveDaemonPassword(this.env);
    return password ? { kind: "password", password } : undefined;
  }

  private async connect(): Promise<void> {
    if (this.stopped || !this.target) return;
    this.state = { status: "connecting" };
    this.subscribed = false;
    try {
      const auth = await this.resolveAuth(this.target.host);
      if (this.stopped) return;
      const socket = new PaseoSocket({
        url: this.target.url,
        auth,
        clientId: DAEMON_CLIENT_ID,
        onUpdate: this.onUpdate,
        onLost: (error) => this.fail(error),
      });
      this.socket = socket;
      await socket.ready;
      if (this.socket !== socket) return;
      this.state = { status: "connected" };
      this.onUpdate();
    } catch (error) {
      // A lost socket has already been through `fail`, which keeps one retry scheduled at a time.
      this.fail(error);
    }
  }

  private fail(error: unknown): void {
    this.socket?.close();
    this.socket = null;
    if (this.stopped) return;
    this.state = { status: "failed", error: error instanceof Error ? error.message : String(error) };
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    if (this.stopped || this.retryTimer) return;
    this.attempt += 1;
    const delay = Math.min(RECONNECT_BASE_MS * 2 ** (this.attempt - 1), RECONNECT_MAX_MS);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.connect();
    }, delay);
    this.retryTimer.unref?.();
  }

  /**
   * Lists rather than accumulating the update stream: the presence only needs a handful of fields,
   * and a list call keeps a missed or replayed event from drifting the counts.
   * The project list is the settings surface's, not the presence's: a project with no workspace
   * open still has to be listed so a detail level can be set on it.
   * A project list that fails is dropped instead, because failing the snapshot would stall the presence behind a reconnect over data it never reads.
   */
  async snapshot(): Promise<PresenceSnapshot | null> {
    const socket = this.socket;
    if (!socket || this.state.status !== "connected") return null;
    const subscribe = this.subscribed ? {} : { subscribe: {} };
    this.subscribed = true;
    try {
      const [workspaces, agents, projects] = await Promise.all([
        socket.request("fetch_workspaces_request", { page: { limit: WORKSPACE_PAGE_LIMIT }, ...subscribe }),
        socket.request("fetch_agents_request", { scope: "active", page: { limit: AGENT_PAGE_LIMIT }, ...subscribe }),
        socket.request("project.list.request").catch(() => ({ projects: [] })),
      ]);
      this.attempt = 0;
      return toPresenceSnapshot(list(workspaces.entries), list(agents.entries), list(projects.projects));
    } catch (error) {
      if (this.socket === socket) this.fail(error);
      return null;
    }
  }

  stop(): void {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.socket?.close();
    this.socket = null;
  }
}
