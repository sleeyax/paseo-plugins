import type { Json, JsonObject } from "../shared/bundle.ts";
import type { DocumentPreview, ImportRunMode, KeyChange, PaseoPreview, PaseoSelection } from "../shared/contracts.ts";
import { jsonEqual, summarize } from "../shared/json.ts";
import {
  CONFIG_SETTINGS,
  isConfigSettingCategory,
  type Label,
  labelKey,
  normalizeLabelName,
  PASEO_CATEGORIES,
  PASEO_CATEGORY_INFO,
  type PaseoCategory,
  type PaseoValues,
  PROVIDER_FIELDS_KEPT_LOCAL,
  REMOVABLE_CATEGORIES,
} from "../shared/paseo.ts";

export interface PaseoHost {
  /** Every category, empty when this host has nothing in it. */
  values: Record<PaseoCategory, JsonObject>;
  /** The label catalog in the daemon's order. */
  labels: readonly Label[];
  /** Why labels cannot be written now, or null when they can. */
  labelsBlocked: string | null;
}

export const NO_PASEO: PaseoHost = { values: emptyValues(), labels: [], labelsBlocked: null };

export interface PaseoPlan {
  /** For `paseo.config.patch()`, or null when no config setting changes. */
  patch: JsonObject | null;
  /** The whole label catalog to write, or null when no label changes. */
  labels: Label[] | null;
}

const PROFILE_FIELDS: Partial<Record<PaseoCategory, string>> = { "agent-profiles": "agentProfiles", "terminal-profiles": "terminalProfiles" };

export function readPaseoHost(config: JsonObject, labels: readonly Label[], labelsBlocked: string | null): PaseoHost {
  const values = emptyValues();
  values.labels = Object.fromEntries(labels.map((label) => [label.name, label.color]));
  for (const [category, field] of Object.entries(PROFILE_FIELDS)) {
    const list = config[field];
    if (Array.isArray(list)) values[category as PaseoCategory] = Object.fromEntries(list.flatMap((profile) => (isObject(profile) && typeof profile.id === "string" ? [[profile.id, profile]] : [])));
  }
  const providers = config.providers;
  if (isObject(providers)) {
    values.providers = Object.fromEntries(Object.entries(providers).flatMap(([id, provider]) => (isObject(provider) ? [[id, withoutLocalFields(provider)]] : [])));
  }
  for (const [category, paths] of Object.entries(CONFIG_SETTINGS)) {
    values[category as PaseoCategory] = Object.fromEntries(paths.flatMap((key) => {
      const value = valueAt(config, key);
      return value === undefined ? [] : [[key, value]];
    }));
  }
  return { values, labels, labelsBlocked };
}

/** The selected categories that have something in them; an empty one has nothing to carry. */
export function exportPaseo(host: PaseoHost, categories: readonly PaseoCategory[]): PaseoValues | undefined {
  const chosen = PASEO_CATEGORIES.filter((category) => categories.includes(category) && Object.keys(host.values[category]).length > 0);
  return chosen.length > 0 ? Object.fromEntries(chosen.map((category) => [category, host.values[category]])) : undefined;
}

/** Every category, empty ones included, so a restore can remove profiles and providers added after the backup. */
export function backupPaseo(host: PaseoHost): PaseoValues {
  return { ...host.values };
}

export function previewPaseo(imported: PaseoValues | undefined, host: PaseoHost, mode: ImportRunMode): PaseoPreview | null {
  if (!imported) return null;
  const documents: DocumentPreview[] = [];
  let labelsBlocked: string | null = null;
  for (const category of PASEO_CATEGORIES) {
    const values = imported[category];
    if (!values) continue;
    if (category !== "labels") documents.push(previewCategory(category, values, host.values[category], mode));
    else if (host.labelsBlocked) labelsBlocked = host.labelsBlocked;
    else documents.push(previewLabels(values, host.labels));
  }
  return { status: documents.some((document) => document.changes.length > 0) ? "changes" : "same", documents, labelsBlocked };
}

function previewCategory(category: PaseoCategory, imported: JsonObject, current: JsonObject, mode: ImportRunMode): DocumentPreview {
  const changes: KeyChange[] = [];
  let unchanged = 0;
  for (const [key, value] of Object.entries(imported)) {
    if (isConfigSettingCategory(category) && !CONFIG_SETTINGS[category].includes(key)) continue;
    const before = Object.hasOwn(current, key) ? current[key] : undefined;
    const label = entryLabel(category, key, value);
    if (before === undefined) changes.push({ key, label, change: "added", current: null, imported: summarize(value) });
    else if (jsonEqual(before, appliedValue(category, before, value))) unchanged += 1;
    else changes.push({ key, label, change: "changed", current: summarize(before), imported: summarize(value) });
  }
  if (mode !== "merge" && REMOVABLE_CATEGORIES.has(category)) {
    for (const [key, value] of Object.entries(current)) {
      if (!Object.hasOwn(imported, key)) changes.push({ key, label: entryLabel(category, key, value), change: "removed", current: summarize(value), imported: null });
    }
  }
  return categoryDocument(category, changes, unchanged);
}

/** Labels are matched the way Paseo matches them, keep this host's spelling, and are never removed. */
function previewLabels(imported: JsonObject, current: readonly Label[]): DocumentPreview {
  const changes: KeyChange[] = [];
  let unchanged = 0;
  const seen = new Set<string>();
  for (const [rawName, color] of Object.entries(imported)) {
    const name = normalizeLabelName(rawName);
    if (seen.has(labelKey(name))) continue;
    seen.add(labelKey(name));
    const existing = current.find((label) => labelKey(label.name) === labelKey(name));
    if (!existing) changes.push({ key: name, label: entryLabel("labels", name, color), change: "added", current: null, imported: String(color) });
    else if (existing.color === color) unchanged += 1;
    else changes.push({ key: existing.name, label: entryLabel("labels", existing.name, color), change: "changed", current: existing.color, imported: String(color) });
  }
  return categoryDocument("labels", changes, unchanged);
}

