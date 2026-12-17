import type { PluginTheme } from "@getpaseo/plugin";

/** The host's colour tokens, which every part of the panel draws with. */
export type Colors = PluginTheme["colors"];

/**
 * Paseo's own design scale, mirrored so what this plugin draws itself measures the same as the host
 * components beside it. The host hands plugins colours and font sizes but no other metrics.
 */
export const spacing = { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24, 8: 32 } as const;
export const radius = { sm: 2, base: 4, md: 6, lg: 8, full: 9999 } as const;

/** Paseo centres its settings screens at this width rather than letting rows span the window. */
export const MAX_CONTENT_WIDTH = 720;

/** The review panel is wider than a settings screen, because its cards draw diffs whose lines would otherwise scroll sideways. */
export const MAX_PANEL_WIDTH = 1200;

/** `content` is for reading text such as the guide and Markdown, and `code` for monospace text such as diffs. */
export type FontSizes = { sm: number; base: number; lg: number; xl: number; content: number; code: number };

/** The sizes Settings → Appearance scales, or this plugin's own sizes from an app before 0.21.0, which sends none. */
export function fontSizes(theme: Pick<PluginTheme, "fontSize">): FontSizes {
  return {
    sm: theme.fontSize?.sm ?? 12,
    base: theme.fontSize?.base ?? 14,
    lg: theme.fontSize?.lg ?? 16,
    xl: theme.fontSize?.xl ?? 20,
    content: theme.fontSize?.content ?? 14,
    code: theme.fontSize?.code ?? 12,
  };
}

/** Paseo derives every text line height from its font size this way. */
export function leading(size: number): number {
  return Math.round(size * 1.4);
}

/**
 * `color` laid over `base` at `amount`, as an opaque hex colour: the host has no tokens for an added
 * or removed line's background, so they are tints of its status colours. A colour that is not hex
 * or `rgb()` leaves `base` as it is.
 */
export function tint(color: string, base: string, amount: number): string {
  const over = parseRgb(color);
  const under = parseRgb(base);
  if (over === null || under === null) return base;
  const channel = (index: 0 | 1 | 2) =>
    Math.round(under[index] + (over[index] - under[index]) * amount)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

/**
 * Whether `background` is a dark colour: its relative luminance is under 0.18, perceptual mid-grey.
 * One that cannot be read counts as dark, as Paseo's default theme is.
 */
export function isDark(background: string): boolean {
  const rgb = parseRgb(background);
  if (rgb === null) return true;
  const [r, g, b] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.18;
}

function parseRgb(value: string): [number, number, number] | null {
  const text = value.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(text)?.[1];
  if (hex !== undefined) {
    const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join("") : hex;
    return [0, 2, 4].map((start) => Number.parseInt(full.slice(start, start + 2), 16)) as [number, number, number];
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}
