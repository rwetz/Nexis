// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { readTerminalTokens } from "@/styles/tokens";
import type { ITheme } from "@xterm/xterm";

/**
 * Builds an xterm.js ITheme at runtime by reading the --terminal-* CSS
 * custom properties that applyTheme() writes per active theme. Falls back
 * to the defaults declared in globals.css when no custom theme is active.
 *
 * Must be called after the DOM is ready (reads computed styles).
 */
/**
 * Whether the terminal should be see-through: window glass is on and is
 * actually drawn. The same conditions glass.css uses to keep the shell solid
 * (Linux, high contrast, the OS asking for reduced transparency) keep the
 * terminal solid too, so it never sits transparent over an opaque shell for
 * no reason. Read from the attributes ThemeProvider stamps on <html>.
 */
export function glassSeeThrough(): boolean {
  if (typeof document === "undefined") return false;
  const root = document.documentElement;
  if (!root.hasAttribute("data-glass-chrome")) return false;
  if (root.getAttribute("data-os") === "linux") return false;
  if (root.getAttribute("data-contrast") === "high") return false;
  return !window.matchMedia?.("(prefers-reduced-transparency: reduce)").matches;
}

export function buildTerminalTheme(): ITheme {
  const t = readTerminalTokens();
  return {
    // Under glass the canvas is cleared to nothing and the glass shell (and
    // the scene behind it) shows through; xterm needs allowTransparency for
    // that (rendererPool sets it from the same check).
    background: glassSeeThrough() ? "rgba(0, 0, 0, 0)" : t.background,
    foreground: t.foreground,
    cursor: t.cursor,
    cursorAccent: t.cursorAccent,
    selectionBackground: t.selection,
    black: t.ansiBlack,
    red: t.ansiRed,
    green: t.ansiGreen,
    yellow: t.ansiYellow,
    blue: t.ansiBlue,
    magenta: t.ansiMagenta,
    cyan: t.ansiCyan,
    white: t.ansiWhite,
    brightBlack: t.ansiBrightBlack,
    brightRed: t.ansiBrightRed,
    brightGreen: t.ansiBrightGreen,
    brightYellow: t.ansiBrightYellow,
    brightBlue: t.ansiBrightBlue,
    brightMagenta: t.ansiBrightMagenta,
    brightCyan: t.ansiBrightCyan,
    brightWhite: t.ansiBrightWhite,
  };
}
