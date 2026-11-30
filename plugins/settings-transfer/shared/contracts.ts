import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { BACKUP_REASONS, BUNDLE_KINDS, PLUGIN_ID_PATTERN, SETTINGS_ID_PATTERN } from "./bundle.ts";
import { PASEO_CATEGORIES } from "./paseo.ts";
import { MISSING_PLUGIN_MODES } from "./settings.ts";

const pluginId = z.string().regex(PLUGIN_ID_PATTERN);
const done = z.object({ ok: z.literal(true) });

export const installedPluginSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  /** The settings documents this host has saved for the plugin; empty when it runs on defaults. */
  documents: z.array(z.string()),
});
export type InstalledPluginSummary = z.infer<typeof installedPluginSchema>;

export const IMPORT_RUN_MODES = ["merge", "replace", "exact"] as const;
export type ImportRunMode = (typeof IMPORT_RUN_MODES)[number];

export const keyChangeSchema = z.object({
  key: z.string(),
  /** What the preview shows instead of the key, when the key alone does not say what it is. */
  label: z.string().optional(),
  /** `removed` only happens when the whole document is replaced: the key falls back to the plugin's default. */
  change: z.enum(["changed", "added", "removed"]),
  current: z.string().nullable(),
  imported: z.string().nullable(),
});
export type KeyChange = z.infer<typeof keyChangeSchema>;

export const documentPreviewSchema = z.object({
  settingsId: z.string(),
  /** `delete` only happens on a restore, for a document saved after the backup was taken. */
  action: z.enum(["write", "delete"]),
  importedVersion: z.number().nullable(),
  /** Null when this host has no saved document, so there is no version to compare with. */
  currentVersion: z.number().nullable(),
  versionMismatch: z.boolean(),
  changes: z.array(keyChangeSchema),
  unchanged: z.number(),
});
export type DocumentPreview = z.infer<typeof documentPreviewSchema>;

export const PLUGIN_STATUSES = ["changes", "same", "version-mismatch", "not-installed"] as const;
export type PluginStatus = (typeof PLUGIN_STATUSES)[number];

export const pluginPreviewSchema = z.object({
  pluginId: z.string(),
  name: z.string(),
  source: z.string().nullable(),
  installed: z.boolean(),
  isSelf: z.boolean(),
  status: z.enum(PLUGIN_STATUSES),
  /** False for a plugin this host does not have while missing plugins are skipped. */
  writable: z.boolean(),
  documents: z.array(documentPreviewSchema),
});
export type PluginPreview = z.infer<typeof pluginPreviewSchema>;

export const paseoPreviewSchema = z.object({
  status: z.enum(["changes", "same"]),
  /** One per category the import carries, with the category as its settings ID. */
  documents: z.array(documentPreviewSchema),
  /** Why the import's labels are left out, or null. */
  labelsBlocked: z.string().nullable(),
});
export type PaseoPreview = z.infer<typeof paseoPreviewSchema>;

export const previewSchema = z.object({
  kind: z.enum(BUNDLE_KINDS),
  mode: z.enum(IMPORT_RUN_MODES),
  missingPlugins: z.enum(MISSING_PLUGIN_MODES),
  createdAt: z.string(),
  /** Null when the import carries none of Paseo's own settings. */
  paseo: paseoPreviewSchema.nullable(),
  plugins: z.array(pluginPreviewSchema),
  /** On a restore: plugins this host no longer has whose saved settings the backup did not have either, and which are deleted. */
  leftovers: z.array(z.string()),
});
export type Preview = z.infer<typeof previewSchema>;

export const selectionSchema = z.object({
  pluginId,
  allowVersionMismatch: z.boolean(),
  /** The changed keys to import, per settings document; ignored on a restore, which imports everything. */
  keys: z.record(z.string().regex(SETTINGS_ID_PATTERN), z.array(z.string())),
});
export type Selection = z.infer<typeof selectionSchema>;

export const paseoSelectionSchema = z.object({
  /** The changed entries to import, per category; ignored on a restore, which imports everything. */
  keys: z.partialRecord(z.enum(PASEO_CATEGORIES), z.array(z.string())),
});
export type PaseoSelection = z.infer<typeof paseoSelectionSchema>;

