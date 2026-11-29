import { useSyncExternalStore } from "react";

/** Short enough that a minute countdown never lags a whole minute behind. */
const TICK_MS = 15_000;

let tick = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  timer ??= setInterval(() => {
    tick += 1;
    listeners.forEach((notify) => notify());
  }, TICK_MS);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0 || !timer) return;
    clearInterval(timer);
    timer = null;
  };
}

const subscribeNever = () => () => {};

/**
 * Re-renders on one timer shared by every countdown on screen, which runs only while one of them is enabled.
 * Read the time with `Date.now()` while rendering: a tick's own time goes stale whenever something else re-renders between ticks.
 */
export function useCountdownTick(enabled: boolean): void {
  useSyncExternalStore(enabled ? subscribe : subscribeNever, () => tick, () => tick);
}
