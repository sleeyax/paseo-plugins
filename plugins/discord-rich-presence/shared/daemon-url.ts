export type Env = Record<string, string | undefined>;

export const DEFAULT_DAEMON_HOST = "127.0.0.1:6767";

export type DaemonTarget =
  | { url: string; host: string; error?: undefined }
  | { url?: undefined; host?: undefined; error: string };

function isIpcHost(host: string): boolean {
  return host.startsWith("unix://") || host.startsWith("pipe://") || host.startsWith("\\\\.\\pipe\\");
}

/**
 * Mirrors the CLI's host resolution order, minus its IPC support: the socket dials through
 * `globalThis.WebSocket`, which cannot open a unix socket, so a daemon listening on one is
 * reported rather than silently missed.
 */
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

  if (isIpcHost(host)) {
    return {
      error: `The daemon listens on ${host}, which this plugin cannot dial. Set daemon.listen to a host:port.`,
    };
  }

  const withoutScheme = host.startsWith("tcp://") ? host.slice("tcp://".length) : host;
  if (withoutScheme.startsWith("ws://") || withoutScheme.startsWith("wss://")) {
    return { url: withoutScheme.endsWith("/ws") ? withoutScheme : `${withoutScheme.replace(/\/$/, "")}/ws`, host };
  }
  return { url: `ws://${withoutScheme.replace(/\/$/, "")}/ws`, host };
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
