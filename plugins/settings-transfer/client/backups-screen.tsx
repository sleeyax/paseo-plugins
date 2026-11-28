import type { PluginTheme } from "@getpaseo/plugin";
import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useRpc } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsRow, SettingsSection, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
import { Text, View } from "react-native";
import type { BackupReason } from "../shared/bundle.ts";
import * as contracts from "../shared/contracts.ts";
import { Button } from "./button.tsx";
import { useCopy } from "./copy.ts";
import type { ImportFlow } from "./import-flow.ts";
import { BACKUPS_KEY } from "./queries.ts";
import { errorMessage, errorText, mutedText } from "./text.ts";
import { spacing } from "./theme.ts";

const REASONS: Record<BackupReason, string> = {
  manual: "Backed up by hand",
  "before-import": "Before an import",
  "before-restore": "Before a restore",
};

export function createBackupsScreen(flow: ImportFlow, openImport: () => void) {
  return function BackupsScreen({ theme }: PluginSurfaceProps) {
    const toast = useToast();
    const queryClient = useQueryClient();
    const listBackups = useRpc(contracts.listBackups);
    const createBackup = useRpc(contracts.createBackup);
    const backups = useQuery({ queryKey: BACKUPS_KEY, queryFn: () => listBackups({}) });
    const refresh = () => void queryClient.invalidateQueries({ queryKey: BACKUPS_KEY });

    const backingUp = useMutation({
      mutationFn: () => createBackup({}),
      onSuccess: () => {
        toast.show("Backed up", { variant: "success" });
        refresh();
      },
    });

    return (
      <View style={{ gap: spacing[6] }}>
        <SettingsSection title="Back up">
          <SettingsCard>
            <SettingsAction
              label="Back up now"
              hint="Saves the settings of every plugin on this host. Apply also backs up first, unless you turn that off under Options."
              error={backingUp.error ? errorMessage(backingUp.error) : null}
              actionLabel="Back up"
              disabled={backingUp.isPending}
              onPress={() => backingUp.mutate()}
            />
          </SettingsCard>
        </SettingsSection>

        <SettingsSection title="Backups">
          {backups.status === "pending" ? <Text style={mutedText(theme)}>Loading…</Text> : null}
          {backups.status === "error" ? <Text style={errorText(theme)}>{errorMessage(backups.error)}</Text> : null}
          {backups.status === "success" ? (
            <SettingsCard>
              {backups.data.backups.length === 0 ? <SettingsRow label="No backups yet" /> : null}
              {backups.data.backups.map((backup) => (
                <BackupRow key={backup.name} theme={theme} backup={backup} flow={flow} openImport={openImport} onDeleted={refresh} />
              ))}
            </SettingsCard>
          ) : null}
        </SettingsSection>
      </View>
    );
  };
}

function BackupRow({
  theme,
  backup,
  flow,
  openImport,
  onDeleted,
}: {
  theme: PluginTheme;
  backup: contracts.BackupSummary;
  flow: ImportFlow;
  openImport: () => void;
  onDeleted: () => void;
}) {
  const toast = useToast();
  const copy = useCopy();
  const readBackup = useRpc(contracts.readBackup);
  const deleteBackup = useRpc(contracts.deleteBackup);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const fail = (action: string) => (error: unknown) => toast.error(`Could not ${action}: ${errorMessage(error)}`);
  const restore = useMutation({
    mutationFn: () => readBackup({ name: backup.name }),
    onSuccess: ({ text }) => {
      void flow.restore(text);
      openImport();
    },
    onError: fail("read the backup"),
  });
  const copying = useMutation({ mutationFn: () => readBackup({ name: backup.name }), onSuccess: ({ text }) => void copy(text), onError: fail("read the backup") });
  const removing = useMutation({ mutationFn: () => deleteBackup({ name: backup.name }), onSuccess: onDeleted, onError: fail("delete the backup") });
  const busy = restore.isPending || copying.isPending || removing.isPending;

  return (
    <SettingsRow
      label={new Date(backup.createdAt).toLocaleString()}
      hint={`${REASONS[backup.reason]} · ${backup.pluginCount} ${backup.pluginCount === 1 ? "plugin" : "plugins"}`}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing[2] }}>
        <Button theme={theme} label="Restore" disabled={busy} onPress={() => restore.mutate()} />
        <Button theme={theme} label="Copy" disabled={busy} onPress={() => copying.mutate()} />
        <Button
          theme={theme}
          label={confirmingDelete ? "Delete for good" : "Delete"}
          variant="danger"
          disabled={busy}
          onPress={() => (confirmingDelete ? removing.mutate() : setConfirmingDelete(true))}
        />
      </View>
    </SettingsRow>
  );
}
