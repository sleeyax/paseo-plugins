import type { PluginClientContext } from "@getpaseo/plugin/client";
import { createBadge } from "./client/badge.tsx";
import { setOptOut } from "./client/opt-out.ts";
import { createSettingsScreen } from "./client/settings-screen.tsx";
import { createStateStore } from "./client/state-store.ts";
import * as contracts from "./shared/contracts.ts";
import { PLUGIN_ICON, PLUGIN_LABEL } from "./shared/identity.ts";

export default function contribute(client: PluginClientContext) {
  const store = createStateStore();
  // Subscribing here, not in a screen, also hands the server its Paseo API as soon as an app connects.
  const unsubscribe = client.subscribe(contracts.watchState, {}, (state) => store.set(state));

  const removers = [
    client.addSettingsScreen({ id: "settings", title: PLUGIN_LABEL, icon: PLUGIN_ICON, Component: createSettingsScreen(store) }),
    client.addCommandCenterItem({
      id: "opt-out",
      title: "Auto Archive: never archive this workspace",
      icon: "ArchiveX",
      keywords: ["auto archive", "keep", "exclude", "opt out"],
      context: "workspace",
      onSelect: (context) => setOptOut(context, true),
    }),
    client.addCommandCenterItem({
      id: "opt-in",
      title: "Auto Archive: allow archiving this workspace",
      icon: "Archive",
      keywords: ["auto archive", "include", "opt in"],
      context: "workspace",
      onSelect: (context) => setOptOut(context, false),
    }),
  ];
  // Apps older than this API have no row badges.
  if (typeof client.addWorkspaceRowBadgeItem === "function") {
    removers.push(client.addWorkspaceRowBadgeItem({ id: "archives-in", title: "Auto-archive countdown", icon: PLUGIN_ICON, Component: createBadge(store) }));
  }

  return () => {
    unsubscribe();
    removers.forEach((remove) => void remove());
  };
}
