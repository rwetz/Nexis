// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Icon, type IconName } from "@/components/icon";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { usePreferencesStore } from "@/modules/settings/preferences";
import type { ContrastPref, TerminalCursorStyle, ThemePref } from "@/modules/settings/store";
import {
  formatAccelerator,
  QUICK_TERMINAL_HEIGHTS,
} from "@/modules/window/quickTerminalConfig";
import {
  TERMINAL_CURSOR_STYLE_LABELS,
  TERMINAL_FONT_SIZES,
  TERMINAL_FONT_WEIGHTS,
  TERMINAL_SCROLLBACK_PRESETS,
  setAutostart,
  setQuickTerminalEnabled,
  setQuickTerminalHeight,
  setQuickTerminalHideOnBlur,
  setRestoreTabs,
  setRestoreWindowState,
  setShowHidden,
  setTerminalCursorBlink,
  setTerminalCursorStyle,
  setTerminalFontFamily,
  setTerminalLetterSpacing,
  setTerminalFontSize,
  setTerminalFontWeight,
  setDefaultShellPath,
  setContrast,
  setDebugFpsMeter,
  setDebugMemoryReport,
  setTerminalRestoreScrollback,
  setTerminalOsc52Clipboard,
  setTerminalConfirmCloseBusy,
  setTerminalScrollback,
  setTerminalSuggestionsEnabled,
  setTerminalWebglEnabled,
  setVimMode,
  setWordWrap,
  setZoomAuto,
  setZoomLevel,
} from "@/modules/settings/store";
import { useTheme } from "@/modules/theme/ThemeProvider";
import { autostart as desktopAutostart } from "@/platform/desktop";
import { revealPathInHost } from "@/platform/opener";
import { settingsNative } from "@/platform/settings-native";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { redactSensitive } from "@/modules/ai/lib/redact";
import { DEFAULT_PREFERENCES } from "@/modules/settings/store";
import { SectionHeader } from "../components/SectionHeader";
import { PrefSlider } from "../components/PrefSlider";
import { SettingRow } from "../components/SettingRow";
import { formatError } from "@/lib/errors";

const APPEARANCE: {
  id: ThemePref;
  label: string;
  icon: IconName;
}[] = [
  { id: "system", label: "System", icon: "computer" },
  { id: "light", label: "Light", icon: "theme-light" },
  { id: "dark", label: "Dark", icon: "theme-dark" },
];

const CONTRAST: {
  id: ContrastPref;
  label: string;
  icon: IconName;
  active?: boolean;
}[] = [
  { id: "system", label: "System", icon: "computer" },
  { id: "standard", label: "Standard", icon: "contrast" },
  { id: "high", label: "High", icon: "contrast", active: true },
];

const LETTER_SPACINGS = [-4, -3, -2, -1, 0, 1, 2, 3, 4] as const;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2.0;
const ZOOM_STEP = 0.05;


/** Autostart is an OS-level registration plus a preference; neither half comes
 *  from component state. */
const onToggleAutostart = async (next: boolean) => {
  try {
    if (next) await desktopAutostart.enable();
    else await desktopAutostart.disable();
    await setAutostart(next);
  } catch (e) {
    window.alert(`Could not ${next ? "enable" : "disable"} autostart: ${e}`);
  }
};

