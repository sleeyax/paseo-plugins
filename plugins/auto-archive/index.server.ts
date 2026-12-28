import type { PluginServerContext } from "@getpaseo/plugin/server";
import { join } from "node:path";
import { checkWorktree } from "./server/git.ts";
import { createHistoryStore } from "./server/history-store.ts";
import { paseoHost } from "./server/paseo-host.ts";
import { dataDirectory } from "./server/paths.ts";
import { createSweepAnnouncer, notificationsOf } from "./server/sweep-announcer.ts";
import { Sweeper } from "./server/sweeper.ts";
import * as contracts from "./shared/contracts.ts";
import { PLUGIN_ID } from "./shared/identity.ts";
import { type Settings, settingsDocument } from "./shared/settings.ts";

const OK = { ok: true } as const;
const MINUTE_MS = 60_000;

export default function contribute(server: PluginServerContext) {
  const log = (message: string) => console.warn(`${PLUGIN_ID}: ${message}`);
  const settingsHandle = server.registerSettings(settingsDocument);

  let settings: Settings | null = null;

  const sweeper = new Sweeper({
    host: paseoHost(server.paseo),
    settings: () => settings,
    checkGit: checkWorktree,
    history: createHistoryStore(join(dataDirectory(), "archived.json"), log),
    log,
    now: () => Date.now(),
  });

  const notifications = notificationsOf(server);
  const announce = notifications && createSweepAnnouncer({ notifications, enabled: () => settings?.notify ?? false, log });

  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const removeSweeperListener = sweeper.onChange(notify);

  const state = (): contracts.HostState => ({
    canNotify: notifications !== null,
    schedule: schedule && { nextSweepAt: new Date(schedule.nextAt).toISOString(), intervalMinutes: schedule.intervalMinutes },
    ...sweeper.snapshot(),
  });

  /** Fills the badges without archiving; skipped when a sweep is already running, since that one evaluates too. */
  const refreshEvaluation = () => {
    if (!settings || sweeper.snapshot().activity !== "idle") return;
    void sweeper.preview();
  };

  // Turning auto-sweep on, or a restart, starts the clock: the first sweep comes one interval later.
  let timer: NodeJS.Timeout | null = null;
  let schedule: { intervalMinutes: number; nextAt: number } | null = null;
  const arm = (intervalMinutes: number) => {
    const nextAt = Date.now() + intervalMinutes * MINUTE_MS;
    schedule = { intervalMinutes, nextAt };
    timer = setTimeout(() => {
      arm(intervalMinutes);
      notify();
      void sweeper.autoSweep().then((run) => run && announce?.(run, `auto-sweep:${nextAt}`));
    }, intervalMinutes * MINUTE_MS);
  };
  const reschedule = () => {
    const interval = settings?.autoSweep ? settings.intervalMinutes : null;
    if (interval === (schedule?.intervalMinutes ?? null)) return;
    if (timer) clearTimeout(timer);
    timer = null;
    schedule = null;
    if (interval !== null) arm(interval);
  };

  const removeSettingsListener = settingsHandle.subscribe((next) => {
    if (next.status !== "ready") {
      log(`ignoring invalid settings: ${next.error}`);
      settings = null;
    } else {
      settings = next.values;
    }
    reschedule();
    refreshEvaluation();
    notify();
  });

  const loaded = (async () => {
    try {
      await sweeper.load();
      const current = await settingsHandle.read();
      if (current.status === "ready") settings ??= current.values;
      else log(`ignoring invalid settings: ${current.error}`);
      reschedule();
      refreshEvaluation();
      notify();
    } catch (error) {
      log(`could not load: ${String(error)}`);
    }
  })();

  // A handler that returns a promise closes the subscription when it settles, so this one returns nothing.
  server.handle(contracts.watchState, (_input, { push, signal }) => {
    const send = () => void push(state()).catch((error: unknown) => log(`could not push the state: ${String(error)}`));
    signal.addEventListener("abort", () => listeners.delete(send), { once: true });
    void loaded.then(() => {
      if (signal.aborted) return;
      listeners.add(send);
      send();
    });
  });

  server.handle(contracts.startPreview, async () => {
    await loaded;
    void sweeper.preview();
    return OK;
  });

  server.handle(contracts.startArchive, async ({ workspaceIds }) => {
    await loaded;
    void sweeper.archive(workspaceIds, "manual");
    return OK;
  });

  return () => {
    if (timer) clearTimeout(timer);
    removeSettingsListener();
    removeSweeperListener();
    listeners.clear();
  };
}
