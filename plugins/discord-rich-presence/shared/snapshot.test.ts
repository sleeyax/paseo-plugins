import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { renderActivity, DEFAULT_SETTINGS } from "./presence.ts";
import {
  toAgentActivities,
  toPresenceSnapshot,
  toProjects,
  toWorkspaceActivity,
} from "./snapshot.ts";

function fixture(name: string): unknown[] {
  return JSON.parse(readFileSync(path.join(import.meta.dirname, "fixtures", `${name}.json`), "utf8"));
}

const workspaceEntries = fixture("workspaces");
const agentEntries = fixture("agents");
const projectEntries = fixture("projects");

test("reads the fields the presence needs off a live workspace payload", () => {
  const workspace = toWorkspaceActivity(workspaceEntries[0]);
  assert.deepEqual(workspace, {
    id: "wks_8862cf1b6651af1a",
    projectKey: "/home/dev/todo-app",
    projectRootPath: "/home/dev/todo-app",
    projectDisplayName: "todo-app",
    workspaceName: "Build POC",
    status: "done",
    activityAt: null,
    statusEnteredAt: Date.parse("2026-08-25T21:15:41.299Z"),
  });
});

test("reads a workspace that belongs to no project", () => {
  const workspace = toWorkspaceActivity({
    id: "wks_scratch",
    name: "scratch",
    status: "running",
    project: null,
    projectId: null,
    projectDisplayName: null,
    projectRootPath: null,
    projectKind: null,
  });
  assert.deepEqual(workspace, {
    id: "wks_scratch",
    workspaceName: "scratch",
    status: "running",
    activityAt: null,
    statusEnteredAt: null,
    projectKey: null,
    projectRootPath: null,
    projectDisplayName: null,
  });
});

test("skips a payload without a project root", () => {
  assert.equal(toWorkspaceActivity({ name: "orphan" }), null);
  assert.equal(toWorkspaceActivity(null), null);
});

test("falls back to the root path when a project has no display name", () => {
  const workspace = toWorkspaceActivity({ projectRootPath: "/home/dev/thing" });
  assert.equal(workspace?.projectDisplayName, "/home/dev/thing");
});

test("keeps the workspace that places an agent in a project", () => {
  const agents = toAgentActivities(agentEntries);
  assert.deepEqual(
    agents.filter((agent) => agent.running),
    [{ workspaceId: "wks_dfd1cd899bcb5185", running: true, waiting: false, needsAttention: false }],
  );
});

test("reads an agent waiting on the user", () => {
  const waiting = [{ agent: { status: "idle", requiresAttention: true, workspaceId: "wks_a" } }];
  assert.deepEqual(toAgentActivities(waiting), [
    { workspaceId: "wks_a", running: false, waiting: false, needsAttention: true },
  ]);
});

test("reads an idle agent with something to wait on as waiting", () => {
  const agents = [
    { agent: { status: "idle", waitingOn: 2, workspaceId: "wks_a" } },
    { agent: { status: "idle", waitingOn: 0, backgroundWork: { count: 1 }, workspaceId: "wks_b" } },
    { agent: { status: "idle", backgroundWork: { count: 1 }, workspaceId: "wks_c" } },
    { agent: { status: "idle", backgroundWork: { count: 2, runningCount: 0 }, workspaceId: "wks_d" } },
    { agent: { status: "running", waitingOn: 1, workspaceId: "wks_e" } },
  ];
  assert.deepEqual(
    toAgentActivities(agents).map((agent) => [agent.workspaceId, agent.waiting]),
    [["wks_a", true], ["wks_b", false], ["wks_c", true], ["wks_d", false], ["wks_e", false]],
  );
});

test("reads a waiting workspace as waiting", () => {
  assert.equal(toWorkspaceActivity({ projectRootPath: "/home/dev/thing", status: "waiting" })?.status, "waiting");
});

test("ignores archived and closed agents", () => {
  const gone = [
    { agent: { status: "running", archivedAt: "2026-08-01T00:00:00.000Z" } },
    { agent: { status: "closed", requiresAttention: true } },
  ];
  assert.deepEqual(toAgentActivities(gone), []);
});

test("lists a registered project that has no workspace open", () => {
  const projects = toProjects(projectEntries);
  assert.equal(projects.length, 4);
  assert.deepEqual(
    projects.filter((project) => !workspaceEntries.some((entry) => (entry as { projectRootPath?: string }).projectRootPath === project.rootPath)),
    [{ key: "prj_3d5c9e0b74a2f118", rootPath: "/home/dev/scratch", displayName: "scratch" }],
  );
});

test("gives each workspace the projectKey the project list reports for its project", () => {
  const projects = [{ projectId: "prj_1affeee258225ac1", projectKey: "remote:github.com/dev/todo-app", projectRootPath: "/home/dev/todo-app" }];
  const snapshot = toPresenceSnapshot(workspaceEntries, [], projects);
  assert.equal(snapshot.workspaces.find((workspace) => workspace.id === "wks_8862cf1b6651af1a")?.projectKey, "remote:github.com/dev/todo-app");
});

test("keys a workspace by its root path when the project list does not know its project", () => {
  const snapshot = toPresenceSnapshot([{ projectId: "prj_new", projectRootPath: "/home/dev/new" }], [], []);
  assert.equal(snapshot.workspaces[0]?.projectKey, "/home/dev/new");
});

test("falls back to the root path when a registered project has no display name", () => {
  assert.deepEqual(toProjects([{ projectRootPath: "/home/dev/thing" }, { projectId: "prj_x" }]), [
    { key: "/home/dev/thing", rootPath: "/home/dev/thing", displayName: "/home/dev/thing" },
  ]);
});

test("builds a presence from the live payloads", () => {
  const snapshot = toPresenceSnapshot(workspaceEntries, agentEntries, projectEntries);
  const now = Date.parse("2026-08-26T11:10:00.000Z");
  const activity = renderActivity(
    snapshot,
    { ...DEFAULT_SETTINGS, applicationId: "1234567890123456789" },
    now - 60_000,
    now,
  );
  assert.equal(activity?.details, "acme-billing — Invoke mattpocock-skills:wayfinder");
  // Each of the three workspaces is its own project, and the running agent belongs to none of them.
  assert.equal(activity?.state, "1 workspace · idle");
  assert.equal(activity?.smallImageKey, "idle");
  // The registered project with nothing running is listed but never named by the presence.
  assert.equal(snapshot.projects.length, 4);
});
