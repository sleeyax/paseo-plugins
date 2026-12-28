import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { PresenceSnapshot } from "../shared/presence.ts";
import { toPresenceSnapshot } from "../shared/snapshot.ts";

export type PaseoApi = PluginServerContext["paseo"];

const WORKSPACE_PAGE_LIMIT = 50;
const AGENT_PAGE_LIMIT = 100;

export type DaemonState =
  | { status: "connecting" }
  | { status: "connected" }
  | { status: "failed"; error: string };

type Subscription = { release(): void };

/** Reads the presence through the plugin's own Paseo account, which Paseo connects before the plugin starts. */
export class DaemonReader {
  private state: DaemonState = { status: "connecting" };
  /** Empty until a list has asked the daemon to stream updates, and again after a failed read, which may have lost them. */
  private subscriptions: Subscription[] = [];
  private readonly paseo: PaseoApi;
  private readonly removeListeners: (() => void)[];

  constructor(paseo: PaseoApi, onUpdate: () => void) {
    this.paseo = paseo;
    this.removeListeners = [paseo.workspaces.subscribe(onUpdate), paseo.agents.subscribe(onUpdate)];
  }

  currentState(): DaemonState {
    return this.state;
  }

  /**
   * Lists rather than accumulating the update stream: the presence only needs a handful of fields,
   * and a list call keeps a missed or replayed event from drifting the counts.
   * The project list gives each workspace the `projectKey` its detail level is looked up by, and
   * lists a project with no workspace open so a detail level can be set on it.
   * A project list that fails fails the snapshot: without the keys, a hidden project would show.
   */
  async snapshot(): Promise<PresenceSnapshot | null> {
    try {
      const [workspaces, agents, projects] = await Promise.all([this.listWorkspaces(), this.listAgents(), this.paseo.projects.list()]);
      this.state = { status: "connected" };
      return toPresenceSnapshot(workspaces.entries, agents.entries, projects.projects);
    } catch (error) {
      this.release();
      this.state = { status: "failed", error: error instanceof Error ? error.message : String(error) };
      return null;
    }
  }

  stop(): void {
    this.removeListeners.forEach((remove) => remove());
    this.release();
  }

  private async listWorkspaces() {
    const page = { limit: WORKSPACE_PAGE_LIMIT };
    if (this.subscriptions.length > 0) return this.paseo.workspaces.list({ page });
    const result = await this.paseo.workspaces.list({ page, subscribe: {} });
    this.subscriptions.push(result.subscription);
    return result;
  }

  private async listAgents() {
    const options = { scope: "active" as const, page: { limit: AGENT_PAGE_LIMIT } };
    if (this.subscriptions.length > 0) return this.paseo.agents.list(options);
    const result = await this.paseo.agents.list({ ...options, subscribe: {} });
    this.subscriptions.push(result.subscription);
    return result;
  }

  private release(): void {
    this.subscriptions.forEach((subscription) => subscription.release());
    this.subscriptions = [];
  }
}
