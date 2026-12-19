import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DirectoryLeftBehind } from "../shared/contracts.ts";
import type { HistoryEntry } from "../shared/history.ts";
import { DEFAULT_SETTINGS, type Settings } from "../shared/settings.ts";
import { type AgentSnapshot, DAY_MS, type GitState, type WorkspaceSnapshot } from "./evaluate.ts";
import type { HistoryStore } from "./history-store.ts";
import type { ArchiveOutcome, Host, MetadataPatch } from "./paseo-host.ts";
import { SweepBusyError, Sweeper } from "./sweeper.ts";

const NOW = Date.parse("2026-11-28T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW - days * DAY_MS).toISOString();

function workspace(id: string, idleDays: number, overrides: Partial<WorkspaceSnapshot> = {}): WorkspaceSnapshot {
  return {
    id,
    name: id,
    projectId: "p1",
    projectKey: "remote:github.com/owner/repo",
    projectDisplayName: "Project",
    projectKind: "git",
    workspaceDirectory: `/worktrees/${id}`,
    workspaceKind: "worktree",
    worktreeSlug: id,
    pinnedAt: null,
    labels: [],
    background: false,
    archivingAt: null,
    status: "done",
    statusEnteredAt: daysAgo(idleDays),
    createdAt: daysAgo(idleDays + 1),
    lastUserMessageAt: null,
    gitRuntime: { currentBranch: id },
    ...overrides,
  };
}

class FakeHost implements Host {
  workspaces: WorkspaceSnapshot[];
  agents: AgentSnapshot[] = [];
  archived: string[] = [];
  stamps: Array<{ id: string; patch: MetadataPatch }> = [];
  failArchive = new Set<string>();
  blockArchive = new Map<string, string[]>();
  leaveBehind = new Map<string, DirectoryLeftBehind>();

  constructor(workspaces: WorkspaceSnapshot[]) {
    this.workspaces = workspaces;
  }

  async listWorkspaces() {
    return this.workspaces.filter((entry) => !this.archived.includes(entry.id));
  }
  async listAgents() {
    return this.agents;
  }
  async setMetadata(id: string, patch: MetadataPatch) {
    this.stamps.push({ id, patch });
  }
  async archive(id: string): Promise<ArchiveOutcome> {
    if (this.failArchive.has(id)) throw new Error("refused");
    const warnings = this.blockArchive.get(id);
    if (warnings) return { archived: false, warnings };
    this.archived.push(id);
    return { archived: true, directoryLeftBehind: this.leaveBehind.get(id) ?? null };
  }
}

function setup(workspaces: WorkspaceSnapshot[], options: { settings?: Partial<Settings>; git?: Record<string, GitState>; history?: HistoryEntry[] } = {}) {
  const host = new FakeHost(workspaces);
  const saved: HistoryEntry[][] = [];
  const logs: string[] = [];
  const git = options.git ?? {};
  const history: HistoryStore = {
    load: async () => options.history ?? [],
    save: async (entries) => void saved.push([...entries]),
  };
  const settings = { ...DEFAULT_SETTINGS, ...options.settings };
  const sweeper = new Sweeper({
    host: () => host,
    settings: () => settings,
    checkGit: async (directory) => git[directory ?? ""] ?? { kind: "clean" },
    history,
    log: (message) => logs.push(message),
    now: () => NOW,
  });
  return { host, sweeper, saved, logs, git };
}

describe("Sweeper.autoSweep", () => {
  it("archives due workspaces, stamps them and records them", async () => {
    const { host, sweeper, saved } = setup([workspace("old", 20), workspace("new", 2)]);
    await sweeper.load();
    await sweeper.autoSweep();

    assert.deepEqual(host.archived, ["old"]);
    assert.deepEqual(host.stamps, [{ id: "old", patch: { "auto-archive.archivedAt": new Date(NOW).toISOString(), "auto-archive.idleDays": 20 } }]);
    assert.deepEqual(saved.at(-1)?.map((entry) => [entry.id, entry.source]), [["old", "auto"]]);
    const state = sweeper.snapshot();
    assert.equal(state.lastRun?.source, "auto");
    assert.deepEqual(state.evaluation?.verdicts.map((verdict) => verdict.id), ["new"]);
  });

  it("resolves to the run when it archived something, and to null otherwise", async () => {
    const { sweeper } = setup([workspace("old", 20), workspace("new", 2)]);
    const run = await sweeper.autoSweep();
    assert.deepEqual(run?.archived.map((entry) => entry.id), ["old"]);
    assert.equal(await sweeper.autoSweep(), null);
  });

  it("leaves the metadata alone when stamping is off", async () => {
    const { host, sweeper } = setup([workspace("old", 20)], { settings: { stampMetadata: false } });
    await sweeper.autoSweep();
    assert.deepEqual(host.archived, ["old"]);
    assert.deepEqual(host.stamps, []);
  });

  it("skips a tick while another operation runs", async () => {
    const { host, sweeper, logs } = setup([workspace("old", 20)]);
    const preview = sweeper.preview();
    await sweeper.autoSweep();
    await preview;
    assert.deepEqual(host.archived, []);
    assert.match(logs.join("\n"), /skipping a scheduled sweep/);
  });
});

describe("Sweeper.archive", () => {
  it("re-checks git before archiving and reports what it skipped", async () => {
    const { host, sweeper, git } = setup([workspace("a", 20), workspace("b", 20)]);
    await sweeper.preview();
    git["/worktrees/b"] = { kind: "dirty" };
    await sweeper.archive(["a", "b"], "manual");

    assert.deepEqual(host.archived, ["a"]);
    const run = sweeper.snapshot().lastRun;
    assert.deepEqual(run?.skipped.map((entry) => [entry.id, entry.reason.code]), [["b", "dirty"]]);
  });

  it("re-checks agents but not settings, so a workspace the user picked is archived even if pinned", async () => {
    const { host, sweeper } = setup([workspace("pinned", 20, { pinnedAt: daysAgo(1) }), workspace("busy", 20)]);
    host.agents = [
      {
        id: "x",
        title: "Busy",
        cwd: "/worktrees/busy",
        workspaceId: "busy",
        status: "running",
        updatedAt: daysAgo(20),
        lastUserMessageAt: null,
        pendingPermissions: [],
        backgroundWork: { count: 0 },
        archivedAt: null,
      },
    ];
    await sweeper.archive(["pinned", "busy"], "manual");
    assert.deepEqual(host.archived, ["pinned"]);
    assert.equal(sweeper.snapshot().lastRun?.skipped[0]?.reason.code, "busy");
  });

  it("reports a failed archive without recording it, and takes the stamp back off", async () => {
    const { host, sweeper, saved } = setup([workspace("a", 20)]);
    host.failArchive.add("a");
    await sweeper.archive(["a"], "manual");
    assert.deepEqual(sweeper.snapshot().lastRun?.failed.map((entry) => entry.error), ["refused"]);
    assert.deepEqual(saved, []);
    assert.deepEqual(host.stamps.at(-1), { id: "a", patch: { "auto-archive.archivedAt": null, "auto-archive.idleDays": null } });
  });

  it("keeps a workspace Paseo refuses to archive, with Paseo's warnings, and takes the stamp back off", async () => {
    const { host, sweeper, saved, logs } = setup([workspace("a", 20), workspace("b", 20)]);
    host.blockArchive.set("a", ["1 agent is still running and will be stopped.", "Task Runner: Task dev is still running."]);
    await sweeper.archive(["a", "b"], "manual");
    assert.deepEqual(host.archived, ["b"]);
    const run = sweeper.snapshot().lastRun;
    assert.deepEqual(run?.failed, []);
    assert.deepEqual(run?.skipped.map((entry) => [entry.id, entry.reason]), [
      ["a", { code: "blocked", warnings: ["1 agent is still running and will be stopped.", "Task Runner: Task dev is still running."] }],
    ]);
    assert.deepEqual(saved.at(-1)?.map((entry) => entry.id), ["b"]);
    assert.deepEqual(
      host.stamps.filter((stamp) => stamp.id === "a").map((stamp) => stamp.patch["auto-archive.archivedAt"]),
      [new Date(NOW).toISOString(), null],
    );
    assert.match(logs.join("\n"), /not archiving Project\/a: Paseo would not archive it: 1 agent is still running/);
  });

  it("removes no stamp it did not set", async () => {
    const { host, sweeper } = setup([workspace("a", 20)], { settings: { stampMetadata: false } });
    host.blockArchive.set("a", ["Nope."]);
    await sweeper.archive(["a"], "manual");
    assert.deepEqual(host.stamps, []);
  });

  it("reports a worktree directory the daemon kept", async () => {
    const { host, sweeper, logs } = setup([workspace("a", 20), workspace("b", 20)]);
    host.leaveBehind.set("a", { path: "/worktrees/a", reason: "uncommitted changes" });
    await sweeper.archive(["a", "b"], "manual");
    assert.deepEqual(host.archived, ["a", "b"]);
    assert.deepEqual(
      sweeper.snapshot().lastRun?.archived.map((entry) => [entry.id, entry.directoryLeftBehind]),
      [
        ["a", { path: "/worktrees/a", reason: "uncommitted changes" }],
        ["b", null],
      ],
    );
    assert.ok(logs.some((line) => line.includes("/worktrees/a") && line.includes("uncommitted changes")));
  });

  it("keeps only the configured number of history entries, newest first", async () => {
    const older: HistoryEntry = { id: "z", name: "z", project: "Project", branch: null, archivedAt: daysAgo(3), idleDays: 30, source: "auto" };
    const { sweeper, saved } = setup([workspace("a", 20), workspace("b", 25)], { settings: { historySize: 2 }, history: [older] });
    await sweeper.load();
    await sweeper.archive(["a", "b"], "manual");
    assert.deepEqual(saved.at(-1)?.map((entry) => entry.id), ["b", "a"]);
  });

  it("refuses while another operation runs", async () => {
    const { sweeper } = setup([workspace("a", 20)]);
    const preview = sweeper.preview();
    assert.throws(() => sweeper.archive(["a"], "manual"), SweepBusyError);
    await preview;
  });
});

describe("Sweeper.preview", () => {
  it("joins an evaluation already running", async () => {
    const { sweeper } = setup([workspace("a", 20)]);
    assert.equal(sweeper.preview(), sweeper.preview());
  });

  it("reports an error until the plugin is connected", async () => {
    const sweeper = new Sweeper({
      host: () => null,
      settings: () => DEFAULT_SETTINGS,
      checkGit: async () => ({ kind: "clean" }),
      history: { load: async () => [], save: async () => {} },
      log: () => {},
      now: () => NOW,
    });
    await sweeper.preview();
    assert.equal(sweeper.snapshot().error, "Not connected to Paseo yet.");
  });

  it("logs a skip reason once, not on every sweep", async () => {
    const { sweeper, logs } = setup([workspace("a", 20, { pinnedAt: daysAgo(1) })]);
    await sweeper.preview();
    await sweeper.preview();
    assert.equal(logs.filter((line) => line.includes("Pinned")).length, 1);
  });
});
