// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { SceneWelcomeBgId } from "@/modules/settings/store";

/**
 * The React Bits backgrounds offered as Background scenes. The components are
 * React Bits' own source (`src/components/ui/backgrounds/reactbits/`, added
 * with `npx shadcn@latest add @react-bits/<Name>-TS-TW`, which also records
 * the registry in components.json); this table is the only Nexis-side glue.
 *
 * Each scene gets the theme's three colours (accent, then two lighter tones
 * of it, from `themeEffectColors`), a dark field of its own, and light mode
 * when the app is light. Hover reactions stay ON: every one of these listens
 * for the pointer on `window`, so they follow the cursor through the glass
 * panes above them. Click effects (ripples, bursts, swirls, pulses) are OFF,
 * because they fire on `window` too: every click in the terminal or an
 * editor would set one off.
 *
 * The layer they draw in is exempt from app zoom (`.nexis-app-bg` in
 * globals.css): under CSS zoom their pointer maths and their canvas disagree
 * by the zoom factor, so the effect lands farther from the cursor the farther
 * right it is (AGENTS.md pitfall #15, same cause).
 */

type Colors = [string, string, string];
type SceneProps = (c: Colors, light: boolean) => Record<string, unknown>;

/** The dark field the scenes that take one sit on. */
const NIGHT = "#08070f";

type Scene = {
  label: string;
  Component: LazyExoticComponent<ComponentType<Record<string, unknown>>>;
  props: SceneProps;
};

// The components are typed with their own props; this table passes a plain
// object, so each is loaded as a component of loose props.
const load = (importer: () => Promise<{ default: unknown }>) =>
  lazy(async () => ({ default: (await importer()).default as ComponentType<Record<string, unknown>> }));

export const REACT_BITS_SCENES: Record<SceneWelcomeBgId, Scene> = {
  silk: {
    label: "Silk",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/Silk")),
    props: ([c0, , c2], light) => ({ color: c0, sheenColor: c2, lightMode: light, clickRipple: false }),
  },
  threads: {
    label: "Threads",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/Threads")),
    props: ([c0, c1]) => ({ color: c1, accentColor: c0 }),
  },
  plasma: {
    label: "Plasma",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/Plasma")),
    props: ([c0], light) => ({ color: c0, lightMode: light }),
  },
  plasmawave: {
    label: "Plasma Wave",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/PlasmaWave")),
    props: ([c0, , c2], light) => ({ colors: [c0, c2], lightMode: light }),
  },
  beams: {
    label: "Beams",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/Beams")),
    props: ([, c1], light) => ({ color: c1, backgroundColor: NIGHT, lightMode: light }),
  },
  floatinglines: {
    label: "Floating Lines",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/FloatingLines")),
    props: ([c0, , c2], light) => ({
      linesGradient: [c0, c2],
      backgroundColor: NIGHT,
      lightMode: light,
      clickSwirl: false,
    }),
  },
  gradientblinds: {
    label: "Gradient Blinds",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/GradientBlinds")),
    props: ([c0, c1, c2], light) => ({
      gradientColors: [NIGHT, c0, c1, c2],
      lightMode: light,
      clickEffect: "none",
    }),
  },
  grainient: {
    label: "Grainient",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/Grainient")),
    props: ([c0, c1, c2], light) => ({ colors: [NIGHT, c0, c1, c2], lightMode: light, clickSwirl: false }),
  },
  prismaticburst: {
    label: "Prismatic Burst",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/PrismaticBurst")),
    props: ([c0, c1, c2], light) => ({
      colors: [c0, c1, c2],
      lightMode: light,
      clickBurst: false,
    }),
  },
  pixelblast: {
    label: "Pixel Blast",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/PixelBlast")),
    props: ([c0, , c2], light) => ({ color: c0, accentColor: c2, lightMode: light, enableRipples: false }),
  },
  dither: {
    label: "Dither",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/Dither")),
    props: ([c0]) => ({ waveColor: c0, backgroundColor: NIGHT, clickRipple: false }),
  },
  faultyterminal: {
    label: "Faulty Terminal",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/FaultyTerminal")),
    props: ([, c1], light) => ({ tint: c1, lightMode: light, clickEffect: "none" }),
  },
  crtwarp: {
    label: "CRT Warp",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/CRTWarp")),
    props: ([c0], light) => ({ color: c0, backgroundColor: NIGHT, lightMode: light, changeOnClick: false }),
  },
  holomosaic: {
    label: "Holo Mosaic",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/HoloMosaic")),
    props: ([, , c2], light) => ({ color: NIGHT, metalColor: c2, lightMode: light, flipOnClick: false }),
  },
  patternwaves: {
    label: "Pattern Waves",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/PatternWaves")),
    props: ([c0]) => ({ color: c0, backgroundColor: NIGHT }),
  },
  microslats: {
    label: "Micro Slats",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/MicroSlats")),
    props: ([c0, , c2]) => ({ color: c0, glintColor: c2, backgroundColor: NIGHT }),
  },
  ghostfibers: {
    label: "Ghost Fibers",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/GhostFibers")),
    props: ([c0, c1, c2], light) => ({
      glowColor: c0,
      lineColor: c2,
      secondaryColor: c1,
      lightMode: light,
      pulseOnClick: false,
    }),
  },
  slicedwaves: {
    label: "Sliced Waves",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/SlicedWaves")),
    props: ([c0, c1, c2], light) => ({ color1: c2, color2: c1, color3: c0, lightMode: light }),
  },
  acidsquares: {
    label: "Acid Squares",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/AcidSquares")),
    props: ([c0, , c2], light) => ({
      color: NIGHT,
      accentColor: c0,
      secondaryColor: c2,
      lightMode: light,
      pulseOnClick: false,
    }),
  },
  ferrofluid: {
    label: "Ferrofluid",
    Component: load(() => import("@/components/ui/backgrounds/reactbits/Ferrofluid")),
    props: ([c0, c1, c2], light) => ({ colors: [c0, c1, c2], lightMode: light, clickPulse: false }),
  },
};
