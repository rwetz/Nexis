// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { WindowControls } from "@/components/WindowControls";
import { WindowResizeEdges } from "@/components/WindowResizeEdges";
import { Icon } from "@/components/icon";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { USE_CUSTOM_WINDOW_CONTROLS } from "@/lib/platform";
import { ThemeProvider } from "@/modules/theme";
import { Suspense, useEffect, useRef } from "react";
import { centreTrafficLights, TITLE_BAR_HEIGHT } from "./titleBar";
import { leaveFullscreenOnDoubleClick, useTrafficLightInset } from "./useTrafficLightInset";
import { useToolWindowLaunch } from "./toolWindowHost";
import type { ToolWindowContribution } from "@/workbench/capability";

/** The entrance, replayed when a window that is already open is summoned
 * again: the same motion as the first open, a touch shorter. */
const RESUMMON: Keyframe[] = [
  { opacity: 0.4, transform: "scale(0.985)", filter: "blur(3px)" },
  { opacity: 1, transform: "scale(1)", filter: "blur(0)" },
];

/** A focused companion window for an app-level tool, without terminal chrome. */
export function ToolWindowShell({ tool }: { tool: ToolWindowContribution }) {
  const featured = tool.header === "featured";
  const lightsInset = useTrafficLightInset();
  useEffect(
    () => centreTrafficLights(featured ? TITLE_BAR_HEIGHT.featured : TITLE_BAR_HEIGHT.standard),
    [featured],
  );
  const shellRef = useRef<HTMLDivElement>(null);
  const { opens } = useToolWindowLaunch(tool.id);
  const mountedAt = useRef<number | null>(null);
  useEffect(() => {
    mountedAt.current = performance.now();
  }, []);

  // CSS plays the first entrance; later opens replay it through the Web
  // Animations API, because restarting a CSS animation means remounting,
  // which would throw away whatever the tool has open. The open that created
  // this window also arrives as an event, moments after mount; replaying for
  // that one would stutter the entrance still in flight.
  useEffect(() => {
    if (opens === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (mountedAt.current !== null && performance.now() - mountedAt.current < 900) return;
    shellRef.current?.animate(RESUMMON, { duration: 320, easing: "cubic-bezier(0.2, 0, 0, 1)" });
  }, [opens]);

  return (
    // Sub-app windows show the real desktop (or Nexis) through OS acrylic,
    // not a backdrop of their own.
    <ThemeProvider glassBackdrop="os">
      <TooltipProvider>
        <div ref={shellRef} data-app-shell className="nexis-window-enter relative flex h-dvh flex-col overflow-hidden bg-background text-foreground">
          <WindowResizeEdges />
          <header
            // The title-bar slot is what glass.css turns into lit chrome, the
            // same as the main window's header.
            data-slot="title-bar"
            data-tauri-drag-region
            onDoubleClick={leaveFullscreenOnDoubleClick}
            style={{ height: featured ? TITLE_BAR_HEIGHT.featured : TITLE_BAR_HEIGHT.standard }}
            className={`nexis-window-header flex shrink-0 items-center gap-2 border-b border-border/60 bg-card px-3 select-none ${
              lightsInset ? "pl-22" : ""
            }`}
          >
            <span className={featured ? "grid size-8 place-items-center rounded-lg bg-muted text-primary" : undefined}>
              <Icon name={tool.icon} size="md" className="text-muted-foreground" />
            </span>
            <span className="text-lg font-semibold tracking-tight">{tool.label}</span>
            {!featured && <span className="text-ui text-muted-foreground">Nexis</span>}
            <div data-tauri-drag-region className="min-w-2 flex-1" />
            {tool.renderActions?.()}
            {USE_CUSTOM_WINDOW_CONTROLS && <WindowControls />}
          </header>
          <main className="zoom-content nexis-window-body min-h-0 flex-1 overflow-hidden">
            <Suspense fallback={null}>
              {tool.render()}
            </Suspense>
          </main>
          <Toaster />
        </div>
      </TooltipProvider>
    </ThemeProvider>
  );
}
