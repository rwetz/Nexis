// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { Icon, type IconName } from "@/components/icon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { usePreferencesStore } from "@/modules/settings/preferences";
import {
  setGlassChrome,
  setGlassTint,
  setOverlayEffect,
  setOverlayEffectStrength,
  setBackgroundBlur,
  setWelcomeBackgroundCycle,
  setWelcomeBackgroundId,
  WELCOME_BG_LABELS,
  WELCOME_BG_ORDER,
  setBackgroundImageId,
  setBackgroundKind,
  setBackgroundOpacity,
  setRainbowAccent,
} from "@/modules/settings/store";
import type {
  AnimatedBgId,
  BackgroundKind,
  BuiltinWelcomeBgId,
  Preferences,
  ThemePref,
} from "@/modules/settings/store";
import {
  type InstalledSummary,
  libraryPrefId,
  listInstalled,
  onBackgroundsChanged,
} from "@/modules/welcome/backgroundLibrary";
import { BackgroundLibraryDialog } from "../components/BackgroundLibraryDialog";
import { useTheme } from "@/modules/theme/ThemeProvider";
import {
  deleteBgImage,
  importBgImageFromFile,
} from "@/modules/theme/bgImageStore";
import { deleteCustomTheme, saveCustomTheme } from "@/modules/theme/customThemes";
import { exportLumenPalette, importLumenPalette } from "@/modules/theme/lumenExchange";
import { parseLumenWorkspaceHandoff } from "@/modules/theme/lumenWorkspace";
import { deleteThemeFile, emitThemeEdit } from "@/modules/theme/themeFiles";
import {
  getBuiltinTheme,
  listCommunityThemes,
  listNexisThemes,
} from "@/modules/theme/themes";
import { validateTheme } from "@/modules/theme/validateTheme";
import { DEFAULT_THEME_ID } from "@/modules/theme/types";
import type { Theme } from "@/modules/theme/types";
import { desktopWindow } from "@/platform/desktop";
import { openDirectory, saveFile } from "@/platform/dialogs";
import { hostFilesystem } from "@/platform/filesystem";
import { joinHostPath } from "@/platform/paths";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { PrefSlider } from "../components/PrefSlider";
import { SectionHeader } from "../components/SectionHeader";
import { SettingRow } from "../components/SettingRow";

// ─── Option metadata ─────────────────────────────────────────────────────────

const ANIMATED_BG_DEFS: { id: AnimatedBgId; label: string; description: string }[] = [
  { id: "aurora",    label: "Aurora",    description: "Northern lights" },
  { id: "particles", label: "Particles", description: "Floating orbs"   },
  { id: "threads",   label: "Threads",   description: "Flowing lines"   },
];

type GlassMode = Preferences["glassChrome"];

/**
 * The five window materials. `shell` and `blur` mirror the `--gc-shell` /
 * `--gc-blur` presets in `@nexis/design/styles/glass.css`, so each tile's
 * preview is drawn with the same opacity and blur the window will get.
 */
export const GLASS_MODES: {
  id: GlassMode;
  label: string;
  description: string;
  shell: number;
  blur: number;
}[] = [
  { id: "off",     label: "Off",     description: "Solid windows",            shell: 1,    blur: 0  },
  { id: "clear",   label: "Clear",   description: "Most see-through",          shell: 0.38, blur: 10 },
  { id: "regular", label: "Regular", description: "Balanced",                  shell: 0.62, blur: 22 },
  { id: "frosted", label: "Frosted", description: "Heavy blur",                shell: 0.74, blur: 34 },
  { id: "tinted",  label: "Tinted",  description: "Mostly solid, a hint of depth", shell: 0.86, blur: 26 },
];

const MODE_OPTIONS: { id: ThemePref; label: string; icon: IconName }[] = [
  { id: "light", label: "Light", icon: "theme-light" },
  { id: "dark", label: "Dark", icon: "theme-dark" },
  { id: "system", label: "System", icon: "computer" },
];

const BG_KINDS: { id: BackgroundKind; label: string; icon: IconName; hint: string }[] = [
  { id: "none", label: "None", icon: "square", hint: "The theme alone" },
  { id: "image", label: "Image", icon: "image", hint: "Your own picture" },
];

/** The four parts of the page, in order; the jump bar and the anchors share it. */
const PARTS = [
  { id: "palette", label: "Theme" },
  { id: "glass", label: "Glass" },
  { id: "app-background", label: "Background" },
  { id: "effects", label: "Effects" },
  { id: "welcome-background", label: "Welcome screen" },
] as const;

