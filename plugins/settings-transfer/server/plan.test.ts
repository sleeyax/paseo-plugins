import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BUNDLE_FORMAT, type Bundle, type SettingsDocument } from "../shared/bundle.ts";
import type { Selection } from "../shared/contracts.ts";
import { NO_PASEO } from "./paseo.ts";
import { type HostState, type InstalledPlugin, type PlanOptions, planImport, previewImport } from "./plan.ts";
import { buildBackup, buildExport } from "./snapshot.ts";

const SELF = "settings-transfer";
const options = (overrides: Partial<PlanOptions> = {}): PlanOptions => ({ importMode: "merge", missingPlugins: "skip", selfId: SELF, ...overrides });

function plugin(id: string, overrides: Partial<InstalledPlugin> = {}): [string, InstalledPlugin] {
  return [id, { id, name: id.toUpperCase(), description: null, source: `github:me/${id}`, enabled: true, ...overrides }];
}

function host(installed: Array<[string, InstalledPlugin]>, stored: Record<string, Record<string, SettingsDocument>>): HostState {
  return {
    installed: new Map(installed),
    stored: new Map(Object.entries(stored).map(([id, documents]) => [id, new Map(Object.entries(documents))])),
    paseo: NO_PASEO,
  };
}

function bundle(plugins: Record<string, Record<string, SettingsDocument>>, kind: Bundle["kind"] = "export"): Bundle {
  return {
    format: BUNDLE_FORMAT,
    formatVersion: 1,
    kind,
    createdAt: "2026-11-28T12:00:00.000Z",
    plugins: Object.fromEntries(Object.entries(plugins).map(([id, documents]) => [id, { documents }])),
  };
}

const doc = (values: SettingsDocument["values"], version = 1): SettingsDocument => ({ version, values });
const pick = (pluginId: string, keys: Record<string, string[]>, allowVersionMismatch = false): Selection => ({ pluginId, keys, allowVersionMismatch });

describe("previewImport", () => {
  it("lists changed and added keys, and counts the same ones", () => {
    const preview = previewImport(
      bundle({ a: { settings: doc({ same: 1, changed: 2, added: 3 }) } }),
      host([plugin("a")], { a: { settings: doc({ same: 1, changed: 9, kept: 4 }) } }),
      options(),
    );
    const [entry] = preview.plugins;
    assert.equal(entry?.status, "changes");
    assert.deepEqual(
      entry?.documents[0]?.changes.map((change) => [change.key, change.change, change.current, change.imported]),
      [
        ["changed", "changed", "9", "2"],
        ["added", "added", null, "3"],
      ],
    );
    assert.equal(entry?.documents[0]?.unchanged, 1);
  });

  it("lists keys that only this host has as removed when replacing", () => {
    const preview = previewImport(bundle({ a: { settings: doc({ x: 1 }) } }), host([plugin("a")], { a: { settings: doc({ x: 1, local: true }) } }), options({ importMode: "replace" }));
    assert.deepEqual(preview.plugins[0]?.documents[0]?.changes.map((change) => [change.key, change.change]), [["local", "removed"]]);
  });

  it("marks plugins that are already the same, missing here, or saved at another version", () => {
    const preview = previewImport(
      bundle({ same: { settings: doc({ x: 1 }) }, missing: { settings: doc({ x: 1 }) }, older: { settings: doc({ x: 1 }, 2) } }),
      host([plugin("same"), plugin("older")], { same: { settings: doc({ x: 1 }) }, older: { settings: doc({ x: 1 }, 1) } }),
      options(),
    );
    assert.deepEqual(
      preview.plugins.map((entry) => [entry.pluginId, entry.status, entry.writable]),
      [
        ["same", "same", true],
        ["missing", "not-installed", false],
        ["older", "version-mismatch", true],
      ],
    );
  });

  it("does not flag a version mismatch when this host has nothing saved to compare with", () => {
    const preview = previewImport(bundle({ a: { settings: doc({ x: 1 }, 3) } }), host([plugin("a")], {}), options());
    assert.equal(preview.plugins[0]?.status, "changes");
  });
});

