import type { PaseoApi } from "@getpaseo/client";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { DEFAULT_SETTINGS, type Settings } from "../shared/settings.ts";
import { createService } from "./service.ts";

let temp: string;
beforeEach(async () => {
  temp = await mkdtemp(path.join(os.tmpdir(), "settings-transfer-"));
});
afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

/** A host with these plugins installed, each with a manifest, and the given settings files. */
async function makeHost(name: string, plugins: string[], files: Record<string, unknown>, settings: Partial<Settings> = {}, daemon: Record<string, unknown> = {}) {
  const home = path.join(temp, name);
  const config: Record<string, { source: "directory"; path: string }> = {};
  for (const id of plugins) {
    const directory = path.join(temp, `${name}-src`, id);
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, "paseo-plugin.json"), JSON.stringify({ id, name: `Plugin ${id}`, description: `What ${id} does.` }));
    config[id] = { source: "directory", path: directory };
  }
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(home, "plugin-settings", file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, JSON.stringify(content));
  }
  const reloaded: string[] = [];
  // Enough of the daemon's config.patch for these tests: profile lists are replaced, providers merged and removed.
  let current: Record<string, unknown> = { ...daemon, plugins: config };
  const patches: Record<string, unknown>[] = [];
  const paseo = {
    config: {
      get: async () => ({ requestId: "", config: current }),
      patch: async (patch: Record<string, unknown>) => {
        patches.push(patch);
        const { removeProviders = [], providers = {}, ...rest } = patch as { removeProviders?: string[]; providers?: Record<string, object> };
        const merged = { ...(current.providers as Record<string, object> | undefined) };
        for (const [id, provider] of Object.entries(providers)) merged[id] = { ...merged[id], ...provider };
        for (const id of removeProviders) delete merged[id];
        current = { ...current, ...rest, providers: merged };
        return { requestId: "", config: current };
      },
    },
  } as unknown as PaseoApi;
  let tick = 0;
  const service = createService({
    home,
    log: () => {},
    now: () => new Date(Date.UTC(2026, 10, 28, 12, 0, tick++)),
    ownSettings: async () => ({ ...DEFAULT_SETTINGS, ...settings }),
    run: async (args) => {
      if (args[1] === "ls") return JSON.stringify(plugins.map((id) => ({ id, installation: { identity: { kind: "git", remote: `https://github.com/me/${id}.git`, pluginPath: "." } } })));
      if (args[1] === "reload") reloaded.push(String(args[2]));
      return "";
    },
  });
  const read = async (file: string) => JSON.parse(await readFile(path.join(home, "plugin-settings", file), "utf8"));
  const exists = async (file: string) =>
    readFile(path.join(home, "plugin-settings", file)).then(
      () => true,
      () => false,
    );
  const labelsFile = path.join(home, "projects", "workspace-labels.json");
  const writeLabels = async (labels: unknown) => {
    await mkdir(path.dirname(labelsFile), { recursive: true });
    await writeFile(labelsFile, JSON.stringify(labels));
  };
  const readLabels = async () => JSON.parse(await readFile(labelsFile, "utf8"));
  return { home, service, paseo, reloaded, read, exists, patches, writeLabels, readLabels };
}

describe("an export imported on another host", () => {
  it("merges the selected keys, backs up first, and a restore of that backup undoes it", async () => {
    const source = await makeHost("source", ["a", "b"], { "a/settings.json": { version: 1, values: { x: 2, y: 2 } }, "b/settings.json": { version: 1, values: { on: true } } });
    const target = await makeHost("target", ["a", "b"], { "a/settings.json": { version: 1, values: { x: 1, local: "keep" } } });

    const text = await source.service.exportText(source.paseo, ["a", "b"]);
    assert.equal(JSON.parse(text).plugins.a.source, "git:https://github.com/me/a.git");

    const preview = await target.service.preview(target.paseo, text);
    assert.deepEqual(
      preview.plugins.map((plugin) => [plugin.pluginId, plugin.status]),
      [
        ["a", "changes"],
        ["b", "changes"],
      ],
    );

    const result = await target.service.apply(target.paseo, text, [
      { pluginId: "a", allowVersionMismatch: false, keys: { settings: ["x"] } },
      { pluginId: "b", allowVersionMismatch: false, keys: { settings: ["on"] } },
    ]);
    assert.deepEqual(await target.read("a/settings.json"), { version: 1, values: { x: 2, local: "keep" } });
    assert.deepEqual(await target.read("b/settings.json"), { version: 1, values: { on: true } });
    assert.deepEqual(
      result.plugins.map((plugin) => [plugin.pluginId, plugin.outcome, plugin.reload]),
      [
        ["a", "applied", true],
        ["b", "applied", true],
      ],
    );
    assert.ok(result.backup);

    const backups = await target.service.listBackups();
    assert.deepEqual(
      backups.map((backup) => [backup.name, backup.reason]),
      [[result.backup, "before-import"]],
    );

    const backup = await target.service.readBackup(backups[0]!.name);
    await target.service.apply(target.paseo, backup, []);
    assert.deepEqual(await target.read("a/settings.json"), { version: 1, values: { x: 1, local: "keep" } });
    assert.equal(await target.exists("b/settings.json"), false, "b had no settings before the import");
    assert.deepEqual(await readdir(path.join(target.home, "plugin-settings")), ["a"]);

    assert.deepEqual(
      (await target.service.listBackups()).map((summary) => summary.reason),
      ["before-restore", "before-import"],
    );
  });

  it("reloads only installed, enabled plugins other than itself, and only when the option is on", async () => {
    const target = await makeHost("target", ["a", "settings-transfer"], {}, { reloadChangedPlugins: false });
    const text = JSON.stringify({
      format: "paseo-settings-transfer",
      formatVersion: 1,
      kind: "export",
      createdAt: "2026-11-28T12:00:00.000Z",
      plugins: { a: { documents: { settings: { version: 1, values: { x: 1 } } } }, "settings-transfer": { documents: { settings: { version: 1, values: { backupsToKeep: 3 } } } } },
    });
    const result = await target.service.apply(target.paseo, text, [
      { pluginId: "a", allowVersionMismatch: false, keys: { settings: ["x"] } },
      { pluginId: "settings-transfer", allowVersionMismatch: false, keys: { settings: ["backupsToKeep"] } },
    ]);
    assert.deepEqual(
      result.plugins.map((plugin) => [plugin.pluginId, plugin.reload, plugin.detail]),
      [
        ["a", false, "Reload it with paseo plugin reload a to pick up the change."],
        ["settings-transfer", false, "Takes effect from the next import."],
      ],
    );
    assert.deepEqual((await target.service.reload("settings-transfer")).ok, false);
    assert.deepEqual(target.reloaded, []);
  });
});