function lightenHex(hex: string, amount: number): string {
  const h = hex.replace(/^#/, "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  if (isNaN(n)) return hex;
  const bump = Math.round(amount * 255);
  const clamp = (v: number) => Math.min(255, Math.max(0, v + bump));
  const r = clamp(n >> 16 & 255);
  const g = clamp(n >> 8 & 255);
  const b = clamp(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function getThemePrimary(
  themeId: string,
  resolvedMode: "dark" | "light",
  customThemes: Theme[],
): string {
  if (themeId === DEFAULT_THEME_ID)
    return resolvedMode === "dark" ? "#5227FF" : "#4318D6";
  const theme = customThemes.find((t) => t.id === themeId) ?? getBuiltinTheme(themeId);
  const variant = theme?.variants[resolvedMode] ?? theme?.variants.dark ?? theme?.variants.light;
  return variant?.colors?.primary ?? (resolvedMode === "dark" ? "#5227FF" : "#4318D6");
}

function animBgPreview(id: AnimatedBgId, primary: string): string {
  const mid = lightenHex(primary, 0.28);
  if (id === "aurora")
    return `linear-gradient(135deg, ${primary} 0%, ${mid} 50%, ${primary} 100%)`;
  if (id === "particles")
    return `radial-gradient(ellipse at 40% 40%, ${mid} 0%, ${primary} 60%, #0a0a1a 100%)`;
  // threads
  return `linear-gradient(to bottom, #0a0a1a 0%, ${primary} 50%, #0a0a1a 100%)`;
}

/** Why glass is not drawn right now, if it is not; `null` when it is. */
function useGlassBlocker(): string | null {
  const { highContrast } = useTheme();
  const [reducedTransparency, setReducedTransparency] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-transparency: reduce)");
    if (!mq) return;
    setReducedTransparency(mq.matches);
    const on = (e: MediaQueryListEvent) => setReducedTransparency(e.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  if (document.documentElement.dataset.os === "linux")
    return "Glass is not available on Linux, so windows stay solid.";
  if (highContrast)
    return "High contrast is on (Settings, General), so windows stay solid.";
  if (reducedTransparency)
    return "Your system asks for reduced transparency, so windows stay solid.";
  return null;
}

/** Both hand off to the theme-editor window and hide this one; neither reads
 *  component state. */
const onCreateTheme = () => {
  void emitThemeEdit({ action: "create" });
  void desktopWindow().hide();
};

const onEditTheme = (id: string) => {
  void emitThemeEdit({ action: "edit", id });
  void desktopWindow().hide();
};

export function ThemesSection() {
  const { themeId, setThemeId, resolvedMode, customThemes, mode, setMode } = useTheme();
  const nexisThemes = listNexisThemes();
  const communityThemes = listCommunityThemes();

  const [importError, setImportError] = useState<string | null>(null);
  const [workspaceStatus, setWorkspaceStatus] = useState<string | null>(null);
  const [bgError, setBgError] = useState<string | null>(null);
  const [draggingTheme, setDraggingTheme] = useState(false);
  const [draggingBg, setDraggingBg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  const glassChrome = usePreferencesStore((s) => s.glassChrome);
  const glassTint = usePreferencesStore((s) => s.glassTint);
  const rainbowAccent = usePreferencesStore((s) => s.rainbowAccent);
  const backgroundKind = usePreferencesStore((s) => s.backgroundKind);
  const welcomeBgId = usePreferencesStore((s) => s.welcomeBackgroundId);
  const welcomeCycle = usePreferencesStore((s) => s.welcomeBackgroundCycle);
  const backgroundImageId = usePreferencesStore((s) => s.backgroundImageId);
  const overlayEffect = usePreferencesStore((s) => s.overlayEffect);
  const overlayEffectStrength = usePreferencesStore((s) => s.overlayEffectStrength);
  const backgroundOpacity = usePreferencesStore((s) => s.backgroundOpacity);
  const backgroundBlur = usePreferencesStore((s) => s.backgroundBlur);
  const glassBlocker = useGlassBlocker();
  const primary = getThemePrimary(themeId, resolvedMode, customThemes);

  // Downloaded welcome backgrounds. Re-read when this window installs or
  // removes one, and when another window does (BACKGROUNDS_CHANGED_EVENT).
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [installedBgs, setInstalledBgs] = useState<InstalledSummary[]>([]);
  const refreshInstalled = useCallback(() => {
    listInstalled()
      .then(setInstalledBgs)
      .catch(() => setInstalledBgs([]));
  }, []);
  useEffect(() => {
    refreshInstalled();
    let un: (() => void) | null = null;
    let live = true;
    void onBackgroundsChanged(refreshInstalled).then((u) => {
      if (live) un = u;
      else u();
    });
    return () => {
      live = false;
      un?.();
    };
  }, [refreshInstalled]);
  // Object URLs are a resource: made in an effect, revoked by its cleanup,
  // never created during render.
  const [posterUrls, setPosterUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const out: Record<string, string> = {};
    for (const b of installedBgs) if (b.poster) out[b.id] = URL.createObjectURL(b.poster);
    setPosterUrls(out);
    return () => Object.values(out).forEach((u) => URL.revokeObjectURL(u));
  }, [installedBgs]);

  const handleThemeFiles = async (files: FileList | null) => {
    setImportError(null);
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (parsed?.format === "nexis-lumen-palette" || parsed?.format === "nexis-lumen-scene") {
          const theme = importLumenPalette(parsed);
          await saveCustomTheme(theme);
          setThemeId(theme.id);
          continue;
        }
        const result = validateTheme(parsed);
        if (!result.ok) {
          setImportError(`${file.name}: ${result.error}`);
          return;
        }
        await saveCustomTheme(result.theme);
        setThemeId(result.theme.id);
      } catch (e) {
        setImportError(
          `${file.name}: ${e instanceof Error ? e.message : "failed to read"}`,
        );
        return;
      }
    }
  };

  const onPickThemeFile = () => fileInputRef.current?.click();

  const handleWorkspaceHandoff = async (file: File | undefined) => {
    setImportError(null);
    setWorkspaceStatus(null);
    if (!file) return;
    try {
      if (file.size > 64_000) throw new Error("Handoff file is too large");
      const handoff = parseLumenWorkspaceHandoff(JSON.parse(await file.text()));
      const root = await openDirectory();
      if (!root) return;
      if ((await hostFilesystem.stat(root)).kind !== "dir") throw new Error("Choose a local folder");
      const [folder, filename] = handoff.scenePath.split("/");
      const destinationDir = await joinHostPath(root, folder);
      const directory = await hostFilesystem.stat(destinationDir).catch(() => null);
      if (directory && directory.kind !== "dir") throw new Error("The Lumen destination is not a folder");
      if (!directory) await hostFilesystem.createDir(destinationDir);
      const destination = await joinHostPath(destinationDir, filename);
      const existing = await hostFilesystem.stat(destination).catch(() => null);
      if (existing) throw new Error("Scene already exists in this folder; choose another folder or rename the existing file");
      await hostFilesystem.writeFile(destination, JSON.stringify(handoff.scene, null, 2), "lumen-workspace-handoff");
      await saveCustomTheme(handoff.theme);
      setThemeId(handoff.theme.id);
      setWorkspaceStatus(`Scene saved to ${destination}`);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Could not import workspace handoff");
    }
  };

  const onExportLumenPalette = async () => {
    setImportError(null);
    try {
      const name = customThemes.find((theme) => theme.id === themeId)?.name ?? getBuiltinTheme(themeId)?.name ?? "Nexis Default";
      const payload = exportLumenPalette(name);
      const path = await saveFile({
        defaultPath: `${themeId}.nexis-lumen.json`,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (path) await hostFilesystem.writeFile(path, JSON.stringify(payload, null, 2), "lumen-palette-export");
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Could not export palette");
    }
  };

  const onRemoveCustomTheme = async (id: string) => {
    if (themeId === id) setThemeId(DEFAULT_THEME_ID);
    await deleteCustomTheme(id);
    void deleteThemeFile(id);
  };

  const onPickBgFile = () => bgInputRef.current?.click();

  const handleBgFiles = async (files: FileList | null) => {
    setBgError(null);
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith("image/")) {
      setBgError(`${file.name}: not an image`);
      return;
    }
    try {
      const prev = backgroundImageId;
      const { id } = await importBgImageFromFile(file);
      await setBackgroundImageId(id);
      await setBackgroundKind("image");
      if (prev && prev !== id) await deleteBgImage(prev).catch(() => undefined);
    } catch (e) {
      setBgError(e instanceof Error ? e.message : "failed to import image");
    }
  };

  const onRemoveBackground = async () => {
    setBgError(null);
    const prev = backgroundImageId;
    await setBackgroundKind("none");
    await setBackgroundImageId(null);
    if (prev) await deleteBgImage(prev).catch(() => undefined);
  };

  // Choosing "None" only turns the background off. It used to delete the
  // stored image as well, so flipping None -> Image to compare lost the
  // picture; the image is removed by its own Remove button instead.
  const onSetNone = async () => {
    setBgError(null);
    await setBackgroundKind("none");
  };

  const onActivateImage = async () => {
    setBgError(null);
    await setBackgroundKind("image");
    // Nothing stored yet: go straight to the picker rather than showing an
    // empty mode that needs a second click.
    if (!backgroundImageId) onPickBgFile();
  };

  const onPickBgKind = (kind: BackgroundKind) => {
    if (kind === "none") void onSetNone();
    else void onActivateImage();
  };

  // A file dragged over a drop zone: highlight it while it is there. Leaving
  // a child fires dragleave on the zone too, so only a leave to outside counts.
  const dropZone = (
    setDragging: (v: boolean) => void,
    onFiles: (files: FileList) => void,
  ) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      setDragging(true);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      onFiles(e.dataTransfer.files);
    },
  });

  const activeGlass = GLASS_MODES.find((g) => g.id === glassChrome) ?? GLASS_MODES[0];

  return (
    <div className="flex flex-col gap-8">
      <SectionHeader
        title="Themes"
        description="Colours, window glass and backgrounds. Changes apply to every window as you make them."
      />

      <JumpBar />

      {/* ── Theme ─────────────────────────────────────────────────────── */}
      <Part
        id="palette"
        title="Theme"
        description="The colour palette for the whole app, terminal included."
        actions={
          <div data-setting-id="theme-custom" className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 px-2 text-caption"
              onClick={onCreateTheme}
            >
              <Icon name="add" size="xs" />
              Create
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 px-2 text-caption"
                  aria-label="Import and export"
                >
                  <Icon name="more" size="xs" />
                  Import
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-56">
                <DropdownMenuItem onSelect={onPickThemeFile}>
                  <Icon name="upload" size="sm" />
                  Import theme file…
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-caption text-muted-foreground">
                  Lumen
                </DropdownMenuLabel>
                <DropdownMenuItem onSelect={onPickThemeFile}>
                  <Icon name="upload" size="sm" />
                  Import Lumen palette…
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => workspaceInputRef.current?.click()}>
                  <Icon name="folder-open" size="sm" />
                  Import Lumen workspace handoff…
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void onExportLumenPalette()}>
                  <Icon name="download" size="sm" />
                  Export current theme for Lumen…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".nexis-theme,.nexis-lumen.json,.json,application/json"
          className="hidden"
          onChange={(e) => {
            void handleThemeFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={workspaceInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            void handleWorkspaceHandoff(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            label="Light or dark"
            value={mode}
            options={MODE_OPTIONS}
            onChange={setMode}
          />
          <span className="text-caption text-muted-foreground">
            Swatches show the {resolvedMode} version of each theme.
          </span>
        </div>

        {importError ? <ErrorNote onDismiss={() => setImportError(null)}>{importError}</ErrorNote> : null}
        {workspaceStatus ? (
          <div className="text-ui text-muted-foreground">{workspaceStatus}</div>
        ) : null}

        <div
          data-setting-id="theme-palette"
          className={cn(
            "relative flex flex-col gap-4 rounded-xl transition-shadow",
            draggingTheme && "ring-2 ring-brand/60 ring-offset-4 ring-offset-popover",
          )}
          {...dropZone(setDraggingTheme, (f) => void handleThemeFiles(f))}
        >
          {draggingTheme ? (
            <DropHint>Drop a .nexis-theme or Lumen palette to add it</DropHint>
          ) : null}
          <ThemeGroup
            label="Nexis"
            hint="One contrast ramp across every hue."
            themes={nexisThemes}
            themeId={themeId}
            resolvedMode={resolvedMode}
            onSelect={setThemeId}
          />
          <ThemeGroup
            label="Community"
            hint="Kept as their authors designed them."
            themes={communityThemes}
            themeId={themeId}
            resolvedMode={resolvedMode}
            onSelect={setThemeId}
          />
          {customThemes.length > 0 ? (
            <ThemeGroup
              label="Yours"
              themes={customThemes}
              themeId={themeId}
              resolvedMode={resolvedMode}
              onSelect={setThemeId}
              onEdit={onEditTheme}
              onRemove={(id) => void onRemoveCustomTheme(id)}
            />
          ) : (
            <div className="flex flex-col gap-1.5">
              <GroupLabel label="Yours" />
              <button
                type="button"
                onClick={onCreateTheme}
                className="flex items-center gap-3 rounded-lg border border-dashed border-border/80 px-3 py-3 text-left text-muted-foreground transition-colors hover:border-border hover:text-foreground"
              >
                <Icon name="add" size="md" />
                <span className="flex flex-col">
                  <span className="text-ui text-foreground/85">Make your own theme</span>
                  <span className="text-caption">
                    Start from scratch, or drop a .nexis-theme file anywhere on this list.
                  </span>
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Only the default theme reads this — every other theme's accent hue
          * is its own identity — so the row is absent rather than inert. */}
        {themeId === DEFAULT_THEME_ID ? (
          <SettingRow
            title="Rainbow accent"
            description="Hovered icons and labels pick up a rainbow gradient. Nexis theme only."
          >
            <Switch
              aria-label="Rainbow accent"
              checked={rainbowAccent}
              onCheckedChange={(v) => void setRainbowAccent(v)}
            />
          </SettingRow>
        ) : null}
      </Part>

      {/* ── Glass ─────────────────────────────────────────────────────── */}
      <Part
        id="glass"
        title="Glass"
        description="Make windows, menus and dialogs translucent over a soft backdrop."
      >
        {glassBlocker && glassChrome !== "off" ? (
          <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2 text-caption text-muted-foreground">
            <Icon name="info" size="sm" className="mt-px shrink-0" />
            <span>{glassBlocker} Your choice is kept for when that changes.</span>
          </div>
        ) : null}
        <div
          data-setting-id="glass-material"
          role="radiogroup"
          aria-label="Window glass"
          className="grid grid-cols-5 gap-2"
        >
          {GLASS_MODES.map((g) => (
            <GlassTile
              key={g.id}
              mode={g}
              primary={primary}
              userTint={glassTint}
              selected={glassChrome === g.id}
              onSelect={() => void setGlassChrome(g.id)}
            />
          ))}
        </div>
        <div
          data-setting-id="glass-tint"
          className={cn(
            "rounded-lg border border-border/60 p-3 transition-opacity",
            glassChrome === "off" && "opacity-60",
          )}
        >
          <PrefSlider
            label="Opacity"
            description={
              glassChrome === "off"
                ? "Pick a glass style above to use this."
                : `Starts from ${activeGlass.label}'s own look and moves every surface toward solid.`
            }
            value={glassTint}
            commit={setGlassTint}
            min={0}
            max={1}
            step={0.01}
            format={(v) => (v === 0 ? "Style default" : `+${Math.round(v * 100)}%`)}
            minLabel={`As ${activeGlass.label.toLowerCase()}`}
            maxLabel="Solid"
            resetTo={0}
            disabled={glassChrome === "off"}
          />
        </div>
      </Part>

      {/* ── App background ────────────────────────────────────────────── */}
      <Part
        id="app-background"
        title="Background"
        description="A picture laid faintly over the whole window, kept light so text stays readable."
      >
        <div
          data-setting-id="app-background"
          className={cn(
            "relative flex flex-col gap-3 rounded-xl transition-shadow",
            draggingBg && "ring-2 ring-brand/60 ring-offset-4 ring-offset-popover",
          )}
          {...dropZone(setDraggingBg, (f) => void handleBgFiles(f))}
        >
          {draggingBg ? <DropHint>Drop an image to use it as the background</DropHint> : null}
          <div role="radiogroup" aria-label="App background" className="grid grid-cols-2 gap-2">
            {BG_KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                role="radio"
                aria-checked={backgroundKind === k.id}
                onClick={() => onPickBgKind(k.id)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors",
                  backgroundKind === k.id
                    ? "border-foreground/60 bg-card ring-1 ring-foreground/20"
                    : "border-border/60 hover:border-border hover:bg-muted/30",
                )}
              >
                <Icon name={k.icon} size="md" active={backgroundKind === k.id} />
                <span className="flex min-w-0 flex-col">
                  <span className="text-ui font-medium">{k.label}</span>
                  <span className="truncate text-caption text-muted-foreground">{k.hint}</span>
                </span>
              </button>
            ))}
          </div>

          <input
            ref={bgInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void handleBgFiles(e.target.files);
              e.target.value = "";
            }}
          />

          {bgError ? <ErrorNote onDismiss={() => setBgError(null)}>{bgError}</ErrorNote> : null}

          {backgroundKind === "image" ? (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="h-7 px-2 text-caption" onClick={onPickBgFile}>
                <Icon name="image" size="xs" />
                {backgroundImageId ? "Change image…" : "Choose image…"}
              </Button>
              {backgroundImageId ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-caption text-muted-foreground hover:text-destructive"
                  onClick={() => void onRemoveBackground()}
                >
                  Remove image
                </Button>
              ) : (
                <span className="text-caption text-muted-foreground">
                  or drop one here. It is stored locally.
                </span>
              )}
            </div>
          ) : null}

          {backgroundKind === "image" && backgroundImageId ? (
            <div className="flex flex-col gap-4 rounded-lg border border-border/60 p-3">
              <div data-setting-id="app-background-opacity">
                <PrefSlider
                  label="Strength"
                  value={backgroundOpacity}
                  commit={setBackgroundOpacity}
                  min={0}
                  max={1}
                  step={0.01}
                  format={(v) => `${Math.round(v * 100)}%`}
                  minLabel="Faint"
                  maxLabel="Full"
                />
              </div>
              <div data-setting-id="app-background-blur">
                <PrefSlider
                  label="Blur"
                  value={backgroundBlur}
                  commit={setBackgroundBlur}
                  min={0}
                  max={64}
                  step={1}
                  format={(v) => (v === 0 ? "Sharp" : `${v}px`)}
                  minLabel="Sharp"
                  maxLabel="Soft"
                  resetTo={0}
                />
              </div>
            </div>
          ) : null}
        </div>
      </Part>

      {/* ── Overlay effect ───────────────────────────────────────────── */}
      {/* Its own part, not a background mode: the effect is drawn over the
        * whole window, dialogs included, and runs alongside an image. */}
      <Part
        id="effects"
        title="Overlay effect"
        description="A moving effect drawn faintly over the whole window, on top of panes and dialogs. Works alongside a background image."
      >
        <div
          data-setting-id="overlay-effect"
          role="radiogroup"
          aria-label="Overlay effect"
          className="grid grid-cols-4 gap-2"
        >
          <PreviewTile
            label="Off"
            description="No effect"
            selected={overlayEffect === null}
            onSelect={() => void setOverlayEffect(null)}
            background="var(--muted)"
          />
          {ANIMATED_BG_DEFS.map((opt) => (
            <PreviewTile
              key={opt.id}
              label={opt.label}
              description={opt.description}
              background={animBgPreview(opt.id, primary)}
              selected={overlayEffect === opt.id}
              onSelect={() => void setOverlayEffect(opt.id)}
            />
          ))}
        </div>
        {overlayEffect ? (
          <div
            data-setting-id="overlay-effect-strength"
            className="rounded-lg border border-border/60 p-3"
          >
            <PrefSlider
              label="Strength"
              value={overlayEffectStrength}
              commit={setOverlayEffectStrength}
              min={0}
              max={1}
              step={0.01}
              format={(v) => `${Math.round(v * 100)}%`}
              minLabel="Faint"
              maxLabel="Full"
            />
          </div>
        ) : null}
      </Part>

      {/* ── Welcome screen ───────────────────────────────────────────── */}
      <Part
        id="welcome-background"
        title="Welcome screen"
        description="The scene shown when no tab is open."
        actions={
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2 text-caption"
            onClick={() => setLibraryOpen(true)}
          >
            <Icon name="download" size="xs" />
            Browse more
          </Button>
        }
      >
        <div
          data-setting-id="welcome-background"
          role="radiogroup"
          aria-label="Welcome screen background"
          className="grid grid-cols-3 gap-2"
        >
          {WELCOME_BG_ORDER.map((id) => (
            <PreviewTile
              key={id}
              label={WELCOME_BG_LABELS[id]}
              selected={welcomeBgId === id}
              onSelect={() => void setWelcomeBackgroundId(id)}
              background={welcomeBgPreview(id, primary)}
            />
          ))}
          {installedBgs.map((b) => (
            <PreviewTile
              key={b.id}
              label={b.name}
              selected={welcomeBgId === libraryPrefId(b.id)}
              onSelect={() => void setWelcomeBackgroundId(libraryPrefId(b.id))}
              background={
                posterUrls[b.id]
                  ? `center / cover no-repeat url("${posterUrls[b.id]}")`
                  : "var(--muted)"
              }
            />
          ))}
        </div>
        {libraryOpen && (
          <BackgroundLibraryDialog
            open
            onOpenChange={setLibraryOpen}
            onChanged={refreshInstalled}
          />
        )}

        <SettingRow
          title="Cycle backgrounds"
          description="Show the next one each time the welcome screen appears, downloaded ones included. Picking one above starts the cycle from it."
        >
          <Switch
            aria-label="Cycle backgrounds"
            checked={welcomeCycle}
            onCheckedChange={(v) => void setWelcomeBackgroundCycle(v)}
          />
        </SettingRow>
      </Part>
    </div>
  );
}

