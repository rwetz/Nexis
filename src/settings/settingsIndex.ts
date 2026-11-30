// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import type { SettingsTab } from "@/modules/settings/openSettingsWindow";

/**
 * One searchable setting. `id` is the `data-setting-id` the section renders on
 * the control's container, which is what search scrolls to and flashes.
 * `SettingRow` derives it from its title (`settingAnchorId`), so a row whose
 * title is a plain string needs no extra wiring. `settingsIndex.test.tsx`
 * renders every tab and fails on an entry whose anchor does not exist.
 */
export type SettingEntry = {
  id: string;
  tab: SettingsTab;
  /** The visible name, as the section renders it. */
  title: string;
  /** Where it lives, shown under the title in results ("Themes · Glass"). */
  area: string;
  /** Extra words that should find it: synonyms, values, what it affects. */
  keywords?: string;
  /** Anchor to land on when `id` is not on the page right now, e.g. a slider
   *  that only appears once a mode is chosen. Lands on the control that
   *  reveals it, rather than nowhere. */
  fallback?: string;
};

/** `SettingRow`'s default anchor: the title, lower-cased and hyphenated. */
export function settingAnchorId(title: string): string {
  return title
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const row = (
  tab: SettingsTab,
  area: string,
  title: string,
  keywords?: string,
): SettingEntry => ({ id: settingAnchorId(title), tab, area, title, keywords });

export const SETTINGS_INDEX: SettingEntry[] = [
  // ── General ──────────────────────────────────────────────────────────────
  row("general", "General", "Appearance", "dark light system mode night day"),
  row("general", "General", "Contrast", "high contrast accessibility a11y readable"),
  row("general", "General", "UI zoom level", "zoom scale size bigger smaller interface auto fit screen 4k hidpi dpi monitor"),
  row("general", "General · Editor", "Vim mode", "vi keybindings modal"),
  row("general", "General · Editor", "Word wrap", "wrap lines long"),
  row("general", "General · Explorer", "Show hidden files", "dotfiles hidden explorer tree"),
  row("general", "General · Terminal", "Use WebGL renderer", "gpu renderer corruption blank tiles"),
  row("general", "General · Terminal", "Inline suggestions", "ghost text autocomplete history"),
  row("general", "General · Terminal", "Default shell", "powershell bash zsh cmd wsl"),
  row("general", "General · Terminal", "Font family", "typeface nerd font"),
  row("general", "General · Terminal", "Letter spacing", "tracking"),
  row("general", "General · Terminal", "Font size", "text size"),
  row("general", "General · Terminal", "Font weight", "bold"),
  row("general", "General · Terminal", "Scrollback", "history lines buffer"),
  row("general", "General · Terminal", "Cursor style", "block bar underline caret"),
  row("general", "General · Terminal", "Cursor blink", "caret"),
  row("general", "General · Terminal", "Program clipboard access (OSC 52)", "osc 52 copy paste"),
  row("general", "General · Terminal", "Confirm closing a busy terminal", "close running warn"),
  row("general", "General · Startup", "Launch at login", "autostart boot"),
  row("general", "General · Startup", "Restore window position & size", "remember window"),
  row("general", "General · Startup", "Restore tabs on launch", "session remember"),
  row("general", "General · Startup", "Restore scrollback on relaunch", "history"),
  row("general", "General · Startup", "Quick terminal", "dropdown quake hotkey"),
  row("general", "General · Debug", "AI command audit log", "agent log"),
  row("general", "General · Debug", "Diagnostics bundle", "logs bug report"),
  row("general", "General · Debug", "FPS meter", "frame rate performance"),
  row("general", "General · Debug", "Memory self-report", "ram usage"),

  // ── Themes ───────────────────────────────────────────────────────────────
  {
    id: "theme-palette",
    tab: "themes",
    title: "Theme",
    area: "Themes",
    keywords: "palette colors colours scheme nexis halcyon meridian cinder aurelian vermillion synthwave",
  },
  {
    id: "theme-custom",
    tab: "themes",
    title: "Create or import a theme",
    area: "Themes",
    keywords: "custom new edit import export lumen palette file .nexis-theme",
  },
  row("themes", "Themes", "Rainbow accent", "rainbow hover icons gradient default theme"),
  {
    id: "glass-material",
    tab: "themes",
    title: "Window glass",
    area: "Themes · Glass",
    keywords: "glass translucent transparent frosted clear tinted blur acrylic mica vibrancy material",
  },
  {
    id: "glass-tint",
    tab: "themes",
    title: "Glass tint colour",
    area: "Themes · Glass",
    keywords: "tint tinted glass colour color picker accent",
    fallback: "glass-material",
  },
  {
    id: "app-background",
    tab: "themes",
    title: "Background",
    area: "Themes · Background",
    keywords: "wallpaper image picture photo behind welcome start ward dark veil react bits silk threads plasma wave beams floating lines gradient blinds grainient prismatic burst pixel blast dither faulty terminal crt warp holo mosaic pattern waves micro slats ghost fibers sliced waves acid squares ferrofluid shader library download browse video scene glass remove delete",
  },
  {
    id: "sidebar-background",
    tab: "themes",
    title: "Sidebar background",
    area: "Themes · Background",
    keywords: "files explorer file tree sidebar wallpaper image picture",
  },
  {
    id: "overlay-effect",
    tab: "themes",
    title: "Overlay effect",
    area: "Themes · Effects",
    keywords: "animated animation aurora particles threads nebula waves grid embers sparks clouds moving shader motion background",
  },
  {
    id: "overlay-effect-colors",
    tab: "themes",
    title: "Effect colours",
    area: "Themes · Effects",
    keywords: "colors colour color custom picker tint animated",
    fallback: "overlay-effect",
  },
  {
    id: "overlay-effect-strength",
    tab: "themes",
    title: "Effect strength",
    area: "Themes · Effects",
    keywords: "animated animation opacity faint",
    fallback: "overlay-effect",
  },
  row("themes", "Themes · Background", "Cycle backgrounds", "rotate shuffle welcome"),

  // ── Privacy ──────────────────────────────────────────────────────────────
  row("privacy", "Privacy", "Record commands", "command ledger history"),
  row("privacy", "Privacy", "Keep command details for", "retention days"),
  row("privacy", "Privacy", "Maximum commands kept", "limit cap"),
  row("privacy", "Privacy", "Captured output per workspace", "output storage size"),

  // ── Formatters ───────────────────────────────────────────────────────────
  row("formatters", "Formatters", "Format on save", "prettier rustfmt biome"),
];

/**
 * Rank settings against a query. Every word of the query must appear in the
 * title, area or keywords; a hit in the title outranks one only in keywords,
 * and a title that starts with the query outranks both.
 */
export function searchSettings(query: string, limit = 8): SettingEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  const scored: { entry: SettingEntry; score: number }[] = [];
  for (const entry of SETTINGS_INDEX) {
    const title = entry.title.toLowerCase();
    const hay = `${title} ${entry.area.toLowerCase()} ${entry.keywords ?? ""}`;
    if (!words.every((w) => hay.includes(w))) continue;
    let score = 0;
    if (title.startsWith(q)) score += 100;
    else if (title.includes(q)) score += 60;
    for (const w of words) {
      if (new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(title)) score += 10;
      else if (title.includes(w)) score += 5;
    }
    scored.push({ entry, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.entry);
}

/** Splits `text` around the first case-insensitive occurrence of `query`. */
export function splitMatch(
  text: string,
  query: string,
): [before: string, match: string, after: string] | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return null;
  return [text.slice(0, i), text.slice(i, i + q.length), text.slice(i + q.length)];
}
