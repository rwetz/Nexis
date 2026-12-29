// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

/**
 * Colour facts about a theme, for finding one by colour in the Theme Browser:
 * the accent's hue in OKLCH (perceptual, so "blue" and "teal" split where the
 * eye splits them), the hue family a chip filters on, how close a theme is to
 * a hue picked on the wheel, and the colours a preview tile blends.
 *
 * Read from the theme's own colours, not from a hand-kept table, so a theme
 * added later (or one the user made) lands in the right family with nothing
 * to update.
 */

import type { Theme, ThemeColors } from "./types";

export type Oklch = { l: number; c: number; h: number };
export type Mode = "dark" | "light";

/** "#rgb", "#rrggbb", "#rrggbbaa", "rgb()" or "rgba()" as 0..1 sRGB; null for anything else. */
export function parseColor(value: string | undefined): [number, number, number] | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(v);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split("").map((ch) => ch + ch).join("");
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(v);
  if (rgb) return [rgb[1], rgb[2], rgb[3]].map((n) => Math.min(255, Number(n)) / 255) as [number, number, number];
  return null;
}

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** sRGB (0..1) to OKLCH, hue in degrees 0..360. */
export function toOklch([r, g, b]: [number, number, number]): Oklch {
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const h = (Math.atan2(B, A) * 180) / Math.PI;
  return { l: L, c: Math.hypot(A, B), h: h < 0 ? h + 360 : h };
}

export function oklchOf(value: string | undefined): Oklch | null {
  const rgb = parseColor(value);
  return rgb ? toOklch(rgb) : null;
}

/** Shortest way round the wheel between two hues, 0..180. */
export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Below this chroma a colour reads as grey, whatever its hue says. */
export const NEUTRAL_CHROMA = 0.04;

export type HueFamily = "red" | "orange" | "yellow" | "green" | "teal" | "blue" | "violet" | "pink" | "neutral";

/** The families, in wheel order, with the OKLCH hue each starts at. */
export const HUE_FAMILIES: readonly { id: Exclude<HueFamily, "neutral">; label: string; from: number; swatch: string }[] = [
  { id: "red", label: "Red", from: 15, swatch: "oklch(0.64 0.21 28)" },
  { id: "orange", label: "Orange", from: 45, swatch: "oklch(0.72 0.17 58)" },
  { id: "yellow", label: "Yellow", from: 75, swatch: "oklch(0.84 0.16 95)" },
  { id: "green", label: "Green", from: 115, swatch: "oklch(0.72 0.17 145)" },
  { id: "teal", label: "Teal", from: 165, swatch: "oklch(0.74 0.12 190)" },
  { id: "blue", label: "Blue", from: 215, swatch: "oklch(0.66 0.16 255)" },
  { id: "violet", label: "Violet", from: 275, swatch: "oklch(0.64 0.19 298)" },
  { id: "pink", label: "Pink", from: 315, swatch: "oklch(0.72 0.17 350)" },
];

export function hueFamily(color: Oklch | null): HueFamily {
  if (!color || color.c < NEUTRAL_CHROMA) return "neutral";
  // Pink wraps past 360 into the reds' first few degrees.
  const h = color.h < HUE_FAMILIES[0].from ? color.h + 360 : color.h;
  let family: HueFamily = "pink";
  for (const f of HUE_FAMILIES) if (h >= f.from) family = f.id;
  return family;
}

export function variantColors(theme: Theme, mode: Mode): ThemeColors | undefined {
  return (theme.variants[mode] ?? theme.variants.dark ?? theme.variants.light)?.colors;
}

/** The accent the app shows for a theme: `ring` when it has its own, else `primary` (as applyTheme's brandOf). */
export function themeAccent(theme: Theme, mode: Mode): string | undefined {
  const c = variantColors(theme, mode);
  return c?.ring ?? c?.primary;
}

export type ThemeColorFacts = {
  accent: Oklch | null;
  family: HueFamily;
  /** The hue the surfaces lean toward, when they lean at all (the gradient themes' deep end). */
  surfaceHue: number | null;
};

export function themeColorFacts(theme: Theme, mode: Mode): ThemeColorFacts {
  const accent = oklchOf(themeAccent(theme, mode));
  const c = variantColors(theme, mode);
  const surface = oklchOf(c?.card ?? c?.background);
  return {
    accent,
    family: hueFamily(accent),
    surfaceHue: surface && surface.c > 0.012 ? surface.h : null,
  };
}

/**
 * How well a theme answers a hue picked on the wheel, 0 (exact) and up. The
 * accent counts most; a theme whose surfaces lean that way also answers, a
 * little further off; a grey accent is last.
 */
export function hueMatch(facts: ThemeColorFacts, hue: number): number {
  const byAccent = facts.accent && facts.accent.c >= NEUTRAL_CHROMA ? hueDistance(facts.accent.h, hue) : 360;
  const bySurface = facts.surfaceHue === null ? 360 : hueDistance(facts.surfaceHue, hue) + 25;
  return Math.min(byAccent, bySurface);
}

/**
 * The colours a preview blends, every one the theme's own: its background
 * and card, its accent, and a second colour. That is the surfaces' hue lifted
 * to a visible strength when they lean toward one (Sakura Pond's teal water
 * under its pink), otherwise the terminal colour nearest the accent's
 * neighbourhood, so a one-accent theme still shows two related colours
 * instead of one flat wash.
 */
export function previewColors(theme: Theme, mode: Mode): { background: string; card: string; accent: string; second: string } {
  const c = variantColors(theme, mode);
  const background = c?.background ?? "var(--background)";
  const card = c?.card ?? background;
  const accent = themeAccent(theme, mode) ?? "var(--primary)";
  const facts = themeColorFacts(theme, mode);
  const lift = mode === "dark" ? 0.5 : 0.7;
  if (facts.surfaceHue !== null && (!facts.accent || hueDistance(facts.surfaceHue, facts.accent.h) > 30)) {
    return { background, card, accent, second: `oklch(${lift} 0.11 ${facts.surfaceHue.toFixed(1)})` };
  }
  const ansi = (theme.variants[mode] ?? theme.variants.dark ?? theme.variants.light)?.terminal?.ansi ?? [];
  let best: { color: string; score: number } | null = null;
  if (facts.accent) {
    for (const color of ansi.slice(1, 7).concat(ansi.slice(9, 15))) {
      const o = oklchOf(color);
      if (!o || o.c < 0.06) continue;
      const d = hueDistance(o.h, facts.accent.h);
      if (d < 25) continue; // the accent again
      const score = Math.abs(d - 55) - o.c * 40; // a neighbour, and a vivid one
      if (!best || score < best.score) best = { color, score };
    }
  }
  const second =
    best?.color ??
    (facts.accent ? `oklch(${lift} ${Math.max(0.08, facts.accent.c * 0.8).toFixed(3)} ${((facts.accent.h + 50) % 360).toFixed(1)})` : card);
  return { background, card, accent, second };
}

/** A CSS background for a preview tile: the theme's surfaces with its two colours glowing through. */
export function previewBackground(theme: Theme, mode: Mode): string {
  const { background, card, accent, second } = previewColors(theme, mode);
  return [
    `radial-gradient(120% 90% at 12% 8%, color-mix(in oklab, ${accent} 70%, transparent) 0%, transparent 58%)`,
    `radial-gradient(110% 100% at 92% 96%, color-mix(in oklab, ${second} 75%, transparent) 0%, transparent 62%)`,
    `linear-gradient(160deg, ${card}, ${background})`,
  ].join(", ");
}
