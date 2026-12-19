import type { PaseoApi, PaseoWorkspaceHandle } from "./paseo-types.ts";
import type { DirectoryLeftBehind } from "../shared/contracts.ts";
import { belongsToProject, type AgentSnapshot, type WorkspaceSnapshot } from "./evaluate.ts";

export type ArchiveOutcome =
  | { archived: true; directoryLeftBehind: DirectoryLeftBehind | null }
  | { archived: false; warnings: string[] };

export type MetadataPatch = Parameters<PaseoWorkspaceHandle["setMetadata"]>[0];

/** The slice of Paseo the sweeper uses, so tests can stand in for the daemon. */
export interface Host {
  listWorkspaces(): Promise<WorkspaceSnapshot[]>;
  listAgents(): Promise<AgentSnapshot[]>;
  setMetadata(workspaceId: string, patch: MetadataPatch): Promise<void>;
  /** Rejects when the daemon reports the archive failed; resolves with the warnings when Paseo refused it (0.22.0 and later). */
  archive(workspaceId: string): Promise<ArchiveOutcome>;
}

const PAGE_LIMIT = 200;

/** Every workspace and agent, background ones included: the sweeper decides what to leave out. */
export function paseoHost(paseo: PaseoApi): Host {
  return {
    async listWorkspaces() {
      const { projects } = await paseo.projects.list();
      const keys = new Map(projects.map((project) => [project.projectId, project.projectKey || null]));
      const entries: WorkspaceSnapshot[] = [];
      let cursor: string | undefined;
      do {
        const page = await paseo.workspaces.list({ filter: { includeBackground: true }, page: { limit: PAGE_LIMIT, cursor } });
        // A projectless workspace has no key for the project filter to judge it by, so it is never a candidate.
        for (const entry of page.entries) if (belongsToProject(entry)) entries.push({ ...entry, projectKey: keys.get(entry.projectId) ?? null });
        cursor = page.pageInfo.hasMore ? (page.pageInfo.nextCursor ?? undefined) : undefined;
      } while (cursor);
      return entries;
    },
    async listAgents() {
      const entries: AgentSnapshot[] = [];
      let cursor: string | undefined;
      do {
        const page = await paseo.agents.list({ filter: { includeBackground: true }, page: { limit: PAGE_LIMIT, cursor } });
        entries.push(...page.entries.map((entry) => entry.agent));
        cursor = page.pageInfo.hasMore ? (page.pageInfo.nextCursor ?? undefined) : undefined;
      } while (cursor);
      return entries;
    },
    setMetadata: (workspaceId, patch) => paseo.workspaces.ref(workspaceId).setMetadata(patch),
    async archive(workspaceId) {
      const result = await paseo.workspaces.archive(workspaceId);
      if (result.warnings?.length) {
        return { archived: false, warnings: result.warnings.map(({ message, plugin }) => (plugin ? `${plugin.name}: ${message}` : message)) };
      }
      if (result.error || !result.archivedAt) throw new Error(result.error ?? "the daemon did not archive it");
      // The SDK's result type leaves out `directoryLeftBehind`, which daemons since 0.19.0 send.
      const { directoryLeftBehind } = result as typeof result & { directoryLeftBehind?: DirectoryLeftBehind };
      return { archived: true, directoryLeftBehind: directoryLeftBehind ?? null };
    },
  };
}
