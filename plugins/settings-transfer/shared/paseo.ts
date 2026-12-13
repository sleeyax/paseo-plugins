import type { JsonObject } from "./bundle.ts";

/** Paseo's own settings, grouped the way the export and the preview offer them. */
export const PASEO_CATEGORIES = ["labels", "agent-profiles", "terminal-profiles", "providers", "agents", "metadata-generation", "system-prompt", "daemon"] as const;
export type PaseoCategory = (typeof PASEO_CATEGORIES)[number];

/** Each category's entries: label name to colour, profile or provider ID to its settings, or config path to value. */
export type PaseoValues = Partial<Record<PaseoCategory, JsonObject>>;

export const PASEO_CATEGORY_INFO: Record<PaseoCategory, { name: string; hint: string | null }> = {
  labels: { name: "Labels", hint: null },
  "agent-profiles": { name: "Agent profiles", hint: null },
  "terminal-profiles": { name: "Terminal profiles", hint: null },
  providers: { name: "Providers", hint: "Whether each is on, its order, models and options; never its command or environment." },
  agents: { name: "Agent restarts", hint: "Resume on startup, the resume prompt, and idle runtime cleanup." },
  "metadata-generation": { name: "Metadata generation", hint: "Its providers and instructions." },
  "system-prompt": { name: "Appended system prompt", hint: null },
  daemon: { name: "Daemon switches", hint: "Auto-archive after merge, terminal agent hooks, agent tools and each tool group, and usage tracking." },
};

export type ConfigSettingCategory = "agents" | "metadata-generation" | "system-prompt" | "daemon";

/** Dotted paths into Paseo's daemon config that `config.patch` writes and the daemon applies without a restart. */
export const CONFIG_SETTINGS: Record<ConfigSettingCategory, readonly string[]> = {
  agents: ["resumeOnStartup", "resumePrompt", "idleRuntimeCleanup"],
  "metadata-generation": ["metadataGeneration.providers", "metadataGeneration.instructions"],
  "system-prompt": ["appendSystemPrompt"],
  daemon: [
    "autoArchiveAfterMerge",
    "enableTerminalAgentHooks",
    "tools.enabled",
    "tools.groups.orchestration",
    "tools.groups.schedules",
    "tools.groups.changeRequests",
    "tools.groups.browser",
    "usage.enabled",
  ],
};

/** Daemon config paths Paseo 0.19.0 renamed, which exports and backups from before it still carry. */
const RENAMED_CONFIG_SETTINGS: Readonly<Record<string, string>> = {
  "mcp.injectIntoAgents": "tools.enabled",
  "browserTools.enabled": "tools.groups.browser",
};

/** Moves each renamed daemon setting to its current path; one already at its current path wins. */
export function withCurrentConfigPaths(values: PaseoValues): PaseoValues {
  const daemon = values.daemon;
  if (!daemon) return values;
  const entries = Object.entries(daemon).flatMap(([key, value]) => {
    const current = RENAMED_CONFIG_SETTINGS[key];
    if (current === undefined) return [[key, value] as const];
    return Object.hasOwn(daemon, current) ? [] : [[current, value] as const];
  });
  return { ...values, daemon: Object.fromEntries(entries) };
}

export function isConfigSettingCategory(category: PaseoCategory): category is ConfigSettingCategory {
  return Object.hasOwn(CONFIG_SETTINGS, category);
}

/** Categories that replacing or restoring may remove entries from; labels and single settings only ever change. */
export const REMOVABLE_CATEGORIES: ReadonlySet<PaseoCategory> = new Set(["agent-profiles", "terminal-profiles", "providers"]);

/** A provider's launch command and environment hold host paths and API keys. */
export const PROVIDER_FIELDS_KEPT_LOCAL = ["command", "env"] as const;

export const LABEL_COLORS = ["violet", "sky", "emerald", "orange", "pink", "indigo", "teal", "red", "amber", "blue"] as const;
export type LabelColor = (typeof LABEL_COLORS)[number];

export interface Label {
  name: string;
  color: string;
}

/** Paseo's own label name rules: whitespace runs collapse, and names that differ only in case are the same label. */
export function normalizeLabelName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

export function labelKey(name: string): string {
  return normalizeLabelName(name).toLowerCase();
}
