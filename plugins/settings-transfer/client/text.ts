import type { PluginTheme } from "@getpaseo/plugin";
import { fontSize, leading } from "./theme.ts";

export function mutedText(theme: PluginTheme) {
  return { color: theme.colors.foregroundMuted, fontSize: fontSize.sm, lineHeight: leading(fontSize.sm) } as const;
}

export function errorText(theme: PluginTheme) {
  return { ...mutedText(theme), color: theme.colors.statusDanger } as const;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
