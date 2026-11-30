import type { PaseoApi } from "@getpaseo/client";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { type Bundle, formatBundle, type JsonObject, parseBundle } from "../shared/bundle.ts";
import type { ApplyResult, InstalledPluginSummary, PaseoCategorySummary, PaseoResult, PaseoSelection, PluginResult, Preview, Selection } from "../shared/contracts.ts";
import { PLUGIN_ID } from "../shared/identity.ts";
import { PASEO_CATEGORIES, type PaseoCategory } from "../shared/paseo.ts";
import type { Settings } from "../shared/settings.ts";
import { createBackupStore } from "./backups.ts";
import type { RunPaseo } from "./cli.ts";
import { listInstalled } from "./installed.ts";
import { createLabelStore } from "./labels.ts";
import { type PaseoPlan, readPaseoHost } from "./paseo.ts";
import { dataDirectory, defaultTransferFile, expandHome, settingsRoot } from "./paths.ts";
import { type HostState, type Operation, type Plan, type PlanOptions, planImport, previewImport, type Step } from "./plan.ts";
import { buildBackup, buildExport } from "./snapshot.ts";
import { createSettingsStore, isMissing, writeAtomically } from "./store.ts";

/** Under the daemon's 30-second limit on a plugin RPC. */
const RELOAD_TIMEOUT_MS = 25_000;

export interface ServiceOptions {
  home: string;
  run: RunPaseo;
  /** Read fresh on every call, so settings imported into this plugin apply from the next import on. */
  ownSettings: () => Promise<Settings>;
  log: (message: string) => void;
  now: () => Date;
}

