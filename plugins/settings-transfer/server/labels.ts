import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { Label } from "../shared/paseo.ts";
import { isMissing, writeAtomically } from "./store.ts";

const catalogSchema = z.array(z.object({ name: z.string(), color: z.string() }));

/**
 * Reads and writes Paseo's workspace label catalog, since the SDK can neither read label colours nor create a label with one.
 * The daemon holds the catalog in memory, so a write only shows after a daemon restart, and any label change before then overwrites it.
 */
export function createLabelStore(home: string) {
  const file = path.join(home, "projects", "workspace-labels.json");
  const journal = path.join(home, "projects", "workspace-labels.transaction.json");

  return {
    async read(): Promise<Label[]> {
      try {
        return catalogSchema.parse(JSON.parse(await readFile(file, "utf8")));
      } catch (error) {
        if (isMissing(error)) return [];
        throw new Error(`${file} is not Paseo's label catalog: ${error instanceof Error ? error.message : String(error)}`);
      }
    },

    /** Why labels cannot be written now, or null when they can. */
    async blocked(): Promise<string | null> {
      try {
        await access(journal);
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
      // The daemon rolls an unfinished label change back on its next start, which would overwrite anything written now.
      return "Paseo has an unfinished label change. Restart the daemon, then import again to bring the labels over.";
    },

    async write(labels: readonly Label[]): Promise<void> {
      await writeAtomically(file, JSON.stringify(labels, null, 2));
    },
  };
}

export type LabelStore = ReturnType<typeof createLabelStore>;
