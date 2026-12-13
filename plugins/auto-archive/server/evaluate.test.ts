import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_SETTINGS, type Settings } from "../shared/settings.ts";
import {
  type AgentSnapshot,
  agentsByWorkspace,
  DAY_MS,
  type GitState,
  kindOf,
  lastActivityMs,
  screen,
  verdictOf,
  type WorkspaceSnapshot,
} from "./evaluate.ts";

const NOW = Date.parse("2026-11-28T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW - days * DAY_MS).toISOString();

function workspace(overrides: Partial<WorkspaceSnapshot> = {}): WorkspaceSnapshot {
  return {
    id: "w1",
    name: "feature",
    projectId: "p1",
    projectKey: "remote:github.com/owner/repo",
    projectDisplayName: "Project",
    projectKind: "git",
    workspaceDirectory: "/worktrees/feature",
    workspaceKind: "worktree",
    worktreeSlug: "feature",
    pinnedAt: null,
    labels: [],
    background: false,
    archivingAt: null,
    status: "done",
    statusEnteredAt: daysAgo(20),
    createdAt: daysAgo(30),
    lastUserMessageAt: daysAgo(21),
    gitRuntime: { currentBranch: "feature" },
    ...overrides,
  };
}

function agent(overrides: Partial<AgentSnapshot> = {}): AgentSnapshot {
  return {
    id: "a1",
    title: "Claude",
    cwd: "/worktrees/feature",
    workspaceId: "w1",
    status: "idle",
    updatedAt: daysAgo(20),
    lastUserMessageAt: daysAgo(21),
    pendingPermissions: [],
    backgroundWork: { count: 0 },
    archivedAt: null,
    ...overrides,
  };
}

const settings = (overrides: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...overrides });
const CLEAN: GitState = { kind: "clean" };

function verdict(ws: WorkspaceSnapshot, agents: AgentSnapshot[] = [agent()], config = settings(), git: GitState | null = CLEAN) {
  return verdictOf(ws, screen(ws, agents, config, NOW), config, git);
}

describe("kindOf", () => {
  it("tells Paseo-owned worktrees from others by their slug", () => {
    assert.equal(kindOf(workspace()), "paseo_worktree");
    assert.equal(kindOf(workspace({ worktreeSlug: undefined })), "worktree");
    assert.equal(kindOf(workspace({ workspaceKind: "checkout" })), "local_checkout");
    assert.equal(kindOf(workspace({ workspaceKind: "directory" })), "directory");
  });
});

describe("lastActivityMs", () => {
  it("takes the latest of the workspace's and its agents' times", () => {
    assert.equal(lastActivityMs(workspace(), [agent({ updatedAt: daysAgo(2) })]), Date.parse(daysAgo(2)));
  });

  it("is null when nothing carries a time", () => {
    const bare = workspace({ statusEnteredAt: null, createdAt: undefined, lastUserMessageAt: null });
    assert.equal(lastActivityMs(bare, []), null);
  });
});

describe("agentsByWorkspace", () => {
  it("matches an agent without a workspace ID by directory and drops archived agents", () => {
    const grouped = agentsByWorkspace(
      [workspace()],
      [agent({ id: "a", workspaceId: undefined }), agent({ id: "b", archivedAt: daysAgo(1) }), agent({ id: "c", workspaceId: "other" })],
    );
    assert.deepEqual(grouped.get("w1")?.map((entry) => entry.id), ["a"]);
  });
});

describe("verdicts with the defaults", () => {
  it("archives a clean Paseo-owned worktree idle past 14 days", () => {
    const result = verdict(workspace());
    assert.equal(result.kind, "due");
  });

  it("warns about one that turns due within the warning window", () => {
    const result = verdict(workspace({ statusEnteredAt: daysAgo(12), lastUserMessageAt: daysAgo(12) }), [agent({ updatedAt: daysAgo(12) })]);
    assert.equal(result.kind, "upcoming");
    assert.equal(result.kind === "upcoming" && result.archivesAt, daysAgo(-2));
  });

  it("leaves one outside the warning window as recent", () => {
    const result = verdict(workspace(), [agent({ updatedAt: daysAgo(5) })]);
    assert.deepEqual(result.kind === "skipped" && result.reason.code, "recent");
  });

  for (const [name, ws] of [
    ["another kind", workspace({ worktreeSlug: undefined })],
    ["another status", workspace({ status: "failed" })],
    ["a pinned one", workspace({ pinnedAt: daysAgo(40) })],
    ["a background one", workspace({ background: true })],
    ["one with the opt-out label", workspace({ labels: ["keep"] })],
  ] as const) {
    it(`skips ${name}`, () => assert.equal(verdict(ws).kind, "skipped"));
  }
});

