// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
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
  setGlassTintColor,
  setOverlayEffect,
  setOverlayEffectStrength,
  setOverlayEffectColors,
  setSidebarBackgroundId,
  setSidebarBackgroundImageId,
  setWelcomeBackgroundCycle,
  setWelcomeBackgroundId,
  WELCOME_BG_LABELS,
  WELCOME_BG_ORDER,
  setBackgroundImageId,
  setRainbowAccent,
} from "@/modules/settings/store";
import type {
  AnimatedBgId,
  BuiltinWelcomeBgId,
  Preferences,
  ThemePref,
  WelcomeBgId,
} from "@/modules/settings/store";
import { GlidingTabs } from "@/components/ui/gliding-tabs";
import { useBgImageUrl } from "@/modules/welcome/AppBackground";
import {
  type InstalledSummary,
  libraryPrefId,
  listInstalled,
  onBackgroundsChanged,
  uninstall,
} from "@/modules/welcome/backgroundLibrary";
import { BackgroundLibraryDialog } from "../components/BackgroundLibraryDialog";
import { useTheme } from "@/modules/theme/ThemeProvider";
import { lightenHex, themeEffectColors } from "@/modules/theme/effectColors";
import {
  deleteBgImage,
  importBgImageFromFile,
} from "@/modules/theme/bgImageStore";
import { deleteCustomTheme, saveCustomTheme } from "@/modules/theme/customThemes";
import { exportLumenPalette, importLumenPalette } from "@/modules/theme/lumenExchange";
import { parseLumenWorkspaceHandoff } from "@/modules/theme/lumenWorkspace";
import { deleteThemeFile, emitThemeEdit } from "@/modules/theme/themeFiles";
import { getBuiltinTheme, listBuiltinThemes } from "@/modules/theme/themes";
import { previewBackground } from "@/modules/theme/themeColor";
import type { IconName as DesignIconName } from "@nexis/design/icon";
import { GlassSegmented } from "@nexis/design/ui/glass-controls";
import { THEME_BROWSER_TOOL } from "@/modules/theme/browser/toolWindow";
import { openToolWindow } from "@/modules/window/toolWindow";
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
  { id: "nebula",    label: "Nebula",    description: "Drifting clouds" },
  { id: "waves",     label: "Waves",     description: "Glowing ribbons" },
  { id: "grid",      label: "Grid",      description: "Horizon grid"    },
  { id: "embers",    label: "Embers",    description: "Rising sparks"   },
];

type GlassMode = Preferences["glassChrome"];

/**
 * The five window materials. `shell` and `blur` mirror the `--gc-shell` /
 * `--gc-blur` presets in `@nexis/design/styles/glass.css`, so each tile's
 * preview is drawn with the same opacity and blur the window will get.
 */
