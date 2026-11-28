import { settingsRpc } from "@getpaseo/plugin";
import type { PluginWorkspaceCommandContext } from "@getpaseo/plugin/client";
import * as contracts from "../shared/contracts.ts";
import { settingsDocument } from "../shared/settings.ts";

const store = settingsRpc(settingsDocument.id);

/** Adds or removes the opt-out label on the Command Center's workspace, then refreshes the badges. */
export async function setOptOut({ rpc, paseo, workspace }: PluginWorkspaceCommandContext, assigned: boolean): Promise<void> {
  const current = await rpc(store.read, {});
  if (current.status !== "ready") throw new Error(current.error);
  const label = settingsDocument.schema.parse(current.values).optOutLabel.trim();
  if (!label) throw new Error("Set an opt-out label in the Auto Archive settings first.");
  await paseo.workspaces.ref(workspace.id).setLabel(label, { assigned });
  // A sweep already running evaluates again when it ends, so a refusal here loses nothing.
  await rpc(contracts.startPreview, {}).catch(() => {});
}
