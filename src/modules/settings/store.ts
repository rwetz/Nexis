// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import {
  DEFAULT_AUTOCOMPLETE_MODEL,
  DEFAULT_MODEL_ID,
  LMSTUDIO_DEFAULT_BASE_URL,
  MLX_DEFAULT_BASE_URL,
  OLLAMA_DEFAULT_BASE_URL,
  VLLM_DEFAULT_BASE_URL,
  XLLM_DEFAULT_BASE_URL,
  SGLANG_DEFAULT_BASE_URL,
  OPENAI_COMPATIBLE_DEFAULT_BASE_URL,
  type AutocompleteProviderId,
  type ModelId,
} from "@/modules/ai/config";
import { isPackId, PACK_IDS, type PackId } from "@/lib/packs";
import { DEFAULT_AI_ORB, isAiOrbPref, type AiOrbPref } from "@/components/orbs/ids";
import {
  clampQuickTerminalHeight,
  DEFAULT_QUICK_TERMINAL_HOTKEY,
  QUICK_TERMINAL_DEFAULT_HEIGHT,
} from "@/modules/window/quickTerminalConfig";
import {
  coerceSysmonInterval,
  SYSMON_DEFAULT_INTERVAL_MS,
} from "@/modules/sysmon/interval";
import {
  coerceLedgerMaxAgeDays,
  coerceLedgerMaxOutputMb,
  coerceLedgerMaxRecords,
  LEDGER_DEFAULT_MAX_AGE_DAYS,
  LEDGER_DEFAULT_MAX_OUTPUT_MB,
  LEDGER_DEFAULT_MAX_RECORDS,
  type LedgerMaxAgeDays,
  type LedgerMaxOutputMb,
  type LedgerMaxRecords,
} from "@/modules/terminal/lib/ledgerRetention";
import type { KeyBinding, ShortcutId } from "@/modules/shortcuts/shortcuts";
import { emit, listen, type UnlistenFn } from "@/platform/events";
import { openStore } from "@/platform/storage";
import { createWriteQueue } from "@/platform/persistence";
import { isLibraryPrefId } from "@/modules/welcome/backgroundLibrary";

export type ThemePref = "system" | "light" | "dark";

/** Contrast. "system" follows the OS (prefers-contrast / forced-colors). */
export type ContrastPref = "system" | "standard" | "high";

export function isContrastPref(value: unknown): value is ContrastPref {
  return value === "system" || value === "standard" || value === "high";
}

export const DEFAULT_THEME_ID = "nexis-default";

/** What sits under the UI as a picture. Builds before the overlay effects
 *  were split out also stored `"animated"` here; `loadPreferences` reads that
 *  as `"none"` and carries the effect over into `overlayEffect`. */
export type BackgroundKind = "none" | "image";

export type AnimatedBgId =
  | "aurora"
  | "particles"
  | "threads"
  | "nebula"
  | "waves"
  | "grid"
  | "embers";

/**
 * The background: what the welcome screen shows, and, with glass on, what
 * every pane between the title bar and the status bar is glass over.
 *
 * Two scenes ship with the app (Ward, the brand's ASCII motion, and Dark
 * Veil). `"image"` is the user's own picture (`backgroundImageId`). The rest
 * are downloaded from the background library (rwetz/nexis-backgrounds,
 * `src/modules/welcome/backgroundLibrary.ts`) and named `lib:<id>`.
 *
 * Overlay effects ({@link AnimatedBgId}) are a separate thing: they draw over
 * the whole window, not behind it.
 */
/** The built-ins that are React Bits backgrounds (`reactBitsScenes.tsx`). */
export type SceneWelcomeBgId =
  | "silk"
  | "threads"
  | "plasma"
  | "plasmawave"
  | "beams"
  | "floatinglines"
  | "gradientblinds"
  | "grainient"
  | "prismaticburst"
  | "pixelblast"
  | "dither"
  | "faultyterminal"
  | "crtwarp"
  | "holomosaic"
  | "patternwaves"
  | "microslats"
  | "ghostfibers"
  | "slicedwaves"
  | "acidsquares"
  | "ferrofluid";
export type BuiltinWelcomeBgId = "ward" | "darkveil" | SceneWelcomeBgId;
export type WelcomeBgId = BuiltinWelcomeBgId | "image" | `lib:${string}`;

export const SCENE_WELCOME_BGS: readonly SceneWelcomeBgId[] = [
  "silk",
  "threads",
  "plasma",
  "plasmawave",
  "beams",
  "floatinglines",
  "gradientblinds",
  "grainient",
  "prismaticburst",
  "pixelblast",
  "dither",
  "faultyterminal",
  "crtwarp",
  "holomosaic",
  "patternwaves",
  "microslats",
  "ghostfibers",
  "slicedwaves",
  "acidsquares",
  "ferrofluid",
];
export const isSceneWelcomeBg = (v: unknown): v is SceneWelcomeBgId =>
  SCENE_WELCOME_BGS.includes(v as SceneWelcomeBgId);

/** Built-ins, in rotation and picker order. Library ones follow them. */
export const WELCOME_BG_ORDER: readonly BuiltinWelcomeBgId[] = ["ward", "darkveil", ...SCENE_WELCOME_BGS];

export const WELCOME_BG_LABELS: Record<BuiltinWelcomeBgId, string> = {
  ward: "Ward",
  darkveil: "Dark Veil",
  silk: "Silk",
  threads: "Threads",
  plasma: "Plasma",
  plasmawave: "Plasma Wave",
  beams: "Beams",
  floatinglines: "Floating Lines",
  gradientblinds: "Gradient Blinds",
  grainient: "Grainient",
  prismaticburst: "Prismatic Burst",
  pixelblast: "Pixel Blast",
  dither: "Dither",
  faultyterminal: "Faulty Terminal",
  crtwarp: "CRT Warp",
  holomosaic: "Holo Mosaic",
  patternwaves: "Pattern Waves",
  microslats: "Micro Slats",
  ghostfibers: "Ghost Fibers",
  slicedwaves: "Sliced Waves",
  acidsquares: "Acid Squares",
  ferrofluid: "Ferrofluid",
};

/** A value the preference may hold: a built-in, or a library background. */
export function isWelcomeBgId(v: unknown): v is WelcomeBgId {
  return WELCOME_BG_ORDER.includes(v as BuiltinWelcomeBgId) || v === "image" || isLibraryPrefId(v);
}

/**
 * Advance one step through the built-ins and then the installed library
 * backgrounds (`installed`, as `lib:<id>`). A current value that is no longer
 * in the list (an uninstalled background) restarts at the first.
 */
export function nextWelcomeBg(current: WelcomeBgId, installed: readonly WelcomeBgId[] = []): WelcomeBgId {
  // Your own picture is a deliberate choice, not a stop on the tour.
  if (current === "image") return current;
  const all: WelcomeBgId[] = [...WELCOME_BG_ORDER, ...installed];
  const idx = all.indexOf(current);
  return all[(idx + 1) % all.length];
}

export const EDITOR_THEMES = [
  "atomone",
  "aura",
  "copilot",
  "github-dark",
  "github-light",
  "nord",
  "tokyo-night",
  "xcode-dark",
  "xcode-light",
] as const;

export type EditorThemeId = (typeof EDITOR_THEMES)[number];

export type FormatterLanguage =
  | "javascript"
  | "typescript"
  | "css"
  | "html"
  | "json"
  | "markdown"
  | "rust"
  | "c"
  | "cpp"
  | "python"
  | "go";

export type FormatterConfig = {
  command: string;
  enabled: boolean;
};

/** Per-tool approval behavior. `"auto-safe"` (offered for `bash_run` only)
 * auto-approves commands passing `checkAutoApprove` in `ai/lib/security.ts`
 * — a strict read-only allowlist — and prompts for everything else. */
export type ToolApprovalPolicy = "auto" | "auto-safe" | "prompt" | "deny";

export type TerminalCursorStyle = "bar" | "block" | "underline";

export const TERMINAL_CURSOR_STYLE_LABELS: Record<TerminalCursorStyle, string> = {
  bar: "Bar",
  block: "Block",
  underline: "Underline",
};

export const FORMATTER_LANGUAGE_LABELS: Record<FormatterLanguage, string> = {
  javascript: "JavaScript / JSX",
  typescript: "TypeScript / TSX",
  css: "CSS / SCSS / Less",
  html: "HTML",
  json: "JSON",
  markdown: "Markdown",
  rust: "Rust",
  c: "C",
  cpp: "C++",
  python: "Python",
  go: "Go",
};

export const DEFAULT_FORMATTERS: Record<FormatterLanguage, FormatterConfig> = {
  javascript: { command: 'prettier --write "{file}"', enabled: false },
  typescript: { command: 'prettier --write "{file}"', enabled: false },
  css:        { command: 'prettier --write "{file}"', enabled: false },
  html:       { command: 'prettier --write "{file}"', enabled: false },
  json:       { command: 'prettier --write "{file}"', enabled: false },
  markdown:   { command: 'prettier --write "{file}"', enabled: false },
  rust:       { command: 'rustfmt "{file}"', enabled: false },
  c:          { command: 'clang-format -i "{file}"', enabled: false },
  cpp:        { command: 'clang-format -i "{file}"', enabled: false },
  python:     { command: 'black "{file}"', enabled: false },
  go:         { command: 'gofmt -w "{file}"', enabled: false },
};