const GLASS_MODES: {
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

const MODE_OPTIONS: { id: ThemePref; label: string; icon: DesignIconName }[] = [
  { id: "light", label: "Light", icon: "theme-light" },
  { id: "dark", label: "Dark", icon: "theme-dark" },
  { id: "system", label: "System", icon: "computer" },
];

/** The parts of the page, in order; the jump bar and the anchors share it. */
const PARTS = [
  { id: "palette", label: "Theme" },
  { id: "glass", label: "Glass" },
  { id: "app-background", label: "Background" },
  { id: "effects", label: "Effects" },
] as const;
type PartId = (typeof PARTS)[number]["id"];

/**
 * A file dragged over a drop zone: highlight it while it is there. Leaving a
 * child fires dragleave on the zone too, so only a leave to outside counts.
 */
function dropZone(
  setDragging: (v: boolean) => void,
  onFiles: (files: FileList) => void,
) {
  return {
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
  };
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

/** A static CSS sketch of each effect in its three colours, for the tiles. */
function animBgPreview(id: AnimatedBgId, [c0, c1, c2]: [string, string, string]): string {
  const night = "#0a0a1a";
  switch (id) {
    case "aurora":
      return `linear-gradient(135deg, ${c0} 0%, ${c1} 50%, ${c0} 100%)`;
    case "particles":
      return `radial-gradient(circle at 25% 35%, ${c1} 0 6%, transparent 7%), radial-gradient(circle at 70% 60%, ${c2} 0 5%, transparent 6%), radial-gradient(ellipse at 40% 40%, ${c0} 0%, ${night} 75%)`;
    case "threads":
      return `linear-gradient(to bottom, ${night} 0%, ${c0} 50%, ${night} 100%)`;
    case "nebula":
      return `radial-gradient(ellipse at 30% 40%, ${c0} 0%, transparent 55%), radial-gradient(ellipse at 70% 60%, ${c1} 0%, transparent 50%), radial-gradient(ellipse at 55% 25%, ${c2} 0%, transparent 35%), ${night}`;
    case "waves":
      return `linear-gradient(170deg, transparent 38%, ${c0} 40%, transparent 44%), linear-gradient(185deg, transparent 52%, ${c1} 54%, transparent 57%), linear-gradient(175deg, transparent 64%, ${c2} 66%, transparent 69%), ${night}`;
    case "grid":
      return `linear-gradient(to bottom, ${night} 0 44%, ${c2} 48%, ${night} 52%), repeating-linear-gradient(90deg, ${c0} 0 1px, transparent 1px 14%), ${night}`;
    case "embers":
      return `radial-gradient(circle at 20% 70%, ${c0} 0 3%, transparent 4%), radial-gradient(circle at 45% 40%, ${c1} 0 2.5%, transparent 3.5%), radial-gradient(circle at 75% 25%, ${c2} 0 2%, transparent 3%), radial-gradient(circle at 65% 80%, ${c1} 0 3%, transparent 4%), linear-gradient(to top, color-mix(in oklab, ${c0} 35%, ${night}), ${night})`;
  }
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
  const builtinThemes = listBuiltinThemes();
  const favoriteIds = usePreferencesStore((s) => s.favoriteThemes);
  // Favourites in the order they were hearted, built-in or yours, skipping
  // any that no longer exist. The current theme leads when it is not one.
  const byId = new Map([...builtinThemes, ...customThemes].map((t) => [t.id, t] as const));
  const favoriteThemes = favoriteIds.flatMap((id) => byId.get(id) ?? []);
  const current = byId.get(themeId);
  const quickThemes = current && !favoriteIds.includes(themeId) ? [current, ...favoriteThemes] : favoriteThemes;

  const [importError, setImportError] = useState<string | null>(null);
  const [workspaceStatus, setWorkspaceStatus] = useState<string | null>(null);
  const [draggingTheme, setDraggingTheme] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceInputRef = useRef<HTMLInputElement | null>(null);

  const glassChrome = usePreferencesStore((s) => s.glassChrome);
  const glassTintColor = usePreferencesStore((s) => s.glassTintColor);
  const rainbowAccent = usePreferencesStore((s) => s.rainbowAccent);
  const welcomeBgId = usePreferencesStore((s) => s.welcomeBackgroundId);
  const welcomeCycle = usePreferencesStore((s) => s.welcomeBackgroundCycle);
  const backgroundImageId = usePreferencesStore((s) => s.backgroundImageId);
  const sidebarBgId = usePreferencesStore((s) => s.sidebarBackgroundId);
  const sidebarImageId = usePreferencesStore((s) => s.sidebarBackgroundImageId);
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

  // Right-click > Remove background on a downloaded tile. Anything showing it
  // moves off first, so no window is left pointing at a loop that is gone.
  const removeLibraryBackground = async (id: string) => {
    const pref = libraryPrefId(id);
    if (welcomeBgId === pref) await setWelcomeBackgroundId("ward");
    if (sidebarBgId === pref) await setSidebarBackgroundId(null);
    try {
      await uninstall(id);
    } finally {
      refreshInstalled();
    }
  };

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
            draggingTheme && "ring-2 ring-foreground/40 ring-offset-4 ring-offset-popover",
          )}
          {...dropZone(setDraggingTheme, (f) => void handleThemeFiles(f))}
        >
          {draggingTheme ? (
            <DropHint>Drop a .nexis-theme or Lumen palette to add it</DropHint>
          ) : null}
          <BrowseThemesCard
            themes={builtinThemes}
            count={builtinThemes.length + customThemes.length}
            resolvedMode={resolvedMode}
          />
          <ThemeGroup
            label={favoriteThemes.length ? "Favourites" : "Current"}
            hint={favoriteThemes.length ? undefined : "Heart themes in the browser to keep them here."}
            themes={quickThemes}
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
        description="The sidebar, terminal, editors and panels turn to glass over your background. Vellum, Pulse and the other app windows blur whatever is behind them, Nexis or the desktop."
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
              selected={glassChrome === g.id}
              onSelect={() => void setGlassChrome(g.id)}
            />
          ))}
        </div>
        {glassChrome === "tinted" ? (
          <div
            data-setting-id="glass-tint"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 p-3"
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-ui text-foreground/85">Tint colour</span>
              <span className="text-caption text-muted-foreground">
                What Tinted glass leans toward. Each style sets its own opacity.
              </span>
            </span>
            <div className="flex items-center gap-2">
              {glassTintColor ? (
                <ColorWell
                  label="Glass tint colour"
                  value={glassTintColor}
                  onChange={(next) => setGlassTintColor(next)}
                />
              ) : null}
              <Segmented
                label="Glass tint"
                value={glassTintColor ? "custom" : "theme"}
                options={COLOR_SOURCES}
                onChange={(v) =>
                  // Custom starts from the theme's accent, so switching does
                  // not change the look until a colour is picked.
                  void setGlassTintColor(v === "custom" ? primary : null)
                }
              />
            </div>
          </div>
        ) : null}
      </Part>

      {/* ── Background ────────────────────────────────────────────────── */}
      <Part
        id="app-background"
        title="Background"
        description="The welcome screen, and with glass on, what every pane between the title bar and the status bar is glass over."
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
        <BackgroundPicker
          settingId="app-background"
          label="Background"
          value={welcomeBgId}
          imageId={backgroundImageId}
          installed={installedBgs}
          posterUrls={posterUrls}
          primary={primary}
          onSelect={(id) => void setWelcomeBackgroundId(id ?? "ward")}
          onRemoveLibrary={removeLibraryBackground}
          onImage={async (id) => {
            await setBackgroundImageId(id);
            await setWelcomeBackgroundId(id ? "image" : "ward");
          }}
        />
        {libraryOpen && (
          <BackgroundLibraryDialog
            open
            onOpenChange={setLibraryOpen}
            onChanged={refreshInstalled}
          />
        )}
        <SettingRow
          title="Cycle backgrounds"
          description="Show the next one each time the welcome screen appears, downloaded ones included. Your own image stays put."
        >
          <Switch
            aria-label="Cycle backgrounds"
            checked={welcomeCycle}
            onCheckedChange={(v) => void setWelcomeBackgroundCycle(v)}
          />
        </SettingRow>

        <div data-setting-id="sidebar-background" className="flex flex-col gap-2 pt-2">
          <GroupLabel label="Sidebar" hint="A background of its own for the whole sidebar." />
          <BackgroundPicker
            settingId="sidebar-background-tiles"
            label="Sidebar background"
            value={sidebarBgId}
            imageId={sidebarImageId}
            installed={installedBgs}
            posterUrls={posterUrls}
            primary={primary}
            shared
            onSelect={(id) => void setSidebarBackgroundId(id)}
            onRemoveLibrary={removeLibraryBackground}
            onImage={async (id) => {
              await setSidebarBackgroundImageId(id);
              await setSidebarBackgroundId(id ? "image" : null);
            }}
          />
        </div>
      </Part>

      {/* ── Overlay effect ───────────────────────────────────────────── */}
      <EffectsPart primary={primary} />
    </div>
  );
}

