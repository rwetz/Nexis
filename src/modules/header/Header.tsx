// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { WindowControls } from "@/components/WindowControls";
import { IS_MAC, KEY_SEP, USE_CUSTOM_WINDOW_CONTROLS } from "@/lib/platform";
import { leaveFullscreenOnDoubleClick, useTrafficLightInset } from "@/modules/window/useTrafficLightInset";
import { centreTrafficLights, TITLE_BAR_HEIGHT } from "@/modules/window/titleBar";
import { usePreferencesStore } from "@/modules/settings/preferences";
import {
  getBindingTokens,
  SHORTCUTS,
  type ShortcutId,
} from "@/modules/shortcuts/shortcuts";
import type { Tab } from "@/modules/tabs";
import { TabBar } from "@/modules/tabs";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  SearchInline,
  type SearchInlineHandle,
  type SearchTarget,
} from "./SearchInline";
import { TitlebarTools } from "./TitlebarTools";

type Props = {
  tabs: Tab[];
  activeId: number;
  onSelect: (id: number) => void;
  onNew: () => void;
  onNewPrivate: () => void;
  onNewPreview: () => void;
  onNewEditor: () => void;
  onNewGitGraph: () => void;
  onClose: (id: number) => void;
  /** Promote a preview (transient) tab to persistent. */
  onPin: (id: number) => void;
  /** Commit a fully reordered tab list (drag-to-reorder). */
  onReorder: (newOrder: number[]) => void;
  onToggleSidebar: () => void;
  onSplit: (dir: "row" | "col") => void;
  /** Active tab is a terminal and below the per-tab pane cap. */
  canSplit: boolean;
  onNewWindow: () => void;
  onOpenShortcuts: () => void;
  onOpenSettings: () => void;
  /** Open a tool window by id (capabilities: toolWindows). */
  onOpenTool: (id: string) => void;
  searchTarget: SearchTarget;
  searchRef: RefObject<SearchInlineHandle | null>;
  /** Opens the Spotlight finder (files + commands). */
  onOpenSpotlight: () => void;
};

const COMPACT_WIDTH = 720;

export function Header({
  tabs,
  activeId,
  onSelect,
  onNew,
  onNewPrivate,
  onNewPreview,
  onNewEditor,
  onNewGitGraph,
  onNewWindow,
  onClose,
  onPin,
  onReorder,
  onToggleSidebar,
  onSplit,
  canSplit,
  onOpenShortcuts,
  onOpenSettings,
  onOpenTool,
  searchTarget,
  searchRef,
  onOpenSpotlight,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const lightsInset = useTrafficLightInset();
  // Centre the macOS traffic lights on this 40pt header (h-10). The header
  // scales with the UI zoom, so the lights follow its zoomed height.
  const appZoom = usePreferencesStore((s) => s.appZoom);
  useEffect(() => centreTrafficLights(TITLE_BAR_HEIGHT.standard * appZoom), [appZoom]);
  const [compact, setCompact] = useState(false);
  const userShortcuts = usePreferencesStore((s) => s.shortcuts);

  const tokensFor = (id: ShortcutId): string => {
    const s = SHORTCUTS.find((s) => s.id === id);
    if (!s) return "";
    const bindings = userShortcuts[id] || s.defaultBindings;
    if (!bindings || bindings.length === 0) return "";
    return getBindingTokens(bindings[0]).join(KEY_SEP);
  };

  const shortcutLabel = useMemo(() => {
    const tokens = tokensFor("shortcuts.open");
    return tokens ? `Keyboard shortcuts (${tokens})` : "Keyboard shortcuts";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userShortcuts]);

  const splitRightTokens = tokensFor("pane.splitRight");
  const splitDownTokens = tokensFor("pane.splitDown");

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      setCompact(w < COMPACT_WIDTH);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const shortcutsButton = (
    <Button
      variant="ghost"
      size="icon"
      className="size-7 shrink-0 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
      onClick={onOpenShortcuts}
      title={shortcutLabel}
    >
      <Icon name="keyboard" size="md" />
    </Button>
  );

  const settingsButton = (
    <Button
      variant="ghost"
      size="icon"
      className="size-7 shrink-0 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
      onClick={onOpenSettings}
      title="Settings"
    >
      <Icon name="settings" size="md" />
    </Button>
  );

  return (
    <div
      ref={rootRef}
      data-tauri-drag-region
      onDoubleClick={leaveFullscreenOnDoubleClick}
      className={`flex h-10 shrink-0 items-center gap-2 border-b border-border/60 bg-card select-none ${
        IS_MAC ? `pr-2 ${lightsInset ? "pl-22" : "pl-2"}` : "pr-0 pl-2"
      }`}
    >
      <div className="flex shrink-0 items-center gap-0.5">
        <Button
          onClick={onToggleSidebar}
          title="Toggle sidebar"
          variant="ghost"
          size="icon-sm"
          className="shrink-0 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <Icon name="sidebar-left" size="lg" />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="shrink-0 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
              title="Split terminal"
              disabled={!canSplit}
            >
              <Icon name="grid" size="md" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-44">
            <DropdownMenuItem onSelect={() => onSplit("row")}>
              <Icon name="split-vertical" size="md" />
              <span className="flex-1">Split right</span>
              {splitRightTokens && (
                <span className="text-ui text-muted-foreground">
                  {splitRightTokens}
                </span>
              )}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onSplit("col")}>
              <Icon name="split-horizontal" size="md" />
              <span className="flex-1">Split down</span>
              {splitDownTokens && (
                <span className="text-ui text-muted-foreground">
                  {splitDownTokens}
                </span>
              )}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {!IS_MAC && shortcutsButton}
      </div>



      <div
        className="flex min-w-0 flex-1 items-center gap-2"
        data-tauri-drag-region
      >
        <TabBar
          tabs={tabs}
          activeId={activeId}
          onSelect={onSelect}
          onNew={onNew}
          onNewPrivate={onNewPrivate}
          onNewPreview={onNewPreview}
          onNewEditor={onNewEditor}
          onNewGitGraph={onNewGitGraph}
          onNewWindow={onNewWindow}
          onClose={onClose}
          onPin={onPin}
          onReorder={onReorder}
          compact={compact}
        />
        <div data-tauri-drag-region className="h-full min-w-2 flex-1" />
      </div>

      {/* One search affordance in the title bar, and it is Spotlight. The
          find-in-pane field used to sit here permanently, which put two
          search boxes a few pixels apart answering different questions —
          one searches the workspace, the other searches what is currently on
          screen. Find-in-pane still exists and still answers its shortcut;
          it just no longer occupies the bar when nobody asked for it, and
          renders nothing until it does. */}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Search"
        data-tour="spotlight"
        title="Search"
        onClick={onOpenSpotlight}
      >
        <Icon name="search" size="md" />
      </Button>

      <SearchInline ref={searchRef} target={searchTarget} onDemand />

      <TitlebarTools compact={compact} onOpenTool={onOpenTool} />

      {IS_MAC && (
        <>
          {shortcutsButton}
          {settingsButton}
        </>
      )}

      {!IS_MAC && settingsButton}

      {USE_CUSTOM_WINDOW_CONTROLS && (
        <>
          <WindowControls />
        </>
      )}
    </div>
  );
}
