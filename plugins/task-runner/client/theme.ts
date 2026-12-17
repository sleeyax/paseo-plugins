import type { PluginTheme } from "@getpaseo/plugin";

export type FontSizes = { sm: number; base: number; code: number };

/** The sizes Settings → Appearance scales, or the panel's own compact sizes from an app before Paseo 0.21.0, which sends none. */
export function fontSizes(theme: PluginTheme): FontSizes {
  return {
    sm: theme.fontSize?.sm ?? 12,
    base: theme.fontSize?.base ?? 13,
    code: theme.fontSize?.code ?? 11,
  };
}
