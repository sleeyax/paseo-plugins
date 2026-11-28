import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsSection, SettingsSelect, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React from "react";
import { Text, View } from "react-native";
import * as contracts from "../shared/contracts.ts";
import { type ImportMode, type MissingPluginMode, type Settings, settingsDocument } from "../shared/settings.ts";
import { NumberField, TextField } from "./fields.tsx";
import { PATHS_KEY } from "./queries.ts";
import { errorText, mutedText } from "./text.ts";
import { spacing } from "./theme.ts";

const IMPORT_MODES: ReadonlyArray<{ value: ImportMode; label: string }> = [
  { value: "merge", label: "Merge" },
  { value: "replace", label: "Replace" },
];

const MISSING_PLUGINS: ReadonlyArray<{ value: MissingPluginMode; label: string }> = [
  { value: "skip", label: "Skip them" },
  { value: "write", label: "Write their settings" },
];

export function OptionsScreen({ theme }: PluginSurfaceProps) {
  const settings = useSettings(settingsDocument);
  const queryClient = useQueryClient();
  const getPaths = useRpc(contracts.getPaths);
  const paths = useQuery({ queryKey: PATHS_KEY, queryFn: () => getPaths({}) });

  if (settings.status === "loading") return <Text style={mutedText(theme)}>Loading…</Text>;
  if (settings.status === "error") return <Text style={errorText(theme)}>{settings.error}</Text>;
  if (settings.status === "invalid") {
    return (
      <SettingsSection title="Options">
        <SettingsCard>
          <SettingsAction label="The saved options are invalid" error={settings.error} actionLabel="Reset" onPress={() => void settings.reset()} />
        </SettingsCard>
      </SettingsSection>
    );
  }

  const values = settings.values;
  const update = async (patch: Partial<Settings>) => {
    if (await settings.save({ ...values, ...patch }, settings.revision)) void queryClient.invalidateQueries({ queryKey: PATHS_KEY });
  };

  return (
    <View style={{ gap: spacing[6] }}>
      {settings.saveError ? <Text style={errorText(theme)}>Could not save: {settings.saveError}</Text> : null}

      <SettingsSection title="Import">
        <SettingsCard>
          <SettingsSelect
            label="Import mode"
            hint={
              values.importMode === "merge"
                ? "Imported settings overwrite the same settings here, and the rest stay as they are."
                : "Each imported plugin's settings are replaced as a whole, and settings left out fall back to defaults."
            }
            value={values.importMode}
            options={IMPORT_MODES}
            onValueChange={(importMode) => void update({ importMode })}
          />
          <SettingsSelect
            label="Plugins not installed here"
            hint={
              values.missingPlugins === "skip"
                ? "Listed with the command to install them, and left out."
                : "Their settings are written now and apply once you install them."
            }
            value={values.missingPlugins}
            options={MISSING_PLUGINS}
            onValueChange={(missingPlugins) => void update({ missingPlugins })}
          />
          <SettingsSwitch
            label="Reload changed plugins"
            hint="A plugin only picks up imported settings once it reloads. Needs the paseo CLI on the daemon's PATH."
            value={values.reloadChangedPlugins}
            onValueChange={(reloadChangedPlugins) => void update({ reloadChangedPlugins })}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="Backups">
        <SettingsCard>
          <SettingsSwitch
            label="Back up before applying"
            hint="Every import and restore first saves the current settings, so you can undo it."
            value={values.backupBeforeApply}
            onValueChange={(backupBeforeApply) => void update({ backupBeforeApply })}
          />
          <NumberField label="Backups to keep" hint="Older backups are deleted. 0 keeps them all." value={values.backupsToKeep} min={0} onSave={(backupsToKeep) => void update({ backupsToKeep })} />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="File">
        <SettingsCard>
          <TextField
            label="File on this host"
            hint="Where Save on this host writes an export and Load the saved export reads one. Leave it empty for the default."
            placeholder={paths.data?.defaultFilePath}
            value={values.filePath}
            onSave={(filePath) => void update({ filePath })}
          />
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}
