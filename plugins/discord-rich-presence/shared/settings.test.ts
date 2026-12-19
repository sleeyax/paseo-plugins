import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_SETTINGS, MANAGED_APPLICATION_ID, type PresenceSnapshot, type Project } from "./presence.ts";
import {
  coerceApplicationId,
  knownProjects,
  settingsDocument,
  withProjectDetailLevel,
  withProjectKeys,
} from "./settings.ts";

test("a host that never saved reads as the defaults", () => {
  assert.deepEqual(settingsDocument.schema.parse({}), DEFAULT_SETTINGS);
  assert.equal(DEFAULT_SETTINGS.applicationId, MANAGED_APPLICATION_ID);
});

test("keeps an application id the user cleared", () => {
  assert.equal(settingsDocument.schema.parse({ applicationId: null }).applicationId, null);
});

test("refuses a document the plugin would have to guess at", () => {
  for (const values of [
    { defaultDetailLevel: "verbose" },
    { applicationId: "not-an-id" },
    { projectDetailLevels: { "/work/client": { displayName: "client", level: "verbose" } } },
    { projectDetailLevels: { "": { displayName: "nowhere", level: "hidden" } } },
    { projectDetailLevels: [{ rootPath: "/work/client", displayName: "client", level: "hidden" }] },
  ]) {
    assert.equal(settingsDocument.schema.safeParse(values).success, false, JSON.stringify(values));
  }
});

test("accepts a snowflake application id and trims it", () => {
  assert.equal(coerceApplicationId("  1234567890123456789 "), "1234567890123456789");
});

test("rejects anything that is not a snowflake", () => {
  assert.equal(coerceApplicationId("not-an-id"), null);
  assert.equal(coerceApplicationId("1234"), null);
  assert.equal(coerceApplicationId(1234567890123456789), null);
});

const CLIENT = { key: "remote:github.com/acme/client", rootPath: "/work/client", displayName: "client" };

test("setting a level and going back to the default round-trips", () => {
  const hidden = withProjectDetailLevel(DEFAULT_SETTINGS, CLIENT, "hidden");
  assert.deepEqual(hidden.projectDetailLevels, { [CLIENT.key]: { displayName: "client", level: "hidden" } });
  assert.deepEqual(withProjectDetailLevel(hidden, CLIENT, null).projectDetailLevels, {});
});

test("setting a level twice replaces it rather than stacking it", () => {
  const once = withProjectDetailLevel(DEFAULT_SETTINGS, CLIENT, "hidden");
  const twice = withProjectDetailLevel(once, CLIENT, "projects");
  assert.deepEqual(twice.projectDetailLevels, { [CLIENT.key]: { displayName: "client", level: "projects" } });
});

/** Left behind, the version 1 entry would keep applying after the user went back to the default. */
test("setting a level drops the entry version 1 kept under the root path", () => {
  const legacy = { ...DEFAULT_SETTINGS, projectDetailLevels: { "/work/client": { displayName: "client", level: "hidden" as const } } };
  assert.deepEqual(withProjectDetailLevel(legacy, CLIENT, null).projectDetailLevels, {});
  assert.deepEqual(withProjectDetailLevel(legacy, CLIENT, "projects").projectDetailLevels, {
    [CLIENT.key]: { displayName: "client", level: "projects" },
  });
});

test("moves a level kept under a known project's root path to its key", () => {
  const levels = {
    "/work/client": { displayName: "client", level: "hidden" as const },
    "/work/gone": { displayName: "gone", level: "projects" as const },
  };
  assert.deepEqual(withProjectKeys(levels, [CLIENT]), {
    [CLIENT.key]: { displayName: "client", level: "hidden" },
    "/work/gone": { displayName: "gone", level: "projects" },
  });
});

test("keeps the level already under the key when both exist", () => {
  const levels = {
    "/work/client": { displayName: "client", level: "hidden" as const },
    [CLIENT.key]: { displayName: "client", level: "detailed" as const },
  };
  assert.deepEqual(withProjectKeys(levels, [CLIENT]), { [CLIENT.key]: { displayName: "client", level: "detailed" } });
});