describe("Paseo's own settings", () => {
  it("carry labels and profiles over, ask for a restart for the labels, and a restore removes the profiles but keeps the labels", async () => {
    const source = await makeHost("source", [], {}, {}, { agentProfiles: [{ id: "p", name: "Planner", provider: "claude" }], appendSystemPrompt: "Be brief." });
    await source.writeLabels([{ name: "Plan", color: "emerald" }]);
    const target = await makeHost("target", [], {}, {}, { appendSystemPrompt: "" });
    await target.writeLabels([{ name: "plan", color: "sky" }, { name: "local", color: "teal" }]);

    const text = await source.service.exportText(source.paseo, [], ["labels", "agent-profiles", "system-prompt"]);
    assert.equal(JSON.parse(text).formatVersion, 2);

    const preview = await target.service.preview(target.paseo, text);
    assert.equal(preview.paseo?.status, "changes");
    const result = await target.service.apply(target.paseo, text, [], { keys: { labels: ["plan"], "agent-profiles": ["p"], "system-prompt": ["appendSystemPrompt"] } });
    assert.deepEqual(result.paseo, { outcome: "applied", detail: null, restartForLabels: true });
    assert.deepEqual(await target.readLabels(), [{ name: "plan", color: "emerald" }, { name: "local", color: "teal" }]);
    assert.deepEqual(target.patches, [{ agentProfiles: [{ id: "p", name: "Planner", provider: "claude" }], appendSystemPrompt: "Be brief." }]);

    await target.service.apply(target.paseo, await target.service.readBackup(result.backup!), [], null);
    assert.deepEqual(target.patches.at(-1), { agentProfiles: [], appendSystemPrompt: "" });
    assert.deepEqual(await target.readLabels(), [{ name: "plan", color: "sky" }, { name: "local", color: "teal" }], "a restore recolours labels back");
  });

  it("leaves Paseo alone when it is not selected", async () => {
    const target = await makeHost("target", [], {}, {}, { appendSystemPrompt: "" });
    const text = JSON.stringify({ format: "paseo-settings-transfer", formatVersion: 2, kind: "export", createdAt: "", paseo: { "system-prompt": { appendSystemPrompt: "x" } }, plugins: {} });
    const result = await target.service.apply(target.paseo, text, [], null);
    assert.deepEqual(result.paseo, { outcome: "skipped", detail: "Not selected.", restartForLabels: false });
    assert.deepEqual(target.patches, []);
  });
});

describe("the plugin list", () => {
  it("names and describes each plugin from its manifest, with the settings it has saved", async () => {
    const host = await makeHost("host", ["b", "a"], { "a/settings.json": { version: 1, values: { x: 1 } } });
    assert.deepEqual(await host.service.plugins(host.paseo), [
      { id: "a", name: "Plugin a", description: "What a does.", documents: ["settings"] },
      { id: "b", name: "Plugin b", description: "What b does.", documents: [] },
    ]);
  });
});

describe("backups", () => {
  it("keeps only the newest ones", async () => {
    const host = await makeHost("host", ["a"], {}, { backupsToKeep: 2 });
    for (let index = 0; index < 4; index += 1) await host.service.createBackup(host.paseo);
    const names = await readdir(path.join(host.home, "plugin-data", "settings-transfer", "backups"));
    assert.equal(names.length, 2);
    assert.deepEqual(
      (await host.service.listBackups()).map((backup) => backup.createdAt),
      ["2026-11-28T12:00:03.000Z", "2026-11-28T12:00:02.000Z"],
    );
  });

  it("refuses a settings file it cannot read, rather than back up without it", async () => {
    const host = await makeHost("host", ["a"], {});
    await mkdir(path.join(host.home, "plugin-settings", "a"), { recursive: true });
    await writeFile(path.join(host.home, "plugin-settings", "a", "settings.json"), "not json");
    await assert.rejects(host.service.createBackup(host.paseo), /is not a settings document/);
  });
});

describe("the transfer file", () => {
  it("saves an export and loads it back from the default path", async () => {
    const host = await makeHost("host", ["a"], { "a/settings.json": { version: 1, values: { x: 1 } } });
    const text = await host.service.exportText(host.paseo, ["a"]);
    const saved = await host.service.saveFile(text);
    assert.equal(saved, path.join(host.home, "plugin-data", "settings-transfer", "export.json"));
    assert.deepEqual(await host.service.loadFile(), { text, path: saved });
    await assert.rejects(host.service.saveFile("{}"), /not a Settings Transfer export/);
  });
});
