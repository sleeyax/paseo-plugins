import type { Activity, Evaluation, HostState, RunResult } from "../shared/contracts.ts";
import { type HistoryEntry, type SweepSource, withEntries } from "../shared/history.ts";
import { METADATA_PREFIX } from "../shared/identity.ts";
import type { Settings } from "../shared/settings.ts";
import { describeReason, type Verdict } from "../shared/verdicts.ts";
import {
  agentsByWorkspace,
  DAY_MS,
  type GitState,
  gitReason,
  lastActivityMs,
  needsGitCheck,
  safetyReason,
  screen,
  summaryOf,
  verdictOf,
  type WorkspaceSnapshot,
} from "./evaluate.ts";
import type { HistoryStore } from "./history-store.ts";
import type { ArchiveOutcome, Host } from "./paseo-host.ts";

export interface SweeperDeps {
  /** Null until the plugin has been handed a Paseo API. */
  host(): Host | null;
  /** Null while the saved settings are invalid. */
  settings(): Settings | null;
  checkGit(directory: string | undefined): Promise<GitState>;
  history: HistoryStore;
  log(message: string): void;
  now(): number;
}

export type SweeperState = Pick<HostState, "activity" | "sequence" | "evaluation" | "lastRun" | "history" | "error">;

/** Git checks running at once: enough to keep a sweep short without flooding the host with processes. */
const GIT_CONCURRENCY = 4;

export class SweepBusyError extends Error {
  constructor() {
    super("A sweep is running. Try again when it finishes.");
  }
}

/** Evaluates and archives workspaces, one operation at a time. */
export class Sweeper {
  private activity: Activity = "idle";
  private sequence = 0;
  private running: Promise<void> | null = null;
  private evaluation: Evaluation | null = null;
  private lastRun: RunResult | null = null;
  private history: HistoryEntry[] = [];
  private error: string | null = null;
  /** The last skip reason logged per workspace, so an hourly sweep logs a reason once rather than every hour. */
  private loggedSkips = new Map<string, string>();
  private readonly listeners = new Set<() => void>();

  private readonly deps: SweeperDeps;

  constructor(deps: SweeperDeps) {
    this.deps = deps;
  }

