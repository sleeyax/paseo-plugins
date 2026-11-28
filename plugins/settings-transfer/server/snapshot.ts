import { BUNDLE_FORMAT, type BackupReason, type Bundle, type PluginEntry } from "../shared/bundle.ts";
import type { HostState, InstalledPlugin, PluginDocuments } from "./plan.ts";

/** The selected plugins that have saved settings; one on defaults has nothing to carry. */
export function buildExport(host: HostState, pluginIds: readonly string[], createdAt: string): Bundle {
  const ids = [...new Set(pluginIds)].filter((id) => (host.stored.get(id)?.size ?? 0) > 0).sort();
  return { format: BUNDLE_FORMAT, formatVersion: 1, kind: "export", createdAt, plugins: entries(host, ids) };
}

/**
 * Every installed plugin and every settings directory, including installed plugins with no saved settings.
 * Recording those as empty is what lets a restore delete settings an import created later.
 */
export function buildBackup(host: HostState, reason: BackupReason, createdAt: string): Bundle {
  const ids = [...new Set([...host.installed.keys(), ...host.stored.keys()])].sort();
  return { format: BUNDLE_FORMAT, formatVersion: 1, kind: "backup", createdAt, reason, plugins: entries(host, ids) };
}

function entries(host: HostState, ids: readonly string[]): Record<string, PluginEntry> {
  return Object.fromEntries(ids.map((id) => [id, entry(host.installed.get(id), host.stored.get(id))]));
}

function entry(installed: InstalledPlugin | undefined, documents: PluginDocuments | undefined): PluginEntry {
  return {
    ...(installed ? { name: installed.name } : {}),
    ...(installed?.source ? { source: installed.source } : {}),
    documents: Object.fromEntries(documents ?? []),
  };
}