export const OUTCOMES = ["applied", "skipped", "failed"] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const pluginResultSchema = z.object({
  pluginId: z.string(),
  name: z.string(),
  outcome: z.enum(OUTCOMES),
  /** Why it was skipped or failed. */
  detail: z.string().nullable(),
  /** Whether the client should reload it next. */
  reload: z.boolean(),
});
export type PluginResult = z.infer<typeof pluginResultSchema>;

export const paseoResultSchema = z.object({
  outcome: z.enum(OUTCOMES),
  detail: z.string().nullable(),
  /** Labels were written, and the daemon only reads them when it starts. */
  restartForLabels: z.boolean(),
});
export type PaseoResult = z.infer<typeof paseoResultSchema>;

export const applyResultSchema = z.object({
  mode: z.enum(IMPORT_RUN_MODES),
  /** The backup taken before applying, if any. */
  backup: z.string().nullable(),
  paseo: paseoResultSchema.nullable(),
  plugins: z.array(pluginResultSchema),
});
export type ApplyResult = z.infer<typeof applyResultSchema>;

export const backupSummarySchema = z.object({
  name: z.string(),
  createdAt: z.string(),
  reason: z.enum(BACKUP_REASONS),
  pluginCount: z.number(),
});
export type BackupSummary = z.infer<typeof backupSummarySchema>;

const bundleText = z.object({ text: z.string().min(1) });
const backupName = z.object({ name: z.string().regex(/^[\w-]+\.json$/) });

export const getPaths = defineRpc({
  name: "settings-transfer.paths",
  input: z.object({}),
  output: z.object({ filePath: z.string(), defaultFilePath: z.string() }),
});

export const listPlugins = defineRpc({
  name: "settings-transfer.plugins",
  input: z.object({}),
  output: z.object({ plugins: z.array(installedPluginSchema) }),
});

export const paseoCategorySchema = z.object({
  id: z.enum(PASEO_CATEGORIES),
  /** The entries this host has, by name; empty when there is nothing to export. */
  entries: z.array(z.string()),
});
export type PaseoCategorySummary = z.infer<typeof paseoCategorySchema>;

export const listPaseo = defineRpc({
  name: "settings-transfer.paseo",
  input: z.object({}),
  output: z.object({ categories: z.array(paseoCategorySchema) }),
});

export const exportSettings = defineRpc({
  name: "settings-transfer.export",
  input: z.object({ pluginIds: z.array(pluginId), paseo: z.array(z.enum(PASEO_CATEGORIES)) }),
  output: z.object({ text: z.string() }),
});

export const saveFile = defineRpc({ name: "settings-transfer.save-file", input: bundleText, output: z.object({ path: z.string() }) });

export const loadFile = defineRpc({
  name: "settings-transfer.load-file",
  input: z.object({}),
  output: z.object({ text: z.string(), path: z.string() }),
});

export const previewImport = defineRpc({ name: "settings-transfer.preview", input: bundleText, output: previewSchema });

export const applyImport = defineRpc({
  name: "settings-transfer.apply",
  input: bundleText.extend({ selections: z.array(selectionSchema), paseo: paseoSelectionSchema.nullable() }),
  output: applyResultSchema,
});

export const reloadPlugin = defineRpc({
  name: "settings-transfer.reload",
  input: z.object({ pluginId }),
  output: z.object({ ok: z.boolean(), error: z.string().nullable() }),
});

export const listBackups = defineRpc({
  name: "settings-transfer.backups.list",
  input: z.object({}),
  output: z.object({ backups: z.array(backupSummarySchema) }),
});

export const createBackup = defineRpc({ name: "settings-transfer.backups.create", input: z.object({}), output: z.object({ name: z.string() }) });

export const readBackup = defineRpc({ name: "settings-transfer.backups.read", input: backupName, output: z.object({ text: z.string() }) });

export const deleteBackup = defineRpc({ name: "settings-transfer.backups.delete", input: backupName, output: done });
