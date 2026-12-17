import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { Icon, Modal, useToast } from "@getpaseo/plugin/client/ui";
import React, { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import * as contracts from "../shared/contracts.ts";
import type { HostState, RunResult } from "../shared/contracts.ts";
import { describeReason, formatDays, type Verdict } from "../shared/verdicts.ts";
import { Button } from "./button.tsx";
import { fontSizes, iconSize, leading, radius, spacing, touchTarget } from "./theme.ts";

type Phase = { kind: "evaluating"; since: number } | { kind: "ready" } | { kind: "archiving"; since: number; count: number };

/** Waits on a request until the host has finished an operation since it was sent. */
function finishedSince(state: HostState | null, since: number): boolean {
  return state !== null && state.activity === "idle" && state.sequence !== since;
}

export function PreviewModal({ theme, state, onClose }: { theme: PluginTheme; state: HostState | null; onClose: () => void }) {
  const colors = theme.colors;
  const fontSize = fontSizes(theme);
  const toast = useToast();
  const preview = useRpc(contracts.startPreview);
  const archive = useRpc(contracts.startArchive);
  const [phase, setPhase] = useState<Phase>(() => ({ kind: "evaluating", since: state?.sequence ?? -1 }));
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [showOthers, setShowOthers] = useState(false);
  const requested = useRef(false);

  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    preview({}).catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : String(error));
      onClose();
    });
  }, [preview, toast, onClose]);

  useEffect(() => {
    if (phase.kind === "ready" || !finishedSince(state, phase.since)) return;
    if (phase.kind === "evaluating") {
      setSelected(new Set(due(state).map((verdict) => verdict.id)));
      setPhase({ kind: "ready" });
      return;
    }
    if (state?.lastRun) reportRun(toast, state.lastRun);
    onClose();
  }, [state, phase, toast, onClose]);

  const dueVerdicts = phase.kind === "ready" ? due(state) : [];
  const others = phase.kind === "ready" ? (state?.evaluation?.verdicts ?? []).filter((verdict) => verdict.kind !== "due") : [];
  const chosen = dueVerdicts.filter((verdict) => selected.has(verdict.id)).map((verdict) => verdict.id);

  const confirm = () => {
    const since = state?.sequence ?? -1;
    setPhase({ kind: "archiving", since, count: chosen.length });
    archive({ workspaceIds: chosen }).catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : String(error));
      setPhase({ kind: "ready" });
    });
  };

  const muted = { color: colors.foregroundMuted, fontSize: fontSize.sm, lineHeight: leading(fontSize.sm) } as const;
  const body = { color: colors.foreground, fontSize: fontSize.base, lineHeight: leading(fontSize.base) } as const;

  return (
    <Modal
      title="Preview sweep"
      icon={<Icon name="Archive" size={iconSize.md} color={colors.foreground} />}
      open
      onOpenChange={(open) => (open || phase.kind === "archiving" ? undefined : onClose())}
    >
      <Modal.Content>
        {phase.kind === "evaluating" ? <Text style={muted}>Checking workspaces…</Text> : null}
        {phase.kind === "archiving" ? <Text style={muted}>Archiving {phase.count} {phase.count === 1 ? "workspace" : "workspaces"}…</Text> : null}
        {phase.kind === "ready" && state?.error ? <Text style={{ ...body, color: colors.statusDanger }}>{state.error}</Text> : null}
        {phase.kind === "ready" && !state?.error ? (
          <>
            <Text style={muted}>
              {dueVerdicts.length
                ? "These workspaces are idle past the threshold and clear every rule. Untick any to keep."
                : "Nothing to archive with the saved settings."}
            </Text>
            {dueVerdicts.length ? (
              <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.border }}>
                {dueVerdicts.map((verdict, index) => (
                  <CandidateRow
                    key={verdict.id}
                    theme={theme}
                    verdict={verdict}
                    first={index === 0}
                    checked={selected.has(verdict.id)}
                    onToggle={() => setSelected((current) => toggled(current, verdict.id))}
                  />
                ))}
              </View>
            ) : null}
            {others.length ? (
              <Pressable accessibilityRole="button" onPress={() => setShowOthers((shown) => !shown)} style={{ flexDirection: "row", alignItems: "center", gap: spacing[1], minHeight: touchTarget }}>
                <Icon name={showOthers ? "ChevronDown" : "ChevronRight"} size={iconSize.sm} color={colors.foregroundMuted} />
                <Text style={muted}>Not archived ({others.length})</Text>
              </Pressable>
            ) : null}
            {showOthers
              ? others.map((verdict) => (
                  <View key={verdict.id} style={{ gap: 2 }}>
                    <Text style={body}>{title(verdict)}</Text>
                    <Text style={muted}>{whyNot(verdict)}</Text>
                  </View>
                ))
              : null}
          </>
        ) : null}
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: spacing[2] }}>
          <Button theme={theme} label="Cancel" disabled={phase.kind === "archiving"} onPress={onClose} />
          <Button theme={theme} label={`Archive ${chosen.length}`} variant="primary" disabled={phase.kind !== "ready" || chosen.length === 0} onPress={confirm} />
        </View>
      </Modal.Content>
    </Modal>
  );
}

