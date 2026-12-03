import type { PluginHandlerContext } from "@getpaseo/plugin/server";

// The daemon provides @getpaseo/plugin but not @getpaseo/client, so importing from the client, even types only, fails the install.
// These are the same types, reached through the handler context the plugin SDK exposes.

export type PaseoApi = PluginHandlerContext["paseo"];
export type PaseoWorkspaceHandle = ReturnType<PaseoApi["workspaces"]["ref"]>;
export type PaseoWorkspace = Awaited<ReturnType<PaseoApi["workspaces"]["list"]>>["entries"][number];
export type PaseoAgent = Awaited<ReturnType<PaseoApi["agents"]["list"]>>["entries"][number]["agent"];
