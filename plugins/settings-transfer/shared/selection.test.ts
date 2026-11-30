import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PluginPreview, Preview } from "./contracts.ts";
import { type Choices, initialChoices, isIncluded, toSelections } from "./selection.ts";

function plugin(pluginId: string, overrides: Partial<PluginPreview> = {}): PluginPreview {
  return {
    pluginId,
    name: pluginId,
    source: null,
    installed: true,
    isSelf: false,
    status: "changes",
    writable: true,
    documents: [
      {
        settingsId: "settings",
        action: "write",
        importedVersion: 1,
        currentVersion: 1,
        versionMismatch: false,
        changes: [
          { key: "x", change: "changed", current: "1", imported: "2" },
          { key: "y", change: "added", current: null, imported: "3" },
          { key: "local", change: "removed", current: "true", imported: null },
        ],
        unchanged: 0,
      },
    ],
    ...overrides,
  };
}

const mismatched = (pluginId: string) =>
  plugin(pluginId, { status: "version-mismatch", documents: plugin(pluginId).documents.map((document) => ({ ...document, versionMismatch: true, currentVersion: 2 })) });

function preview(mode: Preview["mode"], plugins: PluginPreview[]): Preview {
  return { kind: mode === "exact" ? "backup" : "export", mode, missingPlugins: "skip", createdAt: "", paseo: null, plugins, leftovers: [] };
}

describe("initialChoices", () => {
  it("ticks what can be imported and leaves version mismatches off", () => {
    const choices = initialChoices(preview("merge", [plugin("a"), mismatched("b"), plugin("c", { status: "same" })]));
    assert.deepEqual(
      Object.fromEntries(Object.entries(choices).map(([id, choice]) => [id, choice.on])),
      { a: true, b: false, c: false },
    );
  });
});

describe("toSelections", () => {
  it("sends the offered keys minus the unticked ones, never removed keys", () => {
    const current = preview("merge", [plugin("a"), plugin("b")]);
    const selections = toSelections(current, { a: { on: true, unticked: { settings: ["y"] } }, b: { on: false, unticked: {} } });
    assert.deepEqual(selections, [{ pluginId: "a", allowVersionMismatch: false, keys: { settings: ["x"] } }]);
  });

  it("includes every plugin of a restore except unconfirmed version mismatches", () => {
    const current = preview("exact", [plugin("a"), mismatched("b"), mismatched("c"), plugin("d", { writable: false, status: "not-installed" })]);
    const choices: Choices = { ...initialChoices(current), c: { on: true, unticked: {} } };
    assert.deepEqual(
      toSelections(current, choices).map((selection) => [selection.pluginId, selection.allowVersionMismatch]),
      [
        ["a", false],
        ["c", true],
      ],
    );
    assert.equal(isIncluded("exact", current.plugins[3]!, choices.d), false);
  });
});
