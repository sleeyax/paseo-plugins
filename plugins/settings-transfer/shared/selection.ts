import type { DocumentPreview, ImportRunMode, PaseoPreview, PaseoSelection, PluginPreview, Preview, Selection } from "./contracts.ts";

/** What the preview offers for a plugin: a switch to include it, a switch to accept a version mismatch, or nothing to choose. */
export type PluginControl = "include" | "mismatch" | "none";

export interface PluginChoice {
  on: boolean;
  /** Keys the user unticked, per settings document; everything else offered stays ticked. */
  unticked: Record<string, readonly string[]>;
}

export type Choices = Record<string, PluginChoice>;

export function pluginControl(mode: ImportRunMode, plugin: PluginPreview): PluginControl {
  if (!plugin.writable || plugin.status === "same") return "none";
  if (plugin.documents.some((document) => document.versionMismatch)) return "mismatch";
  return mode === "exact" ? "none" : "include";
}

/** Everything that can be imported starts ticked, except plugins whose settings versions differ. */
export function initialChoices(preview: Preview): Choices {
  return Object.fromEntries(preview.plugins.map((plugin) => [plugin.pluginId, { on: pluginControl(preview.mode, plugin) === "include", unticked: {} }]));
}

export function offeredKeys(group: { documents: readonly DocumentPreview[] }, settingsId: string): string[] {
  const document = group.documents.find((candidate) => candidate.settingsId === settingsId);
  return document?.changes.filter((change) => change.change !== "removed").map((change) => change.key) ?? [];
}

/** Whether Apply would write this plugin; a restore writes every plugin it can without asking, except on a version mismatch. */
export function isIncluded(mode: ImportRunMode, plugin: PluginPreview, choice: PluginChoice | undefined): boolean {
  const control = pluginControl(mode, plugin);
  if (control === "none") return mode === "exact" && plugin.writable && plugin.status !== "same";
  return choice?.on ?? false;
}

export function toSelections(preview: Preview, choices: Choices): Selection[] {
  return preview.plugins
    .filter((plugin) => isIncluded(preview.mode, plugin, choices[plugin.pluginId]))
    .map((plugin) => {
      const unticked = choices[plugin.pluginId]?.unticked ?? {};
      const keys = Object.fromEntries(
        plugin.documents.map((document) => {
          const skipped = new Set(unticked[document.settingsId] ?? []);
          return [document.settingsId, offeredKeys(plugin, document.settingsId).filter((key) => !skipped.has(key))];
        }),
      );
      return { pluginId: plugin.pluginId, allowVersionMismatch: pluginControl(preview.mode, plugin) === "mismatch", keys };
    });
}

/** Paseo's own settings have no versions to mismatch, so they are either offered or there is nothing to choose. */
export function paseoControl(mode: ImportRunMode, paseo: PaseoPreview): PluginControl {
  return paseo.status === "same" || mode === "exact" ? "none" : "include";
}

export function initialPaseoChoice(preview: Preview): PluginChoice {
  return { on: preview.paseo !== null && paseoControl(preview.mode, preview.paseo) === "include", unticked: {} };
}

export function isPaseoIncluded(mode: ImportRunMode, paseo: PaseoPreview | null, choice: PluginChoice): boolean {
  if (!paseo) return false;
  if (paseoControl(mode, paseo) === "none") return mode === "exact" && paseo.status !== "same";
  return choice.on;
}

export function toPaseoSelection(preview: Preview, choice: PluginChoice): PaseoSelection | null {
  if (!isPaseoIncluded(preview.mode, preview.paseo, choice) || !preview.paseo) return null;
  const paseo = preview.paseo;
  const keys = Object.fromEntries(
    paseo.documents.map((document) => {
      const skipped = new Set(choice.unticked[document.settingsId] ?? []);
      return [document.settingsId, offeredKeys(paseo, document.settingsId).filter((key) => !skipped.has(key))];
    }),
  );
  return { keys };
}
