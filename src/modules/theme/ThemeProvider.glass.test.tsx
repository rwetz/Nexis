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
import { loadPreferences, setGlassChrome, setGlassTintColor } from "@/modules/settings/store";
import { ThemeProvider } from "./ThemeProvider";

it("persists glass settings and applies changes to the document", async () => {
  installTauriStub();
  await setGlassChrome("frosted");
  await setGlassTintColor("#FF8800");
  const prefs = await loadPreferences();
  expect(prefs.glassChrome).toBe("frosted");
  expect(prefs.glassTintColor).toBe("#ff8800");
  const view = render(<ThemeProvider><div /></ThemeProvider>);
  await waitFor(() => expect(document.documentElement.dataset.glassChrome).toBe("frosted"));
  // Each style is its own opacity: the old opacity setting no longer applies.
  expect(document.documentElement.style.getPropertyValue("--glass-user-tint")).toBe("0");
  act(() => usePreferencesStore.setState({ glassTintColor: "#ff8800" }));
  await waitFor(() =>
    expect(document.documentElement.style.getPropertyValue("--nexis-glass-tint")).toBe("#ff8800"),
  );
  act(() => usePreferencesStore.setState({ glassTintColor: null }));
  await waitFor(() =>
    expect(document.documentElement.style.getPropertyValue("--nexis-glass-tint")).toBe(""),
  );
  act(() => usePreferencesStore.setState({ glassChrome: "off" }));
  await waitFor(() => expect(document.documentElement.hasAttribute("data-glass-chrome")).toBe(false));
  // No scene to see through: the nexis-design glass components go nearly opaque.
  expect(document.documentElement.style.getPropertyValue("--glass-user-tint")).toBe("0.92");
  view.unmount();
});