test("returns the same levels when nothing moves", () => {
  const levels = { [CLIENT.key]: { displayName: "client", level: "hidden" as const } };
  assert.equal(withProjectKeys(levels, [CLIENT]), levels);
  const local = { "/work/scratch": { displayName: "scratch", level: "hidden" as const } };
  assert.equal(withProjectKeys(local, [{ key: "/work/scratch", rootPath: "/work/scratch", displayName: "scratch" }]), local);
});

test("a project set to the level the default already has keeps its own entry", () => {
  const project = CLIENT;
  const settings = withProjectDetailLevel(DEFAULT_SETTINGS, project, "detailed");
  assert.equal(Object.keys(settings.projectDetailLevels).length, 1);
});

function snapshotOf(workspaces: Project[], projects: Project[]): PresenceSnapshot {
  return {
    workspaces: workspaces.map((project, index) => ({
      id: `ws_${index}`,
      projectKey: project.key,
      projectRootPath: project.rootPath,
      projectDisplayName: project.displayName,
      workspaceName: "main",
      status: "running",
      activityAt: null,
      statusEnteredAt: null,
    })),
    agents: [],
    projects,
  };
}

const project = (name: string, displayName = name): Project => ({ key: `remote:github.com/acme/${name}`, rootPath: `/work/${name}`, displayName });

test("lists a registered project with no workspace open, sorted by name", () => {
  const snapshot = snapshotOf([project("zeta")], [project("zeta"), project("alpha")]);
  assert.deepEqual(knownProjects(DEFAULT_SETTINGS.projectDetailLevels, snapshot), [
    { ...project("alpha"), level: null },
    { ...project("zeta"), level: null },
  ]);
});

test("carries the saved level onto the project the daemon reports", () => {
  const settings = withProjectDetailLevel(DEFAULT_SETTINGS, CLIENT, "hidden");
  assert.deepEqual(knownProjects(settings.projectDetailLevels, snapshotOf([], [CLIENT])), [{ ...CLIENT, level: "hidden" }]);
});

test("carries a level version 1 kept under the root path onto the project, once", () => {
  const levels = { "/work/client": { displayName: "client", level: "hidden" as const } };
  assert.deepEqual(knownProjects(levels, snapshotOf([CLIENT], [CLIENT])), [{ ...CLIENT, level: "hidden" }]);
});

/** A level the user can no longer see is a level the user can no longer undo. */
test("keeps a project the daemon has forgotten but the settings still name", () => {
  const settings = withProjectDetailLevel(DEFAULT_SETTINGS, project("gone"), "hidden");
  assert.deepEqual(knownProjects(settings.projectDetailLevels, snapshotOf([], [])), [
    { key: project("gone").key, rootPath: null, displayName: "gone", level: "hidden" },
  ]);
});

test("prefers the daemon's name over the one saved with the level", () => {
  const settings = withProjectDetailLevel(DEFAULT_SETTINGS, CLIENT, "projects");
  const snapshot = snapshotOf([], [{ ...CLIENT, displayName: "Acme" }]);
  assert.deepEqual(knownProjects(settings.projectDetailLevels, snapshot), [
    { ...CLIENT, displayName: "Acme", level: "projects" },
  ]);
});

test("lists a project only once when a workspace and the daemon both name it", () => {
  assert.equal(knownProjects(DEFAULT_SETTINGS.projectDetailLevels, snapshotOf([CLIENT], [CLIENT])).length, 1);
});

test("lists no project for a workspace that belongs to none", () => {
  const snapshot = snapshotOf([project("zeta")], []);
  snapshot.workspaces.push({ ...snapshot.workspaces[0]!, id: "ws_scratch", projectKey: null, projectRootPath: null, projectDisplayName: null });
  assert.deepEqual(knownProjects(DEFAULT_SETTINGS.projectDetailLevels, snapshot), [{ ...project("zeta"), level: null }]);
});
