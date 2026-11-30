// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

// @vitest-environment jsdom
import "@/test/dom";
import { installTauriStub } from "@/test/tauri-stub";
import { act, render, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { usePreferencesStore } from "@/modules/settings/preferences";
import { loadPreferences, setGlassChrome, setGlassTint } from "@/modules/settings/store";
import { ThemeProvider } from "./ThemeProvider";

it("persists glass settings and applies changes to the document", async () => {
  installTauriStub();
  await setGlassChrome("frosted");
  await setGlassTint(0.4);
  const prefs = await loadPreferences();
  expect(prefs.glassChrome).toBe("frosted");
  expect(prefs.glassTint).toBe(0.4);
  const view = render(<ThemeProvider><div /></ThemeProvider>);
  await waitFor(() => expect(document.documentElement.dataset.glassChrome).toBe("frosted"));
  expect(document.documentElement.style.getPropertyValue("--glass-user-tint")).toBe("0.4");
  act(() => usePreferencesStore.setState({ glassChrome: "off" }));
  await waitFor(() => expect(document.documentElement.hasAttribute("data-glass-chrome")).toBe(false));
  view.unmount();
});
