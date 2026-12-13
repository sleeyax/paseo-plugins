import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";
import { historySchema, sweepSourceSchema } from "./history.ts";
import { skipReasonSchema, verdictSchema, workspaceSummarySchema } from "./verdicts.ts";

export const evaluationSchema = z.object({ at: z.string(), verdicts: z.array(verdictSchema) });
export type Evaluation = z.infer<typeof evaluationSchema>;

/** A worktree directory the daemon kept when it archived the workspace, such as one with uncommitted changes. */
export const directoryLeftBehindSchema = z.object({ path: z.string(), reason: z.string() });
export type DirectoryLeftBehind = z.infer<typeof directoryLeftBehindSchema>;

export const runResultSchema = z.object({
  at: z.string(),
  source: sweepSourceSchema,
  archived: z.array(workspaceSummarySchema.extend({ directoryLeftBehind: directoryLeftBehindSchema.nullable() })),
  skipped: z.array(workspaceSummarySchema.extend({ reason: skipReasonSchema })),
  failed: z.array(workspaceSummarySchema.extend({ error: z.string() })),
});
export type RunResult = z.infer<typeof runResultSchema>;

export const scheduleSchema = z.object({ nextSweepAt: z.string(), intervalMinutes: z.number() });
export type Schedule = z.infer<typeof scheduleSchema>;

export const activitySchema = z.enum(["idle", "evaluating", "archiving"]);
export type Activity = z.infer<typeof activitySchema>;

export const hostStateSchema = z.object({
  /** False until a hook, RPC or subscription has handed the plugin its Paseo API. */
  connected: z.boolean(),
  /** False on hosts before Paseo 0.18, which have no server-side notifications. */
  canNotify: z.boolean(),
  activity: activitySchema,
  /** Goes up each time an evaluation or archive finishes, successful or not, so a client can tell its own request is done. */
  sequence: z.number(),
  /** The auto-sweep timer; null while auto-sweep is off or the plugin has no Paseo API yet. */
  schedule: scheduleSchema.nullable(),
  evaluation: evaluationSchema.nullable(),
  lastRun: runResultSchema.nullable(),
  history: historySchema,
  /** The last evaluation or archive failure, cleared by the next success. */
  error: z.string().nullable(),
});
export type HostState = z.infer<typeof hostStateSchema>;

const done = z.object({ ok: z.literal(true) });

/** Sends the whole state on subscribe and again on every change. */
export const watchState = defineSubscription({ name: "auto-archive.watch", input: z.object({}), event: hostStateSchema });

/** Starts an evaluation without archiving; the result arrives through `watchState`. */
export const startPreview = defineRpc({ name: "auto-archive.preview", input: z.object({}), output: done });

/** Starts archiving these workspaces; the result arrives through `watchState` as `lastRun`. */
export const startArchive = defineRpc({
  name: "auto-archive.archive",
  input: z.object({ workspaceIds: z.array(z.string()).min(1) }),
  output: done,
});
