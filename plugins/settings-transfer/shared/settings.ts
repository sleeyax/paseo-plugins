import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const IMPORT_MODES = ["merge", "replace"] as const;
export type ImportMode = (typeof IMPORT_MODES)[number];

export const MISSING_PLUGIN_MODES = ["skip", "write"] as const;
export type MissingPluginMode = (typeof MISSING_PLUGIN_MODES)[number];

/** Every field has a default, so a document saved before a field existed still reads as `ready`. */
export const settingsSchema = z.object({
  /** Empty means the default under the plugin's data directory, which differs per host, so it is never stored. */
  filePath: z.string().default(""),
  importMode: z.enum(IMPORT_MODES).default("merge"),
  missingPlugins: z.enum(MISSING_PLUGIN_MODES).default("skip"),
  reloadChangedPlugins: z.boolean().default(true),
  backupBeforeApply: z.boolean().default(true),
  /** 0 keeps every backup. */
  backupsToKeep: z.number().int().min(0).default(10),
});

export type Settings = z.output<typeof settingsSchema>;

export const settingsDocument = defineSettings({
  id: "settings",
  scope: "host",
  version: 1,
  schema: settingsSchema,
});

export const DEFAULT_SETTINGS: Settings = settingsSchema.parse({});