describe("planImport", () => {
  it("merges only the ticked keys over this host's values", () => {
    const plan = planImport(
      bundle({ a: { settings: doc({ x: 2, y: 2, z: 2 }) } }),
      host([plugin("a")], { a: { settings: doc({ x: 1, y: 1, local: true }) } }),
      options(),
      [pick("a", { settings: ["x", "z"] })],
    );
    assert.deepEqual(plan.steps[0]?.operations, [{ type: "write", pluginId: "a", settingsId: "settings", document: doc({ x: 2, y: 1, local: true, z: 2 }) }]);
  });

  it("replaces the whole document, so unticked and local keys fall back to defaults", () => {
    const plan = planImport(
      bundle({ a: { settings: doc({ same: 0, x: 2, y: 2 }) } }),
      host([plugin("a")], { a: { settings: doc({ same: 0, x: 1, y: 1, local: true }) } }),
      options({ importMode: "replace" }),
      [pick("a", { settings: ["x"] })],
    );
    assert.deepEqual(plan.steps[0]?.operations, [{ type: "write", pluginId: "a", settingsId: "settings", document: doc({ same: 0, x: 2 }) }]);
  });

  it("skips what is unselected, the same, missing here, or at another version unless allowed", () => {
    const imported = bundle({
      unselected: { settings: doc({ x: 2 }) },
      same: { settings: doc({ x: 1 }) },
      missing: { settings: doc({ x: 2 }) },
      older: { settings: doc({ x: 2 }, 2) },
      allowed: { settings: doc({ x: 2 }, 2) },
      nothing: { settings: doc({ x: 2 }) },
    });
    const state = host([plugin("unselected"), plugin("same"), plugin("older"), plugin("allowed"), plugin("nothing")], {
      unselected: { settings: doc({ x: 1 }) },
      same: { settings: doc({ x: 1 }) },
      older: { settings: doc({ x: 1 }, 1) },
      allowed: { settings: doc({ x: 1 }, 1) },
      nothing: { settings: doc({ x: 1 }) },
    });
    const plan = planImport(imported, state, options(), [
      pick("same", { settings: ["x"] }),
      pick("missing", { settings: ["x"] }),
      pick("older", { settings: ["x"] }),
      pick("allowed", { settings: ["x"] }, true),
      pick("nothing", { settings: [] }),
    ]);
    assert.deepEqual(
      plan.steps.map((step) => step.pluginId),
      ["allowed"],
    );
    assert.deepEqual(plan.steps[0]?.operations[0], { type: "write", pluginId: "allowed", settingsId: "settings", document: doc({ x: 2 }, 2) });
    assert.deepEqual(
      plan.skipped.map((result) => [result.pluginId, result.detail]),
      [
        ["unselected", "Not selected."],
        ["same", "Already the same."],
        ["missing", "Not installed on this host."],
        ["older", "The settings versions differ."],
        ["nothing", "No changes selected."],
      ],
    );
  });

  it("writes settings for a plugin this host does not have when told to", () => {
    const plan = planImport(bundle({ missing: { settings: doc({ x: 1 }) } }), host([], {}), options({ missingPlugins: "write" }), [pick("missing", { settings: ["x"] })]);
    assert.equal(plan.steps[0]?.operations[0]?.type, "write");
  });

  it("applies its own settings last", () => {
    const plan = planImport(
      bundle({ [SELF]: { settings: doc({ x: 1 }) }, zeta: { settings: doc({ x: 1 }) } }),
      host([plugin(SELF), plugin("zeta")], {}),
      options(),
      [pick(SELF, { settings: ["x"] }), pick("zeta", { settings: ["x"] })],
    );
    assert.deepEqual(
      plan.steps.map((step) => step.pluginId),
      ["zeta", SELF],
    );
  });

  it("keeps a key named __proto__ as a plain key", () => {
    const imported = JSON.parse('{"__proto__": {"polluted": true}}') as SettingsDocument["values"];
    const plan = planImport(bundle({ a: { settings: doc(imported) } }), host([plugin("a")], { a: { settings: doc({ x: 1 }) } }), options(), [pick("a", { settings: ["__proto__"] })]);
    const operation = plan.steps[0]?.operations[0];
    assert.equal(operation?.type, "write");
    if (operation?.type !== "write") return;
    assert.deepEqual(Object.keys(operation.document.values), ["x", "__proto__"]);
    assert.equal(Object.getPrototypeOf(operation.document.values), Object.prototype);
  });
});

describe("restoring a backup", () => {
  it("puts each plugin back exactly, deleting settings saved since, and leftovers of uninstalled plugins", () => {
    const before = host([plugin("a"), plugin("b")], { a: { settings: doc({ x: 1 }) } });
    const backup = buildBackup(before, "before-import", "2026-11-28T12:00:00.000Z");
    const after = host([plugin("a"), plugin("b")], {
      a: { settings: doc({ x: 2, y: 2 }), extra: doc({ z: 1 }) },
      b: { settings: doc({ imported: true }) },
      gone: { settings: doc({ x: 1 }) },
    });

    const preview = previewImport(backup, after, options({ importMode: "merge" }));
    assert.equal(preview.mode, "exact");
    assert.deepEqual(preview.leftovers, ["gone"]);

    const plan = planImport(backup, after, options(), []);
    assert.deepEqual(
      plan.steps.map((step) => step.operations),
      [
        [
          { type: "write", pluginId: "a", settingsId: "settings", document: doc({ x: 1 }) },
          { type: "delete-document", pluginId: "a", settingsId: "extra" },
        ],
        [{ type: "delete-document", pluginId: "b", settingsId: "settings" }],
        [{ type: "delete-plugin", pluginId: "gone" }],
      ],
    );
  });

  it("leaves plugins installed after the backup alone", () => {
    const backup = buildBackup(host([plugin("a")], {}), "manual", "2026-11-28T12:00:00.000Z");
    const plan = planImport(backup, host([plugin("a"), plugin("new")], { new: { settings: doc({ x: 1 }) } }), options(), []);
    assert.deepEqual(plan.steps, []);
  });
});

describe("buildExport", () => {
  it("leaves out plugins without saved settings and records names and sources", () => {
    const exported = buildExport(host([plugin("a"), plugin("b")], { a: { settings: doc({ x: 1 }) } }), ["b", "a"], [], "2026-11-28T12:00:00.000Z");
    assert.deepEqual(exported.plugins, { a: { name: "A", source: "github:me/a", documents: { settings: doc({ x: 1 }) } } });
    assert.equal(exported.paseo, undefined);
  });
});
