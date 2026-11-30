// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

/**
 * Glass for the Epoch window. Epoch brings its own design layer and does not
 * load Nexis's stylesheet or ThemeProvider, so it would otherwise ignore the
 * Glass setting. This follows Nexis's `glassChrome` and gives the window the
 * same material as every other sub-app: OS acrylic behind, a Settings-style
 * overlay tint over it, and Epoch's own page backgrounds cleared so it shows.
 */

import { IS_WINDOWS } from "@/lib/platform";
import { loadPreferences, onPreferencesChange, type Preferences } from "@/modules/settings/store";
import { setWindowAcrylic, setWindowTheme } from "@/platform/windows";

type Chrome = Preferences["glassChrome"];

/** The overlay opacity of each style, as glass.css's `--gc-over`. */
export const EPOCH_GLASS_OVER: Record<Exclude<Chrome, "off">, number> = {
  clear: 0.3,
  regular: 0.55,
  frosted: 0.66,
  tinted: 0.8,
};

const STYLE = `
html[data-nexis-glass], html[data-nexis-glass] body { background: transparent !important; }
html[data-nexis-glass] #root {
  background-color: color-mix(in oklab, color-mix(in oklab, var(--popover), var(--nexis-glass-tint, var(--primary)) var(--nexis-glass-tint-mix, 0%)) var(--nexis-glass-over) , transparent) !important;
  background-image: linear-gradient(180deg in oklch, oklch(1 0 0 / 0.06), oklch(1 0 0 / 0) 30%);
}
html[data-nexis-glass] #root .bg-background { background-color: transparent !important; }
html[data-nexis-glass-os="windows"][data-chrome="borderless"] #root { border-radius: 0 !important; }
@media (prefers-reduced-transparency: reduce) {
  html[data-nexis-glass] #root { background-color: var(--background) !important; background-image: none; }
}
`;

/** The attributes and properties that express `chrome` on <html>. */
export function epochGlassAttributes(
  chrome: Chrome,
  tintColor: string | null,
): Record<string, string | null> {
  if (chrome === "off") {
    return { "data-nexis-glass": null, "--nexis-glass-over": null, "--nexis-glass-tint-mix": null, "--nexis-glass-tint": null };
  }
  return {
    "data-nexis-glass": chrome,
    "--nexis-glass-over": `${Math.round(EPOCH_GLASS_OVER[chrome] * 100)}%`,
    "--nexis-glass-tint-mix": chrome === "tinted" ? "24%" : "0%",
    "--nexis-glass-tint": tintColor,
  };
}

function apply(chrome: Chrome, tintColor: string | null): void {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(epochGlassAttributes(chrome, tintColor))) {
    if (k.startsWith("--")) {
      if (v === null) root.style.removeProperty(k);
      else root.style.setProperty(k, v);
    } else if (v === null) root.removeAttribute(k);
    else root.setAttribute(k, v);
  }
  if (!IS_WINDOWS) return;
  void setWindowAcrylic(chrome !== "off");
  void setWindowTheme(root.classList.contains("light") ? "light" : "dark");
}

/** Follow Nexis's glass setting for the life of the Epoch window. */
export function installEpochGlass(): void {
  const style = document.createElement("style");
  style.textContent = STYLE;
  document.head.appendChild(style);
  if (IS_WINDOWS) document.documentElement.setAttribute("data-nexis-glass-os", "windows");
  let chrome: Chrome = "off";
  let tint: string | null = null;
  void loadPreferences()
    .then((p) => {
      chrome = p.glassChrome;
      tint = p.glassTintColor;
      apply(chrome, tint);
    })
    .catch(() => {});
  void onPreferencesChange((key, value) => {
    if (key === "glassChrome") chrome = value as Chrome;
    else if (key === "glassTintColor") tint = (value as string | null) ?? null;
    else return;
    apply(chrome, tint);
  }).catch(() => {});
}
