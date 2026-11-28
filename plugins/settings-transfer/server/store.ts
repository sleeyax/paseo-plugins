import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { documentSchema, PLUGIN_ID_PATTERN, SETTINGS_ID_PATTERN, type SettingsDocument } from "../shared/bundle.ts";
import type { PluginDocuments } from "./plan.ts";

/** Reads and writes other plugins' settings files the way Paseo's own settings store does. */
export function createSettingsStore(root: string) {
  const file = (pluginId: string, settingsId: string) => path.join(root, pluginId, `${settingsId}.json`);

  return {
    /** Throws on a file that is not a settings document, rather than leave it out of a backup. */
    async readAll(): Promise<Map<string, PluginDocuments>> {
      const stored = new Map<string, PluginDocuments>();
      for (const pluginId of await directoryNames(root)) {
        if (!PLUGIN_ID_PATTERN.test(pluginId)) continue;
        const documents = new Map<string, SettingsDocument>();
        for (const name of await fileNames(path.join(root, pluginId))) {
          const settingsId = name.endsWith(".json") ? name.slice(0, -".json".length) : null;
          if (!settingsId || !SETTINGS_ID_PATTERN.test(settingsId)) continue;
          documents.set(settingsId, await readDocument(file(pluginId, settingsId)));
        }
        stored.set(pluginId, documents);
      }
      return stored;
    },

    async write(pluginId: string, settingsId: string, document: SettingsDocument): Promise<void> {
      await writeAtomically(file(pluginId, settingsId), JSON.stringify(document));
    },

    /** Takes the plugin's directory along once it is empty, as it was before anything saved settings for it. */
    async deleteDocument(pluginId: string, settingsId: string): Promise<void> {
      await rm(file(pluginId, settingsId), { force: true });
      if ((await entriesOf(path.join(root, pluginId))).length === 0) await rm(path.join(root, pluginId), { recursive: true, force: true });
    },

    async deletePlugin(pluginId: string): Promise<void> {
      await rm(path.join(root, pluginId), { recursive: true, force: true });
    },
  };
}

export type SettingsStore = ReturnType<typeof createSettingsStore>;

async function readDocument(target: string): Promise<SettingsDocument> {
  const raw = await readFile(target, "utf8");
  try {
    return documentSchema.parse(JSON.parse(raw));
  } catch (error) {
    const reason = error instanceof z.ZodError ? z.prettifyError(error) : error instanceof Error ? error.message : String(error);
    throw new Error(`${target} is not a settings document: ${reason}`);
  }
}

/** Paseo's settings files are 0600 and replaced through a rename, so a reader never sees half a file. */
export async function writeAtomically(target: string, content: string): Promise<void> {
  await mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, content, { mode: 0o600 });
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function directoryNames(directory: string): Promise<string[]> {
  return (await entriesOf(directory)).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
}

async function fileNames(directory: string): Promise<string[]> {
  return (await entriesOf(directory)).filter((entry) => entry.isFile()).map((entry) => entry.name);
}

async function entriesOf(directory: string) {
  try {
    return await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

export function isMissing(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}
