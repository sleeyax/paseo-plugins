import type { PaseoAgent, PaseoWorkspace } from "./paseo-types.ts";
import { isListed, type Settings, type WorkspaceKind } from "../shared/settings.ts";
import type { SkipReason, Verdict, WorkspaceSummary } from "../shared/verdicts.ts";

export const DAY_MS = 24 * 60 * 60 * 1000;

type ProjectField = "projectId" | "projectDisplayName" | "projectKind";

/** A workspace that belongs to a project, which every one the plugin session receives does. */
export type ProjectWorkspace = Omit<PaseoWorkspace, ProjectField> & { [Field in ProjectField]: NonNullable<PaseoWorkspace[Field]> };

export function belongsToProject(workspace: PaseoWorkspace): workspace is PaseoWorkspace & ProjectWorkspace {
  return workspace.projectId !== null && workspace.projectDisplayName !== null && workspace.projectKind !== null;
}

/** `projectKey` comes from the project list, since the workspace descriptor does not carry it; null when the daemon sends none. */
export type WorkspaceSnapshot = { projectKey: string | null } & Pick<
  ProjectWorkspace,
  | "id"
  | "name"
  | "projectId"
  | "projectDisplayName"
  | "projectKind"
  | "workspaceDirectory"
  | "workspaceKind"
  | "worktreeSlug"
  | "pinnedAt"
  | "labels"
  | "background"
  | "archivingAt"
  | "status"
  | "statusEnteredAt"
  | "createdAt"
  | "lastUserMessageAt"
  | "gitRuntime"
>;

export type AgentSnapshot = Pick<
  PaseoAgent,
  "id" | "title" | "cwd" | "workspaceId" | "status" | "updatedAt" | "lastUserMessageAt" | "pendingPermissions" | "backgroundWork" | "archivedAt"
>;

export type GitState =
  | { kind: "clean" }
  | { kind: "dirty" }
  | { kind: "unpushed"; commits: number }
  | { kind: "error"; message: string };

/** The rules decided without git; a workspace that clears them may still need a git check. */
export type Screening =
  | { kind: "skipped"; reason: SkipReason }
  | { kind: "eligible"; idleDays: number; lastActivityMs: number; needsGitCheck: boolean };

export function kindOf(workspace: WorkspaceSnapshot): WorkspaceKind {
  switch (workspace.workspaceKind) {
    case "worktree":
      return workspace.worktreeSlug ? "paseo_worktree" : "worktree";
    case "directory":
      return "directory";
    default:
      return "local_checkout";
  }
}

export function summaryOf(workspace: WorkspaceSnapshot): WorkspaceSummary {
  return {
    id: workspace.id,
    name: workspace.name,
    project: workspace.projectDisplayName,
    branch: workspace.gitRuntime?.currentBranch ?? null,
  };
}

/** Agents keyed by the workspace they belong to; one without a workspace ID is matched by directory. */
export function agentsByWorkspace(workspaces: readonly WorkspaceSnapshot[], agents: readonly AgentSnapshot[]): Map<string, AgentSnapshot[]> {
  const byDirectory = new Map<string, string>();
  for (const workspace of workspaces) if (workspace.workspaceDirectory) byDirectory.set(workspace.workspaceDirectory, workspace.id);
  const grouped = new Map<string, AgentSnapshot[]>();
  for (const agent of agents) {
    if (agent.archivedAt) continue;
    const workspaceId = agent.workspaceId ?? byDirectory.get(agent.cwd);
    if (!workspaceId) continue;
    const list = grouped.get(workspaceId) ?? [];
    list.push(agent);
    grouped.set(workspaceId, list);
  }
  return grouped;
}

/** The rules no setting turns off, because archiving past them can lose work. Git is checked separately. */
export function safetyReason(workspace: WorkspaceSnapshot, agents: readonly AgentSnapshot[]): SkipReason | null {
  if (workspace.archivingAt) return { code: "archiving" };
  const busy = agents.find(isBusy);
  if (busy) return { code: "busy", agent: busy.title ?? busy.id };
  return null;
}