describe("safety rules", () => {
  for (const [name, busy] of [
    ["running", agent({ status: "running" })],
    ["initializing", agent({ status: "initializing" })],
    ["waiting on a permission", agent({ pendingPermissions: [{} as AgentSnapshot["pendingPermissions"][number]] })],
    ["running background work", agent({ backgroundWork: { count: 1 } })],
  ] as const) {
    it(`skips a workspace whose agent is ${name}, whatever the status filter allows`, () => {
      const result = verdict(workspace(), [busy], settings({ statuses: ["done", "attention", "needs_input", "failed"] }));
      assert.equal(result.kind === "skipped" && result.reason.code, "busy");
    });
  }

  it("skips a workspace that is already being archived", () => {
    const result = verdict(workspace({ archivingAt: daysAgo(0) }));
    assert.equal(result.kind === "skipped" && result.reason.code, "archiving");
  });

  for (const [git, code] of [
    [{ kind: "dirty" }, "dirty"],
    [{ kind: "unpushed", commits: 2 }, "unpushed"],
    [{ kind: "error", message: "boom" }, "git_error"],
    [null, "git_error"],
  ] as const) {
    it(`skips a Paseo-owned worktree when git reports ${code}`, () => {
      const result = verdict(workspace(), [agent()], settings(), git);
      assert.equal(result.kind === "skipped" && result.reason.code, code);
    });
  }

  it("checks git on other kinds only when asked to", () => {
    const local = workspace({ workspaceKind: "local_checkout", worktreeSlug: undefined });
    const config = settings({ kinds: ["local_checkout"] });
    const screening = screen(local, [agent()], config, NOW);
    assert.equal(screening.kind === "eligible" && screening.needsGitCheck, false);
    assert.equal(verdict(local, [agent()], config, null).kind, "due");
    const checked = settings({ kinds: ["local_checkout"], gitCheckAllKinds: true });
    assert.equal(verdict(local, [agent()], checked, { kind: "dirty" }).kind, "skipped");
  });
});

describe("project filter", () => {
  it("skips a listed project in exclude mode and an unlisted one in only mode", () => {
    const listed = { p1: "Project" };
    assert.equal(verdict(workspace(), [agent()], settings({ projectFilter: { mode: "exclude", projects: listed } })).kind, "skipped");
    assert.equal(verdict(workspace(), [agent()], settings({ projectFilter: { mode: "only", projects: listed } })).kind, "due");
    assert.equal(verdict(workspace(), [agent()], settings({ projectFilter: { mode: "only", projects: {} } })).kind, "skipped");
  });

  it("matches a project by its projectKey, so a filter copied from another host still applies", () => {
    const listed = { "remote:github.com/owner/repo": "repo" };
    const elsewhere = workspace({ projectId: "prj_other_host" });
    assert.equal(verdict(elsewhere, [agent()], settings({ projectFilter: { mode: "exclude", projects: listed } })).kind, "skipped");
    assert.equal(verdict(elsewhere, [agent()], settings({ projectFilter: { mode: "only", projects: listed } })).kind, "due");
  });
});

describe("labels", () => {
  it("skips an excluded label and ignores an empty opt-out label", () => {
    assert.equal(verdict(workspace({ labels: ["wip"] }), [agent()], settings({ excludedLabels: ["wip"] })).kind, "skipped");
    assert.equal(verdict(workspace({ labels: [""] }), [agent()], settings({ optOutLabel: "" })).kind, "due");
  });
});
