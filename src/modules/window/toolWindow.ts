// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { currentWorkArea, openOrFocusWindow } from "@/platform/windows";
import { emit } from "@/platform/events";
import { IS_MAC, IS_WINDOWS } from "@/lib/platform";
import type { ToolWindowContribution } from "@/workbench/capability";
import { macTitleBarOptions, TITLE_BAR_HEIGHT } from "./titleBar";

/**
 * Sent after every open, including a re-focus of a window that already
 * exists. The URL only reaches a window when it is created, so this is how a
 * second "Open the palette" lands in a Studio window that is already up, and
 * how the window knows to replay its entrance.
 */
export const TOOL_WINDOW_OPENED_EVENT = "nexis://tool-window-opened";

export type ToolWindowOpened = {
  id: string;
  params: Record<string, string>;
};

/** Read the dedicated-tool route without letting an arbitrary query open a view. */
export function toolWindowFromSearch(
  search: string,
  contributions: readonly ToolWindowContribution[],
): ToolWindowContribution | null {
  const value = new URLSearchParams(search).get("tool");
  return contributions.find((item) => item.id === value) ?? null;
}

export function currentToolWindow(
  contributions: readonly ToolWindowContribution[],
): ToolWindowContribution | null {
  return typeof window === "undefined"
    ? null
    : toolWindowFromSearch(window.location.search, contributions);
}

/** The launch parameters a tool window was created with (everything but `tool`). */
export function toolWindowParamsFromSearch(search: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of new URLSearchParams(search)) {
    if (key !== "tool") out[key] = value;
  }
  return out;
}

/** Room left on a screen for a window after the taskbar and a margin. */
export type WorkArea = { width: number; height: number };

/**
 * Fit a tool's declared size to the screen it opens on. A tool declares the
 * size it looks best at, but SVG Studio at 900 tall on a 1080p laptop put its
 * layer controls under the taskbar, and a window you have to resize every
 * time you open it is the bug. The minimums give way before the screen does.
 */
export function fitToWorkArea(
  tool: Pick<ToolWindowContribution, "width" | "height" | "minWidth" | "minHeight">,
  area: WorkArea | null,
): { width: number; height: number; minWidth: number; minHeight: number } {
  const want = { width: tool.width, height: tool.height ?? 860 };
  const min = { width: tool.minWidth ?? 720, height: tool.minHeight ?? 500 };
  if (!area) return { ...want, minWidth: min.width, minHeight: min.height };
  const width = Math.max(320, Math.min(want.width, Math.floor(area.width * 0.92)));
  const height = Math.max(320, Math.min(want.height, Math.floor(area.height * 0.9)));
  return {
    width,
    height,
    minWidth: Math.min(min.width, width),
    minHeight: Math.min(min.height, height),
  };
}

/**
 * The height of the header a tool window draws, so its traffic lights can be
 * centred on it. A tool with its own `page` draws its own chrome: today that
 * is Epoch, whose embedded UI uses nexis-design's `TitleBar`. Everything else
 * is `ToolWindowShell`'s header, standard or featured.
 */
export function toolTitleBarHeight(tool: Pick<ToolWindowContribution, "header" | "page" | "titleBarHeight">): number {
  if (tool.titleBarHeight) return tool.titleBarHeight;
  if (tool.page) return TITLE_BAR_HEIGHT.design;
  return tool.header === "featured" ? TITLE_BAR_HEIGHT.featured : TITLE_BAR_HEIGHT.standard;
}

/**
 * Focus the existing tool window, or create it once. A tool is an app-level
 * destination, so repeated clicks should never create a pile of duplicates.
 * `params` ride on the URL for a new window and on the opened event for an
 * existing one, so both paths see the same request.
 */
export async function openToolWindow(
  tool: ToolWindowContribution,
  params: Record<string, string> = {},
): Promise<void> {
  const platformOptions = IS_MAC
    ? macTitleBarOptions()
    : // `shadow` on Windows 11 also has DWM round the window's corners,
      // which is the only rounding OS acrylic follows: a frame painted in
      // CSS leaves the acrylic's square corners showing behind it.
      { decorations: false, transparent: true, shadow: IS_WINDOWS };
  const query = new URLSearchParams({ tool: tool.id, ...params });

  await openOrFocusWindow(`nexis-${tool.id}`, {
    url: tool.page ? `/${tool.page}?${query.toString()}` : `/?${query.toString()}`,
    title: tool.title,
    center: true,
    ...fitToWorkArea(tool, await currentWorkArea()),
    ...platformOptions,
  });
  await emit<ToolWindowOpened>(TOOL_WINDOW_OPENED_EVENT, { id: tool.id, params }).catch(() => {});
}
