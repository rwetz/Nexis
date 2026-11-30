// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

// Two faces, as the whole Nexis family (nexis-design RULES R1.1): Inter for
// everything a person reads (chrome, rows, numbers, headings, prose) and
// Geist Mono for code, paths and the terminal. The opsz build carries Inter's
// optical-size axis, so the 10-13px steps get the open, wide-spaced cut and
// titles the tight one, from one file. There is no display face.
//
// Variable builds, not static weights: Settings offers five terminal weights
// (300-700), and static 400+700 would leave Light, Medium and Semibold to
// rasterizer synthesis, which on a monospace grid is where faux weights
// look worst.
import { domAnimation, LazyMotion } from "motion/react";
import "@fontsource-variable/inter/opsz.css";
import "@fontsource-variable/geist-mono/wght.css";
// Kept as the fallback link in the mono chain: its bundled subsets cover
// Cyrillic, which Geist Mono's do not.
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-700.css";
import "@fontsource/jetbrains-mono/cyrillic-400.css";
import "@fontsource/jetbrains-mono/cyrillic-700.css";
import "@xterm/xterm/css/xterm.css";
import "./styles/globals.css";

import { desktopWindow } from "@/platform/desktop";
import { QUICK_TERMINAL_LABEL } from "@/modules/window/quickTerminalConfig";
import ReactDOM from "react-dom/client";
import App from "./app/App";
import { initLaunchDir } from "./lib/launchDir";
import { IS_LINUX, IS_WINDOWS, USE_CUSTOM_WINDOW_CONTROLS } from "./lib/platform";
import { useWorkspaceEnvStore } from "./platform/workspaces";
import { setLastWslDistro } from "./modules/settings/store";

// Remember the user's selection at the composition root. Workspace policy
// does not depend on the application's preference schema.
useWorkspaceEnvStore.subscribe((state, previous) => {
  if (state.env !== previous.env && state.env.kind === "wsl") {
    void setLastWslDistro(state.env.distro);
  }
});

if (USE_CUSTOM_WINDOW_CONTROLS) {
  document.documentElement.dataset.chrome = "borderless";
}

// WebKitGTK pays a steep per-frame cost for backdrop-filter; globals.css keys
// the Linux-only blur drop off this attribute. See the [data-os="linux"] rule.
if (IS_LINUX) {
  document.documentElement.dataset.os = "linux";
} else if (IS_WINDOWS) {
  // Sub-app windows on Windows are rounded by DWM, not by CSS (globals.css).
  document.documentElement.dataset.os = "windows";
}

// Seed before first paint so default tab mounts at target cwd (no flicker).
await initLaunchDir();

if (import.meta.env.MODE === "e2e") {
  await import("./test/desktop-api");
}

// One motion feature set for the whole app. Components import the slim `m`
// and the animation features load here once, instead of every `motion.*`
// import carrying the full renderer (~30 kB). `strict` makes a stray
// `motion.*` throw in development rather than quietly re-bloating the bundle.
// `domAnimation` covers everything Nexis animates; layout and drag
// animations would need `domMax`.
ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <LazyMotion features={domAnimation} strict>
    <App />
  </LazyMotion>,
);

// Window starts hidden (per tauri.conf.json) so users never see a transparent
// shadow-only frame before React paints. Use setTimeout — rAF is throttled
// while the window is hidden and would never fire.
//
// The quick terminal is exempt: its visibility is owned entirely by the
// hotkey toggle, which shows it only after positioning it on the active
// monitor. Auto-showing here would both flash it at the default centred
// position and re-summon it uninvited if the webview ever reloads while
// hidden.
if (desktopWindow().label !== QUICK_TERMINAL_LABEL) {
  const showWindow = () => {
    desktopWindow()
      .show()
      .catch((e) => console.error("window.show failed:", e));
  };
  setTimeout(showWindow, 50);
  // Safety net: if the first show somehow fails to take effect, force again.
  setTimeout(showWindow, 500);
}
