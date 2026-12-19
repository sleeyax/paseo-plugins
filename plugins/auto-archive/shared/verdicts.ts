import { z } from "zod";

export const skipReasonSchema = z.discriminatedUnion("code", [
  z.object({ code: z.literal("archiving") }),
  z.object({ code: z.literal("busy"), agent: z.string() }),
  z.object({ code: z.literal("dirty") }),
  z.object({ code: z.literal("unpushed"), commits: z.number() }),
  z.object({ code: z.literal("git_error"), message: z.string() }),
  /** Paseo itself refused the archive; each warning is a sentence, prefixed with the plugin's name when a plugin gave it. */
  z.object({ code: z.literal("blocked"), warnings: z.array(z.string()) }),
  z.object({ code: z.literal("status"), status: z.string() }),
  z.object({ code: z.literal("kind") }),
  z.object({ code: z.literal("background") }),
  z.object({ code: z.literal("pinned") }),
  z.object({ code: z.literal("project") }),
  z.object({ code: z.literal("label"), label: z.string() }),
  z.object({ code: z.literal("no_activity") }),
  z.object({ code: z.literal("recent"), idleDays: z.number() }),
]);
export type SkipReason = z.infer<typeof skipReasonSchema>;

/** The reasons no setting can turn off, because archiving past them can delete work. */
export const SAFETY_REASONS: ReadonlySet<SkipReason["code"]> = new Set(["archiving", "busy", "dirty", "unpushed", "git_error", "blocked"]);

export const workspaceSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  project: z.string(),
  branch: z.string().nullable(),
});
export type WorkspaceSummary = z.infer<typeof workspaceSummarySchema>;

export const verdictSchema = z.discriminatedUnion("kind", [
  /** Idle past the threshold and clear of every rule: the next sweep archives it. */
  workspaceSummarySchema.extend({ kind: z.literal("due"), idleDays: z.number() }),
  /** Clear of every rule, but idle for less than the threshold; `archivesAt` is when it turns due. */
  workspaceSummarySchema.extend({ kind: z.literal("upcoming"), idleDays: z.number(), archivesAt: z.string() }),
  workspaceSummarySchema.extend({ kind: z.literal("skipped"), reason: skipReasonSchema }),
]);
export type Verdict = z.infer<typeof verdictSchema>;

export function describeReason(reason: SkipReason): string {
  switch (reason.code) {
    case "archiving":
      return "Already being archived";
    case "busy":
      return `Agent "${reason.agent}" is still working`;
    case "dirty":
      return "Uncommitted changes";
    case "unpushed":
      return `${reason.commits} unpushed ${reason.commits === 1 ? "commit" : "commits"}`;
    case "git_error":
      return `Could not read git state: ${reason.message}`;
    case "blocked":
      return `Paseo would not archive it: ${reason.warnings.join(" ")}`;
    case "status":
      return `Status is ${reason.status.replace("_", " ")}`;
    case "kind":
      return "Workspace kind not swept";
    case "background":
      return "Background workspace";
    case "pinned":
      return "Pinned";
    case "project":
      return "Project excluded";
    case "label":
      return `Labelled "${reason.label}"`;
    case "no_activity":
      return "No activity time known";
    case "recent":
      return `Idle ${formatDays(reason.idleDays)}`;
  }
}

export function formatDays(days: number): string {
  if (days < 1) return "less than a day";
  const whole = Math.floor(days);
  return `${whole} ${whole === 1 ? "day" : "days"}`;
}
