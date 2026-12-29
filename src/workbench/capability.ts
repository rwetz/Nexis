import type { WorkspaceContext } from "@/platform/workspace";
import type { PlatformIpc } from "@/platform/ipc";
import type { CommandContribution, PanelContribution, PluginAPI } from "@/lib/plugins/types";
import type { IconName } from "@/components/icon";
import type { ReactNode } from "react";
import type { PackId } from "@/lib/packs";

/** Callbacks are supplied by the workbench composition root; capabilities do
 * not reach into App, tab stores or a second workspace implementation. */
export interface CapabilityContext {
  workspace: WorkspaceContext;
  ipc: PlatformIpc;
  contributions: PluginAPI;
  panels: { activate(id: string): void };
  overlays: { toggle(id: string): void };
  commands: { execute(id: string): Promise<boolean> };
  notify(message: string, detail?: string): void;
  terminal: {
    open(cwd: string): void;
    write(text: string): void;
    requestAiCommand(): void;
  };
  editor: { open(path: string): void };
  openWorkspace(path: string): void;
}

export type CapabilityDefinition = {
  id: string;
  panels: readonly PanelContribution[];
  commands?: (context: () => CapabilityContext) => readonly CommandContribution[];
  toolWindows?: readonly ToolWindowContribution[];
};

/** Focused companion surfaces are declared by their capability instead of
 * being hard-coded into the application shell. They intentionally receive no
 * workspace context of their own: the ones that need a root read the main
 * window's through `useToolWindowRoot` (modules/window/toolWindowHost.ts). */
export type ToolWindowContribution = {
  id: string;
  label: string;
  title: string;
  icon: IconName;
  width: number;
  height?: number;
  minWidth?: number;
  minHeight?: number;
  header?: "compact" | "featured";
  /** The expansion pack that owns this window. Without one its titlebar
   * launcher always shows, as Atlas and Benchmark always have. */
  pack?: PackId;
  render: () => ReactNode;
  renderActions?: () => ReactNode;
  /** `false` keeps it out of the titlebar's launcher row: a window opened
   * from somewhere specific (the Theme Browser, from Settings and the
   * palette) rather than an app-level destination. */
  launcher?: boolean;
  /** A page of its own (`epoch.html`) instead of `/?tool=<id>` in the
   * ToolWindowShell: for a tool that brings its own UI stack, which Epoch
   * does (src/windows/epoch.tsx). `render` is never shown for such a tool. */
  page?: string;
  /** Height in points of the header a `page` tool draws itself, so its
   * macOS traffic lights centre on it (window/titleBar.ts). Defaults to
   * nexis-design's TitleBar for a page, ToolWindowShell's header otherwise. */
  titleBarHeight?: number;
};