function isBusy(agent: AgentSnapshot): boolean {
  return (
    agent.status === "running" ||
    agent.status === "initializing" ||
    agent.pendingPermissions.length > 0 ||
    (agent.backgroundWork?.count ?? 0) > 0
  );
}

export function lastActivityMs(workspace: WorkspaceSnapshot, agents: readonly AgentSnapshot[]): number | null {
  const times = [workspace.statusEnteredAt, workspace.lastUserMessageAt, workspace.createdAt];
  for (const agent of agents) times.push(agent.updatedAt, agent.lastUserMessageAt);
  const parsed = times.map((time) => (time ? Date.parse(time) : Number.NaN)).filter((time) => Number.isFinite(time));
  return parsed.length ? Math.max(...parsed) : null;
}

export function needsGitCheck(workspace: WorkspaceSnapshot, settings: Settings): boolean {
  const kind = kindOf(workspace);
  if (kind === "paseo_worktree") return true;
  return settings.gitCheckAllKinds && workspace.projectKind === "git";
}

function settingsReason(workspace: WorkspaceSnapshot, settings: Settings): SkipReason | null {
  if (workspace.background && !settings.includeBackground) return { code: "background" };
  if (!settings.kinds.includes(kindOf(workspace))) return { code: "kind" };
  if (!(settings.statuses as readonly string[]).includes(workspace.status)) return { code: "status", status: workspace.status };
  if (workspace.pinnedAt && settings.skipPinned) return { code: "pinned" };
  const listed = isListed(settings.projectFilter.projects, workspace);
  if (settings.projectFilter.mode === "exclude" ? listed : !listed) return { code: "project" };
  const optOut = settings.optOutLabel.trim();
  const label = (workspace.labels ?? []).find((name) => (optOut !== "" && name === optOut) ||settings.excludedLabels.includes(name));
  if (label) return { code: "label", label };
  return null;
}

export function screen(workspace: WorkspaceSnapshot, agents: readonly AgentSnapshot[], settings: Settings, now: number): Screening {
  const reason = safetyReason(workspace, agents) ?? settingsReason(workspace, settings);
  if (reason) return { kind: "skipped", reason };
  const last = lastActivityMs(workspace, agents);
  if (last === null) return { kind: "skipped", reason: { code: "no_activity" } };
  const idleDays = Math.max(0, (now - last) / DAY_MS);
  if (idleDays < settings.idleDays - settings.warningDays) return { kind: "skipped", reason: { code: "recent", idleDays } };
  return { kind: "eligible", idleDays, lastActivityMs: last, needsGitCheck: needsGitCheck(workspace, settings) };
}

export function gitReason(git: GitState): SkipReason | null {
  switch (git.kind) {
    case "clean":
      return null;
    case "dirty":
      return { code: "dirty" };
    case "unpushed":
      return { code: "unpushed", commits: git.commits };
    case "error":
      return { code: "git_error", message: git.message };
  }
}

/** `git` is required when the screening asked for a git check, and ignored otherwise. */
export function verdictOf(workspace: WorkspaceSnapshot, screening: Screening, settings: Settings, git: GitState | null): Verdict {
  const summary = summaryOf(workspace);
  if (screening.kind === "skipped") return { ...summary, kind: "skipped", reason: screening.reason };
  if (screening.needsGitCheck) {
    const reason = gitReason(git ?? { kind: "error", message: "not checked" });
    if (reason) return { ...summary, kind: "skipped", reason };
  }
  if (screening.idleDays >= settings.idleDays) return { ...summary, kind: "due", idleDays: screening.idleDays };
  const archivesAt = new Date(screening.lastActivityMs + settings.idleDays * DAY_MS).toISOString();
  return { ...summary, kind: "upcoming", idleDays: screening.idleDays, archivesAt };
}
