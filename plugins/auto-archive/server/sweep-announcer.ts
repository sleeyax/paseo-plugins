import type { PluginNotifications } from "@getpaseo/plugin/server";
import type { RunResult } from "../shared/contracts.ts";

/** Paseo truncates a body past 500 characters; the list stops short of that so the count of the rest still shows. */
const BODY_BUDGET = 440;

/** Null on hosts before Paseo 0.18, which have no server-side notifications. */
export function notificationsOf(server: { notifications?: PluginNotifications }): PluginNotifications | null {
  return typeof server.notifications?.send === "function" ? server.notifications : null;
}

export function sweepNotification(archived: RunResult["archived"]): { title: string; body: string } | null {
  if (!archived.length) return null;
  const names: string[] = [];
  let length = 0;
  for (const entry of archived) {
    const name = `${entry.project} / ${entry.name}`;
    if (names.length && length + name.length > BODY_BUDGET) break;
    names.push(name);
    length += name.length + 2;
  }
  const rest = archived.length - names.length;
  return {
    title: `Auto-archived ${archived.length} workspace${archived.length === 1 ? "" : "s"}`,
    body: rest ? `${names.join(", ")} and ${rest} more` : names.join(", "),
  };
}

export interface SweepAnnouncerDeps {
  notifications: Pick<PluginNotifications, "send">;
  /** The Notify setting, read when the sweep ends. */
  enabled(): boolean;
  log(message: string): void;
}

/** Sends one notification per auto-sweep that archived something; `key` names the sweep, so a retry of it is deduplicated. */
export function createSweepAnnouncer({ notifications, enabled, log }: SweepAnnouncerDeps) {
  return async (run: RunResult, key: string): Promise<void> => {
    const content = enabled() ? sweepNotification(run.archived) : null;
    if (!content) return;
    try {
      const outcome = await notifications.send({ ...content, key });
      if (outcome.status === "rate_limited") log("Paseo rate-limited the auto-sweep notification");
    } catch (error) {
      log(`could not send the auto-sweep notification: ${String(error)}`);
    }
  };
}
