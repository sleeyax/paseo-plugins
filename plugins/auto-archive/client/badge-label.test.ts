import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { HostState } from "../shared/contracts.ts";
import type { Verdict } from "../shared/verdicts.ts";
import { badgeLabel } from "./badge-label.ts";

const NOW = Date.parse("2026-11-28T12:00:00Z");
const state = (autoSweep: boolean): HostState => ({
  connected: true,
  activity: "idle",
  sequence: 0,
  autoSweep,
  nextSweepAt: null,
  evaluation: null,
  lastRun: null,
  history: [],
  error: null,
});
const summary = { id: "w", name: "w", project: "p", branch: null };
const upcoming = (hours: number): Verdict => ({ ...summary, kind: "upcoming", idleDays: 12, archivesAt: new Date(NOW + hours * 3_600_000).toISOString() });

describe("badgeLabel", () => {
  it("says nothing while auto-sweep is off", () => {
    assert.equal(badgeLabel(state(false), upcoming(48), NOW), null);
  });

  it("counts whole days up, and never says 0", () => {
    assert.equal(badgeLabel(state(true), upcoming(47), NOW), "archives in 2d");
    assert.equal(badgeLabel(state(true), upcoming(1), NOW), "archives in 1d");
  });

  it("calls a due workspace soon and says nothing about a skipped one", () => {
    assert.equal(badgeLabel(state(true), { ...summary, kind: "due", idleDays: 20 }, NOW), "archives soon");
    assert.equal(badgeLabel(state(true), { ...summary, kind: "skipped", reason: { code: "pinned" } }, NOW), null);
  });
});