function CandidateRow({ theme, verdict, first, checked, onToggle }: { theme: PluginTheme; verdict: Verdict; first: boolean; checked: boolean; onToggle: () => void }) {
  const colors = theme.colors;
  const fontSize = fontSizes(theme);
  const idle = verdict.kind === "due" ? `idle ${formatDays(verdict.idleDays)}` : "";
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={onToggle}
      style={{ flexDirection: "row", alignItems: "center", gap: spacing[3], padding: spacing[3], minHeight: touchTarget, borderTopWidth: first ? 0 : 1, borderTopColor: colors.border }}
    >
      <Icon name={checked ? "SquareCheck" : "Square"} size={iconSize.lg} color={checked ? colors.accent : colors.foregroundMuted} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.foreground, fontSize: fontSize.base, lineHeight: leading(fontSize.base) }}>{title(verdict)}</Text>
        <Text style={{ color: colors.foregroundMuted, fontSize: fontSize.sm, lineHeight: leading(fontSize.sm) }}>
          {[idle, verdict.branch].filter(Boolean).join(" · ")}
        </Text>
      </View>
    </Pressable>
  );
}

function due(state: HostState | null): Verdict[] {
  return (state?.evaluation?.verdicts ?? []).filter((verdict) => verdict.kind === "due");
}

function title(verdict: Verdict): string {
  return `${verdict.project} / ${verdict.name}`;
}

function whyNot(verdict: Verdict): string {
  if (verdict.kind === "skipped") return describeReason(verdict.reason);
  if (verdict.kind === "upcoming") return `Idle ${formatDays(verdict.idleDays)}; turns due ${new Date(verdict.archivesAt).toLocaleDateString()}`;
  return "";
}

function toggled(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}

function reportRun(toast: ReturnType<typeof useToast>, run: RunResult): void {
  const parts = [`Archived ${run.archived.length} ${run.archived.length === 1 ? "workspace" : "workspaces"}.`];
  const kept = run.archived.filter((entry) => entry.directoryLeftBehind);
  if (kept.length) parts.push(`Paseo kept the files of ${kept.map((entry) => `${entry.name} at ${entry.directoryLeftBehind!.path}`).join(", ")}.`);
  if (run.skipped.length) parts.push(`Kept ${run.skipped.length} that changed: ${run.skipped.map((entry) => `${entry.name} (${describeReason(entry.reason)})`).join(", ")}.`);
  if (run.failed.length) parts.push(`${run.failed.length} failed: ${run.failed[0]!.error}`);
  toast.show(parts.join(" "), { variant: run.failed.length ? "error" : run.skipped.length || kept.length ? "warning" : "success", durationMs: 5_000 });
}
