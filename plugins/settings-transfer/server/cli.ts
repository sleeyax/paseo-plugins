import { execFile } from "node:child_process";

/** Runs the `paseo` CLI on the daemon host; the plugin process inherits the daemon's environment, so it reaches the same daemon. */
export type RunPaseo = (args: readonly string[], timeoutMs: number) => Promise<string>;

export const runPaseo: RunPaseo = (args, timeoutMs) =>
  new Promise((resolve, reject) => {
    execFile("paseo", [...args], { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (!error) return resolve(stdout);
      const missing = "code" in error && error.code === "ENOENT";
      reject(new Error(missing ? "The paseo CLI is not on the daemon's PATH." : stderr.trim() || error.message));
    });
  });
