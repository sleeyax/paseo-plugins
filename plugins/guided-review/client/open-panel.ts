import { type PluginHostNavigationActions, PluginWorkspaceUnavailableError } from "@getpaseo/plugin/client";

export type OpenPanelOptions = {
  attempts?: number;
  delayMs?: number;
  sleep?: (ms: number) => Promise<void>;
};

/**
 * Opens a panel in a workspace the app may not have heard of yet. The workspace layout throws
 * `PluginWorkspaceUnavailableError` until the workspace is in the app's cache, and a workspace the
 * daemon has just created reaches it a moment later, so the call is retried for a while. False when
 * it never took, or failed for another reason.
 */
export async function openPanelWhenReady(open: () => void, options: OpenPanelOptions = {}): Promise<boolean> {
  const attempts = options.attempts ?? 20;
  const delayMs = options.delayMs ?? 500;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      open();
      return true;
    } catch (error) {
      if (!(error instanceof PluginWorkspaceUnavailableError)) {
        console.warn(`Could not open the panel: ${error instanceof Error ? error.message : String(error)}`);
        return false;
      }
      if (attempt < attempts) await sleep(delayMs);
    }
  }
  return false;
}

/**
 * Wraps `open` for a caller the user may be away from the workspace in, such as a screen or a panel
 * in another workspace: opening a panel only arranges its workspace, so the user is taken there
 * after. Hosts without client navigation only open it.
 */
export function goingToPanel(
  open: (workspaceId: string) => void,
  navigation: Pick<PluginHostNavigationActions, "openWorkspace"> | undefined,
): (workspaceId: string) => void {
  return (workspaceId) => {
    open(workspaceId);
    navigation?.openWorkspace({ workspaceId });
  };
}
