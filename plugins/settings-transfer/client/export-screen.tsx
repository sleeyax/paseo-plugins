import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useRpc } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsSection, SettingsSwitch, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import { Text, View } from "react-native";
import * as contracts from "../shared/contracts.ts";
import { useCopy } from "./copy.ts";
import { JsonBox } from "./json-box.tsx";
import { PATHS_KEY, PLUGINS_KEY } from "./queries.ts";
import { errorMessage, errorText, mutedText } from "./text.ts";
import { spacing } from "./theme.ts";

export function ExportScreen({ theme }: PluginSurfaceProps) {
  const toast = useToast();
  const copy = useCopy();
  const listPlugins = useRpc(contracts.listPlugins);
  const getPaths = useRpc(contracts.getPaths);
  const exportSettings = useRpc(contracts.exportSettings);
  const saveFile = useRpc(contracts.saveFile);

  const plugins = useQuery({ queryKey: PLUGINS_KEY, queryFn: () => listPlugins({}) });
  const paths = useQuery({ queryKey: PATHS_KEY, queryFn: () => getPaths({}) });
  // Unticked rather than ticked, so a plugin installed while the screen is open starts ticked.
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [text, setText] = useState<string | null>(null);

  const exporting = useMutation({ mutationFn: (pluginIds: string[]) => exportSettings({ pluginIds }), onSuccess: (result) => setText(result.text) });
  const saving = useMutation({
    mutationFn: (content: string) => saveFile({ text: content }),
    onSuccess: (result) => toast.show(`Saved to ${result.path}`, { variant: "success" }),
    onError: (error) => toast.error(`Could not save: ${errorMessage(error)}`),
  });

  if (plugins.status === "pending") return <Text style={mutedText(theme)}>Loading…</Text>;
  if (plugins.status === "error") return <Text style={errorText(theme)}>{errorMessage(plugins.error)}</Text>;

  const list = plugins.data.plugins;
  const selected = list.filter((plugin) => plugin.documents.length > 0 && !unticked.has(plugin.id)).map((plugin) => plugin.id);
  const tick = (id: string, on: boolean) =>
    setUnticked((current) => {
      const next = new Set(current);
      if (on) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <View style={{ gap: spacing[6] }}>
      <SettingsSection title="Plugins">
        <SettingsCard>
          {list.map((plugin) => (
            <SettingsSwitch
              key={plugin.id}
              label={plugin.name}
              hint={[plugin.description, plugin.documents.length > 0 ? null : "Nothing saved, so it runs on its defaults."].filter(Boolean).join(" ") || undefined}
              value={plugin.documents.length > 0 && !unticked.has(plugin.id)}
              disabled={plugin.documents.length === 0}
              onValueChange={(on) => tick(plugin.id, on)}
            />
          ))}
        </SettingsCard>
        <SettingsCard>
          <SettingsAction
            label="Export the selected plugins"
            hint="Shows their settings as JSON, to copy or save to a file."
            error={exporting.error ? errorMessage(exporting.error) : null}
            actionLabel="Export"
            disabled={selected.length === 0 || exporting.isPending}
            onPress={() => exporting.mutate(selected)}
          />
        </SettingsCard>
      </SettingsSection>

      {text ? (
        <SettingsSection title="Export">
          <JsonBox theme={theme} value={text} />
          <SettingsCard>
            <SettingsAction label="Copy to the clipboard" hint="Paste it into Import on the other host." actionLabel="Copy" onPress={() => void copy(text)} />
            <SettingsAction
              label="Save on this host"
              hint={paths.data ? `Writes it to ${paths.data.filePath}. Copy that file to the same path on the other host to load it there.` : undefined}
              actionLabel="Save"
              disabled={saving.isPending}
              onPress={() => saving.mutate(text)}
            />
          </SettingsCard>
        </SettingsSection>
      ) : null}
    </View>
  );
}
