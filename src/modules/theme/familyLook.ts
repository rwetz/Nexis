// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

/**
 * The look Nexis Hub shares with every family app. The `nexis-family` plugin
 * (src-tauri/src/lib.rs) puts it into localStorage as `nexis:<key>` before any
 * script runs, with its id in `nexis:family-look`. Nexis keeps its preferences
 * in its own store, so this carries each new look over once. A theme picked in
 * Nexis afterwards stays until the shared look changes.
 */

import {
  isContrastPref,
  setContrast,
  setGlassChrome,
  setTheme,
  setThemeId,
  type Preferences,
} from "@/modules/settings/store";
import { getBuiltinTheme } from "./themes";

const LOOK_ID = "nexis:family-look";
const APPLIED_ID = "nexis:family-look-applied";
const GLASS: readonly Preferences["glassChrome"][] = ["off", "clear", "regular", "frosted", "tinted"];

/** Never rejects: a shared look is a convenience, not a reason not to start. */
export async function applyFamilyLook(storage: Storage = window.localStorage): Promise<void> {
  try {
    const id = storage.getItem(LOOK_ID);
    if (!id || storage.getItem(APPLIED_ID) === id) return;
    // Marked first, so a second window opening now does not apply it again.
    storage.setItem(APPLIED_ID, id);
    const get = (key: string) => storage.getItem(`nexis:${key}`);

    const mode = get("mode");
    if (mode === "system" || mode === "light" || mode === "dark") await setTheme(mode);
    const theme = get("theme");
    // The design package has community themes that Nexis does not.
    if (theme && getBuiltinTheme(theme)) await setThemeId(theme);
    const contrast = get("contrast");
    if (isContrastPref(contrast)) await setContrast(contrast);
    const glass = GLASS.find((v) => v === get("glass-chrome"));
    if (glass) await setGlassChrome(glass);
  } catch (error) {
    console.warn("[nexis] the shared look was not applied", error);
  }
}
