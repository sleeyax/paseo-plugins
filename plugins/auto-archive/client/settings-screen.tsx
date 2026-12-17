import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { usePaseo, useSettings } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsRow, SettingsSection, SettingsSelect, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import type { HostState } from "../shared/contracts.ts";
import { formatDays } from "../shared/verdicts.ts";
import {
  filterKeyOf,
  parseLabelList,
  type ProjectIdentity,
  type ProjectFilterMode,
  type Settings,
  settingsDocument,
  type WorkspaceKind,
  type WorkspaceStatus,
  withProjectKeys,
} from "../shared/settings.ts";
import { autoSweepHint } from "./auto-sweep-hint.ts";
import { useCountdownTick } from "./countdown-tick.ts";
import { ListField, NumberField, TextField } from "./fields.tsx";
import { PreviewModal } from "./preview-modal.tsx";
import { type StateStore, useHostState } from "./state-store.ts";
import { fontSizes, leading, spacing } from "./theme.ts";

const KIND_ROWS: ReadonlyArray<{ kind: WorkspaceKind; label: string; hint: string }> = [
  { kind: "paseo_worktree", label: "Worktrees Paseo created", hint: "Archiving deletes the worktree directory. The branch stays." },
  { kind: "worktree", label: "Other worktrees", hint: "Hidden from the sidebar. Files stay on disk." },
  { kind: "local_checkout", label: "Main checkouts", hint: "Hidden from the sidebar. Files stay on disk." },
  { kind: "directory", label: "Folders without git", hint: "Hidden from the sidebar. Files stay on disk." },
];

const STATUS_ROWS: ReadonlyArray<{ status: WorkspaceStatus; label: string }> = [
  { status: "done", label: "Done" },
  { status: "attention", label: "Needs attention" },
  { status: "needs_input", label: "Needs input" },
  { status: "failed", label: "Failed" },
];

const PROJECT_MODES: ReadonlyArray<{ value: ProjectFilterMode; label: string }> = [
  { value: "exclude", label: "All except ticked" },
  { value: "only", label: "Only ticked" },
];

