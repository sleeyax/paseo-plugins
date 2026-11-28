import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { type Bundle, formatBundle, parseBundle } from "../shared/bundle.ts";
import type { BackupSummary } from "../shared/contracts.ts";
import { isMissing, writeAtomically } from "./store.ts";

const NAME_PATTERN = /^[\w-]+\.json$/;

/** Backups are bundles of kind `backup`, one file each, named after their creation time so names sort by age. */
export function createBackupStore(directory: string) {
  const file = (name: string) => {
    if (!NAME_PATTERN.test(name)) throw new Error(`Not a backup name: ${name}`);
    return path.join(directory, name);
  };

  const names = async (): Promise<string[]> => {
    try {
      return (await readdir(directory)).filter((name) => NAME_PATTERN.test(name)).sort().reverse();
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
  };

  return {
    /** Newest first; files that do not parse as a backup are left out. */
    async list(): Promise<BackupSummary[]> {
      const summaries = await Promise.all(
        (await names()).map(async (name): Promise<BackupSummary | null> => {
          const parsed = parseBundle(await readFile(file(name), "utf8"));
          if ("error" in parsed || parsed.bundle.kind !== "backup") return null;
          const { createdAt, reason = "manual", plugins } = parsed.bundle;
          return { name, createdAt, reason, pluginCount: Object.keys(plugins).length };
        }),
      );
      return summaries.filter((summary): summary is BackupSummary => summary !== null);
    },

    read: (name: string): Promise<string> => readFile(file(name), "utf8"),

    async save(bundle: Bundle): Promise<string> {
      const name = `${bundle.createdAt.replace(/[:.]/g, "-")}.json`;
      await writeAtomically(file(name), formatBundle(bundle));
      return name;
    },

    async remove(name: string): Promise<void> {
      await rm(file(name), { force: true });
    },

    /** Keeps the newest `keep` backups; 0 keeps them all. */
    async prune(keep: number): Promise<void> {
      if (keep <= 0) return;
      for (const name of (await names()).slice(keep)) await rm(file(name), { force: true });
    },
  };
}

export type BackupStore = ReturnType<typeof createBackupStore>;
