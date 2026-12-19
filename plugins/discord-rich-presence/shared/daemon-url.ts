export type Env = Record<string, string | undefined>;

export const DEFAULT_DAEMON_HOST = "127.0.0.1:6767";

/** A daemon reached over a Unix socket or named pipe is still addressed as this URL; only its path matters. */
export const SOCKET_URL = "ws://localhost/ws";

export type DaemonTarget = { url: string; host: string; socketPath?: string };

function socketPathOf(host: string): string | null {
  if (host.startsWith("unix://") || host.startsWith("pipe://")) return host.replace(/^(unix|pipe):\/\//, "") || null;
  if (host.startsWith("/") || host.startsWith("\\\\.\\pipe\\")) return host;
  return null;
}

/** Mirrors the CLI's host resolution order for an explicit or listening address. */
export function resolveDaemonUrl(input: {
  env: Env;
  pidListen?: string | null;
  configListen?: string | null;
}): DaemonTarget {
  const candidates = [
    input.env.PASEO_HOST,
    input.env.PASEO_LISTEN,
    input.pidListen,
    input.configListen,
    DEFAULT_DAEMON_HOST,
  ];
  const host = candidates.map((value) => value?.trim()).find((value) => Boolean(value)) as string;

  const socketPath = socketPathOf(host);
  if (socketPath) return { url: SOCKET_URL, host, socketPath };

  const withoutScheme = host.startsWith("tcp://") ? host.slice("tcp://".length) : host;
  if (withoutScheme.startsWith("ws://") || withoutScheme.startsWith("wss://")) {
    return { url: withoutScheme.endsWith("/ws") ? withoutScheme : `${withoutScheme.replace(/\/$/, "")}/ws`, host };
  }
  return { url: `ws://${withoutScheme.replace(/\/$/, "")}/ws`, host };
}

type JsonRecord = Record<string, unknown> | null;

/**
 * Mirrors Paseo's `readDaemonInstance`: the daemon in `paseo.pid` publishes the private socket or pipe that admits its owner without a password.
 * A supervisor from before Paseo 0.22.0 drops it from `paseo.pid` after an in-place upgrade, so its worker also writes `worker-owner-endpoint.json`, which counts only while that worker of that supervisor runs.
 */
export function resolveOwnerEndpoint(pid: JsonRecord, workerRecord: JsonRecord, isRunning: (pid: number) => boolean): string | null {
  if (!pid) return null;
  if (typeof pid.ownerEndpoint === "string" && pid.ownerEndpoint.length > 0) return pid.ownerEndpoint;
  if (!workerRecord || typeof pid.listen !== "string" || typeof pid.serverId !== "string") return null;
  const { ownerEndpoint, supervisorPid, serverId, pid: workerPid } = workerRecord;
  if (typeof ownerEndpoint !== "string" || ownerEndpoint.length === 0) return null;
  if (supervisorPid !== pid.pid || serverId !== pid.serverId || typeof workerPid !== "number") return null;
  return isRunning(workerPid) ? ownerEndpoint : null;
}

/** The daemon hashes `PASEO_PASSWORD` at startup, and the plugin subprocess inherits its environment. */
export function resolveDaemonPassword(env: Env): string | undefined {
  const password = env.PASEO_PASSWORD;
  return password && password.length > 0 ? password : undefined;
}

const LOCAL_CREDENTIAL = /^[A-Za-z0-9_-]{43}$/;

/** The daemon's local credential file holds one base64url token; Paseo treats anything else as no token. */
export function parseLocalCredential(contents: string): string | null {
  const token = contents.trim();
  return LOCAL_CREDENTIAL.test(token) ? token : null;
}

function parseHostPort(endpoint: string): { host: string; port: string; isIpv6: boolean } | null {
  const isIpv6 = endpoint.startsWith("[");
  const match = (isIpv6 ? /^\[([^\]]+)\]:(\d{1,5})$/ : /^(.+):(\d{1,5})$/).exec(endpoint);
  if (!match) return null;
  const host = match[1]!.trim();
  const port = Number(match[2]);
  if (!host || port < 1 || port > 65_535) return null;
  return { host, port: String(port), isIpv6 };
}

function normalizeLoopback(endpoint: string): string | null {
  const parsed = parseHostPort(endpoint);
  if (!parsed) return null;
  const { host, port, isIpv6 } = parsed;
  if (host === "127.0.0.1" || (!isIpv6 && host === "0.0.0.0")) return `localhost:${port}`;
  if (isIpv6 && (host === "::1" || host === "::")) return `localhost:${port}`;
  return endpoint;
}

function normalizeEndpoint(target: string): string | null {
  const trimmed = target.trim();
  const socketPath = socketPathOf(trimmed);
  if (socketPath) return `socket:${socketPath}`;
  if (/^\d+$/.test(trimmed)) return `localhost:${trimmed}`;
  if (!trimmed.startsWith("tcp://")) return normalizeLoopback(trimmed);
  try {
    const url = new URL(trimmed);
    if (!url.hostname || !url.port || url.username || url.password) return null;
    return normalizeLoopback(`${url.hostname}:${url.port}`);
  } catch {
    return null;
  }
}

/**
 * Mirrors Paseo's `readLocalCredentialForTarget`, which hands out the local credential only for the address the daemon in `paseo.pid` listens on.
 * `PASEO_HOST` can name another machine, and that one must never receive the token.
 */
export function isPidFileDaemon(host: string, pidListen: string): boolean {
  const selected = normalizeEndpoint(host);
  return selected !== null && selected === normalizeEndpoint(pidListen);
}
