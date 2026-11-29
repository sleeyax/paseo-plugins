import type { HostState, Schedule } from "../shared/contracts.ts";
import type { Verdict } from "../shared/verdicts.ts";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** What a sidebar row says about its workspace, or null when it should say nothing. */
export function badgeLabel(state: HostState | null, verdict: Verdict | undefined, now: number): string | null {
  const schedule = state?.schedule;
  if (!schedule || !verdict || verdict.kind === "skipped") return null;
  const at = archiveTime(schedule, verdict);
  return at > now ? `archives in ${formatLead(at - now)}` : "archives soon";
}

/** The first sweep once the workspace is due, assuming the timer keeps running at this interval until then. */
function archiveTime(schedule: Schedule, verdict: Exclude<Verdict, { kind: "skipped" }>): number {
  const next = Date.parse(schedule.nextSweepAt);
  if (verdict.kind === "due") return next;
  const intervalMs = schedule.intervalMinutes * MINUTE_MS;
  const sweepsAfterNext = Math.max(0, Math.ceil((Date.parse(verdict.archivesAt) - next) / intervalMs));
  return next + sweepsAfterNext * intervalMs;
}

function formatLead(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / MINUTE_MS));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(ms / HOUR_MS);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(ms / DAY_MS)}d`;
}
