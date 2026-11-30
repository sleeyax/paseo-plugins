import type { Bundle, JsonObject, PluginEntry, SettingsDocument } from "../shared/bundle.ts";
import type { DocumentPreview, ImportRunMode, KeyChange, PaseoPreview, PaseoSelection, PluginPreview, PluginResult, Preview, Selection } from "../shared/contracts.ts";
import { jsonEqual, summarize } from "../shared/json.ts";
import type { ImportMode, MissingPluginMode } from "../shared/settings.ts";
import { type PaseoHost, type PaseoPlan, planPaseo, previewPaseo } from "./paseo.ts";

export interface InstalledPlugin {
  id: string;
  name: string;
  description: string | null;
  source: string | null;
  enabled: boolean;
}

export type PluginDocuments = ReadonlyMap<string, SettingsDocument>;

export interface HostState {
  installed: ReadonlyMap<string, InstalledPlugin>;
  /** Every directory under `plugin-settings/`, installed plugin or not. */
  stored: ReadonlyMap<string, PluginDocuments>;
  paseo: PaseoHost;
}

export interface PlanOptions {
  importMode: ImportMode;
  missingPlugins: MissingPluginMode;
  selfId: string;
}

export type Operation =
  | { type: "write"; pluginId: string; settingsId: string; document: SettingsDocument }
  | { type: "delete-document"; pluginId: string; settingsId: string }
  | { type: "delete-plugin"; pluginId: string };

/** One plugin's share of an import, applied or failed as a whole. */
export interface Step {
  pluginId: string;
  name: string;
  operations: Operation[];
}

export interface Plan {
  mode: ImportRunMode;
  /** This plugin's own step, if any, comes last: its settings decide how the rest of the import runs. */
  steps: Step[];
  skipped: PluginResult[];
  paseoPreview: PaseoPreview | null;
  paseo: PaseoPlan;
}

const NO_DOCUMENTS: PluginDocuments = new Map();

export function runMode(bundle: Bundle, importMode: ImportMode): ImportRunMode {
  return bundle.kind === "backup" ? "exact" : importMode;
}

export function previewImport(bundle: Bundle, host: HostState, options: PlanOptions): Preview {
  const mode = runMode(bundle, options.importMode);
  const plugins = Object.entries(bundle.plugins).map(([pluginId, entry]) => previewPlugin(pluginId, entry, host, mode, options));
  const leftovers = mode === "exact" ? [...host.stored.keys()].filter((id) => !Object.hasOwn(bundle.plugins, id) && !host.installed.has(id)) : [];
  const paseo = previewPaseo(bundle.paseo, host.paseo, mode);
  return { kind: bundle.kind, mode, missingPlugins: options.missingPlugins, createdAt: bundle.createdAt, paseo, plugins, leftovers };
}

function previewPlugin(pluginId: string, entry: PluginEntry, host: HostState, mode: ImportRunMode, options: PlanOptions): PluginPreview {
  const installed = host.installed.get(pluginId);
  const stored = host.stored.get(pluginId) ?? NO_DOCUMENTS;
  const documents = Object.entries(entry.documents).map(([settingsId, imported]) => previewDocument(settingsId, mode, stored.get(settingsId), imported));
  if (mode === "exact") {
    for (const [settingsId, current] of stored) {
      if (!Object.hasOwn(entry.documents, settingsId)) documents.push(previewDeletion(settingsId, current));
    }
  }
  return {
    pluginId,
    name: installed?.name ?? entry.name ?? pluginId,
    source: entry.source ?? installed?.source ?? null,
    installed: installed !== undefined,
    isSelf: pluginId === options.selfId,
    status: pluginStatus(installed !== undefined, documents),
    writable: installed !== undefined || options.missingPlugins === "write",
    documents,
  };
}

function pluginStatus(installed: boolean, documents: DocumentPreview[]): PluginPreview["status"] {
  if (!installed) return "not-installed";
  if (documents.some((document) => document.versionMismatch)) return "version-mismatch";
  return documents.some(documentChanges) ? "changes" : "same";
}

function documentChanges(document: DocumentPreview): boolean {
  return document.action === "delete" || document.changes.length > 0 || document.currentVersion !== document.importedVersion;
}