export type Preferences = {
  theme: ThemePref;
  themeId: string;
  /** Rainbow hover accent. Only the Nexis Default theme reads it — every
   * other theme's accent hue is its own identity. */
  rainbowAccent: boolean;
  /** High contrast: stronger text, borders and focus, no decorative layers.
   * Applies on top of any theme. */
  contrast: ContrastPref;
  backgroundKind: BackgroundKind;
  backgroundImageId: string | null;
  /** An animated effect drawn over the whole window, independent of the
   *  background image (both can be on). `null` is off. */
  overlayEffect: AnimatedBgId | null;
  /** 0..1, halved on render like the background image (BG_OPACITY_RENDER_FACTOR). */
  overlayEffectStrength: number;
  /** Three `#rrggbb` colours for the effect, or `null` to follow the theme. */
  overlayEffectColors: [string, string, string] | null;
  /** The background (see {@link WelcomeBgId}): the welcome screen, and what
   *  the panes are glass over when glass is on. */
  welcomeBackgroundId: WelcomeBgId;
  /** The sidebar's own background, or `null` to share the main one. */
  sidebarBackgroundId: WelcomeBgId | null;
  /** The picture `sidebarBackgroundId: "image"` shows (bgImageStore id). */
  sidebarBackgroundImageId: string | null;
  /** The colour Tinted glass is tinted with, `#rrggbb`, or `null` for the
   *  theme's accent. */
  glassTintColor: string | null;
  /** Advance `welcomeBackgroundId` one step through WELCOME_BG_ORDER each
   * time the welcome screen is shown, so it rotates as you use the app. */
  welcomeBackgroundCycle: boolean;
  glassChrome: "off" | "clear" | "regular" | "frosted" | "tinted";
  glassTint: number;
  backgroundOpacity: number;
  backgroundBlur: number;
  defaultModelId: ModelId;
  editorTheme: EditorThemeId;
  customInstructions: string;
  autostart: boolean;
  restoreWindowState: boolean;
  restoreTabs: boolean;
  autocompleteEnabled: boolean;
  autocompleteProvider: AutocompleteProviderId;
  autocompleteModelId: string;
  lmstudioBaseURL: string;
  lmstudioModelId: string;
  mlxBaseURL: string;
  mlxModelId: string;
  ollamaBaseURL: string;
  ollamaModelId: string;
  vllmBaseURL: string;
  vllmModelId: string;
  xllmBaseURL: string;
  xllmModelId: string;
  sglangBaseURL: string;
  sglangModelId: string;
  openaiCompatibleBaseURL: string;
  openaiCompatibleModelId: string;
  openaiCompatibleContextLimit: number;
  favoriteModelIds: string[];
  recentModelIds: string[];
  vimMode: boolean;
  showHidden: boolean;
  terminalWebglEnabled: boolean;
  terminalFontFamily: string;
  terminalLetterSpacing: number;
  terminalFontSize: number;
  /** CSS font-weight for regular terminal text (bold text stays bold). */
  terminalFontWeight: number;
  /** Full path of the shell for new terminals; "" = auto-detect (login
   * shell / $SHELL on unix, pwsh → powershell → cmd on Windows). A path
   * that doesn't exist falls back to auto-detection Rust-side. */
  defaultShellPath: string;
  terminalScrollback: number;
  lastWslDistro: string | null;
  zoomLevel: number;
  /** Size the UI to the screen instead of using `zoomLevel` (see autoZoomFor). */
  zoomAuto: boolean;
  shortcuts: Record<ShortcutId, KeyBinding[]>;
  terminalEnvVars: Record<string, string>;
  formatters: Record<FormatterLanguage, FormatterConfig>;
  formatOnSave: boolean;
  terminalSuggestionsEnabled: boolean;
  terminalCursorStyle: TerminalCursorStyle;
  terminalCursorBlink: boolean;
  /** OSC 52 clipboard *writes* (copy from tmux/vim/ssh). Reads are always
   * blocked in the handler regardless of this setting — see osc-handlers.ts. */
  terminalOsc52Clipboard: boolean;
  /** Ask before closing a terminal tab/pane whose shell is mid-command
   * (OSC 133 in-command). Without shell integration the check is silent. */
  terminalConfirmCloseBusy: boolean;
  /** Records finished commands to the per-workspace command ledger. Private
   *  terminals are excluded regardless of this, at the OSC 133 source. */
  commandLedgerEnabled: boolean;
  /** Ledger retention, metadata half: whichever of these binds first. Both
   * are enforced by `ledger_prune`, which runs on workspace open. */
  commandLedgerMaxRecords: LedgerMaxRecords;
  commandLedgerMaxAgeDays: LedgerMaxAgeDays;
  /** Ledger retention, output half — an independent byte cap, evicted
   * oldest-first. Separate from the metadata caps by decision (§7): blobs
   * dominate the footprint and are the least valuable per byte. */
  commandLedgerMaxOutputMb: LedgerMaxOutputMb;
  toolApprovalPolicies: Record<string, ToolApprovalPolicy>;
  wordWrap: boolean;
  /** Open the ML Lab panel automatically when a training run starts. */
  mlAutoOpenOnTrain: boolean;
  /** System Monitor poll period, ms. One of SYSMON_INTERVALS — a full
   * process refresh walks /proc, so the fast steps cost real CPU. */
  sysmonIntervalMs: number;
  /** Expansion packs currently enabled — see src/lib/packs.ts for the
   * taxonomy. Default is all packs on so upgrades change nothing. */
  enabledPacks: PackId[];
  /** The AI's shader orb (idle and while working), or "off" for the plain logo. */
  aiOrbId: AiOrbPref;
  /** The titlebar's tool launchers, in the order the user dragged them into.
   * Ids of tools that are not installed are ignored, and new tools are
   * appended, so the list never has to be migrated. */
  titlebarToolOrder: string[];
  /** Theme ids the user marked with the heart in the Theme Browser, oldest
   * first. Ids of themes that no longer exist are kept (a deleted custom
   * theme re-imported keeps its heart) and skipped when shown. */
  favoriteThemes: string[];
  /** Set once the first-run pack preset picker has been answered. */
  packsOnboarded: boolean;
  /** Completed Getting Started step ids (src/lib/onboarding.ts). Unknown ids
   * are kept rather than pruned: a pack toggled off and back on should
   * restore the ticks the user already earned, not reset them. */
  onboardingCompleted: string[];
  /** Set once the first-run tour has been finished or skipped. */
  onboardingTourDone: boolean;
  /** Debug status-bar readout of memory posture (slots/GL/scrollback/AI
   * history/recording). Development aid; polls only while enabled. */
  debugMemoryReport: boolean;
  /** Restore terminal scrollback on relaunch (persistent sessions Milestone
   * A). Only meaningful while restoreTabs is on. */
  terminalRestoreScrollback: boolean;
  /** Quick terminal: global-hotkey drop-down window. Off by default — it
   * claims a system-wide accelerator, which is not something to take without
   * being asked. */
  quickTerminalEnabled: boolean;
  /** Tauri accelerator that summons the quick terminal. */
  quickTerminalHotkey: string;
  /** Drop-down height as a fraction of the active monitor's height. */
  quickTerminalHeight: number;
  /** Hide the quick terminal when it loses focus (Ghostty's autohide). */
  quickTerminalHideOnBlur: boolean;
  /** Debug status-bar FPS meter (rAF-based main-thread jank readout).
   * Development aid; the rAF loop only runs while enabled. */
  debugFpsMeter: boolean;
};

const STORE_PATH = "nexis-settings.json";
const KEY_THEME = "theme";
const KEY_THEME_ID = "themeId";
const KEY_RAINBOW_ACCENT = "rainbowAccent";
const KEY_CONTRAST = "contrast";
const KEY_BG_KIND = "backgroundKind";
const KEY_BG_IMAGE_ID = "backgroundImageId";
/** Legacy: the effect id while effects shared `backgroundKind`. Read once to
 *  migrate into KEY_OVERLAY_EFFECT, never written. */
