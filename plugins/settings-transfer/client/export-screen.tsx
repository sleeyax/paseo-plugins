import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useRpc } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsSection, SettingsSwitch, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import { Text, View } from "react-native";
import * as contracts from "../shared/contracts.ts";
import { PASEO_CATEGORY_INFO, type PaseoCategory } from "../shared/paseo.ts";
import { useCopy } from "./copy.ts";
import { JsonBox } from "./json-box.tsx";
import { PASEO_KEY, PATHS_KEY, PLUGINS_KEY } from "./queries.ts";
import { errorMessage, errorText, mutedText } from "./text.ts";
import { spacing } from "./theme.ts";

export function ExportScreen({ theme }: PluginSurfaceProps) {
  const toast = useToast();
  const copy = useCopy();
  const listPlugins = useRpc(contracts.listPlugins);
  const listPaseo = useRpc(contracts.listPaseo);
  const getPaths = useRpc(contracts.getPaths);
  const exportSettings = useRpc(contracts.exportSettings);
  const saveFile = useRpc(contracts.saveFile);

  const plugins = useQuery({ queryKey: PLUGINS_KEY, queryFn: () => listPlugins({}) });
  const paseo = useQuery({ queryKey: PASEO_KEY, queryFn: () => listPaseo({}) });
  const paths = useQuery({ queryKey: PATHS_KEY, queryFn: () => getPaths({}) });
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [untickedPaseo, setUntickedPaseo] = useState<ReadonlySet<PaseoCategory>>(new Set());
  const [text, setText] = useState<string | null>(null);

  const exporting = useMutation({
    mutationFn: (selection: { pluginIds: string[]; paseo: PaseoCategory[] }) => exportSettings(selection),
    onSuccess: (result) => setText(result.text),
  });
  const saving = useMutation({
    mutationFn: (content: string) => saveFile({ text: content }),
    onSuccess: (result) => toast.show(`Saved to ${result.path}`, { variant: "success" }),
    onError: (error) => toast.error(`Could not save: ${errorMessage(error)}`),
  });

  if (plugins.status === "pending" || paseo.status === "pending") return <Text style={mutedText(theme)}>Loading…</Text>;
  if (plugins.status === "error") return <Text style={errorText(theme)}>{errorMessage(plugins.error)}</Text>;
  if (paseo.status === "error") return <Text style={errorText(theme)}>{errorMessage(paseo.error)}</Text>;

  const list = plugins.data.plugins;
  const categories = paseo.data.categories;
  const selected = list.filter((plugin) => plugin.documents.length > 0 && !unticked.has(plugin.id)).map((plugin) => plugin.id);
  const selectedPaseo = categories.filter((category) => category.entries.length > 0 && !untickedPaseo.has(category.id)).map((category) => category.id);

  return (
    <View style={{ gap: spacing[6] }}>
      <SettingsSection title="Paseo">
        <SettingsCard>
          {categories.map((category) => (
            <SettingsSwitch
              key={category.id}
              label={PASEO_CATEGORY_INFO[category.id].name}
              hint={categoryHint(category)}
              value={category.entries.length > 0 && !untickedPaseo.has(category.id)}
              disabled={category.entries.length === 0}
              onValueChange={(on) => setUntickedPaseo((current) => toggled(current, category.id, on))}
            />
          ))}
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="Plugins">
        <SettingsCard>
          {list.map((plugin) => (
            <SettingsSwitch
              key={plugin.id}
              label={plugin.name}
              hint={[plugin.description, plugin.documents.length > 0 ? null : "Nothing saved, so it runs on its defaults."].filter(Boolean).join(" ") || undefined}
              value={plugin.documents.length > 0 && !unticked.has(plugin.id)}
              disabled={plugin.documents.length === 0}
              onValueChange={(on) => setUnticked((current) => toggled(current, plugin.id, on))}
            />
          ))}
        </SettingsCard>
        <SettingsCard>
          <SettingsAction
            label="Export the selected settings"
            hint="Shows them as JSON, to copy or save to a file."
            error={exporting.error ? errorMessage(exporting.error) : null}
            actionLabel="Export"
            disabled={(selected.length === 0 && selectedPaseo.length === 0) || exporting.isPending}
            onPress={() => exporting.mutate({ pluginIds: selected, paseo: selectedPaseo })}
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

function categoryHint(category: contracts.PaseoCategorySummary): string {
  if (category.entries.length === 0) return "Nothing set on this host.";
  return PASEO_CATEGORY_INFO[category.id].hint ?? category.entries.join(", ");
}

/** Unticked rather than ticked, so something added while the screen is open starts ticked. */
function toggled<T>(current: ReadonlySet<T>, id: T, on: boolean): ReadonlySet<T> {
  const next = new Set(current);
  if (on) next.delete(id);
  else next.add(id);
  return next;
}
