import type { PluginWorkspaceRowBadgeItemProps } from "@getpaseo/plugin/client";
import { WorkspaceRowBadge } from "@getpaseo/plugin/client/ui";
import React from "react";
import { badgeLabel } from "./badge-label.ts";
import { useCountdownTick } from "./countdown-tick.ts";
import { type StateStore, useHostState } from "./state-store.ts";

export function createBadge(store: StateStore) {
  return function AutoArchiveBadge({ workspaceId }: PluginWorkspaceRowBadgeItemProps) {
    const state = useHostState(store);
    const label = badgeLabel(state, store.verdictFor(workspaceId), Date.now());
    useCountdownTick(label !== null);
    return label ? <WorkspaceRowBadge icon="Archive" label={label} tone="warning" /> : null;
  };
}
