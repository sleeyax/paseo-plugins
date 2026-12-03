import type { PluginHandlerContext } from "@getpaseo/plugin/server";

// The daemon provides @getpaseo/plugin but not @getpaseo/client, so importing from the client, even types only, fails the install unless the plugin installs it.

export type PaseoApi = PluginHandlerContext["paseo"];
export type PaseoAgent = Awaited<ReturnType<PaseoApi["agents"]["list"]>>["entries"][number]["agent"];
export type PaseoAgentHandle = ReturnType<PaseoApi["agents"]["ref"]>;
export type PaseoAgentPermissionResponse = Parameters<PaseoAgentHandle["respondToPermission"]>[0]["response"];
