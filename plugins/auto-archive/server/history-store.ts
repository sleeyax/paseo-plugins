import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { historySchema, type HistoryEntry } from "../shared/history.ts";

export interface HistoryStore {
  load(): Promise<HistoryEntry[]>;
  save(history: readonly HistoryEntry[]): Promise<void>;
}

/** The recently auto-archived workspaces in one JSON file, newest first. */
export function createHistoryStore(file: string, log: (message: string) => void): HistoryStore {
  return {
    async load() {
      let text: string;
      try {
        text = await readFile(file, "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") log(`could not read ${file}: ${String(error)}`);
        return [];
      }
      const parsed = historySchema.safeParse(safeJson(text));
      if (!parsed.success) {
        log(`ignoring unreadable ${file}`);
        return [];
      }
      return parsed.data;
    },
    async save(history) {
      await mkdir(path.dirname(file), { recursive: true });
      const temporary = `${file}.${process.pid}.tmp`;
      await writeFile(temporary, JSON.stringify(history, null, 2));
      await rename(temporary, file);
    },
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