const KEY_BG_ANIMATED_ID = "backgroundAnimatedId";
const KEY_OVERLAY_EFFECT = "overlayEffect";
const KEY_OVERLAY_EFFECT_STRENGTH = "overlayEffectStrength";
const KEY_OVERLAY_EFFECT_COLORS = "overlayEffectColors";
const KEY_WELCOME_BG = "welcomeBackgroundId";
const KEY_WELCOME_BG_CYCLE = "welcomeBackgroundCycle";
const KEY_SIDEBAR_BG = "sidebarBackgroundId";
const KEY_SIDEBAR_BG_IMAGE_ID = "sidebarBackgroundImageId";
const KEY_GLASS_TINT_COLOR = "glassTintColor";
const KEY_GLASS_CHROME = "glassChrome";
const KEY_GLASS_TINT = "glassTint";
const KEY_BG_OPACITY = "backgroundOpacity";
const KEY_BG_BLUR = "backgroundBlur";
const KEY_DEFAULT_MODEL = "defaultModelId";
const KEY_EDITOR_THEME = "editorTheme";
const KEY_CUSTOM_INSTRUCTIONS = "customInstructions";
const KEY_AUTOSTART = "autostart";
const KEY_RESTORE_WINDOW = "restoreWindowState";
const KEY_RESTORE_TABS = "restoreTabs";
const KEY_AUTOCOMPLETE_ENABLED = "autocompleteEnabled";
const KEY_AUTOCOMPLETE_PROVIDER = "autocompleteProvider";
const KEY_AUTOCOMPLETE_MODEL = "autocompleteModelId";
const KEY_LMSTUDIO_BASE_URL = "lmstudioBaseURL";
const KEY_LMSTUDIO_MODEL_ID = "lmstudioModelId";
const KEY_MLX_BASE_URL = "mlxBaseURL";
const KEY_MLX_MODEL_ID = "mlxModelId";
const KEY_OLLAMA_BASE_URL = "ollamaBaseURL";
const KEY_OLLAMA_MODEL_ID = "ollamaModelId";
const KEY_VLLM_BASE_URL = "vllmBaseURL";
const KEY_VLLM_MODEL_ID = "vllmModelId";
const KEY_XLLM_BASE_URL = "xllmBaseURL";
const KEY_XLLM_MODEL_ID = "xllmModelId";
const KEY_SGLANG_BASE_URL = "sglangBaseURL";
const KEY_SGLANG_MODEL_ID = "sglangModelId";
const KEY_OPENAI_COMPAT_BASE_URL = "openaiCompatibleBaseURL";
const KEY_OPENAI_COMPAT_MODEL_ID = "openaiCompatibleModelId";
const KEY_OPENAI_COMPAT_CONTEXT_LIMIT = "openaiCompatibleContextLimit";
const KEY_FAVORITE_MODELS = "favoriteModelIds";
const KEY_RECENT_MODELS = "recentModelIds";
const KEY_VIM_MODE = "vimMode";
const KEY_SHOW_HIDDEN = "showHidden";
const LEGACY_KEY_SHOW_HIDDEN_DIRS = "showHiddenDirectories";
const KEY_TERMINAL_WEBGL_ENABLED = "terminalWebglEnabled";
const KEY_TERMINAL_FONT_FAMILY = "terminalFontFamily";
const KEY_TERMINAL_LETTER_SPACING = "terminalLetterSpacing";
const KEY_TERMINAL_FONT_SIZE = "terminalFontSize";
const KEY_TERMINAL_FONT_WEIGHT = "terminalFontWeight";
const KEY_DEFAULT_SHELL_PATH = "defaultShellPath";
const KEY_TERMINAL_SCROLLBACK = "terminalScrollback";
const KEY_LAST_WSL_DISTRO = "lastWslDistro";
const KEY_ZOOM_LEVEL = "zoomLevel";
const KEY_ZOOM_AUTO = "zoomAuto";
const KEY_SHORTCUTS = "shortcuts";
const KEY_TERMINAL_ENV_VARS = "terminalEnvVars";
const KEY_FORMATTERS = "formatters";
const KEY_FORMAT_ON_SAVE = "formatOnSave";
const KEY_TERMINAL_SUGGESTIONS = "terminalSuggestionsEnabled";
const KEY_TERMINAL_CURSOR_STYLE = "terminalCursorStyle";
const KEY_TERMINAL_CURSOR_BLINK = "terminalCursorBlink";
const KEY_TERMINAL_OSC52_CLIPBOARD = "terminalOsc52Clipboard";
const KEY_TERMINAL_CONFIRM_CLOSE_BUSY = "terminalConfirmCloseBusy";
const KEY_COMMAND_LEDGER_ENABLED = "commandLedgerEnabled";
const KEY_COMMAND_LEDGER_MAX_RECORDS = "commandLedgerMaxRecords";
const KEY_COMMAND_LEDGER_MAX_AGE_DAYS = "commandLedgerMaxAgeDays";
const KEY_COMMAND_LEDGER_MAX_OUTPUT_MB = "commandLedgerMaxOutputMb";
const KEY_TOOL_APPROVAL_POLICIES = "toolApprovalPolicies";
const KEY_WORD_WRAP = "wordWrap";
const KEY_ML_AUTO_OPEN = "mlAutoOpenOnTrain";
const KEY_SYSMON_INTERVAL = "sysmonIntervalMs";
const KEY_ENABLED_PACKS = "enabledPacks";
const KEY_AI_ORB = "aiOrbId";
const KEY_TITLEBAR_TOOL_ORDER = "titlebarToolOrder";
const KEY_FAVORITE_THEMES = "favoriteThemes";
const KEY_PACKS_ONBOARDED = "packsOnboarded";
const KEY_ONBOARDING_COMPLETED = "onboardingCompleted";
const KEY_ONBOARDING_TOUR_DONE = "onboardingTourDone";
const KEY_DEBUG_MEMORY_REPORT = "debugMemoryReport";
const KEY_TERMINAL_RESTORE_SCROLLBACK = "terminalRestoreScrollback";
const KEY_QUICK_TERMINAL_ENABLED = "quickTerminalEnabled";
const KEY_QUICK_TERMINAL_HOTKEY = "quickTerminalHotkey";
const KEY_QUICK_TERMINAL_HEIGHT = "quickTerminalHeight";
const KEY_QUICK_TERMINAL_HIDE_ON_BLUR = "quickTerminalHideOnBlur";
const KEY_DEBUG_FPS_METER = "debugFpsMeter";

export const TERMINAL_FONT_SIZE_DEFAULT = 14;
export const TERMINAL_FONT_SIZE_MIN = 8;
export const TERMINAL_FONT_SIZE_MAX = 32;

export const TERMINAL_FONT_SIZES = [
  10, 12, 13, 14, 15, 16, 18, 20, 22, 24,
] as const;

export const TERMINAL_FONT_WEIGHT_DEFAULT = 400;
export const TERMINAL_FONT_WEIGHTS = [
  { value: 300, label: "Light" },
  { value: 400, label: "Normal" },
  { value: 500, label: "Medium" },
  { value: 600, label: "Semibold" },
  { value: 700, label: "Bold" },
] as const;

export const TERMINAL_SCROLLBACK_DEFAULT = 2000;
export const TERMINAL_SCROLLBACK_MIN = 200;
export const TERMINAL_SCROLLBACK_MAX = 50_000;
export const TERMINAL_SCROLLBACK_PRESETS = [
  500, 1000, 2000, 5000, 10_000, 25_000,
] as const;

export const DEFAULT_PREFERENCES: Preferences = {
  theme: "system",
  themeId: DEFAULT_THEME_ID,
  rainbowAccent: true,
  contrast: "system",
  backgroundKind: "none",
  backgroundImageId: null,
  overlayEffect: null,
  overlayEffectStrength: 0.5,
  overlayEffectColors: null,
  welcomeBackgroundId: "ward",
  welcomeBackgroundCycle: false,
  sidebarBackgroundId: null,
  sidebarBackgroundImageId: null,
  glassTintColor: null,
  glassChrome: "off",
  glassTint: 0,
  backgroundOpacity: 0.5,
  backgroundBlur: 0,
  defaultModelId: DEFAULT_MODEL_ID,
  editorTheme: "atomone",
  customInstructions: "",
  autostart: false,
  restoreWindowState: true,
  restoreTabs: true,
  autocompleteEnabled: false,
  autocompleteProvider: "cerebras",
  autocompleteModelId: DEFAULT_AUTOCOMPLETE_MODEL.cerebras ?? "",
  lmstudioBaseURL: LMSTUDIO_DEFAULT_BASE_URL,
  lmstudioModelId: "",
  mlxBaseURL: MLX_DEFAULT_BASE_URL,
  mlxModelId: "",
  ollamaBaseURL: OLLAMA_DEFAULT_BASE_URL,
  ollamaModelId: "",
  vllmBaseURL: VLLM_DEFAULT_BASE_URL,
  vllmModelId: "",
  xllmBaseURL: XLLM_DEFAULT_BASE_URL,
  xllmModelId: "",
  sglangBaseURL: SGLANG_DEFAULT_BASE_URL,
  sglangModelId: "",
  openaiCompatibleBaseURL: OPENAI_COMPATIBLE_DEFAULT_BASE_URL,
  openaiCompatibleModelId: "",
  openaiCompatibleContextLimit: 128_000,
  favoriteModelIds: [],
  recentModelIds: [],
  vimMode: false,
  showHidden: false,
  terminalWebglEnabled: true,
  terminalFontFamily: "",
  terminalLetterSpacing: 0,
  terminalFontSize: TERMINAL_FONT_SIZE_DEFAULT,
  terminalFontWeight: TERMINAL_FONT_WEIGHT_DEFAULT,
  defaultShellPath: "",
  terminalScrollback: TERMINAL_SCROLLBACK_DEFAULT,
  lastWslDistro: null,
  zoomLevel: 1.0,
  zoomAuto: true,
  shortcuts: {} as Record<ShortcutId, KeyBinding[]>,
  terminalEnvVars: {},
  formatters: DEFAULT_FORMATTERS,
  formatOnSave: false,
  terminalSuggestionsEnabled: true,
  terminalCursorStyle: "bar",
  terminalCursorBlink: false,
  terminalOsc52Clipboard: true,
  terminalConfirmCloseBusy: true,
  // Off by default. This store is durable and holds command lines, so it is a
  // thing the user opts into rather than discovers after the fact.
  commandLedgerEnabled: false,
  commandLedgerMaxRecords: LEDGER_DEFAULT_MAX_RECORDS,
  commandLedgerMaxAgeDays: LEDGER_DEFAULT_MAX_AGE_DAYS,
  commandLedgerMaxOutputMb: LEDGER_DEFAULT_MAX_OUTPUT_MB,
  toolApprovalPolicies: {},
  wordWrap: false,
  mlAutoOpenOnTrain: false,
  sysmonIntervalMs: SYSMON_DEFAULT_INTERVAL_MS,
  enabledPacks: [...PACK_IDS],
  aiOrbId: DEFAULT_AI_ORB,
  titlebarToolOrder: [],
  favoriteThemes: [],
  packsOnboarded: false,
  onboardingCompleted: [],
  onboardingTourDone: false,
  debugMemoryReport: false,
  terminalRestoreScrollback: true,
  quickTerminalEnabled: false,
  quickTerminalHotkey: DEFAULT_QUICK_TERMINAL_HOTKEY,
  quickTerminalHeight: QUICK_TERMINAL_DEFAULT_HEIGHT,
  quickTerminalHideOnBlur: true,
  debugFpsMeter: false,
};

