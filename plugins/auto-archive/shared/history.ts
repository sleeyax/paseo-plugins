import { z } from "zod";
import { workspaceSummarySchema } from "./verdicts.ts";

export const sweepSourceSchema = z.enum(["auto", "manual"]);
export type SweepSource = z.infer<typeof sweepSourceSchema>;

export const historyEntrySchema = workspaceSummarySchema.extend({
  archivedAt: z.string(),
  idleDays: z.number(),
  source: sweepSourceSchema,
});
export type HistoryEntry = z.infer<typeof historyEntrySchema>;

/** Newest first. */
export const historySchema = z.array(historyEntrySchema);

export function withEntries(history: readonly HistoryEntry[], added: readonly HistoryEntry[], size: number): HistoryEntry[] {
  return [...[...added].reverse(), ...history].slice(0, size);
}
