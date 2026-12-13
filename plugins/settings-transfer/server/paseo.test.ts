import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BUNDLE_FORMAT, type JsonObject, parseBundle } from "../shared/bundle.ts";
import type { Label, PaseoValues } from "../shared/paseo.ts";
import { exportPaseo, type PaseoHost, planPaseo, previewPaseo, readPaseoHost } from "./paseo.ts";

const host = (config: JsonObject, labels: Label[] = [], labelsBlocked: string | null = null): PaseoHost => readPaseoHost(config, labels, labelsBlocked);

const changes = (imported: PaseoValues, on: PaseoHost, mode: "merge" | "replace" | "exact" = "merge") =>
  previewPaseo(imported, on, mode)?.documents.flatMap((document) => document.changes.map((change) => [document.settingsId, change.key, change.change]));

describe("readPaseoHost", () => {
  it("keys profiles by ID, keeps providers' command and environment out, and reads single settings by path", () => {
    const read = host({
      agentProfiles: [{ id: "p1", name: "Planner", provider: "claude" }],
      providers: { claude: { enabled: true, command: ["/opt/claude"], env: { API_KEY: "secret" }, order: 1 } },
      tools: { enabled: false, groups: { orchestration: true, schedules: false, changeRequests: true, browser: false } },
      mcp: { enabled: true, injectIntoAgents: false },
      browserTools: { enabled: false },
      appendSystemPrompt: "Be brief.",
      listen: "127.0.0.1:6767",
    });
    assert.deepEqual(read.values["agent-profiles"], { p1: { id: "p1", name: "Planner", provider: "claude" } });
    assert.deepEqual(read.values.providers, { claude: { enabled: true, order: 1 } });
    assert.deepEqual(read.values.daemon, {
      "tools.enabled": false,
      "tools.groups.orchestration": true,
      "tools.groups.schedules": false,
      "tools.groups.changeRequests": true,
      "tools.groups.browser": false,
    });
    assert.deepEqual(read.values["system-prompt"], { appendSystemPrompt: "Be brief." });
  });

  it("exports only the chosen categories that have something in them", () => {
    const read = host({ appendSystemPrompt: "x" }, [{ name: "plan", color: "sky" }]);
    assert.deepEqual(exportPaseo(read, ["labels", "agent-profiles", "system-prompt"]), { labels: { plan: "sky" }, "system-prompt": { appendSystemPrompt: "x" } });
    assert.equal(exportPaseo(read, ["agent-profiles"]), undefined);
  });
});

describe("labels", () => {
  const target = host({}, [
    { name: "foo", color: "blue" },
    { name: "keep", color: "teal" },
  ]);

  it("match ignoring case and spacing, keep this host's spelling, take the imported colour and are never removed", () => {
    const imported = { labels: { " FOO ": "red", New: "amber" } };
    assert.deepEqual(changes(imported, target, "exact"), [
      ["labels", "foo", "changed"],
      ["labels", "New", "added"],
    ]);
    const plan = planPaseo(imported, target, "exact", null);
    assert.deepEqual(plan.labels, [
      { name: "foo", color: "red" },
      { name: "keep", color: "teal" },
      { name: "New", color: "amber" },
    ]);
    assert.equal(plan.patch, null);
  });

  it("write only the ticked ones", () => {
    const plan = planPaseo({ labels: { foo: "red", New: "amber" } }, target, "merge", { keys: { labels: ["New"] } });
    assert.deepEqual(plan.labels?.map((label) => `${label.name}:${label.color}`), ["foo:blue", "keep:teal", "New:amber"]);
  });

  it("are left out while Paseo has an unfinished label change", () => {
    const blocked = host({}, [], "unfinished");
    const preview = previewPaseo({ labels: { foo: "red" }, "system-prompt": { appendSystemPrompt: "x" } }, blocked, "merge");
    assert.equal(preview?.labelsBlocked, "unfinished");
    assert.deepEqual(preview?.documents.map((document) => document.settingsId), ["system-prompt"]);
    assert.equal(planPaseo({ labels: { foo: "red" } }, blocked, "exact", null).labels, null);
  });
});