function mergeFormatters(
  saved: Partial<Record<FormatterLanguage, FormatterConfig>>,
): Record<FormatterLanguage, FormatterConfig> {
  const result = { ...DEFAULT_FORMATTERS };
  for (const [lang, cfg] of Object.entries(saved)) {
    if (lang in result && cfg) result[lang as FormatterLanguage] = cfg;
  }
  return result;
}

const store = openStore(STORE_PATH);

// LazyStore.onChange only fires within the writing process. The settings
// page lives in a separate webview, so writes there never reach the main
// window's subscribers. Mirror every setter through a Tauri event so any
// window can listen.
const PREFS_CHANGED_EVENT = "nexis://prefs-changed";
const queuePreferenceWrite = createWriteQueue();

async function writePref<T>(key: string, value: T): Promise<void> {
  await queuePreferenceWrite(async () => {
    await store.set(key, value);
    await store.save();
    await emit(PREFS_CHANGED_EVENT, { key, value });
  });
}

export async function loadPreferences(): Promise<Preferences> {
  // Single IPC roundtrip — fetching keys individually fans out to one
  // `plugin:store|get` per setting and is the dominant boot cost.
  const entries = await store.entries();
  const map = new Map<string, unknown>(entries);
  const get = <T>(k: string): T | undefined => map.get(k) as T | undefined;
  const overlay = readOverlayEffect(get);
  // The carry-over from `backgroundKind: "animated"` only holds while that key
  // still says so; choosing an image would end it and lose the effect on the
  // next launch. Write it down the first time it is read.
  if (get(KEY_OVERLAY_EFFECT) === undefined && overlay.overlayEffect !== null) {
    void writePref(KEY_OVERLAY_EFFECT, overlay.overlayEffect);
    void writePref(KEY_OVERLAY_EFFECT_STRENGTH, overlay.overlayEffectStrength);
  }
  // The background image used to be a faint layer over the whole window,
  // switched on by `backgroundKind: "image"`. It is one of the backgrounds
  // now: carry the choice over once, then retire the old switch.
  const legacyImage = get(KEY_BG_KIND) === "image" && !!get<string | null>(KEY_BG_IMAGE_ID);
  if (legacyImage) {
    void writePref(KEY_WELCOME_BG, "image");
    void writePref(KEY_BG_KIND, "none");
  }
  const storedBg = legacyImage ? "image" : get<WelcomeBgId>(KEY_WELCOME_BG);
  const storedSidebarBg = get<unknown>(KEY_SIDEBAR_BG);
  return {
    theme: get<ThemePref>(KEY_THEME) ?? DEFAULT_PREFERENCES.theme,
    themeId: get<string>(KEY_THEME_ID) ?? DEFAULT_PREFERENCES.themeId,
    rainbowAccent:
      get<boolean>(KEY_RAINBOW_ACCENT) ?? DEFAULT_PREFERENCES.rainbowAccent,
    contrast: isContrastPref(get(KEY_CONTRAST))
      ? (get(KEY_CONTRAST) as ContrastPref)
      : DEFAULT_PREFERENCES.contrast,
    backgroundKind: "none",
    backgroundImageId:
      get<string | null>(KEY_BG_IMAGE_ID) ??
      DEFAULT_PREFERENCES.backgroundImageId,
    ...overlay,
    overlayEffectColors: parseEffectColors(get(KEY_OVERLAY_EFFECT_COLORS)),
    // A value stored by an earlier build may name a background that no
    // longer exists ("dotgrid"). Falling through to the default beats
    // rendering nothing at all.
    welcomeBackgroundId: isWelcomeBgId(storedBg)
      ? storedBg
      : DEFAULT_PREFERENCES.welcomeBackgroundId,
    sidebarBackgroundId: isWelcomeBgId(storedSidebarBg) ? storedSidebarBg : null,
    sidebarBackgroundImageId:
      get<string | null>(KEY_SIDEBAR_BG_IMAGE_ID) ?? null,
    glassTintColor: parseHexColor(get(KEY_GLASS_TINT_COLOR)),
    welcomeBackgroundCycle:
      get<boolean>(KEY_WELCOME_BG_CYCLE) ??
      DEFAULT_PREFERENCES.welcomeBackgroundCycle,
    glassChrome: (["off", "clear", "regular", "frosted", "tinted"] as const).find((v) => v === get(KEY_GLASS_CHROME)) ?? "off",
    glassTint: clampBgOpacity(get<number>(KEY_GLASS_TINT) ?? 0),
    backgroundOpacity: clampBgOpacity(
      get<number>(KEY_BG_OPACITY) ?? DEFAULT_PREFERENCES.backgroundOpacity,
    ),
    backgroundBlur: clampBlur(
      get<number>(KEY_BG_BLUR) ?? DEFAULT_PREFERENCES.backgroundBlur,
    ),
    defaultModelId:
      get<ModelId>(KEY_DEFAULT_MODEL) ?? DEFAULT_PREFERENCES.defaultModelId,
    editorTheme:
      get<EditorThemeId>(KEY_EDITOR_THEME) ?? DEFAULT_PREFERENCES.editorTheme,
    customInstructions:
      get<string>(KEY_CUSTOM_INSTRUCTIONS) ??
      DEFAULT_PREFERENCES.customInstructions,
    autostart: get<boolean>(KEY_AUTOSTART) ?? DEFAULT_PREFERENCES.autostart,
    restoreWindowState:
      get<boolean>(KEY_RESTORE_WINDOW) ??
      DEFAULT_PREFERENCES.restoreWindowState,
    restoreTabs:
      get<boolean>(KEY_RESTORE_TABS) ?? DEFAULT_PREFERENCES.restoreTabs,
    autocompleteEnabled:
      get<boolean>(KEY_AUTOCOMPLETE_ENABLED) ??
      DEFAULT_PREFERENCES.autocompleteEnabled,
    autocompleteProvider:
      get<AutocompleteProviderId>(KEY_AUTOCOMPLETE_PROVIDER) ??
      DEFAULT_PREFERENCES.autocompleteProvider,
    autocompleteModelId:
      get<string>(KEY_AUTOCOMPLETE_MODEL) ??
      DEFAULT_PREFERENCES.autocompleteModelId,
    lmstudioBaseURL:
      get<string>(KEY_LMSTUDIO_BASE_URL) ?? DEFAULT_PREFERENCES.lmstudioBaseURL,
    lmstudioModelId:
      get<string>(KEY_LMSTUDIO_MODEL_ID) ?? DEFAULT_PREFERENCES.lmstudioModelId,
    mlxBaseURL:
      get<string>(KEY_MLX_BASE_URL) ?? DEFAULT_PREFERENCES.mlxBaseURL,
    mlxModelId:
      get<string>(KEY_MLX_MODEL_ID) ?? DEFAULT_PREFERENCES.mlxModelId,
    ollamaBaseURL:
      get<string>(KEY_OLLAMA_BASE_URL) ?? DEFAULT_PREFERENCES.ollamaBaseURL,
    ollamaModelId:
      get<string>(KEY_OLLAMA_MODEL_ID) ?? DEFAULT_PREFERENCES.ollamaModelId,
    vllmBaseURL:
      get<string>(KEY_VLLM_BASE_URL) ?? DEFAULT_PREFERENCES.vllmBaseURL,
    vllmModelId:
      get<string>(KEY_VLLM_MODEL_ID) ?? DEFAULT_PREFERENCES.vllmModelId,
    xllmBaseURL:
      get<string>(KEY_XLLM_BASE_URL) ?? DEFAULT_PREFERENCES.xllmBaseURL,
    xllmModelId:
      get<string>(KEY_XLLM_MODEL_ID) ?? DEFAULT_PREFERENCES.xllmModelId,
    sglangBaseURL:
      get<string>(KEY_SGLANG_BASE_URL) ?? DEFAULT_PREFERENCES.sglangBaseURL,
    sglangModelId:
      get<string>(KEY_SGLANG_MODEL_ID) ?? DEFAULT_PREFERENCES.sglangModelId,
    openaiCompatibleBaseURL:
      get<string>(KEY_OPENAI_COMPAT_BASE_URL) ??
      DEFAULT_PREFERENCES.openaiCompatibleBaseURL,
    openaiCompatibleModelId:
      get<string>(KEY_OPENAI_COMPAT_MODEL_ID) ??
      DEFAULT_PREFERENCES.openaiCompatibleModelId,
    openaiCompatibleContextLimit:
      get<number>(KEY_OPENAI_COMPAT_CONTEXT_LIMIT) ??
      DEFAULT_PREFERENCES.openaiCompatibleContextLimit,
    favoriteModelIds:
      get<string[]>(KEY_FAVORITE_MODELS) ??
      DEFAULT_PREFERENCES.favoriteModelIds,
    recentModelIds:
      get<string[]>(KEY_RECENT_MODELS) ?? DEFAULT_PREFERENCES.recentModelIds,
    vimMode: get<boolean>(KEY_VIM_MODE) ?? DEFAULT_PREFERENCES.vimMode,
    showHidden:
      get<boolean>(KEY_SHOW_HIDDEN) ??
      get<boolean>(LEGACY_KEY_SHOW_HIDDEN_DIRS) ??
      DEFAULT_PREFERENCES.showHidden,
    terminalWebglEnabled:
      get<boolean>(KEY_TERMINAL_WEBGL_ENABLED) ??
      DEFAULT_PREFERENCES.terminalWebglEnabled,
    terminalFontFamily:
      get<string>(KEY_TERMINAL_FONT_FAMILY) ??
      DEFAULT_PREFERENCES.terminalFontFamily,
    terminalLetterSpacing:
      get<number>(KEY_TERMINAL_LETTER_SPACING) ??
      DEFAULT_PREFERENCES.terminalLetterSpacing,
    terminalFontSize:
      get<number>(KEY_TERMINAL_FONT_SIZE) ??
      DEFAULT_PREFERENCES.terminalFontSize,
    terminalFontWeight: clampFontWeight(
      get<number>(KEY_TERMINAL_FONT_WEIGHT) ??
        DEFAULT_PREFERENCES.terminalFontWeight,
    ),
    defaultShellPath:
      get<string>(KEY_DEFAULT_SHELL_PATH) ??
      DEFAULT_PREFERENCES.defaultShellPath,
    terminalScrollback: clampScrollback(
      get<number>(KEY_TERMINAL_SCROLLBACK) ??
        DEFAULT_PREFERENCES.terminalScrollback,
    ),
    lastWslDistro:
      get<string | null>(KEY_LAST_WSL_DISTRO) ??
      DEFAULT_PREFERENCES.lastWslDistro,
    zoomLevel: get<number>(KEY_ZOOM_LEVEL) ?? DEFAULT_PREFERENCES.zoomLevel,
    // On for a fresh install; off for anyone who already picked a zoom, so an
    // update never overrides a size they chose by hand.
    zoomAuto: get<boolean>(KEY_ZOOM_AUTO) ?? get(KEY_ZOOM_LEVEL) === undefined,
    shortcuts:
      get<Record<ShortcutId, KeyBinding[]>>(KEY_SHORTCUTS) ??
      DEFAULT_PREFERENCES.shortcuts,
    terminalEnvVars:
      get<Record<string, string>>(KEY_TERMINAL_ENV_VARS) ??
      DEFAULT_PREFERENCES.terminalEnvVars,
    formatters: mergeFormatters(
      get<Partial<Record<FormatterLanguage, FormatterConfig>>>(KEY_FORMATTERS) ?? {},
    ),
    formatOnSave: get<boolean>(KEY_FORMAT_ON_SAVE) ?? DEFAULT_PREFERENCES.formatOnSave,
    terminalSuggestionsEnabled:
      get<boolean>(KEY_TERMINAL_SUGGESTIONS) ??
      DEFAULT_PREFERENCES.terminalSuggestionsEnabled,
    terminalCursorStyle:
      get<TerminalCursorStyle>(KEY_TERMINAL_CURSOR_STYLE) ??
      DEFAULT_PREFERENCES.terminalCursorStyle,
    terminalCursorBlink:
      get<boolean>(KEY_TERMINAL_CURSOR_BLINK) ??
      DEFAULT_PREFERENCES.terminalCursorBlink,
    terminalOsc52Clipboard:
      get<boolean>(KEY_TERMINAL_OSC52_CLIPBOARD) ??
      DEFAULT_PREFERENCES.terminalOsc52Clipboard,
    terminalConfirmCloseBusy:
      get<boolean>(KEY_TERMINAL_CONFIRM_CLOSE_BUSY) ??
      DEFAULT_PREFERENCES.terminalConfirmCloseBusy,
    commandLedgerEnabled:
      get<boolean>(KEY_COMMAND_LEDGER_ENABLED) ??
      DEFAULT_PREFERENCES.commandLedgerEnabled,
    // Snapped to the allowed steps. A hand-edited age limit of 0 would make
    // the next prune delete the whole log, so this is a guard, not tidiness.
    commandLedgerMaxRecords: coerceLedgerMaxRecords(
      get<number>(KEY_COMMAND_LEDGER_MAX_RECORDS),
    ),
    commandLedgerMaxAgeDays: coerceLedgerMaxAgeDays(
      get<number>(KEY_COMMAND_LEDGER_MAX_AGE_DAYS),
    ),
    commandLedgerMaxOutputMb: coerceLedgerMaxOutputMb(
      get<number>(KEY_COMMAND_LEDGER_MAX_OUTPUT_MB),
    ),
    toolApprovalPolicies:
      get<Record<string, ToolApprovalPolicy>>(KEY_TOOL_APPROVAL_POLICIES) ??
      DEFAULT_PREFERENCES.toolApprovalPolicies,
    wordWrap: get<boolean>(KEY_WORD_WRAP) ?? DEFAULT_PREFERENCES.wordWrap,
    mlAutoOpenOnTrain:
      get<boolean>(KEY_ML_AUTO_OPEN) ?? DEFAULT_PREFERENCES.mlAutoOpenOnTrain,
    // Snapped to the allowed steps: a hand-edited config must not be able to
    // set a 1 ms poll and pin a core on process refreshes.
    sysmonIntervalMs: coerceSysmonInterval(get<number>(KEY_SYSMON_INTERVAL)),
    // Unknown ids (renamed/removed packs in an older or newer config) are
    // dropped rather than kept as dead entries.
    enabledPacks: (
      get<string[]>(KEY_ENABLED_PACKS) ?? DEFAULT_PREFERENCES.enabledPacks
    ).filter(isPackId),
    packsOnboarded:
      get<boolean>(KEY_PACKS_ONBOARDED) ?? DEFAULT_PREFERENCES.packsOnboarded,
    // An orb id from a newer build, or a removed one, falls back to the default.
    aiOrbId: isAiOrbPref(get<unknown>(KEY_AI_ORB))
      ? (get<AiOrbPref>(KEY_AI_ORB) as AiOrbPref)
      : DEFAULT_PREFERENCES.aiOrbId,
    titlebarToolOrder: ((v) => (Array.isArray(v) ? v : []))(get<unknown>(KEY_TITLEBAR_TOOL_ORDER)).filter(
      (id): id is string => typeof id === "string",
    ),
    favoriteThemes: ((v) => (Array.isArray(v) ? v : []))(get<unknown>(KEY_FAVORITE_THEMES)).filter(
      (id): id is string => typeof id === "string",
    ),
    // Filtered to strings only: the ids are matched against the step table at
    // render time, so a hand-edited config cannot inject a non-string here.
    onboardingCompleted: (
      get<unknown[]>(KEY_ONBOARDING_COMPLETED) ??
      DEFAULT_PREFERENCES.onboardingCompleted
    ).filter((v): v is string => typeof v === "string"),
    onboardingTourDone:
      get<boolean>(KEY_ONBOARDING_TOUR_DONE) ??
      DEFAULT_PREFERENCES.onboardingTourDone,
    debugMemoryReport:
      get<boolean>(KEY_DEBUG_MEMORY_REPORT) ??
      DEFAULT_PREFERENCES.debugMemoryReport,
    terminalRestoreScrollback:
      get<boolean>(KEY_TERMINAL_RESTORE_SCROLLBACK) ??
      DEFAULT_PREFERENCES.terminalRestoreScrollback,
    quickTerminalEnabled:
      get<boolean>(KEY_QUICK_TERMINAL_ENABLED) ??
      DEFAULT_PREFERENCES.quickTerminalEnabled,
    quickTerminalHotkey:
      get<string>(KEY_QUICK_TERMINAL_HOTKEY) ??
      DEFAULT_PREFERENCES.quickTerminalHotkey,
    quickTerminalHeight:
      get<number>(KEY_QUICK_TERMINAL_HEIGHT) ??
      DEFAULT_PREFERENCES.quickTerminalHeight,
    quickTerminalHideOnBlur:
      get<boolean>(KEY_QUICK_TERMINAL_HIDE_ON_BLUR) ??
      DEFAULT_PREFERENCES.quickTerminalHideOnBlur,
    debugFpsMeter:
      get<boolean>(KEY_DEBUG_FPS_METER) ?? DEFAULT_PREFERENCES.debugFpsMeter,
  };
}

