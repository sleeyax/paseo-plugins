import os from "node:os";
import path from "node:path";
import { PLUGIN_ID } from "../shared/identity.ts";

/** The SDK gives a plugin no directory of its own, so this mirrors the daemon's `PASEO_HOME`, which the plugin process inherits. */
export function paseoHome(env: Record<string, string | undefined> = process.env): string {
  return path.resolve(expandHome(env.PASEO_HOME?.trim() || "~/.paseo", env));
}

export function expandHome(target: string, env: Record<string, string | undefined> = process.env): string {
  const home = env.HOME || os.homedir();
  if (target === "~") return home;
  return target.startsWith("~/") ? path.join(home, target.slice(2)) : target;
}

export function settingsRoot(home: string): string {
  return path.join(home, "plugin-settings");
}

export function dataDirectory(home: string): string {
  return path.join(home, "plugin-data", PLUGIN_ID);
}

export function defaultTransferFile(home: string): string {
  return path.join(dataDirectory(home), "export.json");
}
