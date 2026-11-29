import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { autoSweepHint } from "./auto-sweep-hint.ts";

const NOW = Date.parse("2026-11-28T12:00:00Z");
const inMs = (ms: number) => new Date(NOW + ms).toISOString();

describe("autoSweepHint", () => {
  it("explains when the first sweep comes while no timer runs", () => {
    assert.equal(autoSweepHint(60, null, NOW), "Sweeps every 1 h, starting 1 h after you turn this on. Use Preview sweep to archive now.");
  });

  it("counts down to the next sweep in the nearest whole minute", () => {
    assert.equal(autoSweepHint(30, inMs(11 * 60_000 + 40_000), NOW), "Next sweep in 12 min. Use Preview sweep to archive now.");
    assert.equal(autoSweepHint(60, inMs(60 * 60_000 + 10_000), NOW), "Next sweep in 1 h. Use Preview sweep to archive now.");
  });

  it("says hours and minutes past the hour, and never 0 min", () => {
    assert.equal(autoSweepHint(1440, inMs(125 * 60_000), NOW), "Next sweep in 2 h 5 min. Use Preview sweep to archive now.");
    assert.equal(autoSweepHint(60, inMs(-5_000), NOW), "Next sweep in 1 min. Use Preview sweep to archive now.");
  });
});