export async function setTheme(value: ThemePref): Promise<void> {
  await writePref(KEY_THEME, value);
}

export async function setThemeId(value: string): Promise<void> {
  await writePref(KEY_THEME_ID, value);
}

/** Slider stores 0..1. Actual rendered opacity is halved in SurfaceLayer
 *  so the image never exceeds 50% — keeps UI/terminal readable at any setting. */
export const BG_OPACITY_RENDER_FACTOR = 0.5;

function clampBgOpacity(v: number): number {
  if (!Number.isFinite(v)) return 0.7;
  return Math.min(1, Math.max(0, v));
}

function clampBlur(v: number): number {
  if (!Number.isFinite(v)) return 16;
  return Math.min(64, Math.max(0, Math.round(v)));
}

export async function setRainbowAccent(value: boolean): Promise<void> {
  await writePref(KEY_RAINBOW_ACCENT, value);
}

export async function setContrast(value: ContrastPref): Promise<void> {
  await writePref(KEY_CONTRAST, value);
}

export async function setBackgroundKind(value: BackgroundKind): Promise<void> {
  await writePref(KEY_BG_KIND, value);
}

export async function setBackgroundImageId(value: string | null): Promise<void> {
  await writePref(KEY_BG_IMAGE_ID, value);
}

export async function setOverlayEffect(value: AnimatedBgId | null): Promise<void> {
  await writePref(KEY_OVERLAY_EFFECT, value);
}

