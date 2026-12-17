import type { PluginTheme } from "@getpaseo/plugin";
import { fontSizes, leading } from "./theme.ts";

export function mutedText(theme: PluginTheme) {
  const { sm } = fontSizes(theme);
  return { color: theme.colors.foregroundMuted, fontSize: sm, lineHeight: leading(sm) } as const;
}

export function errorText(theme: PluginTheme) {
  return { ...mutedText(theme), color: theme.colors.statusDanger } as const;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
