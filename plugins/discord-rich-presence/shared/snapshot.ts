import type {
  AgentActivity,
  PresenceSnapshot,
  Project,
  WorkspaceActivity,
  WorkspaceStatus,
} from "./presence.ts";

const WORKSPACE_STATUSES: readonly WorkspaceStatus[] = [
  "needs_input",
  "failed",
  "running",
  "waiting",
  "attention",
  "done",
];

function parseTimestamp(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? null : parsed;
}

function coerceStatus(raw: unknown): WorkspaceStatus {
  return WORKSPACE_STATUSES.includes(raw as WorkspaceStatus) ? (raw as WorkspaceStatus) : "done";
}

function nonEmptyString(raw: unknown): string | null {
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

/**
 * The daemon's answers reach us as untyped JSON, so every field is checked here rather than trusted.
 * A workspace descriptor carries no `projectKey`, so it comes from the project list, keyed by project ID.
 */
export function toWorkspaceActivity(
  entry: unknown,
  projectKeys: ReadonlyMap<string, string> = new Map(),
): WorkspaceActivity | null {
  const workspace = entry as Record<string, unknown> | null;
  if (!workspace) return null;
  const rest = {
    id: typeof workspace.id === "string" ? workspace.id : "",
    workspaceName: typeof workspace.name === "string" ? workspace.name : "",
    status: coerceStatus(workspace.status),
    activityAt: parseTimestamp(workspace.activityAt),
    statusEnteredAt: parseTimestamp(workspace.statusEnteredAt),
  };
  if (workspace.projectRootPath === null) return { ...rest, projectKey: null, projectRootPath: null, projectDisplayName: null };
  if (typeof workspace.projectRootPath !== "string") return null;
  const projectId = nonEmptyString(workspace.projectId);
  return {
    ...rest,
    projectKey: (projectId && projectKeys.get(projectId)) || workspace.projectRootPath,
    projectRootPath: workspace.projectRootPath,
    projectDisplayName:
      typeof workspace.projectDisplayName === "string" && workspace.projectDisplayName.length > 0
        ? workspace.projectDisplayName
        : workspace.projectRootPath,
  };
}

/** A daemon before 0.21.0 sends no `waitingOn`, only the background work it counts. */
function waitingOn(agent: Record<string, unknown>): number {
  if (typeof agent.waitingOn === "number") return agent.waitingOn;
  const work = agent.backgroundWork as { count?: unknown; runningCount?: unknown } | null | undefined;
  const counted = work?.runningCount ?? work?.count;
  return typeof counted === "number" ? counted : 0;
}

/** Closed and archived sessions are not activity, so they never reach the tally. */
export function toAgentActivities(entries: readonly unknown[]): AgentActivity[] {
  const activities: AgentActivity[] = [];
  for (const entry of entries) {
    const agent = (entry as { agent?: Record<string, unknown> } | null)?.agent;
    if (!agent) continue;
    if (agent.archivedAt) continue;
    if (agent.status === "closed") continue;
    const running = agent.status === "running";
    activities.push({
      workspaceId: typeof agent.workspaceId === "string" ? agent.workspaceId : null,
      running,
      waiting: !running && waitingOn(agent) > 0,
      needsAttention: agent.requiresAttention === true,
    });
  }
  return activities;
}

/** A project with no workspace open is still assignable a detail level, so it is read the same way. */
export function toProjects(entries: readonly unknown[]): Project[] {
  const projects: Project[] = [];
  for (const entry of entries) {
    const project = entry as Record<string, unknown> | null;
    if (!project || typeof project.projectRootPath !== "string") continue;
    projects.push({
      key: nonEmptyString(project.projectKey) ?? project.projectRootPath,
      rootPath: project.projectRootPath,
      displayName:
        typeof project.projectDisplayName === "string" && project.projectDisplayName.length > 0
          ? project.projectDisplayName
          : project.projectRootPath,
    });
  }
  return projects;
}

export function toPresenceSnapshot(
  workspaceEntries: readonly unknown[],
  agentEntries: readonly unknown[],
  projectEntries: readonly unknown[],
): PresenceSnapshot {
  const projectKeys = new Map<string, string>();
  for (const entry of projectEntries) {
    const project = entry as Record<string, unknown> | null;
    const projectId = nonEmptyString(project?.projectId);
    const projectKey = nonEmptyString(project?.projectKey);
    if (projectId && projectKey) projectKeys.set(projectId, projectKey);
  }
  const workspaces: WorkspaceActivity[] = [];
  for (const entry of workspaceEntries) {
    const workspace = toWorkspaceActivity(entry, projectKeys);
    if (workspace) workspaces.push(workspace);
  }
  return {
    workspaces,
    agents: toAgentActivities(agentEntries),
    projects: toProjects(projectEntries),
  };
}