export async function setOverlayEffectStrength(value: number): Promise<void> {
  await writePref(KEY_OVERLAY_EFFECT_STRENGTH, clampBgOpacity(value));
}

export async function setOverlayEffectColors(
  value: [string, string, string] | null,
): Promise<void> {
  await writePref(KEY_OVERLAY_EFFECT_COLORS, value ? parseEffectColors(value) : null);
}

const HEX = /^#[0-9a-f]{6}$/i;

/** One `#rrggbb` string (lowercased), or null for anything else. */
export function parseHexColor(v: unknown): string | null {
  return typeof v === "string" && HEX.test(v) ? v.toLowerCase() : null;
}

/** Three `#rrggbb` strings, or null for anything else (follow the theme). */
export function parseEffectColors(v: unknown): [string, string, string] | null {
  if (!Array.isArray(v) || v.length !== 3) return null;
  if (!v.every((c) => typeof c === "string" && HEX.test(c))) return null;
  return [v[0].toLowerCase(), v[1].toLowerCase(), v[2].toLowerCase()];
}

export const ANIMATED_BG_IDS: readonly AnimatedBgId[] = [
  "aurora",
  "particles",
  "threads",
  "nebula",
  "waves",
  "grid",
  "embers",
];
const isAnimatedBgId = (v: unknown): v is AnimatedBgId =>
  ANIMATED_BG_IDS.includes(v as AnimatedBgId);

/**
 * The overlay effect, migrating the pre-split shape on the fly. Until an
 * effect has been chosen with the new setting, a stored
 * `backgroundKind: "animated"` still means "this effect is on", at the
 * strength the shared opacity slider had. `loadPreferences` then persists
 * the carried-over values, so later changes to `backgroundKind` cannot undo it.
 */
export function readOverlayEffect(
  get: <T>(k: string) => T | undefined,
): Pick<Preferences, "overlayEffect" | "overlayEffectStrength"> {
  const stored = get<unknown>(KEY_OVERLAY_EFFECT);
  if (stored !== undefined) {
    return {
      overlayEffect: isAnimatedBgId(stored) ? stored : null,
      overlayEffectStrength: clampBgOpacity(
        get<number>(KEY_OVERLAY_EFFECT_STRENGTH) ??
          DEFAULT_PREFERENCES.overlayEffectStrength,
      ),
    };
  }
  if (get(KEY_BG_KIND) === "animated") {
    const legacy = get<unknown>(KEY_BG_ANIMATED_ID);
    return {
      overlayEffect: isAnimatedBgId(legacy) ? legacy : "aurora",
      overlayEffectStrength: clampBgOpacity(
        get<number>(KEY_BG_OPACITY) ?? DEFAULT_PREFERENCES.overlayEffectStrength,
      ),
    };
  }
  return {
    overlayEffect: null,
    overlayEffectStrength: DEFAULT_PREFERENCES.overlayEffectStrength,
  };
}

export async function setWelcomeBackgroundId(value: WelcomeBgId): Promise<void> {
  await writePref(KEY_WELCOME_BG, value);
}

export async function setWelcomeBackgroundCycle(value: boolean): Promise<void> {
  await writePref(KEY_WELCOME_BG_CYCLE, value);
}

export async function setSidebarBackgroundId(value: WelcomeBgId | null): Promise<void> {
  await writePref(KEY_SIDEBAR_BG, value);
}

export async function setSidebarBackgroundImageId(value: string | null): Promise<void> {
  await writePref(KEY_SIDEBAR_BG_IMAGE_ID, value);
}

export async function setGlassTintColor(value: string | null): Promise<void> {
  await writePref(KEY_GLASS_TINT_COLOR, parseHexColor(value));
}



export async function setGlassChrome(value: Preferences["glassChrome"]): Promise<void> {
  await writePref(KEY_GLASS_CHROME, value);
}

export async function setGlassTint(value: number): Promise<void> {
  await writePref(KEY_GLASS_TINT, clampBgOpacity(value));
}

export async function setBackgroundOpacity(value: number): Promise<void> {
  await writePref(KEY_BG_OPACITY, clampBgOpacity(value));
}

export async function setBackgroundBlur(value: number): Promise<void> {
  await writePref(KEY_BG_BLUR, clampBlur(value));
}

export async function setDefaultModel(value: ModelId): Promise<void> {
  await writePref(KEY_DEFAULT_MODEL, value);
}

export async function setEditorTheme(value: EditorThemeId): Promise<void> {
  await writePref(KEY_EDITOR_THEME, value);
}

export async function setCustomInstructions(value: string): Promise<void> {
  await writePref(KEY_CUSTOM_INSTRUCTIONS, value);
}

export async function setAutostart(value: boolean): Promise<void> {
  await writePref(KEY_AUTOSTART, value);
}

export async function setRestoreWindowState(value: boolean): Promise<void> {
  await writePref(KEY_RESTORE_WINDOW, value);
}

export async function setRestoreTabs(value: boolean): Promise<void> {
  await writePref(KEY_RESTORE_TABS, value);
}

export async function setQuickTerminalEnabled(value: boolean): Promise<void> {
  await writePref(KEY_QUICK_TERMINAL_ENABLED, value);
}

export async function setQuickTerminalHeight(value: number): Promise<void> {
  await writePref(KEY_QUICK_TERMINAL_HEIGHT, clampQuickTerminalHeight(value));
}

export async function setQuickTerminalHideOnBlur(
  value: boolean,
): Promise<void> {
  await writePref(KEY_QUICK_TERMINAL_HIDE_ON_BLUR, value);
}

export async function setAutocompleteEnabled(value: boolean): Promise<void> {
  await writePref(KEY_AUTOCOMPLETE_ENABLED, value);
}

export async function setAutocompleteProvider(
  value: AutocompleteProviderId,
): Promise<void> {
  await writePref(KEY_AUTOCOMPLETE_PROVIDER, value);
}

export async function setAutocompleteModelId(value: string): Promise<void> {
  await writePref(KEY_AUTOCOMPLETE_MODEL, value);
}

export async function setLmstudioBaseURL(value: string): Promise<void> {
  await writePref(KEY_LMSTUDIO_BASE_URL, value);
}

export async function setLmstudioModelId(value: string): Promise<void> {
  await writePref(KEY_LMSTUDIO_MODEL_ID, value);
}

export async function setMlxBaseURL(value: string): Promise<void> {
  await writePref(KEY_MLX_BASE_URL, value);
}

export async function setMlxModelId(value: string): Promise<void> {
  await writePref(KEY_MLX_MODEL_ID, value);
}

export async function setOllamaBaseURL(value: string): Promise<void> {
  await writePref(KEY_OLLAMA_BASE_URL, value);
}

export async function setOllamaModelId(value: string): Promise<void> {
  await writePref(KEY_OLLAMA_MODEL_ID, value);
}