export function GeneralSection() {
  const { mode, setMode } = useTheme();

  const contrast = usePreferencesStore((s) => s.contrast);
  const autostart = usePreferencesStore((s) => s.autostart);
  const restoreWindowState = usePreferencesStore((s) => s.restoreWindowState);
  const restoreTabs = usePreferencesStore((s) => s.restoreTabs);
  const quickTerminalEnabled = usePreferencesStore(
    (s) => s.quickTerminalEnabled,
  );
  const quickTerminalHotkey = usePreferencesStore((s) => s.quickTerminalHotkey);
  const quickTerminalHeight = usePreferencesStore((s) => s.quickTerminalHeight);
  const quickTerminalHideOnBlur = usePreferencesStore(
    (s) => s.quickTerminalHideOnBlur,
  );
  const vimMode = usePreferencesStore((s) => s.vimMode);
  const showHidden = usePreferencesStore((s) => s.showHidden);
  const terminalWebglEnabled = usePreferencesStore(
    (s) => s.terminalWebglEnabled,
  );
  const terminalFontFamily = usePreferencesStore((s) => s.terminalFontFamily);
  const terminalLetterSpacing = usePreferencesStore(
    (s) => s.terminalLetterSpacing,
  );
  const terminalFontSize = usePreferencesStore((s) => s.terminalFontSize);
  const terminalFontWeight = usePreferencesStore((s) => s.terminalFontWeight);
  const defaultShellPath = usePreferencesStore((s) => s.defaultShellPath);
  const debugMemoryReport = usePreferencesStore((s) => s.debugMemoryReport);
  const debugFpsMeter = usePreferencesStore((s) => s.debugFpsMeter);
  const [diagBusy, setDiagBusy] = useState(false);
  const [diagResult, setDiagResult] = useState<string | null>(null);

  const exportDiagnostics = async () => {
    setDiagBusy(true);
    setDiagResult(null);
    try {
      // Only real preference keys — the store state also carries hydration
      // flags and actions. Redacted before it ever crosses IPC.
      const state = usePreferencesStore.getState();
      const prefs = Object.fromEntries(
        Object.keys(DEFAULT_PREFERENCES).map((k) => [
          k,
          state[k as keyof typeof DEFAULT_PREFERENCES],
        ]),
      );
      const sanitizedConfig = redactSensitive(JSON.stringify(prefs, null, 2));
      const path = await settingsNative.exportDiagnostics(sanitizedConfig);
      setDiagResult(path);
    } catch (e) {
      setDiagResult(`Export failed: ${formatError(e)}`);
    } finally {
      setDiagBusy(false);
    }
  };
  const terminalRestoreScrollback = usePreferencesStore(
    (s) => s.terminalRestoreScrollback,
  );
  const terminalScrollback = usePreferencesStore((s) => s.terminalScrollback);
  const terminalSuggestionsEnabled = usePreferencesStore(
    (s) => s.terminalSuggestionsEnabled,
  );
  const terminalCursorStyle = usePreferencesStore((s) => s.terminalCursorStyle);
  const terminalCursorBlink = usePreferencesStore((s) => s.terminalCursorBlink);
  const terminalOsc52Clipboard = usePreferencesStore(
    (s) => s.terminalOsc52Clipboard,
  );
  const terminalConfirmCloseBusy = usePreferencesStore(
    (s) => s.terminalConfirmCloseBusy,
  );
  const zoomLevel = usePreferencesStore((s) => s.zoomLevel);
  const zoomAuto = usePreferencesStore((s) => s.zoomAuto);
  const appZoom = usePreferencesStore((s) => s.appZoom);
  const wordWrap = usePreferencesStore((s) => s.wordWrap);

  // Reconcile autostart pref with the actual OS state on mount.
  useEffect(() => {
    let alive = true;
    void desktopAutostart.isEnabled()
      .then((on) => {
        if (!alive) return;
        if (on !== usePreferencesStore.getState().autostart) {
          void setAutostart(on);
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        title="General"
        description="Mode, editor, and startup."
      />

      <div data-setting-id="appearance" className="flex flex-col gap-2">
        <Label>Appearance</Label>
        <div className="grid grid-cols-3 gap-2">
          {APPEARANCE.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setMode(o.id)}
              className={cn(
                "group flex h-20 flex-col items-center justify-center gap-1.5 rounded-lg border bg-card transition-all",
                mode === o.id
                  ? "border-foreground/60 ring-1 ring-foreground/20"
                  : "border-border/60 hover:border-border",
              )}
            >
              <Icon name={o.icon} size="lg" />
              <span className="text-ui">{o.label}</span>
            </button>
          ))}
        </div>
        <p className="text-caption text-muted-foreground">
          For theme, background and customization, see the{" "}
          <strong className="font-medium text-foreground">Themes</strong> tab.
        </p>
      </div>

      <div data-setting-id="contrast" className="flex flex-col gap-2">
        <Label>Contrast</Label>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Contrast">
          {CONTRAST.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={contrast === o.id}
              onClick={() => void setContrast(o.id)}
              className={cn(
                "group flex h-20 flex-col items-center justify-center gap-1.5 rounded-lg border bg-card transition-all",
                contrast === o.id
                  ? "border-foreground/60 ring-1 ring-foreground/20"
                  : "border-border/60 hover:border-border",
              )}
            >
              <Icon name={o.icon} size="lg" active={o.active} />
              <span className="text-ui">{o.label}</span>
            </button>
          ))}
        </div>
        <p className="text-caption text-muted-foreground">
          High contrast works with any theme: stronger text, borders and focus
          rings, no animated background or frosted glass, and terminal colours
          lifted to a 7:1 floor. System follows your OS accessibility setting.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Zoom</Label>
        <div
          data-setting-id="ui-zoom-level"
          className="flex flex-col gap-3 rounded-lg border border-border/60 p-3"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-ui text-foreground/85">Fit to screen</span>
              <span className="text-caption leading-relaxed text-muted-foreground">
                {zoomAuto
                  ? `Sized for this screen: ${Math.round(appZoom * 100)}%. Follows the window to other monitors.`
                  : "Pick a size below. Reset zoom turns fitting back on."}
              </span>
            </div>
            <Switch
              aria-label="Fit UI zoom to screen"
              checked={zoomAuto}
              onCheckedChange={(v) => {
                // Leaving auto keeps the size it had chosen, so the UI does
                // not jump; the slider then starts from there.
                if (!v) void setZoomLevel(appZoom);
                void setZoomAuto(v);
              }}
            />
          </div>
          <PrefSlider
            label="UI zoom level"
            description="Applies when you let go. Also on the Zoom in, Zoom out and Reset zoom shortcuts."
            live={false}
            value={zoomAuto ? appZoom : zoomLevel}
            commit={async (v) => {
              await setZoomLevel(Math.round(v * 100) / 100);
              if (zoomAuto) await setZoomAuto(false);
            }}
            min={ZOOM_MIN}
            max={ZOOM_MAX}
            step={ZOOM_STEP}
            format={(v) => `${Math.round(v * 100)}%`}
            minLabel={`${ZOOM_MIN * 100}%`}
            maxLabel={`${ZOOM_MAX * 100}%`}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Editor</Label>
        <SettingRow
          title="Vim mode"
          description="Enable Vim keybindings in the code editor."
        >
          <Switch
            checked={vimMode}
            onCheckedChange={(v) => void setVimMode(v)}
          />
        </SettingRow>
        <SettingRow
          title="Word wrap"
          description="Wrap long lines instead of scrolling horizontally. Toggle per-session with the Wrap button in the editor toolbar."
        >
          <Switch
            checked={wordWrap}
            onCheckedChange={(v) => void setWordWrap(v)}
          />
        </SettingRow>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Explorer</Label>
        <SettingRow
          title="Show hidden files"
          description="Include dot-prefixed files and folders (.env, .gitignore, .config) in the file explorer and search."
        >
          <Switch
            checked={showHidden}
            onCheckedChange={(v) => void setShowHidden(v)}
          />
        </SettingRow>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Terminal</Label>
        <SettingRow
          settingId="use-webgl-renderer"
          title={
            <span className="inline-flex items-center gap-1.5">
              Use WebGL renderer
              <TooltipProvider delayDuration={200}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      className="cursor-help text-caption text-muted-foreground/70 leading-none"
                      aria-label="More info about WebGL renderer"
                    >
                      ⓘ
                    </span>
                  </TooltipTrigger>
                  <TooltipContent
                    side="top"
                    className="max-w-65 text-caption"
                  >
                    xterm's WebGL renderer caches glyphs in a GPU texture
                    atlas. On some macOS setups (especially with Nerd Fonts),
                    the atlas corrupts and terminal text becomes unreadable.
                    Turn this off as a fallback: performance dips slightly,
                    but text renders correctly via the DOM renderer.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </span>
          }
          description="Hardware-accelerated rendering. Turn off if text shows corruption or blank tiles."
        >
          <Switch
            checked={terminalWebglEnabled}
            onCheckedChange={(v) => void setTerminalWebglEnabled(v)}
          />
        </SettingRow>
        <SettingRow
          title="Inline suggestions"
          description="Show history-based ghost-text hints as you type. Press Tab to accept."
        >
          <Switch
            checked={terminalSuggestionsEnabled}
            onCheckedChange={(v) => void setTerminalSuggestionsEnabled(v)}
          />
        </SettingRow>
        <SettingRow
          title="Default shell"
          description="Full path to the shell for new terminals (e.g. /usr/bin/fish). Leave blank to auto-detect; a path that doesn't exist falls back to auto-detect. Applies to new tabs."
        >
          <input
            type="text"
            value={defaultShellPath}
            aria-label="Default shell"
            placeholder="Auto-detect"
            onChange={(e) => void setDefaultShellPath(e.target.value)}
            className="h-8 w-48 rounded-md border border-border bg-background px-2.5 text-ui outline-none focus:border-foreground/40"
          />
        </SettingRow>
        <SettingRow
          title="Font family"
          description='Nerd Font name for icons (e.g. "CaskaydiaCove Nerd Font Mono"). Leave blank to auto-detect.'
        >
          <input
            type="text"
            value={terminalFontFamily}
            aria-label="Font family"
            placeholder="Auto-detect"
            onChange={(e) => void setTerminalFontFamily(e.target.value)}
            className="h-8 w-48 rounded-md border border-border bg-background px-2.5 text-ui outline-none focus:border-foreground/40"
          />
        </SettingRow>
        <SettingRow
          title="Letter spacing"
          description="Extra horizontal space between characters (px). Use negative values to tighten Nerd Fonts."
        >
          <Select
            value={String(terminalLetterSpacing)}
            onValueChange={(v) => void setTerminalLetterSpacing(Number(v))}
          >
            <SelectTrigger size="sm" className="h-8 w-28 text-ui">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LETTER_SPACINGS.map((v) => (
                <SelectItem key={v} value={String(v)} className="text-ui">
                  {v > 0 ? `+${v}` : v} px
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow title="Font size" description="Terminal text size.">
          <Select
            value={String(terminalFontSize)}
            onValueChange={(v) => void setTerminalFontSize(Number(v))}
          >
            <SelectTrigger size="sm" className="h-8 w-28 text-ui">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TERMINAL_FONT_SIZES.map((size) => (
                <SelectItem key={size} value={String(size)} className="text-ui">
                  {size} px
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow
          title="Font weight"
          description="Weight of regular terminal text. Bold output stays bold."
        >
          <Select
            value={String(terminalFontWeight)}
            onValueChange={(v) => void setTerminalFontWeight(Number(v))}
          >
            <SelectTrigger size="sm" className="h-8 w-28 text-ui">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TERMINAL_FONT_WEIGHTS.map((w) => (
                <SelectItem
                  key={w.value}
                  value={String(w.value)}
                  className="text-ui"
                >
                  {w.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow
          title="Scrollback"
          description="Lines of history kept per terminal. Higher uses more RAM (~3 KB / line)."
        >
          <Select
            value={String(terminalScrollback)}
            onValueChange={(v) => void setTerminalScrollback(Number(v))}
          >
            <SelectTrigger size="sm" className="h-8 w-36 text-ui">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TERMINAL_SCROLLBACK_PRESETS.map((lines) => (
                <SelectItem
                  key={lines}
                  value={String(lines)}
                  className="text-ui"
                >
                  {lines.toLocaleString()} lines
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow
          title="Cursor style"
          description="Shape of the terminal cursor."
        >
          <Select
            value={terminalCursorStyle}
            onValueChange={(v) =>
              void setTerminalCursorStyle(v as TerminalCursorStyle)
            }
          >
            <SelectTrigger size="sm" className="h-8 w-28 text-ui">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(
                Object.entries(TERMINAL_CURSOR_STYLE_LABELS) as [
                  TerminalCursorStyle,
                  string,
                ][]
              ).map(([value, label]) => (
                <SelectItem key={value} value={value} className="text-ui">
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow
          title="Cursor blink"
          description="Animate the cursor with a blinking effect."
        >
          <Switch
            checked={terminalCursorBlink}
            onCheckedChange={(v) => void setTerminalCursorBlink(v)}
          />
        </SettingRow>
        <SettingRow
          title="Program clipboard access (OSC 52)"
          description="Let terminal programs (tmux, vim, ssh) copy to your clipboard. Reading the clipboard is always blocked."
        >
          <Switch
            checked={terminalOsc52Clipboard}
            onCheckedChange={(v) => void setTerminalOsc52Clipboard(v)}
          />
        </SettingRow>
        <SettingRow
          title="Confirm closing a busy terminal"
          description="Ask before closing a tab or pane while a command is still running in it."
        >
          <Switch
            checked={terminalConfirmCloseBusy}
            onCheckedChange={(v) => void setTerminalConfirmCloseBusy(v)}
          />
        </SettingRow>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Startup</Label>
        <div className="flex flex-col gap-2">
          <SettingRow
            title="Launch at login"
            description="Open Nexis automatically when you sign in."
          >
            <Switch
              checked={autostart}
              onCheckedChange={(v) => void onToggleAutostart(v)}
            />
          </SettingRow>
          <SettingRow
            title="Restore window position & size"
            description="Reopen the main window where you left it. Applies on next launch."
          >
            <Switch
              checked={restoreWindowState}
              onCheckedChange={(v) => void setRestoreWindowState(v)}
            />
          </SettingRow>
          <SettingRow
            title="Restore tabs on launch"
            description="Reopen terminal tabs (at their last working directory) and editor tabs on next launch."
          >
            <Switch
              checked={restoreTabs}
              onCheckedChange={(v) => void setRestoreTabs(v)}
            />
          </SettingRow>
          <SettingRow
            title="Restore scrollback on relaunch"
            description="Restored terminal tabs replay their previous scrollback above a divider before the new shell starts. Requires tab restore; private tabs never persist."
          >
            <Switch
              checked={terminalRestoreScrollback}
              onCheckedChange={(v) => void setTerminalRestoreScrollback(v)}
            />
          </SettingRow>
          <SettingRow
            title="Quick terminal"
            description={`Summon a drop-down terminal from any app with ${formatAccelerator(quickTerminalHotkey)}. Press again to dismiss it.`}
          >
            <Switch
              checked={quickTerminalEnabled}
              onCheckedChange={(v) => void setQuickTerminalEnabled(v)}
            />
          </SettingRow>
          {quickTerminalEnabled && (
            <>
              <SettingRow
                title="Quick terminal height"
                description="How far the drop-down covers the screen it opens on."
              >
                <Select
                  value={String(quickTerminalHeight)}
                  onValueChange={(v) => void setQuickTerminalHeight(Number(v))}
                >
                  <SelectTrigger size="sm" className="h-8 w-28 text-ui">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {QUICK_TERMINAL_HEIGHTS.map((v) => (
                      <SelectItem
                        key={v}
                        value={String(v)}
                        className="text-ui"
                      >
                        {Math.round(v * 100)}%
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </SettingRow>
              <SettingRow
                title="Dismiss quick terminal on focus loss"
                description="Hide the drop-down as soon as you click away. Turn off to keep it pinned while you work in another app."
              >
                <Switch
                  checked={quickTerminalHideOnBlur}
                  onCheckedChange={(v) => void setQuickTerminalHideOnBlur(v)}
                />
              </SettingRow>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Debug</Label>
        <SettingRow
          title="AI command audit log"
          description="Every shell command the AI agent runs (or is blocked from running) is appended to an audit log you can review. The file is never truncated by the app."
        >
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              void settingsNative.auditLogPath()
                .then((p) => revealPathInHost(p))
                .catch(() => {})
            }
          >
            Reveal
          </Button>
        </SettingRow>
        <SettingRow
          title="Diagnostics bundle"
          description={
            diagResult ??
            "Export a zip of logs, versions, redacted settings, recent crash reports, and the newest recording: for attaching to bug reports. Nothing leaves this machine."
          }
        >
          <Button
            variant="outline"
            size="sm"
            disabled={diagBusy}
            onClick={() => void exportDiagnostics()}
          >
            {diagBusy ? "Exporting…" : "Export"}
          </Button>
        </SettingRow>
        <SettingRow
          title="FPS meter"
          description="Show a status-bar frame-rate readout (requestAnimationFrame-based, so it measures main-thread jank). Development aid; runs only while on."
        >
          <Switch
            checked={debugFpsMeter}
            onCheckedChange={(v) => void setDebugFpsMeter(v)}
          />
        </SettingRow>
        <SettingRow
          title="Memory self-report"
          description="Show a status-bar readout of renderer slots, WebGL contexts, scrollback, recording size, and AI-history size. Development aid; polls every 2 s while on."
        >
          <Switch
            checked={debugMemoryReport}
            onCheckedChange={(v) => void setDebugMemoryReport(v)}
          />
        </SettingRow>
      </div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-ui font-semibold text-foreground/70">
      {children}
    </span>
  );
}
