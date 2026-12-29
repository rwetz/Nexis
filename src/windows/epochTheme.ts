// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

/**
 * Light/dark for the Epoch window. Epoch brings its own ThemeProvider
 * (@nexis/design), which keeps its mode in localStorage under
 * `nexis-epoch:mode` and defaults to "system", so inside Nexis it followed
 * the OS instead of Nexis: a dark Nexis on a light Windows opened a light
 * Epoch. Before Epoch mounts, this writes Nexis's own mode preference into
 * that key, so the provider (and epoch.html's no-flash bootstrap) start on it.
 *
 * Epoch's provider reads the key once, at mount, and has no external setter,
 * so a later change of Nexis's mode reloads the window to pick it up. "system"
 * needs no reload: both providers track the OS themselves.
 */

import { loadPreferences, onPreferencesChange, type ThemePref } from "@/modules/settings/store";

export const EPOCH_MODE_KEY = "nexis-epoch:mode";

function isMode(v: unknown): v is ThemePref {
  return v === "system" || v === "light" || v === "dark";
}

/** Writes `mode` for Epoch; true when it differs from what Epoch had. */
export function writeEpochMode(mode: ThemePref, storage: Storage = window.localStorage): boolean {
  try {
    const prev = storage.getItem(EPOCH_MODE_KEY);
    storage.setItem(EPOCH_MODE_KEY, mode);
    return prev !== mode;
  } catch {
    return false;
  }
}

/** Puts `mode` on <html> the way epoch.html's bootstrap does. */
function applyClass(mode: ThemePref): void {
  const dark = mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(dark ? "dark" : "light");
}

/** Seed Epoch's mode from Nexis's; resolves once it is written (never rejects). */
export async function syncEpochMode(): Promise<void> {
  try {
    const p = await loadPreferences();
    if (isMode(p.theme)) {
      writeEpochMode(p.theme);
      applyClass(p.theme);
    }
  } catch {
    /* Epoch keeps its own stored mode */
  }
}

/** Follow later changes of Nexis's mode for the life of the window. */
export function followNexisMode(reload: () => void = () => window.location.reload()): void {
  void onPreferencesChange((key, value) => {
    if (key !== "theme" || !isMode(value)) return;
    if (writeEpochMode(value)) reload();
  }).catch(() => {});
}
