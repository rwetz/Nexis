import type { CapabilityDefinition } from "@/workbench/capability";
import { openToolWindow } from "@/modules/window/toolWindow";
import { THEME_BROWSER_TOOL } from "@/modules/theme/browser/toolWindow";

export const themesCapability: CapabilityDefinition = {
  id: "themes.browser",
  panels: [],
  toolWindows: [THEME_BROWSER_TOOL],
  commands: () => [
    {
      id: "themes.browse",
      title: "Browse themes",
      category: "View",
      icon: "theme",
      keywords: ["theme", "colour", "color", "palette", "favourite", "favorite", "dark", "light", "appearance"],
      handler: () => {
        void openToolWindow(THEME_BROWSER_TOOL);
      },
    },
  ],
};