function previewDocument(settingsId: string, mode: ImportRunMode, current: SettingsDocument | undefined, imported: SettingsDocument): DocumentPreview {
  const currentValues: JsonObject = current?.values ?? {};
  const changes: KeyChange[] = [];
  let unchanged = 0;
  for (const [key, value] of Object.entries(imported.values)) {
    if (!Object.hasOwn(currentValues, key)) changes.push({ key, change: "added", current: null, imported: summarize(value) });
    else if (jsonEqual(currentValues[key], value)) unchanged += 1;
    else changes.push({ key, change: "changed", current: summarize(currentValues[key]), imported: summarize(value) });
  }
  if (mode !== "merge") {
    for (const [key, value] of Object.entries(currentValues)) {
      if (!Object.hasOwn(imported.values, key)) changes.push({ key, change: "removed", current: summarize(value), imported: null });
    }
  }
  return {
    settingsId,
    action: "write",
    importedVersion: imported.version,
    currentVersion: current?.version ?? null,
    versionMismatch: current !== undefined && current.version !== imported.version,
    changes,
    unchanged,
  };
}

function previewDeletion(settingsId: string, current: SettingsDocument): DocumentPreview {
  const changes = Object.entries(current.values).map(([key, value]): KeyChange => ({ key, change: "removed", current: summarize(value), imported: null }));
  return { settingsId, action: "delete", importedVersion: null, currentVersion: current.version, versionMismatch: false, changes, unchanged: 0 };
}

/**
 * Turns a preview the user has made choices on into file operations.
 * It is computed again from the files as they are when Apply runs, so a change made since the preview is not overwritten blindly.
 */
export function planImport(bundle: Bundle, host: HostState, options: PlanOptions, selections: readonly Selection[], paseoSelection: PaseoSelection | null = null): Plan {
  const preview = previewImport(bundle, host, options);
  const chosen = new Map(selections.map((selection) => [selection.pluginId, selection]));
  const steps: Step[] = [];
  const skipped: PluginResult[] = [];
  const skip = (plugin: PluginPreview, detail: string) =>
    skipped.push({ pluginId: plugin.pluginId, name: plugin.name, outcome: "skipped", detail, reload: false });

  for (const plugin of preview.plugins) {
    const selection = chosen.get(plugin.pluginId);
    if (!plugin.writable) skip(plugin, "Not installed on this host.");
    else if (plugin.status === "same") skip(plugin, "Already the same.");
    else if (preview.mode !== "exact" && !selection) skip(plugin, "Not selected.");
    else if (plugin.documents.some((document) => document.versionMismatch) && !selection?.allowVersionMismatch) skip(plugin, "The settings versions differ.");
    else {
      const stored = host.stored.get(plugin.pluginId) ?? NO_DOCUMENTS;
      const entry = bundle.plugins[plugin.pluginId];
      const operations = plugin.documents.flatMap((document) =>
        documentOperations(plugin.pluginId, preview.mode, document, stored.get(document.settingsId), entry?.documents[document.settingsId], selection),
      );
      if (operations.length === 0) skip(plugin, "No changes selected.");
      else steps.push({ pluginId: plugin.pluginId, name: plugin.name, operations });
    }
  }

  for (const pluginId of preview.leftovers) {
    steps.push({ pluginId, name: pluginId, operations: [{ type: "delete-plugin", pluginId }] });
  }

  steps.sort((left, right) => Number(left.pluginId === options.selfId) - Number(right.pluginId === options.selfId));
  return { mode: preview.mode, steps, skipped, paseoPreview: preview.paseo, paseo: planPaseo(bundle.paseo, host.paseo, preview.mode, paseoSelection) };
}

function documentOperations(
  pluginId: string,
  mode: ImportRunMode,
  preview: DocumentPreview,
  current: SettingsDocument | undefined,
  imported: SettingsDocument | undefined,
  selection: Selection | undefined,
): Operation[] {
  const { settingsId } = preview;
  if (preview.action === "delete") return [{ type: "delete-document", pluginId, settingsId }];
  if (!imported) return [];

  const document = mode === "exact" ? imported : selectedDocument(mode, preview, current, imported, new Set(selection?.keys[settingsId] ?? []));
  if (!current && mode !== "exact" && Object.keys(document.values).length === 0) return [];
  if (current && current.version === document.version && jsonEqual(current.values, document.values)) return [];
  return [{ type: "write", pluginId, settingsId, document }];
}

function selectedDocument(
  mode: ImportMode,
  preview: DocumentPreview,
  current: SettingsDocument | undefined,
  imported: SettingsDocument,
  ticked: ReadonlySet<string>,
): SettingsDocument {
  const offered = new Set(preview.changes.filter((change) => change.change !== "removed").map((change) => change.key));
  const take = Object.entries(imported.values).filter(([key]) => (mode === "merge" ? offered.has(key) && ticked.has(key) : !offered.has(key) || ticked.has(key)));
  // fromEntries, not assignment, so a key named __proto__ stays a plain key.
  const values: JsonObject = mode === "merge" ? Object.fromEntries([...Object.entries(current?.values ?? {}), ...take]) : Object.fromEntries(take);
  return { version: imported.version, values };
}