// ─── Overlay effect ──────────────────────────────────────────────────────────

/** Stable keys for the three fixed colour slots (never reordered). */
const EFFECT_COLOR_SLOTS = ["first", "second", "third"] as const;

const COLOR_SOURCES: { id: "theme" | "custom"; label: string; icon: DesignIconName }[] = [
  { id: "theme", label: "Theme", icon: "theme" },
  { id: "custom", label: "Custom", icon: "brush" },
];

/**
 * Its own part, not a background mode: the effect is drawn over the whole
 * window, dialogs included, and runs alongside a background image. Colours
 * follow the theme until the user picks their own three.
 */
function EffectsPart({ primary }: { primary: string }) {
  const overlayEffect = usePreferencesStore((s) => s.overlayEffect);
  const overlayEffectStrength = usePreferencesStore((s) => s.overlayEffectStrength);
  const customColors = usePreferencesStore((s) => s.overlayEffectColors);
  const themeColors = themeEffectColors(primary);
  const colors = customColors ?? themeColors;

  return (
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
          selected={overlayEffect === null}
          onSelect={() => void setOverlayEffect(null)}
          background="var(--muted)"
        />
        {ANIMATED_BG_DEFS.map((opt) => (
          <PreviewTile
            key={opt.id}
            label={opt.label}
            background={animBgPreview(opt.id, colors)}
            selected={overlayEffect === opt.id}
            onSelect={() => void setOverlayEffect(opt.id)}
          />
        ))}
      </div>
      {overlayEffect ? (
        <div className="flex flex-col gap-4 rounded-lg border border-border/60 p-3">
          <div data-setting-id="overlay-effect-strength">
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
          <div
            data-setting-id="overlay-effect-colors"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <span className="text-ui text-foreground/85">Colours</span>
            <div className="flex items-center gap-2">
              {customColors ? (
                <div className="flex items-center gap-1.5">
                  {customColors.map((c, i) => (
                    <ColorWell
                      key={EFFECT_COLOR_SLOTS[i]}
                      label={`Effect colour ${i + 1}`}
                      value={c}
                      onChange={(next) => {
                        const out = [...customColors] as [string, string, string];
                        out[i] = next;
                        return setOverlayEffectColors(out);
                      }}
                    />
                  ))}
                </div>
              ) : null}
              <Segmented
                label="Effect colours"
                value={customColors ? "custom" : "theme"}
                options={COLOR_SOURCES}
                onChange={(v) =>
                  // Custom starts from the theme's colours, so switching does
                  // not change the look until a colour is actually picked.
                  void setOverlayEffectColors(v === "custom" ? themeColors : null)
                }
              />
            </div>
          </div>
        </div>
      ) : null}
    </Part>
  );
}