export function createSettingsScreen(store: StateStore) {
  return function AutoArchiveSettings({ theme }: PluginSurfaceProps) {
    const settings = useSettings(settingsDocument);
    const state = useHostState(store);
    const [previewing, setPreviewing] = useState(false);
    const nextSweepAt = settings.status === "ready" && settings.values.autoSweep ? (state?.schedule?.nextSweepAt ?? null) : null;
    useCountdownTick(nextSweepAt ? "minute" : null);
    const closePreview = useCallback(() => setPreviewing(false), []);
    const fontSize = fontSizes(theme);
    const muted = { color: theme.colors.foregroundMuted, fontSize: fontSize.sm, lineHeight: leading(fontSize.sm) } as const;

    if (settings.status === "loading") return <Text style={muted}>Loading…</Text>;
    if (settings.status === "error") return <Text style={{ ...muted, color: theme.colors.statusDanger }}>{settings.error}</Text>;
    if (settings.status === "invalid") {
      return (
        <SettingsSection title="Settings">
          <SettingsCard>
            <SettingsAction label="The saved settings are invalid" error={settings.error} actionLabel="Reset" onPress={() => void settings.reset()} />
          </SettingsCard>
        </SettingsSection>
      );
    }

    const values = settings.values;
    const update = (patch: Partial<Settings>) => void settings.save({ ...values, ...patch }, settings.revision);
    const toggleIn = <Item,>(list: readonly Item[], item: Item, on: boolean): Item[] => (on ? [...new Set([...list, item])] : list.filter((entry) => entry !== item));

    return (
      <View style={{ gap: spacing[6] }}>
        {settings.saveError ? <Text style={{ ...muted, color: theme.colors.statusDanger }}>Could not save: {settings.saveError}</Text> : null}

        <SettingsSection title="Auto-sweep">
          <SettingsCard>
            <SettingsSwitch
              label="Auto-sweep"
              hint={autoSweepHint(values.intervalMinutes, nextSweepAt, Date.now())}
              value={values.autoSweep}
              onValueChange={(autoSweep) => update({ autoSweep })}
            />
            <NumberField label="Days idle before archiving" value={values.idleDays} min={1} onSave={(idleDays) => update({ idleDays })} />
            <NumberField label="Check for idle workspaces every (minutes)" value={values.intervalMinutes} min={5} onSave={(intervalMinutes) => update({ intervalMinutes })} />
            {state?.canNotify ? (
              <SettingsSwitch
                label="Notify"
                hint="Sends a notification when an auto-sweep archives workspaces."
                value={values.notify}
                onValueChange={(notify) => update({ notify })}
              />
            ) : null}
          </SettingsCard>
        </SettingsSection>

        <SettingsSection title="Sweep now">
          <SettingsCard>
            <SettingsAction
              label="Preview sweep"
              hint={sweepHint(state)}
              error={state?.error ?? null}
              actionLabel="Preview"
              disabled={state?.activity === "archiving"}
              onPress={() => setPreviewing(true)}
            />
          </SettingsCard>
        </SettingsSection>

        <SettingsSection title="Workspaces swept">
          <SettingsCard>
            {KIND_ROWS.map((row) => (
              <SettingsSwitch
                key={row.kind}
                label={row.label}
                hint={row.hint}
                value={values.kinds.includes(row.kind)}
                onValueChange={(on) => update({ kinds: toggleIn(values.kinds, row.kind, on) })}
              />
            ))}
          </SettingsCard>
          <SettingsCard>
            {STATUS_ROWS.map((row) => (
              <SettingsSwitch
                key={row.status}
                label={`Status: ${row.label}`}
                value={values.statuses.includes(row.status)}
                onValueChange={(on) => update({ statuses: toggleIn(values.statuses, row.status, on) })}
              />
            ))}
          </SettingsCard>
          <SettingsCard>
            <SettingsSwitch
              label="Background workspaces"
              hint="Workspaces created for helper agents, which the sidebar never shows."
              value={values.includeBackground}
              onValueChange={(includeBackground) => update({ includeBackground })}
            />
            <SettingsSwitch label="Skip pinned workspaces" value={values.skipPinned} onValueChange={(skipPinned) => update({ skipPinned })} />
          </SettingsCard>
        </SettingsSection>

        <SettingsSection title="Exclusions">
          <SettingsCard>
            <TextField
              label="Opt-out label"
              hint="Workspaces with this label are never archived. Toggle it with the Command Center item Auto Archive: never archive this workspace."
              value={values.optOutLabel}
              onSave={(optOutLabel) => update({ optOutLabel })}
            />
            <ListField
              label="Also skip these labels"
              hint="Separate labels with commas."
              value={values.excludedLabels}
              parse={parseLabelList}
              onSave={(excludedLabels) => update({ excludedLabels })}
            />
          </SettingsCard>
          <ProjectFilter values={values} update={update} />
        </SettingsSection>

        <SettingsSection title="Safety">
          <SettingsCard>
            <SettingsRow
              label="Always skipped"
              hint="A workspace already being archived, one with an agent still working, and a worktree Paseo created that has uncommitted or unpushed work or whose git state cannot be read."
            />
            <SettingsSwitch
              label="Check git on every git workspace"
              hint="Also skip other worktrees and main checkouts with uncommitted or unpushed work, though archiving them keeps their files."
              value={values.gitCheckAllKinds}
              onValueChange={(gitCheckAllKinds) => update({ gitCheckAllKinds })}
            />
          </SettingsCard>
        </SettingsSection>

        <SettingsSection title="Records">
          <SettingsCard>
            <NumberField
              label="Warn this many days ahead"
              hint="Sidebar rows count down to the sweep that archives them, like 'archives in 2d', while auto-sweep is on. 0 turns the badge off."
              value={values.warningDays}
              min={0}
              onSave={(warningDays) => update({ warningDays })}
            />
            <SettingsSwitch
              label="Stamp archived workspaces"
              hint="Writes auto-archive.archivedAt and auto-archive.idleDays into the workspace's metadata."
              value={values.stampMetadata}
              onValueChange={(stampMetadata) => update({ stampMetadata })}
            />
            <NumberField label="Workspaces kept in the list below" value={values.historySize} min={0} onSave={(historySize) => update({ historySize })} />
          </SettingsCard>
        </SettingsSection>

        <SettingsSection title="Recently auto-archived">
          <SettingsCard>
            {state?.history.length ? (
              state.history.map((entry) => (
                <SettingsRow
                  key={`${entry.id}-${entry.archivedAt}`}
                  label={`${entry.project} / ${entry.name}`}
                  hint={[new Date(entry.archivedAt).toLocaleString(), `idle ${formatDays(entry.idleDays)}`, entry.source === "auto" ? "auto-sweep" : "manual sweep", entry.branch]
                    .filter(Boolean)
                    .join(" · ")}
                />
              ))
            ) : (
              <SettingsRow label="Nothing archived yet" />
            )}
          </SettingsCard>
        </SettingsSection>

        {previewing ? <PreviewModal theme={theme} state={state} onClose={closePreview} /> : null}
      </View>
    );
  };
}

