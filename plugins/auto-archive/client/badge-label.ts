import type { HostState } from "../shared/contracts.ts";
import type { Verdict } from "../shared/verdicts.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

/** What a sidebar row says about its workspace, or null when it should say nothing. */
export function badgeLabel(state: HostState | null, verdict: Verdict | undefined, now: number): string | null {
  if (!state?.autoSweep || !verdict) return null;
  if (verdict.kind === "due") return "archives soon";
  if (verdict.kind !== "upcoming") return null;
  const days = Math.max(1, Math.ceil((Date.parse(verdict.archivesAt) - now) / DAY_MS));
  return `archives in ${days}d`;
}
