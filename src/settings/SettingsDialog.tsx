// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { RailIndicator } from "@/components/ui/rail-indicator";
import {
  Dialog,
  DialogClose,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon, type IconName } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useGlidingRail } from "@/components/ui/use-gliding-rail";
import { Dialog as DialogPrimitive } from "radix-ui";
import {
  JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { SettingsTab } from "@/modules/settings/openSettingsWindow";
import { useSettingsDialogStore } from "@/modules/settings/settingsDialogStore";
import { AboutSection } from "./sections/AboutSection";
import { AgentsSection } from "./sections/AgentsSection";
import { EnvironmentSection } from "./sections/EnvironmentSection";
import { FeaturesSection } from "./sections/FeaturesSection";
import { FormattersSection } from "./sections/FormattersSection";
import { GeneralSection } from "./sections/GeneralSection";
import { ModelsSection } from "./sections/ModelsSection";
import { OrbSection } from "./sections/OrbSection";
import { PrivacySection } from "./sections/PrivacySection";
import { ShortcutsSection } from "./sections/ShortcutsSection";
import { ThemesSection } from "./sections/ThemesSection";
import { type SettingEntry, searchSettings, splitMatch } from "./settingsIndex";

type TabDef = {
  id: SettingsTab;
  label: string;
  icon: IconName;
  component: () => JSX.Element;
  /**
   * Search terms that route to this section. These are the setting titles the
   * section actually renders — search is only useful if typing "scrollback" or
   * "api key" lands you on the right page, and section labels alone don't do
   * that (General owns ~20 settings under one word).
   */
  keywords: string;
};

type TabGroup = { label: string | null; tabs: TabDef[] };

const TAB_GROUPS: TabGroup[] = [
  {
    label: "Application",
    tabs: [
      {
        id: "general",
        label: "General",
        icon: "settings",
        component: GeneralSection,
        keywords:
          "vim mode word wrap hidden files webgl renderer inline suggestions default shell font family size weight letter spacing scrollback cursor style blink clipboard osc 52 confirm busy terminal launch at login restore window position tabs quick terminal height focus loss",
      },
      {
        id: "features",
        label: "Features",
        icon: "layers",
        component: FeaturesSection,
        keywords: "presets toggles experimental enable disable",
      },
      {
        id: "themes",
        label: "Themes",
        icon: "theme",
        component: ThemesSection,
        keywords:
          "theme colors palette glass translucent frosted tint wallpaper background welcome appearance dark light your themes halcyon meridian cinder aurelian thicket vermillion hotwire tangerine sulfur acid absinthe cyanotype glacier ultramarine ultraviolet synthwave",
      },
      {
        id: "privacy",
        label: "Privacy",
        icon: "security",
        component: PrivacySection,
        keywords:
          "command ledger record history retention forget delete telemetry data local recorded commands output",
      },
      {
        id: "shortcuts",
        label: "Shortcuts",
        icon: "keyboard",
        component: ShortcutsSection,
        keywords: "keybindings keyboard hotkey chord bind reset to default",
      },
    ],
  },
  {
    label: "AI",
    tabs: [
      {
        id: "models",
        label: "Models",
        icon: "ai-scan",
        component: ModelsSection,
        keywords:
          "chat model autocomplete provider base url model id context api key token anthropic claude openai cerebras",
      },
      {
        id: "agents",
        label: "Agents",
        icon: "users",
        component: AgentsSection,
        keywords: "agent subagent custom prompt tools",
      },
      {
        id: "orb",
        label: "Orb",
        icon: "sparkle",
        component: OrbSection,
        keywords: "orb shader animation assistant thinking idle speaking avatar",
      },
    ],
  },
  {
    label: "Developer",
    tabs: [
      {
        id: "environment",
        label: "Environment",
        icon: "variable",
        component: EnvironmentSection,
        keywords: "environment variables env path export",
      },
      {
        id: "formatters",
        label: "Formatters",
        icon: "code",
        component: FormattersSection,
        keywords:
          "format on save formatter prettier rustfmt biome lint reset to default",
      },
    ],
  },
  {
    label: null,
    tabs: [
      {
        id: "about",
        label: "About",
        icon: "info",
        component: AboutSection,
        keywords: "version update license source code github website build",
      },
    ],
  },
];

const ALL_TABS: TabDef[] = TAB_GROUPS.flatMap((g) => g.tabs);

/** One row the search field can land on: a single setting, or a section. */
type SearchResult =
  | { kind: "setting"; key: string; entry: SettingEntry }
  | { kind: "tab"; key: string; tab: TabDef };

/** How long a setting found by search stays highlighted after the jump. */
const FLASH_MS = 1600;

function matches(tab: TabDef, query: string): boolean {
  return (
    tab.label.toLowerCase().includes(query) || tab.keywords.includes(query)
  );
}

export function SettingsDialog() {
  const isOpen = useSettingsDialogStore((s) => s.isOpen);
  const storeTab = useSettingsDialogStore((s) => s.activeTab);
  const hide = useSettingsDialogStore((s) => s.hide);

  const [activeTab, setActiveTab] = useState<SettingsTab>(storeTab);
  const [query, setQuery] = useState("");
  const scrollRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [isAtBottom, setIsAtBottom] = useState(false);

  // Sync to the requested tab whenever the dialog opens or the store tab changes.
  useEffect(() => {
    if (isOpen) setActiveTab(storeTab);
  }, [isOpen, storeTab]);

  // A stale query would hide the nav item for the tab we just opened onto.
  useEffect(() => {
    if (!isOpen) setQuery("");
  }, [isOpen]);

  // Reset scroll and re-evaluate overflow on every open AND tab switch.
  // isOpen is in deps so that re-opening on the same tab (no activeTab change)
  // still resets the stale isAtBottom state from the previous session.
  useEffect(() => {
    setIsAtBottom(false); // clear stale state immediately
    const el = scrollRef.current;
    if (!el) return; // dialog content not yet mounted (or just unmounted)
    el.scrollTop = 0;
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (!el) return;
      setIsAtBottom(el.scrollHeight <= el.clientHeight + 2);
    });
  }, [isOpen, activeTab]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setIsAtBottom(el.scrollHeight - el.scrollTop <= el.clientHeight + 2);
  }, []);

  const normalizedQuery = query.trim().toLowerCase();
  const visibleGroups = useMemo(() => {
    if (!normalizedQuery) return TAB_GROUPS;
    return TAB_GROUPS.map((g) => ({
      ...g,
      tabs: g.tabs.filter((t) => matches(t, normalizedQuery)),
    })).filter((g) => g.tabs.length > 0);
  }, [normalizedQuery]);

  // Individual settings matching the query, shown above the section list so
  // "tint" lands on the Glass tint slider rather than on the Themes page top.
  const settingHits = useMemo(
    () => searchSettings(normalizedQuery),
    [normalizedQuery],
  );
  const results = useMemo<SearchResult[]>(
    () =>
      normalizedQuery
        ? [
            ...settingHits.map((entry) => ({
              kind: "setting" as const,
              key: `setting:${entry.tab}:${entry.id}`,
              entry,
            })),
            ...visibleGroups.flatMap((g) =>
              g.tabs.map((tab) => ({ kind: "tab" as const, key: `tab:${tab.id}`, tab })),
            ),
          ]
        : [],
    [normalizedQuery, settingHits, visibleGroups],
  );
  // The keyboard cursor through `results`; Enter opens whatever it is on.
  const [cursor, setCursor] = useState(0);
  useEffect(() => setCursor(0), [normalizedQuery]);
  const cursorResult = results[Math.min(cursor, results.length - 1)];

  // A setting picked from search: switch to its tab, then scroll it into view
  // and flash it once the section has rendered. `nonce` re-runs the jump when
  // the same setting is picked twice.
  const [jump, setJump] = useState<
    { id: string; fallback?: string; nonce: number } | null
  >(null);
  const openResult = useCallback((r: SearchResult) => {
    if (r.kind === "tab") {
      setActiveTab(r.tab.id);
      return;
    }
    setActiveTab(r.entry.tab);
    setJump((j) => ({
      id: r.entry.id,
      fallback: r.entry.fallback,
      nonce: (j?.nonce ?? 0) + 1,
    }));
  }, []);

  useEffect(() => {
    if (!jump) return;
    let frame = 0;
    let tries = 0;
    let clearFlash: ReturnType<typeof setTimeout> | undefined;
    let flashed: HTMLElement | null = null;
    const anchor = (id: string) =>
      scrollRef.current?.querySelector<HTMLElement>(
        `[data-setting-id="${CSS.escape(id)}"]`,
      ) ?? null;
    const find = () => {
      // Sections fill in async (custom themes, installed backgrounds), so give
      // the anchor a few frames to appear; then settle for the fallback (the
      // control that reveals a hidden setting) before giving up quietly.
      let el = anchor(jump.id);
      if (!el && ++tries < 20) {
        frame = requestAnimationFrame(find);
        return;
      }
      if (!el && jump.fallback) el = anchor(jump.fallback);
      if (!el) return;
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView?.({ block: "center", behavior: reduce ? "auto" : "smooth" });
      el.setAttribute("data-search-flash", "");
      flashed = el;
      clearFlash = setTimeout(() => el.removeAttribute("data-search-flash"), FLASH_MS);
    };
    frame = requestAnimationFrame(find);
    return () => {
      cancelAnimationFrame(frame);
      if (clearFlash) clearTimeout(clearFlash);
      flashed?.removeAttribute("data-search-flash");
    };
  }, [jump]);

  // The nav's own line rail. `visibleTabCount` is the revision: filtering by
  // the search query changes which rows exist and therefore where every row
  // sits, and the rail has to re-measure when it does.
  const visibleTabCount = visibleGroups.reduce(
    (n, g) => n + g.tabs.length,
    0,
  );
  // The nav only exists while the dialog is open, and the portal mounts it a
  // render after `isOpen` flips — so its arrival is a re-measure too, or the
  // pill stays unpainted until a tab changes.
  const [navEl, setNavEl] = useState<HTMLDivElement | null>(null);
  const rail = useGlidingRail<SettingsTab>(
    activeTab,
    "vertical",
    // Setting hits sit above the section rows and push them down, so their
    // count is part of the revision as well.
    navEl ? visibleTabCount + settingHits.length * 100 : -1,
  );
  const navRef = useCallback(
    (el: HTMLDivElement | null) => {
      rail.containerRef.current = el;
      setNavEl(el);
    },
    [rail.containerRef],
  );

  // Mirror the keyboard cursor onto the rail's hover pill when it sits on a
  // section, so arrowing through sections looks like hovering them.
  const setRailHover = rail.setHoverId;
  useEffect(() => {
    if (!normalizedQuery) return;
    setRailHover(cursorResult?.kind === "tab" ? cursorResult.tab.id : null);
  }, [normalizedQuery, cursorResult, setRailHover]);

  // Enter opens the highlighted hit (the top one until the arrows move it), so
  // search is a keyboard-only path: open, type, Enter. Selecting does not clear
  // the query, so a near-miss can be re-entered without retyping.
  const onSearchKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (results.length === 0) return;
      e.preventDefault();
      const delta = e.key === "ArrowDown" ? 1 : -1;
      setCursor(
        (c) => (Math.min(c, results.length - 1) + delta + results.length) % results.length,
      );
      return;
    }
    if (e.key === "Enter" && cursorResult) {
      e.preventDefault();
      openResult(cursorResult);
    }
  };

  // Escape is handled here rather than in the input's own keydown: Radix listens
  // for it on the document, so a React synthetic `stopPropagation` never reaches
  // far enough to stop the close (this shipped broken once — see the test).
  // Scoped to the search field, so Escape from anywhere else still closes the
  // dialog on the first press, which is what a dialog is expected to do.
  const onEscapeKeyDown = (e: KeyboardEvent) => {
    if (!normalizedQuery) return;
    if (document.activeElement !== searchRef.current) return;
    e.preventDefault();
    setQuery("");
  };

  const ActiveSection = ALL_TABS.find((t) => t.id === activeTab)?.component;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && hide()}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          data-slot="dialog-content"
          className={[
            // base positioning & shape
            "fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2",
            "flex overflow-hidden",
            "w-[min(920px,calc(100vw-2rem))] h-[min(700px,calc(100vh-4rem))]",
            // When glass is on, the blur lives on THIS element (glass.css
            // targets its data-slot), which is the one that carries the
            // radius — so it is clipped to the rounded rectangle rather
            // than painting a square plate behind it. A backdrop-filter on a
            // child, or on a sibling sized to the dialog, is not clipped by
            // an ancestor's border-radius and shows its corners.
            //
            // `isolate` keeps the blur sampling the page behind the dialog
            // rather than compositing with the overlay stacked above it.
            "isolate rounded-2xl text-popover-foreground",
            // Opaque unless window glass is on: glass.css frosts anything
            // marked data-slot="dialog-content" under html[data-glass-chrome],
            // and with glass off a translucent dialog was glass the user
            // had not asked for.
            "bg-popover",
            "shadow-xl ring-1 ring-foreground/8",
            // entry/exit animation
            "duration-100 outline-none",
            "data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95",
            "data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          ].join(" ")}
          // Radix warns unless a description is supplied or explicitly waived.
          // Each section renders its own SectionHeader copy, so there is no one
          // description that describes the dialog as a whole.
          aria-describedby={undefined}
          onEscapeKeyDown={onEscapeKeyDown}
        >
          <DialogTitle className="sr-only">Settings</DialogTitle>

          {/* Sidebar */}
          <nav className="flex w-52 shrink-0 flex-col border-r border-border/60 bg-card/40">
            {/* Search row — same height as the content header so the two
                bottom borders read as one line across the dialog. */}
            <div className="flex h-12 shrink-0 items-center border-b border-border/60 px-3">
              <div className="relative w-full">
                <Icon
                  name="search"
                  className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  ref={searchRef}
                  role="combobox"
                  aria-expanded={settingHits.length > 0}
                  aria-controls="settings-search-results"
                  aria-autocomplete="list"
                  aria-activedescendant={
                    cursorResult?.kind === "setting"
                      ? `settings-result-${cursorResult.entry.tab}-${cursorResult.entry.id}`
                      : undefined
                  }
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={onSearchKeyDown}
                  placeholder="Search settings"
                  aria-label="Search settings"
                  // No focus ring: the caret and the live results already say
                  // where typing goes (high contrast still draws its outline).
                  className="h-7 rounded-md pr-7 pl-7 text-ui md:text-ui focus-visible:border-transparent focus-visible:ring-0"
                />
                {query ? (
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery("");
                      searchRef.current?.focus();
                    }}
                    className="absolute top-1/2 right-1.5 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Icon name="close" size="xs" />
                  </button>
                ) : null}
              </div>
            </div>

            {/* The same selection Epoch's sidebar uses (and @nexis/design's
              * SidebarNav): a filled pill glides to the hovered row, a solid
              * one sits under the active row, and the active icon switches to
              * its fill weight. No brand bar: settings stays neutral, and the
              * pill plus the filled icon already mark the active page.
              * The rail is one element that moves, not a background per row,
              * so a search that filters rows out never leaves a gap. */}
            <div
              ref={navRef}
              className="relative min-h-0 flex-1 overflow-y-auto px-2 py-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              onPointerLeave={() => rail.setHoverId(null)}
            >
              <RailIndicator
                rail={rail}
                rect={rail.hoverRect}
                radius={10}
                className="inset-x-2 bg-accent/50"
              />
              <RailIndicator
                rail={rail}
                rect={rail.activeRect}
                radius={10}
                className="inset-x-2 bg-accent"
              />
              {settingHits.length > 0 ? (
                <div className="relative z-10 mb-3 flex flex-col gap-0.5">
                  <div className="px-2.5 pt-1 pb-1 text-caption font-medium tracking-wide text-muted-foreground uppercase">
                    Settings
                  </div>
                  <div
                    id="settings-search-results"
                    role="listbox"
                    aria-label="Matching settings"
                    className="flex flex-col gap-0.5"
                  >
                    {settingHits.map((entry) => {
                      const key = `setting:${entry.tab}:${entry.id}`;
                      const highlighted = cursorResult?.key === key;
                      const parts = splitMatch(entry.title, normalizedQuery);
                      return (
                        <div
                          key={key}
                          id={`settings-result-${entry.tab}-${entry.id}`}
                          role="option"
                          aria-selected={highlighted}
                          // Keep focus in the search field so typing continues.
                          onPointerDown={(e) => e.preventDefault()}
                          onPointerEnter={() =>
                            setCursor(results.findIndex((r) => r.key === key))
                          }
                          onClick={() => openResult({ kind: "setting", key, entry })}
                          className={[
                            "flex cursor-pointer flex-col rounded-[10px] px-2.5 py-1.5 transition-colors",
                            highlighted
                              ? "bg-accent text-accent-foreground"
                              : "text-foreground/80",
                          ].join(" ")}
                        >
                          <span className="truncate text-ui">
                            {parts ? (
                              <>
                                {parts[0]}
                                <mark className="rounded-sm bg-foreground/15 text-inherit">
                                  {parts[1]}
                                </mark>
                                {parts[2]}
                              </>
                            ) : (
                              entry.title
                            )}
                          </span>
                          <span className="truncate text-caption text-muted-foreground">
                            {entry.area}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {visibleGroups.length > 0 ? (
                    <div className="mx-2 mt-2 border-t border-border/50" />
                  ) : null}
                </div>
              ) : null}
              {visibleGroups.map((group, gi) => (
                <div
                  key={group.label ?? "ungrouped"}
                  className={gi > 0 ? "mt-3 flex flex-col gap-0.5" : "flex flex-col gap-0.5"}
                >
                  {group.label ? (
                    <div className="relative z-10 px-2.5 pt-1 pb-1 text-caption font-medium tracking-wide text-muted-foreground uppercase">
                      {group.label}
                    </div>
                  ) : (
                    <div className="relative z-10 mx-2 mb-2 border-t border-border/50" />
                  )}
                  {group.tabs.map((t) => {
                    const isActive = t.id === activeTab;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        ref={(el) => rail.registerItem(t.id, el)}
                        onClick={() => setActiveTab(t.id)}
                        onPointerEnter={() => rail.setHoverId(t.id)}
                        onFocus={() => rail.setHoverId(t.id)}
                        aria-current={isActive ? "page" : undefined}
                        className={[
                          "relative z-10 flex h-8 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-body",
                          "transition-colors outline-none",
                          "focus-visible:ring-2 focus-visible:ring-ring/40",
                          isActive
                            ? "font-medium text-accent-foreground"
                            : "text-foreground/70 hover:text-foreground",
                        ].join(" ")}
                      >
                        <Icon name={t.icon} size="md" active={isActive} className="shrink-0" />
                        <span className="truncate">{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}

              {visibleGroups.length === 0 && settingHits.length === 0 && (
                <p className="px-2 py-3 text-ui text-muted-foreground">
                  No settings match “{query.trim()}”.
                </p>
              )}
            </div>
          </nav>

          {/* Content column */}
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex h-12 shrink-0 items-center justify-end border-b border-border/60 px-3">
              <DialogClose asChild>
                <Button variant="ghost" size="icon-sm" className="shrink-0">
                  <Icon name="close" size="sm" />
                  <span className="sr-only">Close</span>
                </Button>
              </DialogClose>
            </header>

            {/* Scrollable content */}
            <div className="relative min-h-0 flex-1">
              <main
                ref={scrollRef}
                onScroll={handleScroll}
                className="h-full overflow-y-auto px-8 pt-6 pb-7 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {/* Keyed on the tab so each switch replays Epoch's page
                  * arrival (a short rise and fade) instead of swapping in place. */}
                <div key={activeTab} className="nexis-view-enter mx-auto w-full max-w-160">
                  {ActiveSection && <ActiveSection />}
                </div>
              </main>
              {!isAtBottom && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-popover to-transparent"
                />
              )}
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
