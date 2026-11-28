import { execCommand } from "@getpaseo/plugin/server";
import type { GitState } from "./evaluate.ts";

const TIMEOUT_MS = 15_000;

async function git(directory: string, args: string[]): Promise<string> {
  const { stdout } = await execCommand("git", ["-C", directory, ...args], { timeout: TIMEOUT_MS, env: process.env });
  return stdout;
}

/**
 * Whether archiving this worktree would lose work: uncommitted files, or commits no remote has.
 * Any failure counts as unsafe, so a missing directory or a hung git never leads to an archive.
 */
export async function checkWorktree(directory: string | undefined): Promise<GitState> {
  if (!directory) return { kind: "error", message: "the workspace has no directory" };
  try {
    // A bare --porcelain misses new files in a repository that sets status.showUntrackedFiles=no.
    const status = await git(directory, ["status", "--porcelain", "--untracked-files=normal"]);
    if (status.trim()) return { kind: "dirty" };
    const commits = Number.parseInt((await git(directory, ["rev-list", "--count", "HEAD", "--not", "--remotes"])).trim(), 10);
    if (!Number.isFinite(commits)) return { kind: "error", message: "git rev-list printed no count" };
    return commits > 0 ? { kind: "unpushed", commits } : { kind: "clean" };
  } catch (error) {
    return { kind: "error", message: firstLine(error) };
  }
}

function firstLine(error: unknown): string {
  const stderr = (error as { stderr?: unknown }).stderr;
  const text = typeof stderr === "string" && stderr.trim() ? stderr : error instanceof Error ? error.message : String(error);
  return text.trim().split("\n")[0] ?? "unknown error";
}