  async load(): Promise<void> {
    this.history = await this.deps.history.load();
    this.notify();
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  snapshot(): SweeperState {
    return { activity: this.activity, sequence: this.sequence, evaluation: this.evaluation, lastRun: this.lastRun, history: this.history, error: this.error };
  }

  /** Joins an evaluation already running; refuses while archiving. */
  preview(): Promise<void> {
    if (this.activity === "evaluating" && this.running) return this.running;
    return this.exclusive("evaluating", () => this.evaluate());
  }

  archive(workspaceIds: readonly string[], source: SweepSource): Promise<void> {
    return this.exclusive("archiving", async () => {
      await this.archiveNow(workspaceIds, source);
      await this.evaluate();
    });
  }

  /** The timer's sweep: skipped, not queued, when another operation is running. Resolves to its archive run, or null when it archived nothing. */
  async autoSweep(): Promise<RunResult | null> {
    if (this.activity !== "idle") {
      this.deps.log("skipping a scheduled sweep because another sweep is running");
      return null;
    }
    let run: RunResult | null = null;
    await this.exclusive("archiving", async () => {
      const evaluation = await this.evaluate();
      const due = evaluation.verdicts.filter((verdict) => verdict.kind === "due").map((verdict) => verdict.id);
      if (!due.length) return;
      run = await this.archiveNow(due, "auto");
      await this.evaluate();
    });
    return run;
  }

  /** Throws synchronously when busy, so an RPC can refuse without waiting for the work it starts. */
  private exclusive(activity: Exclude<Activity, "idle">, work: () => Promise<unknown>): Promise<void> {
    if (this.activity !== "idle") throw new SweepBusyError();
    this.activity = activity;
    this.notify();
    const run = (async () => {
      try {
        await work();
        this.error = null;
      } catch (error) {
        this.error = error instanceof Error ? error.message : String(error);
        this.deps.log(`sweep failed: ${this.error}`);
      } finally {
        this.activity = "idle";
        this.sequence += 1;
        this.running = null;
        this.notify();
      }
    })();
    this.running = run;
    return run;
  }

  private requireHostAndSettings(): { host: Host; settings: Settings } {
    const host = this.deps.host();
    if (!host) throw new Error("Not connected to Paseo yet.");
    const settings = this.deps.settings();
    if (!settings) throw new Error("The saved settings are invalid. Fix or reset them first.");
    return { host, settings };
  }

  private async evaluate(): Promise<Evaluation> {
    const { host, settings } = this.requireHostAndSettings();
    const [workspaces, agents] = await Promise.all([host.listWorkspaces(), host.listAgents()]);
    const grouped = agentsByWorkspace(workspaces, agents);
    const now = this.deps.now();
    const verdicts = await mapLimited(workspaces, GIT_CONCURRENCY, async (workspace) => {
      const screening = screen(workspace, grouped.get(workspace.id) ?? [], settings, now);
      const git = screening.kind === "eligible" && screening.needsGitCheck ? await this.deps.checkGit(workspace.workspaceDirectory) : null;
      return verdictOf(workspace, screening, settings, git);
    });
    this.logSkips(verdicts);
    this.evaluation = { at: new Date(now).toISOString(), verdicts: verdicts.sort(byUrgency) };
    this.notify();
    return this.evaluation;
  }

  /** Archives what still clears the safety rules on a fresh read; settings are not re-applied, because the user or the evaluation already chose. */
  private async archiveNow(workspaceIds: readonly string[], source: SweepSource): Promise<RunResult> {
    const { host, settings } = this.requireHostAndSettings();
    const [workspaces, agents] = await Promise.all([host.listWorkspaces(), host.listAgents()]);
    const byId = new Map(workspaces.map((workspace) => [workspace.id, workspace]));
    const grouped = agentsByWorkspace(workspaces, agents);
    const result: RunResult = { at: "", source, archived: [], skipped: [], failed: [] };
    const added: HistoryEntry[] = [];

    for (const id of workspaceIds) {
      const workspace = byId.get(id);
      if (!workspace) {
        result.failed.push({ id, name: id, project: "", branch: null, error: "It no longer exists." });
        continue;
      }
      const summary = summaryOf(workspace);
      const workspaceAgents = grouped.get(id) ?? [];
      const reason =
        safetyReason(workspace, workspaceAgents) ??
        (needsGitCheck(workspace, settings) ? gitReason(await this.deps.checkGit(workspace.workspaceDirectory)) : null);
      if (reason) {
        this.deps.log(`not archiving ${label(workspace)}: ${describeReason(reason)}`);
        result.skipped.push({ ...summary, reason });
        continue;
      }
      const archivedAt = new Date(this.deps.now()).toISOString();
      const idleDays = idleDaysOf(workspace, workspaceAgents, this.deps.now());
      const stamped = settings.stampMetadata && (await this.stamp(host, workspace, archivedAt, idleDays));
      let outcome: ArchiveOutcome;
      try {
        outcome = await host.archive(id);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.deps.log(`could not archive ${label(workspace)}: ${message}`);
        result.failed.push({ ...summary, error: message });
        if (stamped) await this.unstamp(host, workspace);
        continue;
      }
      if (!outcome.archived) {
        const reason = { code: "blocked", warnings: outcome.warnings } as const;
        this.deps.log(`not archiving ${label(workspace)}: ${describeReason(reason)}`);
        result.skipped.push({ ...summary, reason });
        if (stamped) await this.unstamp(host, workspace);
        continue;
      }
      const { directoryLeftBehind } = outcome;
      this.deps.log(`archived ${label(workspace)} after ${Math.floor(idleDays)} idle days (${source} sweep)`);
      if (directoryLeftBehind) this.deps.log(`kept the directory of ${label(workspace)} at ${directoryLeftBehind.path}: ${directoryLeftBehind.reason}`);
      result.archived.push({ ...summary, directoryLeftBehind });
      added.push({ ...summary, archivedAt, idleDays, source });
    }

    result.at = new Date(this.deps.now()).toISOString();
    this.lastRun = result;
    if (added.length) {
      this.history = withEntries(this.history, added, settings.historySize);
      await this.deps.history.save(this.history).catch((error: unknown) => this.deps.log(`could not save the history: ${String(error)}`));
    }
    this.notify();
    return result;
  }

  /** A failed stamp only loses the record, so it never stops the archive. */
  private async stamp(host: Host, workspace: WorkspaceSnapshot, archivedAt: string, idleDays: number): Promise<boolean> {
    try {
      await host.setMetadata(workspace.id, { [`${METADATA_PREFIX}archivedAt`]: archivedAt, [`${METADATA_PREFIX}idleDays`]: Math.floor(idleDays) });
      return true;
    } catch (error) {
      this.deps.log(`could not stamp ${label(workspace)}: ${String(error)}`);
      return false;
    }
  }

  /** Takes the stamp back off a workspace that stayed, since it says the workspace was archived. */
  private async unstamp(host: Host, workspace: WorkspaceSnapshot): Promise<void> {
    try {
      await host.setMetadata(workspace.id, { [`${METADATA_PREFIX}archivedAt`]: null, [`${METADATA_PREFIX}idleDays`]: null });
    } catch (error) {
      this.deps.log(`could not remove the stamp from ${label(workspace)}: ${String(error)}`);
    }
  }

  private logSkips(verdicts: readonly Verdict[]): void {
    const seen = new Set<string>();
    for (const verdict of verdicts) {
      seen.add(verdict.id);
      if (verdict.kind !== "skipped" || verdict.reason.code === "recent") {
        this.loggedSkips.delete(verdict.id);
        continue;
      }
      const reason = describeReason(verdict.reason);
      if (this.loggedSkips.get(verdict.id) === reason) continue;
      this.loggedSkips.set(verdict.id, reason);
      this.deps.log(`skipping ${verdict.project}/${verdict.name}: ${reason}`);
    }
    for (const id of this.loggedSkips.keys()) if (!seen.has(id)) this.loggedSkips.delete(id);
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}

function label(workspace: WorkspaceSnapshot): string {
  return `${workspace.projectDisplayName}/${workspace.name}`;
}

function idleDaysOf(workspace: WorkspaceSnapshot, agents: Parameters<typeof lastActivityMs>[1], now: number): number {
  const last = lastActivityMs(workspace, agents);
  return last === null ? 0 : Math.max(0, (now - last) / DAY_MS);
}

const URGENCY: Record<Verdict["kind"], number> = { due: 0, upcoming: 1, skipped: 2 };

function byUrgency(left: Verdict, right: Verdict): number {
  const rank = URGENCY[left.kind] - URGENCY[right.kind];
  if (rank) return rank;
  if (left.kind !== "skipped" && right.kind !== "skipped") return right.idleDays - left.idleDays;
  return `${left.project}/${left.name}`.localeCompare(`${right.project}/${right.name}`);
}

async function mapLimited<Item, Result>(items: readonly Item[], limit: number, map: (item: Item) => Promise<Result>): Promise<Result[]> {
  const results = new Array<Result>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await map(items[index]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
