import type { PluginClientContext } from "@getpaseo/plugin/client";
import { useSyncExternalStore } from "react";
import * as contracts from "../shared/contracts.ts";
import { type Choices, initialChoices, initialPaseoChoice, type PluginChoice, toPaseoSelection, toSelections } from "../shared/selection.ts";
import { errorMessage } from "./text.ts";

export type ReloadState = { state: "waiting" } | { state: "reloading" } | { state: "done" } | { state: "failed"; error: string };

interface Previewed {
  text: string;
  preview: contracts.Preview;
  choices: Choices;
  paseoChoice: PluginChoice;
}

export type Stage =
  | { step: "input" }
  | { step: "previewing" }
  | ({ step: "preview" } & Previewed)
  | ({ step: "applying" } & Previewed)
  | { step: "result"; result: contracts.ApplyResult; reloads: Record<string, ReloadState> };

export interface FlowState {
  text: string;
  stage: Stage;
  error: string | null;
}

/**
 * The import lives outside the screen, so switching tabs neither loses it nor stops the reloads that follow Apply.
 * It also lets Restore on the Backups tab start a preview before the Import tab opens.
 */
export function createImportFlow(rpc: PluginClientContext["rpc"]) {
  let state: FlowState = { text: "", stage: { step: "input" }, error: null };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<FlowState>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };
  // Each run gets a number, so a reply that arrives after the user moved on is dropped.
  let generation = 0;

  const preview = async (text: string) => {
    const run = ++generation;
    set({ text, stage: { step: "previewing" }, error: null });
    try {
      const result = await rpc(contracts.previewImport, { text });
      if (run === generation) set({ stage: { step: "preview", text, preview: result, choices: initialChoices(result), paseoChoice: initialPaseoChoice(result) } });
    } catch (error) {
      if (run === generation) set({ stage: { step: "input" }, error: errorMessage(error) });
    }
  };

  const setReload = (pluginId: string, reload: ReloadState) => {
    if (state.stage.step !== "result") return;
    set({ stage: { ...state.stage, reloads: { ...state.stage.reloads, [pluginId]: reload } } });
  };

  const reloadAll = async (run: number, result: contracts.ApplyResult) => {
    for (const plugin of result.plugins.filter((candidate) => candidate.reload)) {
      if (run !== generation) return;
      setReload(plugin.pluginId, { state: "reloading" });
      const outcome = await rpc(contracts.reloadPlugin, { pluginId: plugin.pluginId }).catch((error: unknown) => ({ ok: false, error: errorMessage(error) }));
      if (run !== generation) return;
      setReload(plugin.pluginId, outcome.ok ? { state: "done" } : { state: "failed", error: outcome.error ?? "The reload failed." });
    }
  };

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    setText: (text: string) => set({ text, error: null }),
    preview: () => preview(state.text),
    restore: (text: string) => preview(text),
    setChoices(choices: Choices) {
      if (state.stage.step === "preview") set({ stage: { ...state.stage, choices } });
    },
    setPaseoChoice(paseoChoice: PluginChoice) {
      if (state.stage.step === "preview") set({ stage: { ...state.stage, paseoChoice } });
    },
    back() {
      generation += 1;
      set({ stage: { step: "input" }, error: null });
    },
    async apply() {
      const stage = state.stage;
      if (stage.step !== "preview") return;
      const run = ++generation;
      set({ stage: { ...stage, step: "applying" }, error: null });
      try {
        const result = await rpc(contracts.applyImport, {
          text: stage.text,
          selections: toSelections(stage.preview, stage.choices),
          paseo: toPaseoSelection(stage.preview, stage.paseoChoice),
        });
        if (run !== generation) return;
        const reloads = Object.fromEntries(result.plugins.filter((plugin) => plugin.reload).map((plugin) => [plugin.pluginId, { state: "waiting" } as const]));
        set({ stage: { step: "result", result, reloads } });
        void reloadAll(run, result);
      } catch (error) {
        if (run === generation) set({ stage, error: errorMessage(error) });
      }
    },
    done() {
      generation += 1;
      set({ text: "", stage: { step: "input" }, error: null });
    },
  };
}

export type ImportFlow = ReturnType<typeof createImportFlow>;

export function useImportFlow(flow: ImportFlow): FlowState {
  return useSyncExternalStore(flow.subscribe, flow.get, flow.get);
}
