// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

/**
 * What the Theme Browser shows, and in what order: every theme in one set
 * (no Nexis / Gradients split), narrowed by text, a hue family, a hue picked
 * on the wheel, or favourites, and laid out round the colour wheel so
 * neighbours look like neighbours.
 */

import type { Theme } from "../types";
import {
  HUE_FAMILIES,
  type HueFamily,
  hueMatch,
  type Mode,
  themeColorFacts,
  type ThemeColorFacts,
} from "../themeColor";

export type BrowserShow = "all" | "favourites" | "yours";

export type BrowserFilter = {
  query: string;
  /** A hue-family chip; null for every colour. */
  family: HueFamily | null;
  /** A hue picked on the wheel (OKLCH degrees); sorts by closeness to it. */
  hue: number | null;
  show: BrowserShow;
};

export type BrowserEntry = {
  theme: Theme;
  custom: boolean;
  favorite: boolean;
  facts: ThemeColorFacts;
};

/** With a hue picked, themes further than this from it are left out. */
export const HUE_MATCH_LIMIT = 40;

const FAMILY_ORDER = new Map<HueFamily, number>([...HUE_FAMILIES.map((f, i) => [f.id, i] as const), ["neutral", HUE_FAMILIES.length]]);

function familyLabel(family: HueFamily): string {
  return HUE_FAMILIES.find((f) => f.id === family)?.label ?? "Neutral";
}

function matchesQuery(entry: BrowserEntry, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [entry.theme.name, entry.theme.description ?? "", entry.theme.author ?? "", familyLabel(entry.facts.family)]
    .join(" ")
    .toLowerCase();
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

/** Wheel order: by family, then by the accent's exact hue; greys last, by name. */
function wheelOrder(a: BrowserEntry, b: BrowserEntry): number {
  const fa = FAMILY_ORDER.get(a.facts.family) ?? 99;
  const fb = FAMILY_ORDER.get(b.facts.family) ?? 99;
  if (fa !== fb) return fa - fb;
  if (a.facts.family !== "neutral" && a.facts.accent && b.facts.accent) {
    // Pink wraps into the reds' first degrees: unwrap so it stays one run.
    const unwrap = (h: number) => (h < HUE_FAMILIES[0].from ? h + 360 : h);
    const d = unwrap(a.facts.accent.h) - unwrap(b.facts.accent.h);
    if (Math.abs(d) > 0.01) return d;
  }
  return a.theme.name.localeCompare(b.theme.name);
}

export function buildEntries(
  builtins: readonly Theme[],
  custom: readonly Theme[],
  mode: Mode,
  favorites: readonly string[],
): BrowserEntry[] {
  const fav = new Set(favorites);
  return [
    ...builtins.map((theme) => ({ theme, custom: false })),
    ...custom.map((theme) => ({ theme, custom: true })),
  ].map(({ theme, custom: isCustom }) => ({
    theme,
    custom: isCustom,
    favorite: fav.has(theme.id),
    facts: themeColorFacts(theme, mode),
  }));
}

export function filterThemes(entries: readonly BrowserEntry[], filter: BrowserFilter): BrowserEntry[] {
  let out = entries.filter((e) => {
    if (filter.show === "favourites" && !e.favorite) return false;
    if (filter.show === "yours" && !e.custom) return false;
    if (filter.family && e.facts.family !== filter.family) return false;
    if (filter.hue !== null && hueMatch(e.facts, filter.hue) > HUE_MATCH_LIMIT) return false;
    return matchesQuery(e, filter.query);
  });
  if (filter.hue !== null) {
    const hue = filter.hue;
    out = out.sort((a, b) => hueMatch(a.facts, hue) - hueMatch(b.facts, hue) || a.theme.name.localeCompare(b.theme.name));
  } else {
    out = out.sort(wheelOrder);
  }
  return out;
}

/** How many themes each chip would show with everything else as it is, for the chips' counts. */
export function familyCounts(entries: readonly BrowserEntry[], filter: BrowserFilter): Map<HueFamily | null, number> {
  const counts = new Map<HueFamily | null, number>();
  const base = filterThemes(entries, { ...filter, family: null });
  counts.set(null, base.length);
  for (const e of base) counts.set(e.facts.family, (counts.get(e.facts.family) ?? 0) + 1);
  return counts;
}