export async function setVllmBaseURL(value: string): Promise<void> {
  await writePref(KEY_VLLM_BASE_URL, value);
}

export async function setVllmModelId(value: string): Promise<void> {
  await writePref(KEY_VLLM_MODEL_ID, value);
}

export async function setXllmBaseURL(value: string): Promise<void> {
  await writePref(KEY_XLLM_BASE_URL, value);
}

export async function setXllmModelId(value: string): Promise<void> {
  await writePref(KEY_XLLM_MODEL_ID, value);
}

export async function setSglangBaseURL(value: string): Promise<void> {
  await writePref(KEY_SGLANG_BASE_URL, value);
}

export async function setSglangModelId(value: string): Promise<void> {
  await writePref(KEY_SGLANG_MODEL_ID, value);
}

export async function setOpenaiCompatibleBaseURL(value: string): Promise<void> {
  await writePref(KEY_OPENAI_COMPAT_BASE_URL, value);
}

export async function setOpenaiCompatibleModelId(value: string): Promise<void> {
  await writePref(KEY_OPENAI_COMPAT_MODEL_ID, value);
}

export async function setOpenaiCompatibleContextLimit(
  value: number,
): Promise<void> {
  const clamped = Number.isFinite(value)
    ? Math.max(1_000, Math.round(value))
    : DEFAULT_PREFERENCES.openaiCompatibleContextLimit;
  await writePref(KEY_OPENAI_COMPAT_CONTEXT_LIMIT, clamped);
}

export async function setFavoriteModelIds(value: string[]): Promise<void> {
  await writePref(KEY_FAVORITE_MODELS, value);
}

export async function setRecentModelIds(value: string[]): Promise<void> {
  await writePref(KEY_RECENT_MODELS, value);
}

export async function setVimMode(value: boolean): Promise<void> {
  await writePref(KEY_VIM_MODE, value);
}

export async function setShowHidden(value: boolean): Promise<void> {
  await writePref(KEY_SHOW_HIDDEN, value);
}

export async function setTerminalWebglEnabled(value: boolean): Promise<void> {
  await writePref(KEY_TERMINAL_WEBGL_ENABLED, value);
}

export async function setTerminalFontFamily(value: string): Promise<void> {
  await writePref(KEY_TERMINAL_FONT_FAMILY, value.trim());
}

export async function setTerminalLetterSpacing(value: number): Promise<void> {
  const clamped = Number.isFinite(value) ? Math.max(-10, Math.min(10, Math.round(value))) : 0;
  await writePref(KEY_TERMINAL_LETTER_SPACING, clamped);
}

export async function setTerminalFontSize(value: number): Promise<void> {
  const clamped = Number.isFinite(value)
    ? Math.min(
        TERMINAL_FONT_SIZE_MAX,
        Math.max(TERMINAL_FONT_SIZE_MIN, Math.round(value)),
      )
    : TERMINAL_FONT_SIZE_DEFAULT;
  await writePref(KEY_TERMINAL_FONT_SIZE, clamped);
}

function clampFontWeight(v: number): number {
  if (!Number.isFinite(v)) return TERMINAL_FONT_WEIGHT_DEFAULT;
  return Math.min(900, Math.max(100, Math.round(v / 100) * 100));
}

export async function setTerminalFontWeight(value: number): Promise<void> {
  await writePref(KEY_TERMINAL_FONT_WEIGHT, clampFontWeight(value));
}

export async function setDefaultShellPath(value: string): Promise<void> {
  await writePref(KEY_DEFAULT_SHELL_PATH, value.trim());
}

function clampScrollback(value: number): number {
  if (!Number.isFinite(value)) return TERMINAL_SCROLLBACK_DEFAULT;
  return Math.min(
    TERMINAL_SCROLLBACK_MAX,
    Math.max(TERMINAL_SCROLLBACK_MIN, Math.round(value)),
  );
}

export async function setTerminalScrollback(value: number): Promise<void> {
  await writePref(KEY_TERMINAL_SCROLLBACK, clampScrollback(value));
}

export async function setLastWslDistro(value: string | null): Promise<void> {
  await writePref(KEY_LAST_WSL_DISTRO, value);
}

export async function setZoomLevel(value: number): Promise<void> {
  await writePref(KEY_ZOOM_LEVEL, value);
}

export async function setZoomAuto(value: boolean): Promise<void> {
  await writePref(KEY_ZOOM_AUTO, value);
}

/** The screen width (CSS px) that auto zoom treats as "100%". */
export const AUTO_ZOOM_BASE_WIDTH = 2560;

/**
 * The zoom that fits a screen `screenCssWidth` CSS pixels wide: the UI is
 * sized as if the screen were at most 2560 px wide. A 4K screen at 100% OS
 * scaling (3840 CSS px) gets 150%; the same screen at 150% OS scaling already
 * reports 2560 and gets 100%, so OS scaling is never applied twice. Smaller
 * screens stay at 100%; it never goes past 200%. Snapped to 5% steps.
 */
export function autoZoomFor(screenCssWidth: number): number {
  if (!Number.isFinite(screenCssWidth) || screenCssWidth <= 0) return 1;
  const raw = screenCssWidth / AUTO_ZOOM_BASE_WIDTH;
  const snapped = Math.round(raw * 20) / 20;
  return Math.min(2, Math.max(1, snapped));
}

export async function setShortcuts(
  value: Record<ShortcutId, KeyBinding[]> | {},
): Promise<void> {
  await writePref(KEY_SHORTCUTS, value);
}

export async function setTerminalEnvVars(
  value: Record<string, string>,
): Promise<void> {
  await writePref(KEY_TERMINAL_ENV_VARS, value);
}

export async function setTerminalSuggestionsEnabled(value: boolean): Promise<void> {
  await writePref(KEY_TERMINAL_SUGGESTIONS, value);
}

export async function setTerminalCursorStyle(
  value: TerminalCursorStyle,
): Promise<void> {
  await writePref(KEY_TERMINAL_CURSOR_STYLE, value);
}

export async function setTerminalCursorBlink(value: boolean): Promise<void> {
  await writePref(KEY_TERMINAL_CURSOR_BLINK, value);
}

export async function setTerminalOsc52Clipboard(value: boolean): Promise<void> {
  await writePref(KEY_TERMINAL_OSC52_CLIPBOARD, value);
}

export async function setTerminalConfirmCloseBusy(value: boolean): Promise<void> {
  await writePref(KEY_TERMINAL_CONFIRM_CLOSE_BUSY, value);
}

export async function setCommandLedgerEnabled(value: boolean): Promise<void> {
  await writePref(KEY_COMMAND_LEDGER_ENABLED, value);
}

export async function setCommandLedgerMaxRecords(
  value: LedgerMaxRecords,
): Promise<void> {
  await writePref(KEY_COMMAND_LEDGER_MAX_RECORDS, value);
}

export async function setCommandLedgerMaxAgeDays(
  value: LedgerMaxAgeDays,
): Promise<void> {
  await writePref(KEY_COMMAND_LEDGER_MAX_AGE_DAYS, value);
}

export async function setCommandLedgerMaxOutputMb(
  value: LedgerMaxOutputMb,
): Promise<void> {
  await writePref(KEY_COMMAND_LEDGER_MAX_OUTPUT_MB, value);
}

export async function setToolApprovalPolicies(
  value: Record<string, ToolApprovalPolicy>,
): Promise<void> {
  await writePref(KEY_TOOL_APPROVAL_POLICIES, value);
}

export async function setFormatters(
  value: Record<FormatterLanguage, FormatterConfig>,
): Promise<void> {
  await writePref(KEY_FORMATTERS, value);
}

export async function setFormatOnSave(value: boolean): Promise<void> {
  await writePref(KEY_FORMAT_ON_SAVE, value);
}

export async function setWordWrap(value: boolean): Promise<void> {
  await writePref(KEY_WORD_WRAP, value);
}

export async function setMlAutoOpenOnTrain(value: boolean): Promise<void> {
  await writePref(KEY_ML_AUTO_OPEN, value);
}

export async function setSysmonIntervalMs(value: number): Promise<void> {
  await writePref(KEY_SYSMON_INTERVAL, coerceSysmonInterval(value));
}

export async function setEnabledPacks(packs: PackId[]): Promise<void> {
  await writePref(KEY_ENABLED_PACKS, packs);
}

export async function setAiOrbId(value: AiOrbPref): Promise<void> {
  await writePref(KEY_AI_ORB, value);
}

export async function setTitlebarToolOrder(ids: string[]): Promise<void> {
  await writePref(KEY_TITLEBAR_TOOL_ORDER, ids);
}

export async function setFavoriteThemes(ids: string[]): Promise<void> {
  await writePref(KEY_FAVORITE_THEMES, [...new Set(ids)]);
}

export async function setPacksOnboarded(value: boolean): Promise<void> {
  await writePref(KEY_PACKS_ONBOARDED, value);
}

export async function setOnboardingCompleted(ids: string[]): Promise<void> {
  await writePref(KEY_ONBOARDING_COMPLETED, ids);
}

