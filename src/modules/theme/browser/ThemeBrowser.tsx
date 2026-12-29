// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

/**
 * The Theme Browser: every theme in one set, found by name, by colour or by
 * the heart, in a window of its own.
 *
 * It draws the user's own app background behind everything, in the active
 * theme's colours, so picking a theme recolours the scene in front of you
 * and the glass controls have something real to bend (nexis-design RULES
 * R6.9: a scene behind the chrome counts as imagery). The controls float on
 * that scene directly, one layer of glass (R6.12); each tile is a preview of
 * its theme with its name on a `regular` glass strip (R6.11) and a glass
 * heart on top.
 */

import { GlassButton, GlassField, GlassSegmented } from "@nexis/design/ui/glass-controls";
import { GlassChip } from "@nexis/design/ui/glass-surfaces";
import { LiquidGlass } from "@nexis/design/ui/liquid-glass";
import { useDeferredValue, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { usePreferencesStore } from "@/modules/settings/preferences";
import { setFavoriteThemes, type ThemePref } from "@/modules/settings/store";
import { AppBackground } from "@/modules/welcome/AppBackground";
import { useTheme } from "../ThemeProvider";
import { HUE_FAMILIES, type HueFamily, previewBackground, previewColors } from "../themeColor";
import { listBuiltinThemes } from "../themes";
import { type BrowserEntry, type BrowserShow, buildEntries, familyCounts, filterThemes } from "./filterThemes";
import { HueWheel } from "./HueWheel";

const MODES: { id: ThemePref; label: string; icon: "theme-dark" | "theme-light" | "computer" }[] = [
  { id: "dark", label: "Dark", icon: "theme-dark" },
  { id: "light", label: "Light", icon: "theme-light" },
  { id: "system", label: "System", icon: "computer" },
];

export function ThemeBrowser() {
  const { themeId, setThemeId, resolvedMode, customThemes, mode, setMode } = useTheme();
  const favorites = usePreferencesStore((s) => s.favoriteThemes);
  const backgroundId = usePreferencesStore((s) => s.welcomeBackgroundId);
  const imageId = usePreferencesStore((s) => s.backgroundImageId);

  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [family, setFamily] = useState<HueFamily | null>(null);
  const [hue, setHue] = useState<number | null>(null);
  const [show, setShow] = useState<BrowserShow>("all");

  const builtins = useMemo(() => listBuiltinThemes(), []);
  const entries = useMemo(
    () => buildEntries(builtins, customThemes, resolvedMode, favorites),
    [builtins, customThemes, resolvedMode, favorites],
  );
  const filter = { query: deferredQuery, family, hue, show };
  const shown = useMemo(() => filterThemes(entries, filter), [entries, deferredQuery, family, hue, show]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = useMemo(() => familyCounts(entries, filter), [entries, deferredQuery, hue, show]); // eslint-disable-line react-hooks/exhaustive-deps
  const favoriteCount = entries.filter((e) => e.favorite).length;

  const toggleFavorite = (id: string) => {
    void setFavoriteThemes(favorites.includes(id) ? favorites.filter((f) => f !== id) : [...favorites, id]);
  };
  const clearFilters = () => {
    setQuery("");
    setFamily(null);
    setHue(null);
    setShow("all");
  };
  const filtered = query !== "" || family !== null || hue !== null || show !== "all";

  return (
    <div className="relative isolate flex h-full min-h-0 flex-col overflow-hidden">
      <AppBackground id={backgroundId} imageId={imageId} className="-z-10" />

      {/* Controls, straight on the scene. */}
      <div className="flex shrink-0 flex-col gap-3 px-5 pt-4 pb-3">
        <div className="flex flex-wrap items-center gap-3">
          <GlassField
            icon="search"
            placeholder="Search themes by name, mood or colour"
            aria-label="Search themes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.stopPropagation();
                setQuery("");
              }
            }}
            end={
              query ? (
                <GlassButton size="sm" icon="close" aria-label="Clear search" onClick={() => setQuery("")} />
              ) : undefined
            }
            className="min-w-56 flex-1"
          />
          <GlassSegmented
            label="Which themes"
            value={show}
            onChange={setShow}
            segments={[
              { id: "all", label: "All", badge: entries.length },
              { id: "favourites", label: "Favourites", icon: "heart", badge: favoriteCount || undefined },
              { id: "yours", label: "Yours", badge: customThemes.length || undefined },
            ]}
          />
          <GlassSegmented label="Light or dark" value={mode} onChange={setMode} segments={MODES} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <HueWheel value={hue} onChange={setHue} />
          <GlassChip selected={family === null} onClick={() => setFamily(null)}>
            Every colour <Count n={counts.get(null)} />
          </GlassChip>
          {HUE_FAMILIES.map((f) => (
            <GlassChip
              key={f.id}
              selected={family === f.id}
              aria-pressed={family === f.id}
              disabled={!counts.get(f.id) && family !== f.id}
              onClick={() => setFamily(family === f.id ? null : f.id)}
            >
              <span aria-hidden className="size-2.5 rounded-full" style={{ background: f.swatch }} />
              {f.label} <Count n={counts.get(f.id)} />
            </GlassChip>
          ))}
          {counts.get("neutral") ? (
            <GlassChip selected={family === "neutral"} onClick={() => setFamily(family === "neutral" ? null : "neutral")}>
              <span aria-hidden className="size-2.5 rounded-full bg-muted-foreground" />
              Neutral <Count n={counts.get("neutral")} />
            </GlassChip>
          ) : null}
          {filtered ? (
            <GlassButton size="sm" icon="close" onClick={clearFilters}>
              Clear
            </GlassButton>
          ) : null}
        </div>
      </div>

      {/* The themes. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        {shown.length ? (
          <ul aria-label="Themes" className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
            {shown.map((entry) => (
              <ThemeTile
                key={entry.theme.id}
                entry={entry}
                mode={resolvedMode}
                selected={entry.theme.id === themeId}
                onSelect={() => setThemeId(entry.theme.id)}
                onFavorite={() => toggleFavorite(entry.theme.id)}
              />
            ))}
          </ul>
        ) : (
          <LiquidGlass variant="regular" className="mx-auto mt-10 flex max-w-sm flex-col items-center gap-3 rounded-2xl p-6 text-center">
            <span className="text-ui font-medium">
              {show === "favourites" && !favoriteCount ? "No favourites yet" : "No theme matches"}
            </span>
            <span className="text-caption text-muted-foreground">
              {show === "favourites" && !favoriteCount
                ? "Tap the heart on a theme to keep it here and at the top of Settings."
                : "Try another colour, or clear the filters."}
            </span>
            {filtered ? (
              <GlassButton size="sm" onClick={clearFilters}>
                Clear filters
              </GlassButton>
            ) : null}
          </LiquidGlass>
        )}
      </div>
    </div>
  );
}

function Count({ n }: { n: number | undefined }) {
  return <span className="tabular-nums text-muted-foreground">{n ?? 0}</span>;
}

function ThemeTile({
  entry,
  mode,
  selected,
  onSelect,
  onFavorite,
}: {
  entry: BrowserEntry;
  mode: "dark" | "light";
  selected: boolean;
  onSelect: () => void;
  onFavorite: () => void;
}) {
  const { theme, favorite, facts } = entry;
  const colors = (theme.variants[mode] ?? theme.variants.dark ?? theme.variants.light)?.colors;
  const { accent, second } = previewColors(theme, mode);
  const familyLabel = HUE_FAMILIES.find((f) => f.id === facts.family)?.label ?? "Neutral";
  return (
    <li className="relative">
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        title={theme.description}
        className={cn(
          "group relative flex aspect-[16/10] w-full flex-col overflow-hidden rounded-2xl border text-left outline-none transition-[transform,box-shadow] duration-(--dur-tap) ease-(--ease-enter)",
          "hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring",
          selected ? "border-foreground/70 shadow-[0_0_0_2px_var(--foreground)]" : "border-white/10",
        )}
        style={{ background: previewBackground(theme, mode) }}
      >
        {/* A miniature window in the theme's own colours. */}
        <span aria-hidden className="flex flex-1 flex-col gap-1.5 p-3">
          <span className="h-1.5 w-2/5 rounded-full" style={{ background: colors?.foreground, opacity: 0.8 }} />
          <span className="h-1.5 w-3/5 rounded-full" style={{ background: colors?.mutedForeground ?? colors?.foreground, opacity: 0.45 }} />
          <span className="mt-auto flex gap-1.5">
            <span className="h-2 w-8 rounded-full" style={{ background: accent }} />
            <span className="h-2 w-5 rounded-full" style={{ background: second }} />
          </span>
        </span>
        <LiquidGlass variant="regular" className="m-1.5 mt-0 flex items-center gap-2 rounded-xl px-2.5 py-1.5">
          <span className="min-w-0 flex-1 truncate text-ui font-medium">{theme.name}</span>
          <span className="shrink-0 text-caption text-muted-foreground">
            {entry.custom ? "Yours" : familyLabel}
          </span>
          {selected ? <span className="sr-only">(current theme)</span> : null}
        </LiquidGlass>
      </button>
      <GlassButton
        size="sm"
        icon="heart"
        variant={favorite ? "primary" : "glass"}
        aria-pressed={favorite}
        aria-label={favorite ? `Remove ${theme.name} from favourites` : `Add ${theme.name} to favourites`}
        onClick={onFavorite}
        className={cn(
          "absolute top-2 right-2 transition-opacity duration-(--dur-tap)",
          favorite ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [li:hover_&]:opacity-100",
        )}
      />
    </li>
  );
}