function categoryDocument(category: PaseoCategory, changes: KeyChange[], unchanged: number): DocumentPreview {
  return { settingsId: category, action: "write", importedVersion: null, currentVersion: null, versionMismatch: false, changes, unchanged };
}

function entryLabel(category: PaseoCategory, key: string, value: Json): string {
  const name = PROFILE_FIELDS[category] && isObject(value) && typeof value.name === "string" ? value.name : key;
  return `${PASEO_CATEGORY_INFO[category].name} › ${name}`;
}

/**
 * Turns the preview the user made choices on into a config patch and a label catalog, computed again from this host as it is now.
 * Removals in a replace or a restore need no tick; added and changed entries do, except on a restore, which takes them all.
 */
export function planPaseo(imported: PaseoValues | undefined, host: PaseoHost, mode: ImportRunMode, selection: PaseoSelection | null): PaseoPlan {
  const preview = previewPaseo(imported, host, mode);
  const plan: PaseoPlan = { patch: null, labels: null };
  if (!imported || !preview || (mode !== "exact" && !selection)) return plan;

  const patch: JsonObject = {};
  const removeProviders: string[] = [];
  for (const document of preview.documents) {
    const category = document.settingsId as PaseoCategory;
    const ticked = new Set(selection?.keys[category] ?? []);
    const taken = document.changes.filter((change) => change.change === "removed" || mode === "exact" || ticked.has(change.key));
    if (taken.length === 0) continue;
    const values = imported[category] ?? {};
    const profileField = PROFILE_FIELDS[category];

    if (category === "labels") plan.labels = applyLabels(host.labels, taken, values);
    else if (category === "providers") {
      for (const change of taken) if (change.change === "removed") removeProviders.push(change.key);
      const written = taken.filter((change) => change.change !== "removed").map((change) => [change.key, values[change.key] ?? null] as const);
      if (written.length > 0) patch.providers = Object.fromEntries(written);
    } else if (profileField) {
      patch[profileField] = applyProfiles(host.values[category], taken, values);
    } else {
      for (const change of taken) setValueAt(patch, change.key, values[change.key] ?? null);
    }
  }
  if (removeProviders.length > 0) patch.removeProviders = removeProviders;
  if (Object.keys(patch).length > 0) plan.patch = patch;
  return plan;
}

function applyLabels(current: readonly Label[], taken: readonly KeyChange[], imported: JsonObject): Label[] {
  const colorOf = (name: string) => {
    const entry = Object.entries(imported).find(([rawName]) => labelKey(rawName) === labelKey(name));
    return String(entry?.[1]);
  };
  const recoloured = new Set(taken.filter((change) => change.change === "changed").map((change) => labelKey(change.key)));
  const labels = current.map((label) => (recoloured.has(labelKey(label.name)) ? { name: label.name, color: colorOf(label.name) } : { ...label }));
  for (const change of taken) if (change.change === "added") labels.push({ name: change.key, color: colorOf(change.key) });
  return labels;
}

/** Keeps this host's order, with added profiles after it. */
function applyProfiles(current: JsonObject, taken: readonly KeyChange[], imported: JsonObject): Json[] {
  const byKey = new Map(taken.map((change) => [change.key, change.change]));
  const kept = Object.entries(current).flatMap(([id, profile]) => {
    const change = byKey.get(id);
    if (change === "removed") return [];
    return [change === "changed" ? (imported[id] ?? profile) : profile];
  });
  const added = taken.filter((change) => change.change === "added").map((change) => imported[change.key] ?? null);
  return [...kept, ...added];
}

/** `config.patch` deep-merges a provider into this host's entry, so a field the import leaves out keeps this host's value. */
function appliedValue(category: PaseoCategory, current: Json, imported: Json): Json {
  return category === "providers" ? deepMerge(current, imported) : imported;
}

function deepMerge(current: Json, patch: Json): Json {
  if (!isObject(current) || !isObject(patch)) return patch;
  const keys = [...new Set([...Object.keys(current), ...Object.keys(patch)])];
  return Object.fromEntries(keys.map((key) => [key, Object.hasOwn(patch, key) ? deepMerge(current[key] ?? null, patch[key] ?? null) : (current[key] ?? null)]));
}

function withoutLocalFields(provider: JsonObject): JsonObject {
  return Object.fromEntries(Object.entries(provider).filter(([field]) => !(PROVIDER_FIELDS_KEPT_LOCAL as readonly string[]).includes(field)));
}

function emptyValues(): Record<PaseoCategory, JsonObject> {
  return Object.fromEntries(PASEO_CATEGORIES.map((category) => [category, {}])) as Record<PaseoCategory, JsonObject>;
}

function valueAt(config: JsonObject, dotted: string): Json | undefined {
  let value: Json | undefined = config;
  for (const segment of dotted.split(".")) value = isObject(value) && Object.hasOwn(value, segment) ? value[segment] : undefined;
  return value;
}

function setValueAt(target: JsonObject, dotted: string, value: Json): void {
  const segments = dotted.split(".");
  let node = target;
  for (const segment of segments.slice(0, -1)) {
    const next = node[segment];
    node = isObject(next) ? next : (node[segment] = {}) as JsonObject;
  }
  node[segments.at(-1)!] = value;
}

function isObject(value: Json | undefined): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