export async function setOnboardingTourDone(value: boolean): Promise<void> {
  await writePref(KEY_ONBOARDING_TOUR_DONE, value);
}

export async function setDebugMemoryReport(value: boolean): Promise<void> {
  await writePref(KEY_DEBUG_MEMORY_REPORT, value);
}

export async function setTerminalRestoreScrollback(
  value: boolean,
): Promise<void> {
  await writePref(KEY_TERMINAL_RESTORE_SCROLLBACK, value);
}

export async function setDebugFpsMeter(value: boolean): Promise<void> {
  await writePref(KEY_DEBUG_FPS_METER, value);
}

export type PrefKey = keyof Preferences;

/** Subscribe to changes from any window (settings → main). */
export async function onPreferencesChange(
  cb: (key: PrefKey, value: unknown) => void,
): Promise<UnlistenFn> {
  const map: Record<string, PrefKey> = {
    [KEY_THEME]: "theme",
    [KEY_THEME_ID]: "themeId",
    [KEY_RAINBOW_ACCENT]: "rainbowAccent",
    [KEY_CONTRAST]: "contrast",
    [KEY_BG_KIND]: "backgroundKind",
    [KEY_BG_IMAGE_ID]: "backgroundImageId",
    [KEY_OVERLAY_EFFECT]: "overlayEffect",
    [KEY_OVERLAY_EFFECT_STRENGTH]: "overlayEffectStrength",
    [KEY_OVERLAY_EFFECT_COLORS]: "overlayEffectColors",
    [KEY_WELCOME_BG]: "welcomeBackgroundId",
    [KEY_WELCOME_BG_CYCLE]: "welcomeBackgroundCycle",
    [KEY_SIDEBAR_BG]: "sidebarBackgroundId",
    [KEY_SIDEBAR_BG_IMAGE_ID]: "sidebarBackgroundImageId",
    [KEY_GLASS_TINT_COLOR]: "glassTintColor",
    [KEY_GLASS_CHROME]: "glassChrome",
    [KEY_GLASS_TINT]: "glassTint",
    [KEY_BG_OPACITY]: "backgroundOpacity",
    [KEY_BG_BLUR]: "backgroundBlur",
    [KEY_DEFAULT_MODEL]: "defaultModelId",
    [KEY_EDITOR_THEME]: "editorTheme",
    [KEY_CUSTOM_INSTRUCTIONS]: "customInstructions",
    [KEY_AUTOSTART]: "autostart",
    [KEY_RESTORE_WINDOW]: "restoreWindowState",
    [KEY_RESTORE_TABS]: "restoreTabs",
    [KEY_AUTOCOMPLETE_ENABLED]: "autocompleteEnabled",
    [KEY_AUTOCOMPLETE_PROVIDER]: "autocompleteProvider",
    [KEY_AUTOCOMPLETE_MODEL]: "autocompleteModelId",
    [KEY_LMSTUDIO_BASE_URL]: "lmstudioBaseURL",
    [KEY_LMSTUDIO_MODEL_ID]: "lmstudioModelId",
    [KEY_MLX_BASE_URL]: "mlxBaseURL",
    [KEY_MLX_MODEL_ID]: "mlxModelId",
    [KEY_OLLAMA_BASE_URL]: "ollamaBaseURL",
    [KEY_OLLAMA_MODEL_ID]: "ollamaModelId",
    [KEY_VLLM_BASE_URL]: "vllmBaseURL",
    [KEY_VLLM_MODEL_ID]: "vllmModelId",
    [KEY_XLLM_BASE_URL]: "xllmBaseURL",
    [KEY_XLLM_MODEL_ID]: "xllmModelId",
    [KEY_SGLANG_BASE_URL]: "sglangBaseURL",
    [KEY_SGLANG_MODEL_ID]: "sglangModelId",
    [KEY_OPENAI_COMPAT_BASE_URL]: "openaiCompatibleBaseURL",
    [KEY_OPENAI_COMPAT_MODEL_ID]: "openaiCompatibleModelId",
    [KEY_OPENAI_COMPAT_CONTEXT_LIMIT]: "openaiCompatibleContextLimit",
    [KEY_FAVORITE_MODELS]: "favoriteModelIds",
    [KEY_RECENT_MODELS]: "recentModelIds",
    [KEY_VIM_MODE]: "vimMode",
    [KEY_SHOW_HIDDEN]: "showHidden",
    [KEY_TERMINAL_WEBGL_ENABLED]: "terminalWebglEnabled",
    [KEY_TERMINAL_FONT_FAMILY]: "terminalFontFamily",
    [KEY_TERMINAL_LETTER_SPACING]: "terminalLetterSpacing",
    [KEY_TERMINAL_FONT_SIZE]: "terminalFontSize",
    [KEY_TERMINAL_FONT_WEIGHT]: "terminalFontWeight",
    [KEY_DEFAULT_SHELL_PATH]: "defaultShellPath",
    [KEY_TERMINAL_SCROLLBACK]: "terminalScrollback",
    [KEY_LAST_WSL_DISTRO]: "lastWslDistro",
    [KEY_ZOOM_LEVEL]: "zoomLevel",
    [KEY_ZOOM_AUTO]: "zoomAuto",
    [KEY_SHORTCUTS]: "shortcuts",
    [KEY_TERMINAL_ENV_VARS]: "terminalEnvVars",
    [KEY_TERMINAL_SUGGESTIONS]: "terminalSuggestionsEnabled",
    [KEY_TERMINAL_CURSOR_STYLE]: "terminalCursorStyle",
    [KEY_TERMINAL_CURSOR_BLINK]: "terminalCursorBlink",
    [KEY_TERMINAL_OSC52_CLIPBOARD]: "terminalOsc52Clipboard",
    [KEY_TERMINAL_CONFIRM_CLOSE_BUSY]: "terminalConfirmCloseBusy",
    [KEY_COMMAND_LEDGER_ENABLED]: "commandLedgerEnabled",
    [KEY_COMMAND_LEDGER_MAX_RECORDS]: "commandLedgerMaxRecords",
    [KEY_COMMAND_LEDGER_MAX_AGE_DAYS]: "commandLedgerMaxAgeDays",
    [KEY_COMMAND_LEDGER_MAX_OUTPUT_MB]: "commandLedgerMaxOutputMb",
    [KEY_TOOL_APPROVAL_POLICIES]: "toolApprovalPolicies",
    [KEY_FORMATTERS]: "formatters",
    [KEY_FORMAT_ON_SAVE]: "formatOnSave",
    [KEY_WORD_WRAP]: "wordWrap",
    [KEY_ML_AUTO_OPEN]: "mlAutoOpenOnTrain",
    [KEY_SYSMON_INTERVAL]: "sysmonIntervalMs",
    [KEY_ENABLED_PACKS]: "enabledPacks",
    [KEY_AI_ORB]: "aiOrbId",
    [KEY_TITLEBAR_TOOL_ORDER]: "titlebarToolOrder",
    [KEY_FAVORITE_THEMES]: "favoriteThemes",
    [KEY_PACKS_ONBOARDED]: "packsOnboarded",
    [KEY_ONBOARDING_COMPLETED]: "onboardingCompleted",
    [KEY_ONBOARDING_TOUR_DONE]: "onboardingTourDone",
    [KEY_DEBUG_MEMORY_REPORT]: "debugMemoryReport",
    [KEY_TERMINAL_RESTORE_SCROLLBACK]: "terminalRestoreScrollback",
    [KEY_QUICK_TERMINAL_ENABLED]: "quickTerminalEnabled",
    [KEY_QUICK_TERMINAL_HOTKEY]: "quickTerminalHotkey",
    [KEY_QUICK_TERMINAL_HEIGHT]: "quickTerminalHeight",
    [KEY_QUICK_TERMINAL_HIDE_ON_BLUR]: "quickTerminalHideOnBlur",
    [KEY_DEBUG_FPS_METER]: "debugFpsMeter",
  };
  // Same-process writes still fire onChange immediately; cross-window writes
  // arrive via the Tauri event emitted by writePref().
  // Registered together: neither subscription reads the other's result, and
  // awaiting them in sequence left a window where a preference change was
  // observed by only one of the two paths.
  const [unsubLocal, unsubEvent] = await Promise.all([
    store.onChange<unknown>((key, value) => {
      const mapped = map[key];
      if (mapped) cb(mapped, value);
    }),
    listen<{ key: string; value: unknown }>(PREFS_CHANGED_EVENT, (e) => {
      const mapped = map[e.payload.key];
      if (mapped) cb(mapped, e.payload.value);
    }),
  ]);
  return () => {
    unsubLocal();
    unsubEvent();
  };
}

// API key changes are stored in OS keychain (not the prefs store),
// so we broadcast via a Tauri event for cross-window listeners.
const KEYS_CHANGED_EVENT = "nexis://ai-keys-changed";

export async function emitKeysChanged(): Promise<void> {
  await emit(KEYS_CHANGED_EVENT);
}

export function onKeysChanged(cb: () => void): Promise<UnlistenFn> {
  return listen(KEYS_CHANGED_EVENT, () => cb());
}