// ─── Layout pieces ───────────────────────────────────────────────────────────

/** One titled part of the page, with an anchor the jump bar scrolls to. */
function Part({
  id,
  title,
  description,
  actions,
  children,
}: {
  id: (typeof PARTS)[number]["id"];
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={`themes-${id}`}
      aria-labelledby={`themes-${id}-title`}
      className="flex scroll-mt-14 flex-col gap-3"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={`themes-${id}-title`} className="text-body font-semibold">
            {title}
          </h2>
          {description ? (
            <p className="text-caption text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

/**
 * Sticky shortcuts to the four parts. The highlighted one is the part nearest
 * the top of the scroll area, so it doubles as a "you are here".
 */
function JumpBar() {
  const [current, setCurrent] = useState<string>(PARTS[0].id);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scroller = barRef.current?.closest("main");
    if (!scroller) return;
    const onScroll = () => {
      const top = scroller.getBoundingClientRect().top + 72;
      let best: string = PARTS[0].id;
      for (const p of PARTS) {
        const el = document.getElementById(`themes-${p.id}`);
        if (el && el.getBoundingClientRect().top <= top) best = p.id;
      }
      // At the very bottom the last part may never reach the top line.
      if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) {
        best = PARTS[PARTS.length - 1].id;
      }
      setCurrent(best);
    };
    onScroll();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      ref={barRef}
      className="sticky -top-6 z-20 -mx-2 -my-4 bg-popover/85 px-2 py-2 backdrop-blur-md"
    >
      <nav aria-label="Theme settings" className="flex gap-1">
        {PARTS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-current={current === p.id ? "true" : undefined}
            onClick={() =>
              document
                .getElementById(`themes-${p.id}`)
                ?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
            className={cn(
              "rounded-full px-3 py-1 text-caption transition-colors",
              current === p.id
                ? "bg-accent font-medium text-accent-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            )}
          >
            {p.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string; icon: IconName }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex gap-0.5 rounded-lg border border-border/60 bg-muted/30 p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-caption transition-colors",
            value === o.id
              ? "bg-background font-medium text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon name={o.icon} size="xs" active={value === o.id} />
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ErrorNote({ children, onDismiss }: { children: ReactNode; onDismiss: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-ui text-destructive"
    >
      <Icon name="alert-circle" size="sm" className="mt-px shrink-0" />
      <span className="min-w-0 flex-1 break-words">{children}</span>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        className="shrink-0 rounded opacity-70 hover:opacity-100"
      >
        <Icon name="close" size="xs" />
      </button>
    </div>
  );
}

function DropHint({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-popover/80 backdrop-blur-sm">
      <span className="flex items-center gap-2 rounded-full border border-brand/50 bg-popover px-3 py-1.5 text-ui">
        <Icon name="upload" size="sm" />
        {children}
      </span>
    </div>
  );
}

/**
 * A window-material preview: a theme-coloured blob behind a pane drawn with
 * the preset's own opacity and blur, pulled toward solid by the user's
 * opacity setting exactly as `glass.css` pulls the real shell.
 */
function GlassTile({
  mode,
  primary,
  userTint,
  selected,
  onSelect,
}: {
  mode: (typeof GLASS_MODES)[number];
  primary: string;
  userTint: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const shell = mode.id === "off" ? 1 : mode.shell + (1 - mode.shell) * userTint;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={`${mode.label}: ${mode.description}`}
      onClick={onSelect}
      className={cn(
        "flex flex-col gap-1.5 rounded-lg border p-1.5 pb-2 text-left transition-colors",
        selected
          ? "border-foreground/60 ring-1 ring-foreground/20"
          : "border-border/60 hover:border-border hover:bg-muted/30",
      )}
    >
      <div
        aria-hidden
        className="relative h-14 w-full overflow-hidden rounded-md"
        style={{
          background: `radial-gradient(circle at 28% 35%, ${primary} 0 22%, transparent 48%), radial-gradient(circle at 78% 70%, ${lightenHex(primary, 0.3)} 0 16%, transparent 40%), var(--muted)`,
        }}
      >
        <div
          className="absolute inset-x-2 top-2.5 bottom-0 rounded-t-md border border-b-0 border-white/15"
          style={{
            backgroundColor: `color-mix(in oklab, var(--background) ${Math.round(shell * 100)}%, transparent)`,
            backdropFilter: mode.blur ? `blur(${Math.round(mode.blur / 3)}px)` : undefined,
          }}
        >
          <div className="mx-1.5 mt-1.5 h-1 w-6 rounded-full bg-foreground/40" />
          <div className="mx-1.5 mt-1 h-1 w-9 rounded-full bg-foreground/25" />
        </div>
      </div>
      <span className="flex items-center gap-1 px-0.5 text-ui font-medium">
        {mode.label}
        {selected ? <Icon name="check" size="xs" className="text-brand" /> : null}
      </span>
      <span className="px-0.5 text-micro leading-tight text-muted-foreground">
        {mode.description}
      </span>
    </button>
  );
}

function PreviewTile({
  label,
  description,
  selected,
  onSelect,
  background,
}: {
  label: string;
  description?: string;
  selected: boolean;
  onSelect: () => void;
  background: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      onClick={onSelect}
      aria-checked={selected}
      className={cn(
        "flex cursor-pointer flex-col gap-1.5 rounded-lg border p-1.5 pb-2 text-left transition-colors",
        selected
          ? "border-foreground/60 ring-1 ring-foreground/20"
          : "border-border/60 hover:border-border hover:bg-muted/30",
      )}
    >
      <div aria-hidden className="h-14 w-full rounded-md" style={{ background }} />
      <span className="flex items-center gap-1 px-0.5 text-ui font-medium">
        <span className="truncate">{label}</span>
        {selected ? <Icon name="check" size="xs" className="shrink-0 text-brand" /> : null}
      </span>
      {description ? (
        <span className="truncate px-0.5 text-micro text-muted-foreground">{description}</span>
      ) : null}
    </button>
  );
}

/** Swatch for one welcome background. */
function welcomeBgPreview(id: BuiltinWelcomeBgId, primary: string): string {
  if (id === "ward") {
    // Rings of glyphs round the mark: a ring of the accent on the field.
    return `radial-gradient(circle at 50% 50%, transparent 0 34%, ${primary} 36% 40%, transparent 42%), repeating-linear-gradient(90deg, color-mix(in oklab, var(--muted-foreground) 30%, transparent) 0 1px, transparent 1px 5px), #0a0a1a`;
  }
  return `linear-gradient(135deg, #0a0a1a 0%, ${primary} 55%, #0a0a1a 100%)`;
}

function GroupLabel({ label, hint }: { label: string; hint?: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-caption font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      {hint ? (
        <span className="truncate text-caption text-muted-foreground/70">{hint}</span>
      ) : null}
    </div>
  );
}

function ThemeGroup({
  label,
  hint,
  themes,
  themeId,
  resolvedMode,
  onSelect,
  onEdit,
  onRemove,
}: {
  label: string;
  hint?: string;
  themes: Theme[];
  themeId: string;
  resolvedMode: "dark" | "light";
  onSelect: (id: string) => void;
  onEdit?: (id: string) => void;
  onRemove?: (id: string) => void;
}) {
  // Removing deletes the theme file, so it takes a second click to confirm.
  const [confirming, setConfirming] = useState<string | null>(null);
  if (themes.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <GroupLabel label={label} hint={hint} />
      <div className="grid grid-cols-2 gap-2">
        {themes.map((t) => {
          const v =
            t.variants[resolvedMode] ?? t.variants.dark ?? t.variants.light;
          const c = v?.colors;
          const swatchBg = c?.background ?? "var(--background)";
          const swatchFg = c?.foreground ?? "var(--foreground)";
          const swatchAccent = c?.primary ?? c?.accent ?? "var(--accent)";
          const swatchMuted = c?.muted ?? "var(--muted)";
          const selected = themeId === t.id;
          const subtitle = t.author
            ? `by ${t.author}`
            : (t.description ?? null);
          return (
            // The card is a plain container, not a button: it holds Edit and
            // Remove, and a control nested inside a button loses its own
            // semantics (and is invalid HTML). The select action is its own
            // button filling the row instead.
            <div
              key={t.id}
              onPointerLeave={() => setConfirming((id) => (id === t.id ? null : id))}
              className={cn(
                "group flex items-center gap-3 rounded-lg border p-2 transition-colors",
                selected
                  ? "border-foreground/60 bg-card ring-1 ring-foreground/20"
                  : "border-border/60 hover:border-border hover:bg-muted/30",
              )}
            >
              <button
                type="button"
                onClick={() => onSelect(t.id)}
                title={t.description}
                aria-pressed={selected}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                {/* A miniature window: the theme's background with a line of
                  * text and an accent bar, read at a glance. */}
                <div
                  className="flex h-10 w-14 shrink-0 flex-col justify-center gap-1 rounded-md border border-border/40 px-1.5"
                  style={{ background: swatchBg }}
                >
                  <span className="h-1 w-8 rounded-full" style={{ background: swatchFg, opacity: 0.75 }} />
                  <span className="h-1 w-6 rounded-full" style={{ background: swatchMuted }} />
                  <span className="h-1.5 w-4 rounded-full" style={{ background: swatchAccent }} />
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-1 text-ui font-medium">
                    <span className="truncate">{t.name}</span>
                    {selected ? (
                      <Icon name="check" size="xs" className="shrink-0 text-brand" />
                    ) : null}
                  </span>
                  {subtitle ? (
                    <span className="truncate text-caption text-muted-foreground">
                      {subtitle}
                    </span>
                  ) : null}
                </div>
              </button>
              {onEdit && onRemove ? (
                <span
                  className={cn(
                    "ml-1 flex shrink-0 items-center gap-0.5 transition-opacity group-hover:opacity-100 focus-within:opacity-100",
                    confirming === t.id ? "opacity-100" : "opacity-0",
                  )}
                >
                  {confirming === t.id ? (
                    <button
                      type="button"
                      className="rounded-md px-1.5 py-0.5 text-caption text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        setConfirming(null);
                        onRemove(t.id);
                      }}
                    >
                      Delete?
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        aria-label={`Edit ${t.name}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                        onClick={() => onEdit(t.id)}
                      >
                        <Icon name="edit" size="sm" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${t.name}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                        onClick={() => setConfirming(t.id)}
                      >
                        <Icon name="delete" size="sm" />
                      </button>
                    </>
                  )}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
