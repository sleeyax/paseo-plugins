import type { PluginTheme } from "@getpaseo/plugin";
import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsRow, SettingsSection, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import * as contracts from "../shared/contracts.ts";
import { type Choices, isIncluded, isPaseoIncluded, offeredKeys, type PluginChoice, type PluginControl, paseoControl, pluginControl } from "../shared/selection.ts";
import { PLUGIN_ID } from "../shared/identity.ts";
import { DEFAULT_SETTINGS, type Settings, settingsDocument } from "../shared/settings.ts";
import { type FlowState, type ImportFlow, type ReloadState, useImportFlow } from "./import-flow.ts";
import { JsonBox } from "./json-box.tsx";
import { PATHS_KEY } from "./queries.ts";
import { errorMessage, mutedText } from "./text.ts";
import { spacing } from "./theme.ts";

const MODE_HINTS: Record<contracts.ImportRunMode, string> = {
  merge: "Merge: imported settings overwrite the same settings here, and the rest stay as they are. Change it under Options.",
  replace: "Replace: each imported plugin's settings are replaced as a whole, and settings left out fall back to defaults. Change it under Options.",
  exact: "This is a backup. Restoring puts Paseo and every plugin it holds back exactly as they were.",
};

export function createImportScreen(flow: ImportFlow) {
  return function ImportScreen({ theme }: PluginSurfaceProps) {
    const state = useImportFlow(flow);
    const own = useSettings(settingsDocument);
    const settings = own.status === "ready" ? own.values : DEFAULT_SETTINGS;
    const { stage } = state;

    if (stage.step === "result") return <ResultView theme={theme} result={stage.result} reloads={stage.reloads} onDone={flow.done} />;
    if (stage.step === "preview" || stage.step === "applying") {
      return (
        <PreviewView
          theme={theme}
          preview={stage.preview}
          choices={stage.choices}
          paseoChoice={stage.paseoChoice}
          settings={settings}
          applying={stage.step === "applying"}
          error={state.error}
          onChoices={flow.setChoices}
          onPaseoChoice={flow.setPaseoChoice}
          onApply={() => void flow.apply()}
          onBack={flow.back}
        />
      );
    }
    return <InputView theme={theme} state={state} settings={settings} flow={flow} />;
  };
}