export function createService({ home, run, ownSettings, log, now }: ServiceOptions) {
  const store = createSettingsStore(settingsRoot(home));
  const backups = createBackupStore(path.join(dataDirectory(home), "backups"));
  const labels = createLabelStore(home);

  const transferFile = (settings: Settings) => {
    const configured = settings.filePath.trim();
    return configured ? path.resolve(expandHome(configured)) : defaultTransferFile(home);
  };

  const hostState = async (paseo: PaseoApi): Promise<HostState> => {
    const [installed, stored, { config }, catalog, labelsBlocked] = await Promise.all([
      listInstalled(paseo, run, log),
      store.readAll(),
      paseo.config.get(),
      labels.read(),
      labels.blocked(),
    ]);
    return { installed, stored, paseo: readPaseoHost(config as unknown as JsonObject, catalog, labelsBlocked) };
  };

  const planOptions = (settings: Settings): PlanOptions => ({ importMode: settings.importMode, missingPlugins: settings.missingPlugins, selfId: PLUGIN_ID });

  const takeBackup = async (host: HostState, reason: "manual" | "before-import" | "before-restore", keep: number) => {
    const name = await backups.save(buildBackup(host, reason, now().toISOString()));
    await backups.prune(keep);
    return name;
  };

  const execute = async (operation: Operation) => {
    if (operation.type === "write") await store.write(operation.pluginId, operation.settingsId, operation.document);
    else if (operation.type === "delete-document") await store.deleteDocument(operation.pluginId, operation.settingsId);
    else await store.deletePlugin(operation.pluginId);
  };

  /** Why a written plugin is not reloaded, or null when it should be. */
  const reloadNote = (step: Step, host: HostState, settings: Settings): string | null => {
    const installed = host.installed.get(step.pluginId);
    if (step.operations.every((operation) => operation.type === "delete-plugin")) return "Deleted settings left by a plugin this host no longer has.";
    if (!installed) return "Applies once you install it.";
    if (step.pluginId === PLUGIN_ID) return "Takes effect from the next import.";
    if (!installed.enabled) return "Applies once you enable it.";
    if (!settings.reloadChangedPlugins) return `Reload it with paseo plugin reload ${step.pluginId} to pick up the change.`;
    return null;
  };

  const runStep = async (step: Step, note: string | null): Promise<PluginResult> => {
    const result = { pluginId: step.pluginId, name: step.name };
    try {
      for (const operation of step.operations) await execute(operation);
      return { ...result, outcome: "applied", detail: note, reload: note === null };
    } catch (error) {
      return { ...result, outcome: "failed", detail: message(error), reload: false };
    }
  };

  /** Config first, since the daemon validates it; labels are only written once it took the config. */
  const applyPaseo = async (paseo: PaseoApi, plan: Plan, selected: boolean): Promise<PaseoResult | null> => {
    const preview = plan.paseoPreview;
    if (!preview) return null;
    const skipped = (detail: string): PaseoResult => ({ outcome: "skipped", detail, restartForLabels: false });
    const { patch, labels: catalog }: PaseoPlan = plan.paseo;
    if (!patch && !catalog) {
      if (preview.labelsBlocked) return skipped(preview.labelsBlocked);
      if (preview.status === "same") return skipped("Already the same.");
      return skipped(plan.mode !== "exact" && !selected ? "Not selected." : "No changes selected.");
    }
    try {
      if (patch) await paseo.config.patch(patch as Parameters<PaseoApi["config"]["patch"]>[0]);
      if (catalog) await labels.write(catalog);
      return { outcome: "applied", detail: preview.labelsBlocked, restartForLabels: catalog !== null };
    } catch (error) {
      return { outcome: "failed", detail: message(error), restartForLabels: false };
    }
  };

  return {
    async paths() {
      return { filePath: transferFile(await ownSettings()), defaultFilePath: defaultTransferFile(home) };
    },

    async plugins(paseo: PaseoApi): Promise<InstalledPluginSummary[]> {
      const host = await hostState(paseo);
      return [...host.installed.values()]
        .map((plugin) => ({ id: plugin.id, name: plugin.name, description: plugin.description, documents: [...(host.stored.get(plugin.id)?.keys() ?? [])].sort() }))
        .sort((left, right) => left.name.localeCompare(right.name));
    },

    async paseoCategories(paseo: PaseoApi): Promise<PaseoCategorySummary[]> {
      const host = await hostState(paseo);
      return PASEO_CATEGORIES.map((id) => ({ id, entries: Object.entries(host.paseo.values[id]).map(([key, value]) => entryName(key, value)) }));
    },

    async exportText(paseo: PaseoApi, pluginIds: readonly string[], paseoCategories: readonly PaseoCategory[] = []): Promise<string> {
      const bundle = buildExport(await hostState(paseo), pluginIds, paseoCategories, now().toISOString());
      if (Object.keys(bundle.plugins).length === 0 && !bundle.paseo) throw new Error("Nothing selected has saved settings.");
      return formatBundle(bundle);
    },

    async saveFile(text: string): Promise<string> {
      bundleOf(text);
      const target = transferFile(await ownSettings());
      await writeAtomically(target, text);
      return target;
    },

    async loadFile(): Promise<{ text: string; path: string }> {
      const target = transferFile(await ownSettings());
      try {
        return { text: await readFile(target, "utf8"), path: target };
      } catch (error) {
        if (isMissing(error)) throw new Error(`There is no file at ${target}. Save an export there first.`);
        throw error;
      }
    },

    async preview(paseo: PaseoApi, text: string): Promise<Preview> {
      const bundle = bundleOf(text);
      const settings = await ownSettings();
      return previewImport(bundle, await hostState(paseo), planOptions(settings));
    },

    /** Backs up first, so a failed backup leaves every file as it was. */
    async apply(paseo: PaseoApi, text: string, selections: readonly Selection[], paseoSelection: PaseoSelection | null = null): Promise<ApplyResult> {
      const bundle = bundleOf(text);
      const settings = await ownSettings();
      const host = await hostState(paseo);
      const backup = settings.backupBeforeApply
        ? await takeBackup(host, bundle.kind === "backup" ? "before-restore" : "before-import", settings.backupsToKeep)
        : null;
      const plan = planImport(bundle, host, planOptions(settings), selections, paseoSelection);
      const paseoResult = await applyPaseo(paseo, plan, paseoSelection !== null);
      if (paseoResult) log(`${paseoResult.outcome} Paseo settings${paseoResult.detail ? `: ${paseoResult.detail}` : ""}`);
      const applied: PluginResult[] = [];
      for (const step of plan.steps) applied.push(await runStep(step, reloadNote(step, host, settings)));
      for (const result of applied) log(`${result.outcome} ${result.pluginId}${result.detail ? `: ${result.detail}` : ""}`);
      return { mode: plan.mode, backup, paseo: paseoResult, plugins: [...applied, ...plan.skipped] };
    },

    async reload(pluginId: string): Promise<{ ok: boolean; error: string | null }> {
      if (pluginId === PLUGIN_ID) return { ok: false, error: "Settings Transfer does not reload itself." };
      try {
        await run(["plugin", "reload", pluginId], RELOAD_TIMEOUT_MS);
        return { ok: true, error: null };
      } catch (error) {
        log(`could not reload ${pluginId}: ${message(error)}`);
        return { ok: false, error: message(error) };
      }
    },

    listBackups: () => backups.list(),

    async createBackup(paseo: PaseoApi): Promise<string> {
      const settings = await ownSettings();
      return takeBackup(await hostState(paseo), "manual", settings.backupsToKeep);
    },

    readBackup: (name: string) => backups.read(name),

    deleteBackup: (name: string) => backups.remove(name),
  };
}

function bundleOf(text: string): Bundle {
  const parsed = parseBundle(text);
  if ("error" in parsed) throw new Error(parsed.error);
  return parsed.bundle;
}

/** A profile shows by its name; everything else by its key. */
function entryName(key: string, value: unknown): string {
  return typeof value === "object" && value !== null && "name" in value && typeof value.name === "string" ? value.name : key;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
