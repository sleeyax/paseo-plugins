import type { PluginClientContext } from "@getpaseo/plugin/client";
import React from "react";
import { goingToPanel, openPanelWhenReady } from "./client/open-panel.ts";
import { GuidePanel } from "./client/panel.tsx";
import { keepReviewButtons } from "./client/review-buttons.ts";
import { GuidedReviewSettings } from "./client/settings.tsx";
import { StartSidebarItem } from "./client/start-sidebar-item.tsx";
import { createStartScreen } from "./client/start.tsx";
import * as contracts from "./shared/contracts.ts";
import { PANEL_ID, PLUGIN_ICON, PLUGIN_ID, PLUGIN_LABEL, SETTINGS_SCREEN_ID, START_SCREEN_ID } from "./shared/identity.ts";

export default function contribute(client: PluginClientContext) {
  const openPanel = (workspaceId: string) => void client.workspaceLayout(workspaceId).open({ panelId: PANEL_ID });

  client.addWorkspacePanel({
    id: PANEL_ID,
    title: PLUGIN_LABEL,
    icon: PLUGIN_ICON,
    Component: (props) => {
      const goToPanel = goingToPanel(openPanel, props.navigation);
      return <GuidePanel {...props} openPanel={(workspaceId) => void openPanelWhenReady(() => goToPanel(workspaceId))} />;
    },
  });

  client.addScreen({ id: START_SCREEN_ID, title: PLUGIN_LABEL, Component: createStartScreen(openPanel) });
  client.addSidebarHeaderItem({ id: START_SCREEN_ID, title: PLUGIN_LABEL, Component: StartSidebarItem });

  client.addSettingsScreen({
    id: SETTINGS_SCREEN_ID,
    title: PLUGIN_LABEL,
    icon: PLUGIN_ICON,
    Component: GuidedReviewSettings,
  });

  client.addCommandCenterItem({
    id: `${PLUGIN_ID}-guide-branch`,
    title: `${PLUGIN_LABEL}: guide this branch's PR/MR`,
    icon: PLUGIN_ICON,
    keywords: ["review", "guide", "branch", "pull request", "pr", "github", "merge request", "mr", "gitlab"],
    context: "workspace",
    async onSelect({ rpc, workspace, workspaceLayout }) {
      // The item cannot show anything itself, so the panel follows the start: the PR/MR found, a
      // choice between several, or why the branch was left alone.
      try {
        await rpc(contracts.startBranchReview, { workspaceId: workspace.id, url: null });
      } finally {
        workspaceLayout.open({ panelId: PANEL_ID });
      }
    },
  });

  return keepReviewButtons(client, openPanel);
}