describe("profiles", () => {
  const target = host({
    agentProfiles: [
      { id: "a", name: "A", provider: "claude" },
      { id: "b", name: "B", provider: "claude" },
      { id: "local", name: "Local", provider: "codex" },
    ],
  });
  const imported = {
    "agent-profiles": { b: { id: "b", name: "B2", provider: "codex" }, a: { id: "a", name: "A", provider: "claude" }, c: { id: "c", name: "C", provider: "claude" } },
  };

  it("are merged by ID in this host's order, with new ones after it", () => {
    assert.deepEqual(changes(imported, target), [
      ["agent-profiles", "b", "changed"],
      ["agent-profiles", "c", "added"],
    ]);
    const plan = planPaseo(imported, target, "merge", { keys: { "agent-profiles": ["b", "c"] } });
    assert.deepEqual((plan.patch?.agentProfiles as JsonObject[]).map((profile) => `${profile.id}:${profile.name}`), ["a:A", "b:B2", "local:Local", "c:C"]);
  });

  it("are replaced as a whole, keeping this host's version of an unticked one", () => {
    assert.deepEqual(changes(imported, target, "replace")?.at(-1), ["agent-profiles", "local", "removed"]);
    const plan = planPaseo(imported, target, "replace", { keys: { "agent-profiles": ["c"] } });
    assert.deepEqual((plan.patch?.agentProfiles as JsonObject[]).map((profile) => `${profile.id}:${profile.name}`), ["a:A", "b:B", "c:C"]);
  });

  it("show by name in the preview", () => {
    const preview = previewPaseo(imported, target, "merge");
    assert.equal(preview?.documents[0]?.changes[0]?.label, "Agent profiles › B2");
  });
});

describe("providers", () => {
  const target = host({ providers: { claude: { enabled: true, order: 1, command: ["/opt/claude"] }, local: { extends: "acp", label: "Local" } } });

  it("count as the same when the import sets nothing this host does not already have", () => {
    assert.deepEqual(changes({ providers: { claude: { enabled: true } } }, target), []);
  });

  it("are patched with the imported fields, and removed through removeProviders when replacing", () => {
    const imported = { providers: { claude: { enabled: false } } };
    assert.deepEqual(changes(imported, target, "replace"), [
      ["providers", "claude", "changed"],
      ["providers", "local", "removed"],
    ]);
    assert.deepEqual(planPaseo(imported, target, "replace", { keys: { providers: ["claude"] } }).patch, { providers: { claude: { enabled: false } }, removeProviders: ["local"] });
  });
});

describe("single settings", () => {
  const target = host({ tools: { enabled: true, groups: { schedules: true } }, autoArchiveAfterMerge: false });

  it("are patched at their path, never removed, and only the ones Settings Transfer knows", () => {
    const imported = { daemon: { "tools.enabled": false, "tools.groups.schedules": false, autoArchiveAfterMerge: false, "daemon.listen": "0.0.0.0:1" } };
    assert.deepEqual(changes(imported, host({ tools: { enabled: true, groups: { schedules: true } }, autoArchiveAfterMerge: false, usage: { enabled: true } }), "replace"), [
      ["daemon", "tools.enabled", "changed"],
      ["daemon", "tools.groups.schedules", "changed"],
    ]);
    assert.deepEqual(planPaseo(imported, target, "exact", null).patch, { tools: { enabled: false, groups: { schedules: false } } });
  });

  it("change nothing when Paseo is not selected", () => {
    assert.deepEqual(planPaseo({ daemon: { "tools.enabled": false } }, target, "merge", null), { patch: null, labels: null });
  });

  it("show an export from before Paseo 0.19 turning tools off, under their current paths", () => {
    const parsed = parseBundle(JSON.stringify({ format: BUNDLE_FORMAT, formatVersion: 2, kind: "export", createdAt: "", plugins: {}, paseo: { daemon: { "mcp.injectIntoAgents": false, "browserTools.enabled": true } } }));
    assert.ok("bundle" in parsed);
    const on = host({ tools: { enabled: true, groups: { browser: true } } });
    assert.deepEqual(previewPaseo(parsed.bundle.paseo, on, "merge")?.documents[0]?.changes, [
      { key: "tools.enabled", label: "Daemon switches › tools.enabled", change: "changed", current: "true", imported: "false" },
    ]);
    assert.deepEqual(planPaseo(parsed.bundle.paseo, on, "exact", null).patch, { tools: { enabled: false } });
  });
});
