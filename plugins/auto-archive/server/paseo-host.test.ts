import assert from "node:assert/strict";
import { test } from "node:test";
import { paseoHost } from "./paseo-host.ts";
import type { PaseoApi } from "./paseo-types.ts";

function fakePaseo(options: { archive?: unknown; workspaces?: unknown[] }): PaseoApi {
  return {
    projects: { list: async () => ({ projects: [{ projectId: "p1", projectKey: "remote:github.com/owner/repo" }] }) },
    workspaces: {
      list: async () => ({ entries: options.workspaces ?? [], pageInfo: { hasMore: false, nextCursor: null } }),
      archive: async () => options.archive,
    },
  } as unknown as PaseoApi;
}

test("resolves with Paseo's warnings when it refuses the archive, naming the plugin that gave one", async () => {
  const host = paseoHost(
    fakePaseo({
      archive: {
        archivedAt: null,
        error: "1 agent is still running and will be stopped. (+1 more warning)",
        warnings: [
          { code: "agents.running", message: "1 agent is still running and will be stopped." },
          { code: "task.running", message: "Task dev is still running.", plugin: { id: "task-runner", name: "Task Runner" } },
        ],
      },
    }),
  );
  assert.deepEqual(await host.archive("w1"), {
    archived: false,
    warnings: ["1 agent is still running and will be stopped.", "Task Runner: Task dev is still running."],
  });
});

test("resolves with the directory the daemon kept when it archives", async () => {
  const kept = { path: "/worktrees/w1", reason: "uncommitted changes" };
  const host = paseoHost(fakePaseo({ archive: { archivedAt: "2026-12-19T00:00:00Z", error: null, directoryLeftBehind: kept } }));
  assert.deepEqual(await host.archive("w1"), { archived: true, directoryLeftBehind: kept });
});

test("rejects when the daemon reports the archive failed", async () => {
  const host = paseoHost(fakePaseo({ archive: { archivedAt: null, error: "Workspace not found: w1" } }));
  await assert.rejects(host.archive("w1"), /Workspace not found/);
});

test("lists only workspaces that belong to a project, with the project's key", async () => {
  const owned = { id: "w1", projectId: "p1", projectDisplayName: "Repo", projectKind: "git" };
  const projectless = { id: "w2", projectId: null, projectDisplayName: null, projectKind: null };
  const host = paseoHost(fakePaseo({ workspaces: [owned, projectless] }));
  assert.deepEqual(await host.listWorkspaces(), [{ ...owned, projectKey: "remote:github.com/owner/repo" }]);
});
