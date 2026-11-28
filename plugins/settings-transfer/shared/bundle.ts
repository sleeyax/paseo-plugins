import { z } from "zod";

/** Paseo's own rules for these IDs, enforced here because both become path segments under `plugin-settings/`. */
export const PLUGIN_ID_PATTERN = /^[a-z][a-z0-9-]*$/;
export const SETTINGS_ID_PATTERN = /^[a-z][a-z0-9_-]*$/;

export type Json = z.infer<ReturnType<typeof z.json>>;
export type JsonObject = Record<string, Json>;

/** The envelope Paseo stores in `plugin-settings/<plugin-id>/<settings-id>.json`. */
export const documentSchema = z.object({
  version: z.number().int().positive(),
  values: z.record(z.string(), z.json()),
});
export type SettingsDocument = z.infer<typeof documentSchema>;

const pluginEntrySchema = z.object({
  name: z.string().optional(),
  /** What `paseo plugin add` takes to install the same plugin; absent when the host could not tell. */
  source: z.string().optional(),
  documents: z.record(z.string().regex(SETTINGS_ID_PATTERN), documentSchema),
});
export type PluginEntry = z.infer<typeof pluginEntrySchema>;

export const BUNDLE_FORMAT = "paseo-settings-transfer";

export const BUNDLE_KINDS = ["export", "backup"] as const;
export type BundleKind = (typeof BUNDLE_KINDS)[number];

export const BACKUP_REASONS = ["manual", "before-import", "before-restore"] as const;
export type BackupReason = (typeof BACKUP_REASONS)[number];

export const bundleSchema = z.object({
  format: z.literal(BUNDLE_FORMAT),
  formatVersion: z.literal(1),
  kind: z.enum(BUNDLE_KINDS),
  createdAt: z.string(),
  reason: z.enum(BACKUP_REASONS).optional(),
  plugins: z.record(z.string().regex(PLUGIN_ID_PATTERN), pluginEntrySchema),
});
export type Bundle = z.infer<typeof bundleSchema>;

export function formatBundle(bundle: Bundle): string {
  return `${JSON.stringify(bundle, null, 2)}\n`;
}

export function parseBundle(text: string): { bundle: Bundle } | { error: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return { error: `This is not JSON: ${error instanceof Error ? error.message : String(error)}` };
  }
  if (typeof json !== "object" || json === null || (json as { format?: unknown }).format !== BUNDLE_FORMAT) {
    return { error: "This is not a Settings Transfer export or backup." };
  }
  const parsed = bundleSchema.safeParse(json);
  if (!parsed.success) return { error: `This export is damaged: ${z.prettifyError(parsed.error)}` };
  return { bundle: parsed.data };
}
