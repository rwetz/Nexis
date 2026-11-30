// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { usePreferencesStore } from "@/modules/settings/preferences";
import { BG_OPACITY_RENDER_FACTOR } from "@/modules/settings/store";
import type { AnimatedBgId } from "@/modules/settings/store";
import { useTheme } from "@/modules/theme";
import { getBuiltinTheme } from "@/modules/theme/themes";
import { DEFAULT_THEME_ID } from "@/modules/theme/types";
import type { Theme } from "@/modules/theme/types";
import { lazy, Suspense } from "react";
import { themeEffectColors } from "./effectColors";

// Lazy-load WebGL backgrounds so `ogl` stays off the critical path.
const AuroraBackground = lazy(() =>
  import("@/components/ui/backgrounds/Aurora").then((m) => ({ default: m.AuroraBackground })),
);
const ParticlesBackground = lazy(() =>
  import("@/components/ui/backgrounds/Particles").then((m) => ({ default: m.ParticlesBackground })),
);
const ThreadsBackground = lazy(() =>
  import("@/components/ui/backgrounds/Threads").then((m) => ({ default: m.ThreadsBackground })),
);
const ShaderOverlay = lazy(() =>
  import("@/components/ui/backgrounds/ShaderOverlay").then((m) => ({ default: m.ShaderOverlay })),
);


// ─── Theme color helpers ──────────────────────────────────────────────────────

/** Default accent when the theme provides none (nexis-default palette). */
const FALLBACK_DARK = "#5227FF";
const FALLBACK_LIGHT = "#4318D6";

function getPrimaryHex(
  themeId: string,
  resolvedMode: "dark" | "light",
  customThemes: Theme[],
): string {
  if (themeId === DEFAULT_THEME_ID) {
    return resolvedMode === "dark" ? FALLBACK_DARK : FALLBACK_LIGHT;
  }
  const theme =
    customThemes.find((t) => t.id === themeId) ?? getBuiltinTheme(themeId);
  const variant =
    theme?.variants[resolvedMode] ??
    theme?.variants.dark ??
    theme?.variants.light;
  return (
    variant?.colors?.primary ??
    (resolvedMode === "dark" ? FALLBACK_DARK : FALLBACK_LIGHT)
  );
}

/** Add `amount` (0–1) to each RGB channel, clamping to [0, 255]. */

function hexToRgbTuple(hex: string): [number, number, number] {
  const h = hex.replace(/^#/, "");
  const n = parseInt(
    h.length === 3 ? h.split("").map((c) => c + c).join("") : h,
    16,
  );
  if (isNaN(n)) return [1, 1, 1];
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

// ─── Components ──────────────────────────────────────────────────────────────

export function SurfaceLayer() {
  const hydrated = usePreferencesStore((s) => s.hydrated);
  const overlayEffect = usePreferencesStore((s) => s.overlayEffect);
  const overlayEffectStrength = usePreferencesStore((s) => s.overlayEffectStrength);
  const overlayEffectColors = usePreferencesStore((s) => s.overlayEffectColors);

  const { themeId, resolvedMode, customThemes, highContrast } = useTheme();

  // High contrast drops the background entirely: moving or pictured colour
  // under text is exactly what it is for removing. Returning here (not
  // hiding with CSS) also means no WebGL context for an animated one.
  if (highContrast) return null;

  // The overlay effect: a fixed, click-through layer over the whole window.
  // (The background is not here: it sits *behind* the panes, drawn by App's
  // MainBackground.) It only renders after hydration.
  const effect =
    hydrated && overlayEffect ? (
      <AnimatedBackground
        // Re-mount on effect OR theme change so colors refresh
        key={`${overlayEffect}-${themeId}-${resolvedMode}`}
        id={overlayEffect}
        colors={
          overlayEffectColors ??
          themeEffectColors(getPrimaryHex(themeId, resolvedMode, customThemes))
        }
        opacity={overlayEffectStrength * BG_OPACITY_RENDER_FACTOR}
      />
    ) : null;

  return effect;
}

type AnimBgProps = {
  id: AnimatedBgId;
  colors: [string, string, string];
  opacity: number;
};


function AnimatedBackground({ id, colors, opacity }: AnimBgProps) {
  let effect: React.ReactNode = null;
  if (id === "aurora") {
    effect = <AuroraBackground colorStops={[colors[0], colors[1], colors[0]]} opacity={opacity} />;
  } else if (id === "particles") {
    effect = <ParticlesBackground particleColors={colors} opacity={opacity} />;
  } else if (id === "threads") {
    effect = <ThreadsBackground color={hexToRgbTuple(colors[0])} opacity={opacity} />;
  } else {
    effect = <ShaderOverlay effect={id} colors={colors} opacity={opacity} />;
  }
  return <Suspense fallback={null}>{effect}</Suspense>;
}
