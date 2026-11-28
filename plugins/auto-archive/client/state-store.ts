import { useSyncExternalStore } from "react";
import type { HostState } from "../shared/contracts.ts";
import type { Verdict } from "../shared/verdicts.ts";

export interface StateStore {
  get(): HostState | null;
  set(state: HostState): void;
  subscribe(listener: () => void): () => void;
  /** The last evaluation's verdict per workspace, built once per state for every sidebar row. */
  verdictFor(workspaceId: string): Verdict | undefined;
}

/** One subscription feeds every row badge and the settings screen, instead of one per row. */
export function createStateStore(): StateStore {
  let state: HostState | null = null;
  let byId = new Map<string, Verdict>();
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(next) {
      state = next;
      byId = new Map((next.evaluation?.verdicts ?? []).map((verdict) => [verdict.id, verdict]));
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    verdictFor: (workspaceId) => byId.get(workspaceId),
  };
}

export function useHostState(store: StateStore): HostState | null {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
