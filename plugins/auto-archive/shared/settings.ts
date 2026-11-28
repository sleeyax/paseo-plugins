import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const WORKSPACE_KINDS = ["paseo_worktree", "worktree", "local_checkout", "directory"] as const;
export type WorkspaceKind = (typeof WORKSPACE_KINDS)[number];

/** `running` is left out: a workspace runs while an agent or a terminal works, and archiving stops both. */
export const WORKSPACE_STATUSES = ["done", "attention", "needs_input", "failed"] as const;
export type WorkspaceStatus = (typeof WORKSPACE_STATUSES)[number];

export const PROJECT_FILTER_MODES = ["exclude", "only"] as const;
export type ProjectFilterMode = (typeof PROJECT_FILTER_MODES)[number];

const count = (min: number) => z.number().int().min(min);

/** Every field has a default, so a document saved before a field existed still reads as `ready`. */
export const settingsSchema = z.object({
  autoSweep: z.boolean().default(false),
  idleDays: count(1).default(14),
  intervalMinutes: count(5).default(60),
  kinds: z.array(z.enum(WORKSPACE_KINDS)).default(["paseo_worktree"]),
  statuses: z.array(z.enum(WORKSPACE_STATUSES)).default(["done"]),
  includeBackground: z.boolean().default(false),
  skipPinned: z.boolean().default(true),
  projectFilter: z
    .object({
      mode: z.enum(PROJECT_FILTER_MODES),
      /** Keyed by project ID; the name is kept so a project the daemon has since forgotten can still be unticked. */
      projects: z.record(z.string(), z.string()),
    })
    .default({ mode: "exclude", projects: {} }),
  excludedLabels: z.array(z.string()).default([]),
  optOutLabel: z.string().default("keep"),
  gitCheckAllKinds: z.boolean().default(false),
  warningDays: count(0).default(3),
  historySize: count(0).default(50),
  stampMetadata: z.boolean().default(true),
});

export type Settings = z.output<typeof settingsSchema>;

export const settingsDocument = defineSettings({
  id: "settings",
  scope: "host",
  version: 1,
  schema: settingsSchema,
});

export const DEFAULT_SETTINGS: Settings = settingsSchema.parse({});

/** Trimmed, without empties or duplicates, so a stray comma or space never names a label. */
export function parseLabelList(text: string): string[] {
  return [...new Set(text.split(",").map((label) => label.trim()).filter(Boolean))];
}