function InputView({ theme, state, settings, flow }: { theme: PluginTheme; state: FlowState; settings: Settings; flow: ImportFlow }) {
  const getPaths = useRpc(contracts.getPaths);
  const loadFile = useRpc(contracts.loadFile);
  const paths = useQuery({ queryKey: PATHS_KEY, queryFn: () => getPaths({}) });
  const loading = useMutation({ mutationFn: () => loadFile({}), onSuccess: (result) => flow.setText(result.text) });
  const previewing = state.stage.step === "previewing";

  return (
    <View style={{ gap: spacing[6] }}>
      <SettingsSection title="Settings to import">
        <JsonBox theme={theme} value={state.text} onChangeText={flow.setText} placeholder="Paste an export or a backup here" />
        <SettingsCard>
          <SettingsAction
            label="Load the saved export"
            hint={paths.data ? `Reads ${paths.data.filePath} on this host, where Save on this host writes it. Set the path under Options.` : undefined}
            error={loading.error ? errorMessage(loading.error) : null}
            actionLabel="Load"
            disabled={loading.isPending || previewing}
            onPress={() => loading.mutate()}
          />
          <SettingsAction
            label="Preview the import"
            hint={MODE_HINTS[settings.importMode]}
            error={state.error}
            actionLabel={previewing ? "Previewing…" : "Preview"}
            disabled={!state.text.trim() || previewing}
            onPress={() => void flow.preview()}
          />
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}

function PreviewView({
  theme,
  preview,
  choices,
  paseoChoice,
  settings,
  applying,
  error,
  onChoices,
  onPaseoChoice,
  onApply,
  onBack,
}: {
  theme: PluginTheme;
  preview: contracts.Preview;
  choices: Choices;
  paseoChoice: PluginChoice;
  settings: Settings;
  applying: boolean;
  error: string | null;
  onChoices: (choices: Choices) => void;
  onPaseoChoice: (choice: PluginChoice) => void;
  onApply: () => void;
  onBack: () => void;
}) {
  const included = preview.plugins.filter((plugin) => isIncluded(preview.mode, plugin, choices[plugin.pluginId])).length;
  const pluginCount = included + preview.leftovers.length;
  const paseoIncluded = isPaseoIncluded(preview.mode, preview.paseo, paseoChoice);
  const changing = pluginCount + (paseoIncluded ? 1 : 0);
  const restoring = preview.mode === "exact";
  const backupNote = settings.backupBeforeApply ? " The current settings are backed up first." : " No backup is taken first; turn it on under Options.";

  return (
    <View style={{ gap: spacing[6] }}>
      <SettingsSection title={restoring ? `Restore the backup from ${new Date(preview.createdAt).toLocaleString()}` : `Import the export from ${new Date(preview.createdAt).toLocaleString()}`}>
        <Text style={mutedText(theme)}>{MODE_HINTS[preview.mode]}</Text>
        {preview.paseo ? (
          <GroupCard
            mode={preview.mode}
            name="Paseo"
            hint={paseoHint(preview.paseo)}
            control={paseoControl(preview.mode, preview.paseo)}
            documents={preview.paseo.documents}
            choice={paseoChoice}
            onChoice={onPaseoChoice}
          />
        ) : null}
        {preview.plugins.map((plugin) => (
          <PluginCard
            key={plugin.pluginId}
            mode={preview.mode}
            plugin={plugin}
            choice={choices[plugin.pluginId]}
            onChoice={(choice) => onChoices({ ...choices, [plugin.pluginId]: choice })}
          />
        ))}
        {preview.leftovers.length > 0 ? (
          <SettingsCard>
            <SettingsRow label="Leftover settings" hint={`Deletes the saved settings of ${preview.leftovers.join(", ")}, which this host no longer has installed.`} />
          </SettingsCard>
        ) : null}
      </SettingsSection>

      <SettingsSection title="Apply">
        <SettingsCard>
          <SettingsAction
            label={applyLabel(paseoIncluded, pluginCount)}
            hint={changing === 0 ? undefined : `Changed plugins are reloaded afterwards.${backupNote}`}
            error={error}
            actionLabel={applying ? "Applying…" : "Apply"}
            disabled={changing === 0 || applying}
            onPress={onApply}
          />
          <SettingsAction label="Choose other settings" actionLabel="Back" disabled={applying} onPress={onBack} />
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}

function applyLabel(paseo: boolean, plugins: number): string {
  const pluginPart = plugins > 0 ? `${plugins} ${plugins === 1 ? "plugin" : "plugins"}` : null;
  const parts = [paseo ? "Paseo" : null, pluginPart].filter(Boolean);
  return parts.length === 0 ? "Nothing to change" : `Change the settings of ${parts.join(" and ")}`;
}

function paseoHint(paseo: contracts.PaseoPreview): string | undefined {
  const labels = paseo.documents.some((document) => document.settingsId === "labels") ? "Labels are only added or recoloured, never deleted, and show once you restart the daemon." : null;
  const status = paseo.status === "same" ? "Already the same here." : null;
  return [paseo.labelsBlocked, status, labels].filter(Boolean).join(" ") || undefined;
}

function PluginCard({ mode, plugin, choice, onChoice }: { mode: contracts.ImportRunMode; plugin: contracts.PluginPreview; choice: PluginChoice | undefined; onChoice: (choice: PluginChoice) => void }) {
  return (
    <GroupCard
      mode={mode}
      name={plugin.name}
      hint={pluginHint(mode, plugin)}
      control={pluginControl(mode, plugin)}
      documents={plugin.documents}
      choice={choice}
      onChoice={onChoice}
    />
  );
}

/** A plugin's settings, or Paseo's, with a switch to include them and one per changed key. */
function GroupCard({
  mode,
  name,
  hint,
  control,
  documents,
  choice,
  onChoice,
}: {
  mode: contracts.ImportRunMode;
  name: string;
  hint: string | undefined;
  control: PluginControl;
  documents: readonly contracts.DocumentPreview[];
  choice: PluginChoice | undefined;
  onChoice: (choice: PluginChoice) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const current = choice ?? { on: false, unticked: {} };
  const changeCount = documents.reduce((sum, document) => sum + document.changes.length, 0);
  const unchanged = documents.reduce((sum, document) => sum + document.unchanged, 0);
  const keysEditable = mode !== "exact" && control !== "none" && current.on;

  const tickKey = (settingsId: string, key: string, on: boolean) => {
    const skipped = new Set(current.unticked[settingsId] ?? []);
    if (on) skipped.delete(key);
    else skipped.add(key);
    onChoice({ ...current, unticked: { ...current.unticked, [settingsId]: [...skipped] } });
  };

  return (
    <SettingsCard>
      {control === "none" ? (
        <SettingsRow label={name} hint={hint} />
      ) : (
        <SettingsSwitch label={name} hint={hint} value={current.on} onValueChange={(on) => onChoice({ ...current, on })} />
      )}
      {changeCount > 0 ? (
        <SettingsAction
          label={`${changeCount} ${changeCount === 1 ? "change" : "changes"}`}
          hint={unchanged > 0 ? `${unchanged} more ${unchanged === 1 ? "setting is" : "settings are"} already the same.` : undefined}
          actionLabel={expanded ? "Hide" : "Show"}
          onPress={() => setExpanded((open) => !open)}
        />
      ) : null}
      {expanded
        ? documents.flatMap((document) => {
            const offered = new Set(offeredKeys({ documents }, document.settingsId));
            const skipped = new Set(current.unticked[document.settingsId] ?? []);
            return document.changes.map((change) => {
              const label = change.label ?? (documents.length > 1 ? `${document.settingsId} › ${change.key}` : change.key);
              const detail = `${change.current ?? "default"} → ${change.imported ?? "default"}`;
              const id = `${document.settingsId}/${change.key}`;
              return keysEditable && offered.has(change.key) ? (
                <SettingsSwitch
                  key={id}
                  label={label}
                  hint={detail}
                  value={!skipped.has(change.key)}
                  onValueChange={(on) => tickKey(document.settingsId, change.key, on)}
                />
              ) : (
                <SettingsRow key={id} label={label} hint={detail} />
              );
            });
          })
        : null}
    </SettingsCard>
  );
}

function pluginHint(mode: contracts.ImportRunMode, plugin: contracts.PluginPreview): string | undefined {
  const install = plugin.source ? ` Install it with: paseo plugin add ${plugin.source}` : "";
  if (plugin.status === "not-installed") {
    return plugin.writable ? `Not installed here. Its settings are written now and apply once you install it.${install}` : `Not installed here, so it is skipped.${install}`;
  }
  if (plugin.status === "same") return "Already the same here.";
  if (plugin.status === "version-mismatch") {
    const versions = plugin.documents
      .filter((document) => document.versionMismatch)
      .map((document) => `version ${document.currentVersion} here, ${document.importedVersion} in the ${mode === "exact" ? "backup" : "import"}`)
      .join("; ");
    return `Its settings are saved as ${versions}, so it is skipped. Turn it on to ${mode === "exact" ? "restore" : "import"} it anyway.`;
  }
  return plugin.isSelf ? "Applied last. Its new settings take effect from the next import." : undefined;
}

function ResultView({
  theme,
  result,
  reloads,
  onDone,
}: {
  theme: PluginTheme;
  result: contracts.ApplyResult;
  reloads: Record<string, ReloadState>;
  onDone: () => void;
}) {
  const own = useSettings(settingsDocument);
  const ownApplied = result.plugins.some((plugin) => plugin.pluginId === PLUGIN_ID && plugin.outcome === "applied");
  // A direct write to this plugin's own file pushes no update to the app, so read it again.
  useEffect(() => {
    if (ownApplied) void own.reload();
  }, [ownApplied]);

  return (
    <View style={{ gap: spacing[6] }}>
      <SettingsSection title={result.mode === "exact" ? "Restored" : "Imported"}>
        {result.paseo?.restartForLabels ? (
          <SettingsCard>
            <SettingsRow
              label="Restart the Paseo daemon to see the imported labels"
              error="Until then, any label change on this host, including assigning a label to a workspace, undoes them."
            />
          </SettingsCard>
        ) : null}
        <SettingsCard>
          {result.paseo ? (
            <SettingsRow label="Paseo" hint={paseoResultHint(result.paseo)} error={result.paseo.outcome === "failed" ? result.paseo.detail : null} />
          ) : null}
          {result.plugins.map((plugin) => (
            <SettingsRow
              key={plugin.pluginId}
              label={plugin.name}
              hint={resultHint(plugin, reloads[plugin.pluginId])}
              error={plugin.outcome === "failed" ? plugin.detail : reloads[plugin.pluginId]?.state === "failed" ? reloadFailure(plugin, reloads[plugin.pluginId]) : null}
            />
          ))}
        </SettingsCard>
        <Text style={mutedText(theme)}>
          {result.backup ? `The settings from before are in the backup ${result.backup}. Restore it from Backups to undo.` : "No backup was taken first."}
        </Text>
      </SettingsSection>
      <SettingsCard>
        <SettingsAction label="Import something else" actionLabel="Done" onPress={onDone} />
      </SettingsCard>
    </View>
  );
}

function paseoResultHint(paseo: contracts.PaseoResult): string {
  if (paseo.outcome === "failed") return "Not imported.";
  if (paseo.outcome === "skipped") return `Skipped. ${paseo.detail ?? ""}`.trim();
  return `Imported. ${paseo.detail ?? ""}`.trim();
}

function resultHint(plugin: contracts.PluginResult, reload: ReloadState | undefined): string {
  if (plugin.outcome === "failed") return "Not imported.";
  if (plugin.outcome === "skipped") return `Skipped. ${plugin.detail ?? ""}`.trim();
  if (!reload) return plugin.detail ?? "Imported.";
  if (reload.state === "waiting") return "Imported. Waiting to reload…";
  if (reload.state === "reloading") return "Imported. Reloading…";
  if (reload.state === "done") return "Imported and reloaded.";
  return "Imported, but not reloaded.";
}

function reloadFailure(plugin: contracts.PluginResult, reload: ReloadState | undefined): string {
  const reason = reload?.state === "failed" ? reload.error : "";
  return `Reload it yourself with paseo plugin reload ${plugin.pluginId}. ${reason}`.trim();
}
