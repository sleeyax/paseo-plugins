import type { PluginTheme } from "@getpaseo/plugin";
import { Platform } from "react-native";

/** The host hands plugins colours and font sizes but no other metrics, so Paseo's scale is restated here. */
export const spacing = { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24 } as const;
export const radius = { md: 6, lg: 8 } as const;
export const iconSize = { sm: 14, md: 16, lg: 20 } as const;
/** Large enough to hit with a thumb, since running commands from a phone is the main use. */
export const touchTarget = 44;

export const monospace = Platform.select({ ios: "Menlo", default: "monospace" });

export type FontSizes = { sm: number; base: number; lg: number; code: number };

/** The sizes Settings → Appearance scales, or Paseo's defaults from an app before 0.21.0, which sends none. */
export function fontSizes(theme: PluginTheme): FontSizes {
  return {
    sm: theme.fontSize?.sm ?? 12,
    base: theme.fontSize?.base ?? 14,
    lg: theme.fontSize?.lg ?? 16,
    code: theme.fontSize?.code ?? 12,
  };
}

export function leading(size: number): number {
  return Math.round(size * 1.4);
}
