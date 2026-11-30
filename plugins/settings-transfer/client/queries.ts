import { PLUGIN_ID } from "../shared/identity.ts";

/** Everything under this prefix is invalidated after an import or backup, since either can change any of it. */
export const QUERY_PREFIX = [PLUGIN_ID] as const;
export const PATHS_KEY = [PLUGIN_ID, "paths"] as const;
export const PLUGINS_KEY = [PLUGIN_ID, "plugins"] as const;
export const PASEO_KEY = [PLUGIN_ID, "paseo"] as const;
export const BACKUPS_KEY = [PLUGIN_ID, "backups"] as const;
