// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { useCallback, useEffect, useRef } from "react";
import { usePreferencesStore } from "@/modules/settings/preferences";
import { setZoomAuto, setZoomLevel } from "@/modules/settings/store";

const ZOOM_STEP = 0.1;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.0;
const CSS_VAR = "--app-zoom";

function clampZoom(z: number): number {
  const rounded = Math.round(z * 100) / 100;
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, rounded));
}

function applyToDom(z: number): void {
  document.documentElement.style.setProperty(CSS_VAR, String(z));
}

/**
 * Leave auto zoom for a manual size. Stepping from auto starts at the size
 * auto had chosen, so Ctrl+= at an auto 150% goes to 160%, not to 110%.
 */
async function setManualZoom(next: number): Promise<void> {
  await setZoomLevel(next);
  if (usePreferencesStore.getState().zoomAuto) await setZoomAuto(false);
}

/**
 * Call `onChange` whenever the window may have moved to another screen:
 * the DPI changed (a resolution media query stops matching), the window
 * resized, or it regained focus (a move between same-DPI screens). Returns
 * the unsubscribe. The DPI query is re-armed for each new resolution, and
 * one AbortController owns every listener, so unsubscribing is one abort.
 */
function watchScreen(onChange: () => void): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const armDpi = () => {
    window
      .matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`)
      ?.addEventListener?.(
        "change",
        () => {
          onChange();
          armDpi();
        },
        { once: true, signal },
      );
  };
  armDpi();
  window.addEventListener("resize", onChange, { signal });
  window.addEventListener("focus", onChange, { signal });
  return () => controller.abort();
}

export function useZoom() {
  const appZoom = usePreferencesStore((s) => s.appZoom);
  const hydrated = usePreferencesStore((s) => s.hydrated);
  const refitZoom = usePreferencesStore((s) => s.refitZoom);
  const lastAppliedRef = useRef<number | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    if (lastAppliedRef.current === appZoom) return;
    lastAppliedRef.current = appZoom;
    applyToDom(appZoom);
  }, [hydrated, appZoom]);

  // Auto zoom follows the screen the window is on.
  useEffect(() => (hydrated ? watchScreen(refitZoom) : undefined), [hydrated, refitZoom]);

  const zoomIn = useCallback(() => {
    const current = usePreferencesStore.getState().appZoom;
    const next = clampZoom(current + ZOOM_STEP);
    if (next !== current) void setManualZoom(next);
  }, []);

  const zoomOut = useCallback(() => {
    const current = usePreferencesStore.getState().appZoom;
    const next = clampZoom(current - ZOOM_STEP);
    if (next !== current) void setManualZoom(next);
  }, []);

  // Reset returns to the screen-fitted size, which is 100% on an ordinary
  // display and the comfortable size on a dense one.
  const zoomReset = useCallback(() => {
    if (!usePreferencesStore.getState().zoomAuto) void setZoomAuto(true);
  }, []);

  return { zoomIn, zoomOut, zoomReset };
}
