import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { HostState } from "../shared/contracts.ts";
import type { Verdict } from "../shared/verdicts.ts";
import { badgeLabel } from "./badge-label.ts";

const NOW = Date.parse("2026-11-28T12:00:00Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const at = (ms: number) => new Date(NOW + ms).toISOString();

/** Auto-sweep every hour, next sweeping `nextIn` from now; null turns auto-sweep off. */
const state = (nextIn: number | null): HostState => ({
  connected: true,
  activity: "idle",
  sequence: 0,
  schedule: nextIn === null ? null : { nextSweepAt: at(nextIn), intervalMinutes: 60 },
  evaluation: null,
  lastRun: null,
  history: [],
  error: null,
});
const summary = { id: "w", name: "w", project: "p", branch: null };
const due: Verdict = { ...summary, kind: "due", idleDays: 20 };
const upcoming = (dueIn: number): Verdict => ({ ...summary, kind: "upcoming", idleDays: 12, archivesAt: at(dueIn) });

describe("badgeLabel", () => {
  it("says nothing while auto-sweep is off, or about a skipped workspace", () => {
    assert.equal(badgeLabel(state(null), due, NOW), null);
    assert.equal(badgeLabel(state(10 * MINUTE), { ...summary, kind: "skipped", reason: { code: "pinned" } }, NOW), null);
  });

  it("counts a due workspace down to the next sweep", () => {
    assert.equal(badgeLabel(state(12 * MINUTE + 20_000), due, NOW), "archives in 12m");
    assert.equal(badgeLabel(state(10_000), due, NOW), "archives in 1m");
  });

  it("counts an upcoming workspace down to the first sweep after it turns due", () => {
    assert.equal(badgeLabel(state(10 * MINUTE), upcoming(5 * MINUTE), NOW), "archives in 10m");
    assert.equal(badgeLabel(state(10 * MINUTE), upcoming(10 * MINUTE), NOW), "archives in 10m");
    assert.equal(badgeLabel(state(10 * MINUTE), upcoming(11 * MINUTE), NOW), "archives in 1h");
    assert.equal(badgeLabel(state(10 * MINUTE), upcoming(5 * HOUR + 20 * MINUTE), NOW), "archives in 6h");
  });

  it("switches to days from a day out", () => {
    assert.equal(badgeLabel(state(10 * MINUTE), upcoming(47 * HOUR), NOW), "archives in 2d");
  });

  it("calls the archive soon once the sweep is overdue or running", () => {
    assert.equal(badgeLabel(state(-MINUTE), due, NOW), "archives soon");
    assert.equal(badgeLabel(state(0), upcoming(-HOUR), NOW), "archives soon");
  });
});
