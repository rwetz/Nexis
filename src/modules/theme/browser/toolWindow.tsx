// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { lazy } from "react";
import type { ToolWindowContribution } from "@/workbench/capability";

const Browser = lazy(() => import("./ThemeBrowser").then((m) => ({ default: m.ThemeBrowser })));

/**
 * The Theme Browser's window. Its own module so Settings can open it without
 * importing every capability (and their panels) into the settings window.
 */
export const THEME_BROWSER_TOOL: ToolWindowContribution = {
  id: "themes",
  label: "Themes",
  title: "Themes · Nexis",
  icon: "theme",
  width: 1180,
  height: 820,
  minWidth: 640,
  minHeight: 480,
  launcher: false,
  render: () => <Browser />,
};
