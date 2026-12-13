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
  notify: z.boolean().default(true),
  kinds: z.array(z.enum(WORKSPACE_KINDS)).default(["paseo_worktree"]),
  statuses: z.array(z.enum(WORKSPACE_STATUSES)).default(["done"]),
  includeBackground: z.boolean().default(false),
  skipPinned: z.boolean().default(true),
  projectFilter: z
    .object({
      mode: z.enum(PROJECT_FILTER_MODES),
      /** Keyed by `filterKeyOf`; the name is kept so a project the daemon has since forgotten can still be unticked. */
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
  version: 2,
  schema: settingsSchema,
  // Version 1 keyed the project filter by project ID. `migrate` gets no Paseo API to list projects with, so those entries stay: `isListed` still matches them, and the settings screen moves them with `withProjectKeys`.
  migrate: (values) => values,
});

export const DEFAULT_SETTINGS: Settings = settingsSchema.parse({});

export type ProjectIdentity = { projectId: string; projectKey?: string | null };

/** A project ID differs on every host, so the filter stores the projectKey, which a project with a git remote shares across hosts; daemons that send no projectKey fall back to the ID. */
export function filterKeyOf(project: ProjectIdentity): string {
  return project.projectKey || project.projectId;
}

/** Whether the filter lists the project, under its key or under the project ID a version 1 document stored. */
export function isListed(projects: Readonly<Record<string, string>>, project: ProjectIdentity): boolean {
  return Object.hasOwn(projects, filterKeyOf(project)) || Object.hasOwn(projects, project.projectId);
}

/** The filter with every entry still keyed by a known project's ID moved to its key; the same object when nothing moves. */
export function withProjectKeys(projects: Record<string, string>, known: readonly ProjectIdentity[]): Record<string, string> {
  let moved: Record<string, string> | null = null;
  for (const project of known) {
    const key = filterKeyOf(project);
    if (key === project.projectId || !Object.hasOwn(projects, project.projectId)) continue;
    moved ??= { ...projects };
    moved[key] ??= projects[project.projectId]!;
    delete moved[project.projectId];
  }
  return moved ?? projects;
}

/** Trimmed, without empties or duplicates, so a stray comma or space never names a label. */
export function parseLabelList(text: string): string[] {
  return [...new Set(text.split(",").map((label) => label.trim()).filter(Boolean))];
}
