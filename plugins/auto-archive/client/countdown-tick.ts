import { useSyncExternalStore } from "react";

export type CountdownResolution = "minute" | "hour" | "day";

/** How often each tier wakes, which bounds how stale its labels get. */
const PERIOD_MS: Record<CountdownResolution, number> = {
  minute: 60_000,
  hour: 30 * 60_000,
  day: 60 * 60_000,
};

interface Tier {
  tick: number;
  listeners: Set<() => void>;
  timer: ReturnType<typeof setTimeout> | null;
}

function createTier(resolution: CountdownResolution) {
  const tier: Tier = { tick: 0, listeners: new Set(), timer: null };
  const period = PERIOD_MS[resolution];
  // Aligned to the wall clock, so every label on a tier changes at the same moment.
  const untilNextTick = () => period - (Date.now() % period);
  const run = () => {
    tier.tick += 1;
    tier.listeners.forEach((notify) => notify());
    tier.timer = setTimeout(run, untilNextTick());
  };
  const subscribe = (listener: () => void) => {
    tier.listeners.add(listener);
    tier.timer ??= setTimeout(run, untilNextTick());
    return () => {
      tier.listeners.delete(listener);
      if (tier.listeners.size > 0 || !tier.timer) return;
      clearTimeout(tier.timer);
      tier.timer = null;
    };
  };
  return { subscribe, snapshot: () => tier.tick };
}

const tiers: Record<CountdownResolution, ReturnType<typeof createTier>> = {
  minute: createTier("minute"),
  hour: createTier("hour"),
  day: createTier("day"),
};
const off = { subscribe: () => () => {}, snapshot: () => 0 };

/**
 * Re-renders on the shared timer for `resolution`, which runs only while something listens; null listens to none.
 * Read the time with `Date.now()` while rendering: a tick's own time goes stale whenever something else re-renders between ticks.
 */
export function useCountdownTick(resolution: CountdownResolution | null): void {
  const tier = resolution ? tiers[resolution] : off;
  useSyncExternalStore(tier.subscribe, tier.snapshot, tier.snapshot);
}
