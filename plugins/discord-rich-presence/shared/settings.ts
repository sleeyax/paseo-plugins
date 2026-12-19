import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import {
  DEFAULT_SETTINGS,
  type DetailLevel,
  type KnownProject,
  type PresenceSettings,
  type PresenceSnapshot,
  type Project,
  type ProjectDetailLevels,
} from "./presence.ts";

/** Discord application ids are snowflakes. */
const APPLICATION_ID = /^\d{17,20}$/;

const DetailLevelSchema = z.enum(["detailed", "projects", "hidden"]);

/** Every field has a default, so unsaved settings read as `DEFAULT_SETTINGS`. */
export const settingsDocument = defineSettings({
  id: "settings",
  scope: "host",
  version: 2,
  // Version 1 keyed `projectDetailLevels` by root path. `migrate` gets no project list to look keys up in, so those entries stay: `levelSetOn` still reads them, and the settings screen moves them with `withProjectKeys`.
  migrate: (values) => values,
  schema: z.object({
    enabled: z.boolean().default(DEFAULT_SETTINGS.enabled),
    applicationId: z.string().regex(APPLICATION_ID).nullable().default(DEFAULT_SETTINGS.applicationId),
    defaultDetailLevel: DetailLevelSchema.default(DEFAULT_SETTINGS.defaultDetailLevel),
    projectDetailLevels: z
      .record(z.string().min(1), z.object({ displayName: z.string(), level: DetailLevelSchema }))
      .default(DEFAULT_SETTINGS.projectDetailLevels),
  }) satisfies z.ZodType<PresenceSettings>,
});

/** A pasted id arrives with whatever whitespace came along. */
export function coerceApplicationId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return APPLICATION_ID.test(trimmed) ? trimmed : null;
}

/** A null level drops the entry, so the project goes back to following the default. Either way the entry version 1 kept under its root path goes, or it would still apply. */
export function withProjectDetailLevel(
  settings: PresenceSettings,
  project: Pick<KnownProject, "key" | "rootPath" | "displayName">,
  level: DetailLevel | null,
): PresenceSettings {
  const others = { ...settings.projectDetailLevels };
  delete others[project.key];
  if (project.rootPath !== null) delete others[project.rootPath];
  return {
    ...settings,
    projectDetailLevels:
      level === null ? others : { ...others, [project.key]: { displayName: project.displayName, level } },
  };
}

/** The levels with every entry still under a known project's root path moved to its key; the same object when nothing moves. */
export function withProjectKeys(levels: ProjectDetailLevels, projects: readonly Project[]): ProjectDetailLevels {
  let moved: ProjectDetailLevels | null = null;
  for (const project of projects) {
    if (project.key === project.rootPath || !Object.hasOwn(levels, project.rootPath)) continue;
    moved ??= { ...levels };
    moved[project.key] ??= levels[project.rootPath]!;
    delete moved[project.rootPath];
  }
  return moved ?? levels;
}

/**
 * Every project the daemon has registered, so a level can be set on one that is not running.
 * The saved settings only contribute a name for a project the daemon has since forgotten, which
 * is what keeps a level assigned to it undoable.
 */
export function knownProjects(
  levels: ProjectDetailLevels,
  snapshot: PresenceSnapshot,
): KnownProject[] {
  const registered: Project[] = [
    ...snapshot.workspaces.flatMap((workspace) =>
      workspace.projectKey === null
        ? []
        : [{ key: workspace.projectKey, rootPath: workspace.projectRootPath, displayName: workspace.projectDisplayName }],
    ),
    ...snapshot.projects,
  ];
  const saved = Object.entries(withProjectKeys(levels, registered));
  const rows = new Map<string, { rootPath: string | null; displayName: string }>();
  for (const [key, project] of saved) rows.set(key, { rootPath: null, displayName: project.displayName });
  for (const project of registered) rows.set(project.key, { rootPath: project.rootPath, displayName: project.displayName });

  const savedLevels = new Map(saved.map(([key, project]) => [key, project.level] as const));
  return [...rows]
    .map(([key, row]) => ({ key, ...row, level: savedLevels.get(key) ?? null }))
    .sort((left, right) => left.displayName.localeCompare(right.displayName));
}
