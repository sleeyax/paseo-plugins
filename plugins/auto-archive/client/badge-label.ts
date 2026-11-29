import type { HostState, Schedule } from "../shared/contracts.ts";
import type { Verdict } from "../shared/verdicts.ts";
import type { CountdownResolution } from "./countdown-tick.ts";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export interface Badge {
  label: string;
  /** The tick that keeps the label current; null when only a new state changes it. */
  tick: CountdownResolution | null;
}

/** What a sidebar row says about its workspace, or null when it should say nothing. */
export function badgeFor(state: HostState | null, verdict: Verdict | undefined, now: number): Badge | null {
  const schedule = state?.schedule;
  if (!schedule || !verdict || verdict.kind === "skipped") return null;
  const left = archiveTime(schedule, verdict) - now;
  if (left <= 0) return { label: "archives soon", tick: null };
  return { label: `archives in ${formatLead(left)}`, tick: tickFor(left) };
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

/** The unit of the label this one turns into next, so "1h" turns into "59m" on time rather than half an hour late. */
function tickFor(ms: number): CountdownResolution {
  if (ms < 1.5 * HOUR_MS) return "minute";
  if (ms < 1.5 * DAY_MS) return "hour";
  return "day";
}
