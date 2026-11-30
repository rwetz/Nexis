// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { usePreferencesStore } from "@/modules/settings/preferences";
import { isSceneWelcomeBg, type WelcomeBgId } from "@/modules/settings/store";
import { REACT_BITS_SCENES } from "@/modules/welcome/reactBitsScenes";
import { themeEffectColors } from "@/modules/theme/effectColors";
import { getFolderColor, useTheme } from "@/modules/theme";
import { DEFAULT_THEME_ID } from "@/modules/theme/types";
import { cn } from "@/lib/utils";
import { isLibraryPrefId, LIB_PREFIX } from "@/modules/welcome/backgroundLibrary";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";

const AsciiWardBackground = lazy(() =>
  import("@/components/ui/backgrounds/AsciiWard").then((m) => ({ default: m.AsciiWardBackground })),
);
const DarkVeilBackground = lazy(() =>
  import("@/components/ui/backgrounds/DarkVeil").then((m) => ({ default: m.DarkVeilBackground })),
);
const LibraryVideoBackground = lazy(() =>
  import("@/modules/welcome/LibraryVideoBackground").then((m) => ({ default: m.LibraryVideoBackground })),
);

/** Convert a `#rrggbb` colour to its HSL hue in degrees (0..360). */
function hexToHue(hex: string): number {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let hue = 0;
  if (max === r) hue = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) hue = ((b - r) / d + 2) / 6;
  else hue = ((r - g) / d + 4) / 6;
  return hue * 360;
}

/** One React Bits scene, filling the layer, in the theme's colours. */
function ReactBitsScene({
  id,
  colors,
  light,
}: {
  id: keyof typeof REACT_BITS_SCENES;
  colors: [string, string, string];
  light: boolean;
}) {
  const scene = REACT_BITS_SCENES[id];
  const props = useMemo(() => scene.props(colors, light), [scene, colors, light]);
  return (
    <div className="absolute inset-0 size-full">
      <scene.Component {...props} className="size-full" />
    </div>
  );
}

/** An object URL for a stored picture, revoked when it changes or unmounts. */
export function useBgImageUrl(imageId: string | null): string | null {
  const [loaded, setLoaded] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    if (!imageId) return;
    let alive = true;
    let made: string | null = null;
    void (async () => {
      try {
        const { getBgImage } = await import("@/modules/theme/bgImageStore");
        const blob = await getBgImage(imageId);
        if (!alive || !blob) return;
        // react-doctor-disable-next-line react-doctor/no-create-object-url-without-revoke -- revoked by this effect's cleanup
        made = URL.createObjectURL(blob);
        setLoaded({ id: imageId, url: made });
      } catch {
        /* a missing or unreadable picture just shows nothing */
      }
    })();
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [imageId]);
  // A URL loaded for an earlier id is never shown for a new one.
  return loaded && loaded.id === imageId ? loaded.url : null;
}

/**
 * One background, drawn as a layer that fills its positioned parent:
 * Ward, Dark Veil, one of the React Bits scenes (Silk, Beams, ...), a
 * downloaded loop, or the user's own picture.
 *
 * The main window draws it once across everything between the title bar and
 * the status bar (App's `<main>`): bare on the welcome screen, and under the
 * glass panes (terminal, editors, sidebar) when glass is on, which blur it
 * themselves. The sidebar can draw a second one of its own. Nothing else
 * draws a background, so there is never a second copy to drift out of step.
 */
export function AppBackground({
  id,
  imageId,
  className,
}: {
  id: WelcomeBgId;
  /** The picture `id: "image"` shows. */
  imageId: string | null;
  className?: string;
}) {
  const { themeId, resolvedMode, paletteEpoch } = useTheme();
  const rainbowPref = usePreferencesStore((s) => s.rainbowAccent);
  const rainbow = rainbowPref && themeId === DEFAULT_THEME_ID;
  const folderColor = getFolderColor(themeId, resolvedMode);
  const hueShift = useMemo(() => hexToHue(folderColor), [folderColor]);
  // The React Bits scenes paint in the theme's accent and two lighter tones of it.
  const shaderColors = useMemo(() => themeEffectColors(folderColor), [folderColor]);
  const imageUrl = useBgImageUrl(id === "image" ? imageId : null);

  // A library background that is gone (removed in another window) or that
  // this webview can't decode falls back to Ward.
  const [failed, setFailed] = useState<string | null>(null);
  const effective: WelcomeBgId =
    (isLibraryPrefId(id) && failed === id) || (id === "image" && !imageId) ? "ward" : id;

  return (
    <div aria-hidden className={cn("nexis-app-bg pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <Suspense fallback={null}>
        {effective === "ward" && (
          <AsciiWardBackground epoch={paletteEpoch} className="absolute inset-0 size-full opacity-70" />
        )}
        {effective === "darkveil" && (
          <DarkVeilBackground
            // With the rainbow on, the veil sweeps the spectrum slowly;
            // otherwise it sits on the theme's own hue.
            hueShift={rainbow ? 0 : hueShift}
            hueCycleSpeed={rainbow ? 14 : 0}
            speed={0.3}
            noiseIntensity={0.04}
            warpAmount={rainbow ? 0.65 : 0.5}
          />
        )}
        {isSceneWelcomeBg(effective) && (
          <ReactBitsScene id={effective} colors={shaderColors} light={resolvedMode === "light"} />
        )}
        {isLibraryPrefId(effective) && (
          <LibraryVideoBackground
            id={effective.slice(LIB_PREFIX.length)}
            onMissing={() => setFailed(effective)}
            className="absolute inset-0 size-full object-cover opacity-80"
          />
        )}
        {effective === "image" && imageUrl && (
          <img src={imageUrl} alt="" draggable={false} className="absolute inset-0 size-full object-cover" />
        )}
      </Suspense>
    </div>
  );
}

/**
 * The main window's background, behind everything between the title bar and
 * the status bar. Drawn whenever it can be seen: always with glass on (the
 * panes are glass over it), and with glass off only while the welcome screen
 * is up (`bare`), since solid panes would hide it anyway.
 */
export function MainBackground({ bare }: { bare: boolean }) {
  const id = usePreferencesStore((s) => s.welcomeBackgroundId);
  const imageId = usePreferencesStore((s) => s.backgroundImageId);
  const glass = usePreferencesStore((s) => s.glassChrome !== "off");
  if (!glass && !bare) return null;
  return <AppBackground id={id} imageId={imageId} />;
}

/**
 * The sidebar's own background, when one is set: under the sidebar's content
 * with a scrim of the pane colour over it so the file tree stays readable.
 * Its parent must be positioned and isolated (the picture sits at z -1).
 */
export function SidebarBackground() {
  const id = usePreferencesStore((s) => s.sidebarBackgroundId);
  const imageId = usePreferencesStore((s) => s.sidebarBackgroundImageId);
  if (!id) return null;
  return (
    <>
      <AppBackground id={id} imageId={imageId} className="-z-10" />
      <div aria-hidden className="nexis-sidebar-scrim pointer-events-none absolute inset-0 -z-10" />
    </>
  );
}