function sweepHint(state: HostState | null): string {
  if (!state) return "Connecting…";
  if (state.activity === "archiving") return "A sweep is running.";
  const run = state.lastRun;
  const kept = run?.archived.filter((entry) => entry.directoryLeftBehind).length ?? 0;
  const last = run ? `Last sweep ${new Date(run.at).toLocaleString()} archived ${run.archived.length}${kept ? `, and Paseo kept the files of ${kept}` : ""}.` : "";
  return `Lists what the saved settings would archive, so you can confirm before anything is archived. ${last}`.trim();
}

function ProjectFilter({ values, update }: { values: Settings; update: (patch: Partial<Settings>) => void }) {
  const paseo = usePaseo();
  const [known, setKnown] = useState<ReadonlyArray<ProjectIdentity & { name: string }> | null>(null);
  useEffect(() => {
    let cancelled = false;
    paseo.projects
      .list()
      .then((result) => {
        if (!cancelled) setKnown(result.projects.map((project) => ({ ...project, name: project.projectDisplayName })));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [paseo]);

  const { mode } = values.projectFilter;
  // The rewrite `settingsDocument.migrate` leaves to this screen.
  const projects = useMemo(
    () => (known ? withProjectKeys(values.projectFilter.projects, known) : values.projectFilter.projects),
    [known, values.projectFilter.projects],
  );
  useEffect(() => {
    if (projects !== values.projectFilter.projects) update({ projectFilter: { mode, projects } });
  }, [projects]);

  const names = new Map(Object.entries(projects));
  for (const project of known ?? []) names.set(filterKeyOf(project), project.name);
  const rows = [...names].sort(([, left], [, right]) => left.localeCompare(right));

  const setTicked = (key: string, name: string, ticked: boolean) => {
    const { [key]: _removed, ...rest } = projects;
    update({ projectFilter: { mode, projects: ticked ? { ...rest, [key]: name } : rest } });
  };

  return (
    <SettingsCard>
      <SettingsSelect
        label="Projects swept"
        value={mode}
        options={PROJECT_MODES}
        onValueChange={(next) => update({ projectFilter: { mode: next, projects } })}
      />
      {rows.map(([key, name]) => (
        <SettingsSwitch key={key} label={name} value={key in projects} onValueChange={(ticked) => setTicked(key, name, ticked)} />
      ))}
    </SettingsCard>
  );
}
