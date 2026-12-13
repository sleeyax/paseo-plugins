import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { HostState } from "../shared/contracts.ts";
import type { Verdict } from "../shared/verdicts.ts";
import { badgeFor } from "./badge-label.ts";

const NOW = Date.parse("2026-11-28T12:00:00Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const at = (ms: number) => new Date(NOW + ms).toISOString();

/** Auto-sweep every hour, next sweeping `nextIn` from now; null turns auto-sweep off. */
const state = (nextIn: number | null): HostState => ({
  connected: true,
  canNotify: true,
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

describe("badgeFor", () => {
  it("says nothing while auto-sweep is off, or about a skipped workspace", () => {
    assert.equal(badgeFor(state(null), due, NOW), null);
    assert.equal(badgeFor(state(10 * MINUTE), { ...summary, kind: "skipped", reason: { code: "pinned" } }, NOW), null);
  });

  it("counts a due workspace down to the next sweep", () => {
    assert.equal(badgeFor(state(12 * MINUTE + 20_000), due, NOW)?.label, "archives in 12m");
    assert.equal(badgeFor(state(10_000), due, NOW)?.label, "archives in 1m");
  });

  it("counts an upcoming workspace down to the first sweep after it turns due", () => {
    assert.equal(badgeFor(state(10 * MINUTE), upcoming(5 * MINUTE), NOW)?.label, "archives in 10m");
    assert.equal(badgeFor(state(10 * MINUTE), upcoming(10 * MINUTE), NOW)?.label, "archives in 10m");
    assert.equal(badgeFor(state(10 * MINUTE), upcoming(11 * MINUTE), NOW)?.label, "archives in 1h 10m");
  });

  it("says hours and minutes under a day, and drops zero minutes", () => {
    assert.equal(badgeFor(state(HOUR), due, NOW)?.label, "archives in 1h");
    assert.equal(badgeFor(state(10 * MINUTE), upcoming(5 * HOUR + 20 * MINUTE), NOW)?.label, "archives in 6h 10m");
    assert.equal(badgeFor(state(23 * HOUR + 59 * MINUTE), due, NOW)?.label, "archives in 23h 59m");
  });

  it("switches to whole days from a day out", () => {
    assert.equal(badgeFor(state(24 * HOUR), due, NOW)?.label, "archives in 1d");
    assert.equal(badgeFor(state(10 * MINUTE), upcoming(47 * HOUR), NOW)?.label, "archives in 2d");
  });

  it("calls the archive soon once the sweep is overdue or running", () => {
    assert.equal(badgeFor(state(-MINUTE), due, NOW)?.label, "archives soon");
    assert.equal(badgeFor(state(0), upcoming(-HOUR), NOW)?.label, "archives soon");
  });

  it("ticks at the unit of the label it turns into next", () => {
    assert.equal(badgeFor(state(10 * MINUTE), due, NOW)?.tick, "minute");
    assert.equal(badgeFor(state(10 * MINUTE), upcoming(30 * HOUR), NOW)?.tick, "minute");
    assert.equal(badgeFor(state(10 * MINUTE), upcoming(47 * HOUR), NOW)?.tick, "day");
    assert.equal(badgeFor(state(-MINUTE), due, NOW)?.tick, null);
  });
});
