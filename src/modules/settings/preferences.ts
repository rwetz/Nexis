// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { create } from "zustand";
import {
  autoZoomFor,
  DEFAULT_PREFERENCES,
  loadPreferences,
  onPreferencesChange,
  type Preferences,
} from "./store";

type State = Preferences & {
  hydrated: boolean;
  /**
   * The zoom this window actually applies: `zoomLevel`, or the screen-fitted
   * value when `zoomAuto` is on. Not persisted, because each window can sit on
   * a different monitor. Read this, not `zoomLevel`, for anything that sizes
   * itself to the app zoom (terminal font, canvases).
   */
  appZoom: number;
  /** Re-fit `appZoom` to the current screen (the window moved monitors). */
  refitZoom: () => void;
  /** Subscribe & hydrate. Idempotent — safe to call from multiple windows. */
  init: () => Promise<void>;
};

let initialized = false;

const FAST_BG_KIND_KEY = "nexis-ui-bg-kind-shadow";
const FAST_BG_IMAGE_ID_KEY = "nexis-ui-bg-image-shadow";

function mirrorBgFastPath(
  kind: Preferences["backgroundKind"],
  imageId: Preferences["backgroundImageId"],
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FAST_BG_KIND_KEY, kind);
    if (imageId) window.localStorage.setItem(FAST_BG_IMAGE_ID_KEY, imageId);
    else window.localStorage.removeItem(FAST_BG_IMAGE_ID_KEY);
  } catch {
    /* ignore */
  }
}

export function readBgFastPath(): {
  active: boolean;
  imageId: string | null;
} {
  if (typeof window === "undefined") return { active: false, imageId: null };
  try {
    const kind = window.localStorage.getItem(FAST_BG_KIND_KEY);
    const imageId = window.localStorage.getItem(FAST_BG_IMAGE_ID_KEY);
    return { active: kind === "image" && !!imageId, imageId };
  } catch {
    return { active: false, imageId: null };
  }
}

function screenWidth(): number {
  return typeof window === "undefined" ? 0 : window.screen?.width ?? 0;
}

function computeAppZoom(p: Pick<Preferences, "zoomAuto" | "zoomLevel">): number {
  return p.zoomAuto ? autoZoomFor(screenWidth()) : p.zoomLevel;
}

export const usePreferencesStore = create<State>((set, get) => ({
  ...DEFAULT_PREFERENCES,
  hydrated: false,
  appZoom: 1,
  refitZoom: () => {
    const next = computeAppZoom(get());
    if (next !== get().appZoom) set({ appZoom: next });
  },
  init: async () => {
    if (initialized) return;
    initialized = true;
    const prefs = await loadPreferences();
    set({ ...prefs, hydrated: true, appZoom: computeAppZoom(prefs) });
    mirrorBgFastPath(prefs.backgroundKind, prefs.backgroundImageId);
    void onPreferencesChange((key, value) => {
      set({ [key]: value } as Partial<State>);
      if (key === "zoomLevel" || key === "zoomAuto") get().refitZoom();
      if (key === "backgroundKind" || key === "backgroundImageId") {
        const s = usePreferencesStore.getState();
        mirrorBgFastPath(s.backgroundKind, s.backgroundImageId);
      }
    });
  },
}));
