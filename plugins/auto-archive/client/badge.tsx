import type { PluginWorkspaceRowBadgeItemProps } from "@getpaseo/plugin/client";
import { WorkspaceRowBadge } from "@getpaseo/plugin/client/ui";
import React from "react";
import { badgeFor } from "./badge-label.ts";
import { useCountdownTick } from "./countdown-tick.ts";
import { type StateStore, useHostState } from "./state-store.ts";

export function createBadge(store: StateStore) {
  return function AutoArchiveBadge({ workspaceId }: PluginWorkspaceRowBadgeItemProps) {
    const state = useHostState(store);
    const badge = badgeFor(state, store.verdictFor(workspaceId), Date.now());
    useCountdownTick(badge?.tick ?? null);
    return badge ? <WorkspaceRowBadge icon="Archive" label={badge.label} tone="warning" /> : null;
  };
}