/**
 * A native colour picker. It fires on every movement of the picker, so the
 * swatch follows locally and the preference is written once the picker has
 * been still for a moment.
 */
function ColorWell({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => Promise<void> | void;
}) {
  // The swatch follows the picker locally until the write lands, then the
  // stored value takes over again.
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return (
    <label
      className="relative size-7 cursor-pointer overflow-hidden rounded-md border border-border/80 shadow-sm"
      style={{ background: draft ?? value }}
      title={label}
    >
      <input
        type="color"
        aria-label={label}
        value={draft ?? value}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            void Promise.resolve(onChange(next)).finally(() => setDraft(null));
          }, 150);
        }}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </label>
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
  id: PartId;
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
 * Sticky shortcuts to the parts, as page tabs (GlidingTabs, the design
 * system's page-tab strip). The selected one is the part nearest the top of
 * the scroll area, so it doubles as a "you are here". Without glass it has no
 * box of its own, only a fade of the dialog colour; under glass it floats as
 * a tinted glass pill over the content scrolling beneath it.
 */
function JumpBar() {
  const [current, setCurrent] = useState<PartId>(PARTS[0].id);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scroller = barRef.current?.closest("main");
    if (!scroller) return;
    const onScroll = () => {
      const top = scroller.getBoundingClientRect().top + 72;
      let best: PartId = PARTS[0].id;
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
    <div ref={barRef} className="nexis-jump-bar sticky -top-6 z-20 -mx-2 -my-4 px-2 pt-2 pb-5">
      <div className="nexis-jump-pill inline-flex rounded-xl p-1">
        <GlidingTabs
          size="lg"
          label="Theme settings"
          tabs={PARTS}
          value={current}
          onChange={(id) =>
            document.getElementById(`themes-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
          }
        />
      </div>
    </div>
  );
}

/**
 * A choice of two or three, on nexis-design's glass track: the Settings
 * window is a glass overlay, so its choices are glass too rather than a grey
 * box of buttons (RULES R6.16, "Apps adopt": `<Segmented`).
 */
function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string; icon: DesignIconName }[];
  onChange: (v: T) => void;
}) {
  return <GlassSegmented label={label} value={value} segments={options} onChange={onChange} size="sm" />;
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
      <span className="flex items-center gap-2 rounded-full border border-foreground/30 bg-popover px-3 py-1.5 text-ui">
        <Icon name="upload" size="sm" />
        {children}
      </span>
    </div>
  );
}

/**
 * One background picker: Ward, Dark Veil, the downloaded loops and your own
 * picture, as tiles. The main background and the sidebar's share it; the
 * sidebar adds a "Shared" tile (`shared`, value `null`) for no background of
 * its own. Your picture is chosen from a file or dropped on the tiles, and
 * stored locally (bgImageStore); replacing or removing it deletes the old one.
 */
function BackgroundPicker({
  settingId,
  label,
  value,
  imageId,
  installed,
  posterUrls,
  primary,
  shared = false,
  onSelect,
  onRemoveLibrary,
  onImage,
}: {
  settingId: string;
  label: string;
  value: WelcomeBgId | null;
  imageId: string | null;
  installed: InstalledSummary[];
  posterUrls: Record<string, string>;
  primary: string;
  shared?: boolean;
  onSelect: (id: WelcomeBgId | null) => void;
  /** Delete a downloaded loop (right-click on its tile). */
  onRemoveLibrary: (id: string) => Promise<void>;
  /** Store a new picture id (or `null` to remove it) and select accordingly. */
  onImage: (id: string | null) => Promise<void>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const imageUrl = useBgImageUrl(imageId);

  const importFile = async (files: FileList | null) => {
    setError(null);
    const file = files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError(`${file.name}: not an image`);
      return;
    }
    try {
      const prev = imageId;
      const { id } = await importBgImageFromFile(file);
      await onImage(id);
      if (prev && prev !== id) await deleteBgImage(prev).catch(() => undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "failed to import image");
    }
  };

  const removeImage = async () => {
    setError(null);
    const prev = imageId;
    await onImage(null);
    if (prev) await deleteBgImage(prev).catch(() => undefined);
  };

  return (
    <div
      className={cn(
        "relative flex flex-col gap-3 rounded-xl transition-shadow",
        dragging && "ring-2 ring-foreground/40 ring-offset-4 ring-offset-popover",
      )}
      {...dropZone(setDragging, (f) => void importFile(f))}
    >
      {dragging ? <DropHint>Drop an image to use it</DropHint> : null}
      <div data-setting-id={settingId} role="radiogroup" aria-label={label} className="grid grid-cols-4 gap-2">
        {shared ? (
          <PreviewTile
            label="Shared"
            description="The main background"
            selected={value === null}
            onSelect={() => onSelect(null)}
            background="var(--muted)"
          />
        ) : null}
        {WELCOME_BG_ORDER.map((id) => (
          <PreviewTile
            key={id}
            label={WELCOME_BG_LABELS[id]}
            selected={value === id}
            onSelect={() => onSelect(id)}
            background={welcomeBgPreview(id, primary)}
          />
        ))}
        {installed.map((b) => (
          <PreviewTile
            key={b.id}
            label={b.name}
            selected={value === libraryPrefId(b.id)}
            onSelect={() => onSelect(libraryPrefId(b.id))}
            onRemove={() => void onRemoveLibrary(b.id)}
            removeLabel="Remove background"
            background={
              posterUrls[b.id] ? `center / cover no-repeat url("${posterUrls[b.id]}")` : "var(--muted)"
            }
          />
        ))}
        <PreviewTile
          label="Your image"
          description={imageId ? "Stored locally" : "Choose or drop one"}
          selected={value === "image" && !!imageId}
          onSelect={() => (imageId ? onSelect("image") : inputRef.current?.click())}
          onRemove={imageId ? () => void removeImage() : undefined}
          removeLabel="Remove image"
          background={imageUrl ? `center / cover no-repeat url("${imageUrl}")` : "var(--muted)"}
        />
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void importFile(e.target.files);
          e.target.value = "";
        }}
      />
      {error ? <ErrorNote onDismiss={() => setError(null)}>{error}</ErrorNote> : null}
      {imageId ? (
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-7 px-2 text-caption" onClick={() => inputRef.current?.click()}>
            <Icon name="image" size="xs" />
            Change image…
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-caption text-muted-foreground hover:text-destructive"
            onClick={() => void removeImage()}
          >
            Remove image
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * A window-material preview: a theme-coloured blob behind a pane drawn with
 * the preset's own opacity and blur, as `glass.css` draws the real panes.
 */
function GlassTile({
  mode,
  primary,
  selected,
  onSelect,
}: {
  mode: (typeof GLASS_MODES)[number];
  primary: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const shell = mode.id === "off" ? 1 : mode.shell;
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
        {selected ? <Icon name="check" size="xs" className="text-foreground/70" /> : null}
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
  onRemove,
  removeLabel = "Remove",
}: {
  label: string;
  description?: string;
  selected: boolean;
  onSelect: () => void;
  background: string;
  /** Offered on right-click when set. */
  onRemove?: () => void;
  removeLabel?: string;
}) {
  const tile = (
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
        {selected ? <Icon name="check" size="xs" className="shrink-0 text-foreground/70" /> : null}
      </span>
      {description ? (
        <span className="truncate px-0.5 text-micro text-muted-foreground">{description}</span>
      ) : null}
    </button>
  );
  if (!onRemove) return tile;
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{tile}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem variant="destructive" onSelect={onRemove}>
          <Icon name="delete" size="sm" />
          {removeLabel}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

/** Swatch for one welcome background. */
/** A static CSS sketch of each built-in background, for the tiles. */
function welcomeBgPreview(id: BuiltinWelcomeBgId, primary: string): string {
  const night = "#0a0a1a";
  const [c0, c1, c2] = themeEffectColors(primary);
  switch (id) {
    case "ward":
      // Rings of glyphs round the mark: a ring of the accent on the field.
      return `radial-gradient(circle at 50% 50%, transparent 0 34%, ${primary} 36% 40%, transparent 42%), repeating-linear-gradient(90deg, color-mix(in oklab, var(--muted-foreground) 30%, transparent) 0 1px, transparent 1px 5px), ${night}`;
    case "darkveil":
      return `linear-gradient(135deg, ${night} 0%, ${primary} 55%, ${night} 100%)`;
    case "silk":
    case "slicedwaves":
    case "plasmawave":
      return `repeating-linear-gradient(115deg, ${night} 0 10%, color-mix(in oklab, ${c0} 60%, ${night}) 18%, ${c1} 22%, ${night} 32%)`;
    case "threads":
    case "floatinglines":
    case "ghostfibers":
      return `repeating-linear-gradient(170deg, transparent 0 7px, color-mix(in oklab, ${c1} 70%, transparent) 7px 8px), ${night}`;
    case "beams":
    case "gradientblinds":
    case "microslats":
      return `repeating-linear-gradient(90deg, ${night} 0 8px, color-mix(in oklab, ${c0} 65%, ${night}) 8px 16px), linear-gradient(${c1}, ${night})`;
    case "prismaticburst":
      return `repeating-conic-gradient(from 0deg at 50% 50%, ${c0} 0deg 8deg, ${night} 8deg 20deg, ${c2} 20deg 26deg, ${night} 26deg 40deg)`;
    case "pixelblast":
    case "dither":
    case "acidsquares":
    case "holomosaic":
      return `conic-gradient(${c0} 25%, ${night} 0 50%, ${c1} 0 75%, ${night} 0) 0 0 / 8px 8px`;
    case "faultyterminal":
    case "crtwarp":
      return `repeating-linear-gradient(0deg, color-mix(in oklab, ${c1} 40%, transparent) 0 1px, transparent 1px 3px), radial-gradient(circle at 50% 50%, color-mix(in oklab, ${c0} 50%, ${night}) 0%, ${night} 75%)`;
    case "patternwaves":
      return `radial-gradient(circle at 50% 120%, transparent 0 20%, ${c0} 21% 23%, transparent 24% 34%, ${c1} 35% 37%, transparent 38%), ${night}`;
    case "plasma":
    case "grainient":
    case "ferrofluid":
      return `radial-gradient(circle at 30% 40%, ${c1} 0%, transparent 40%), radial-gradient(circle at 70% 60%, ${c0} 0%, transparent 45%), ${night}`;
  }
}

/**
 * The way into the Theme Browser: a strip of every theme's preview, so the
 * card itself shows how many colours are waiting behind it.
 */
function BrowseThemesCard({
  themes,
  count,
  resolvedMode,
}: {
  themes: Theme[];
  count: number;
  resolvedMode: "dark" | "light";
}) {
  return (
    <button
      type="button"
      onClick={() => void openToolWindow(THEME_BROWSER_TOOL)}
      className="group flex items-center gap-4 rounded-xl border border-border/60 bg-card/60 p-3 text-left transition-colors hover:border-border hover:bg-card"
    >
      <span aria-hidden className="flex h-12 w-40 shrink-0 overflow-hidden rounded-lg border border-border/40">
        {themes.slice(0, 12).map((t) => (
          <span key={t.id} className="h-full flex-1" style={{ background: previewBackground(t, resolvedMode) }} />
        ))}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-ui font-medium">Browse all {count} themes</span>
        <span className="text-caption text-muted-foreground">
          Search by name or colour, and heart the ones you like. Opens in its own window.
        </span>
      </span>
      <Icon name="arrow-right" size="sm" className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </button>
  );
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
                      <Icon name="check" size="xs" className="shrink-0 text-foreground/70" />
                    ) : null}
                  </span>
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
