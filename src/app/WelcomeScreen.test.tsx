// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

// @vitest-environment jsdom
import "@/test/dom";
import { render, screen, waitFor, act } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { usePreferencesStore } from "@/modules/settings/preferences";

vi.mock("@/modules/settings/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/modules/settings/store")>();
  return {
    ...actual,
    setWelcomeBackgroundId: async (id: "ward" | "darkveil") => {
      usePreferencesStore.setState({ welcomeBackgroundId: id });
    },
  };
});
vi.mock("@/modules/welcome/backgroundLibrary", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/modules/welcome/backgroundLibrary")>(),
  listInstalled: async () => [],
}));
vi.mock("@/modules/theme", () => ({
  getFolderColor: () => "#5227ff",
  useTheme: () => ({ themeId: "test", resolvedMode: "dark", paletteEpoch: 0 }),
}));
vi.mock("@/components/ui/backgrounds/AsciiWard", () => ({ AsciiWardBackground: () => <div data-testid="ward" /> }));
vi.mock("@/components/ui/backgrounds/DarkVeil", () => ({ DarkVeilBackground: () => <div data-testid="darkveil" /> }));
vi.mock("@/components/ui/ParticleText", () => ({ ParticleText: () => null }));

import { WelcomeScreen } from "./WelcomeScreen";

beforeEach(() => {
  usePreferencesStore.setState({ welcomeBackgroundId: "ward", welcomeBackgroundCycle: true, rainbowAccent: false });
});

it("advances the background cycle once per viewing", async () => {
  // The welcome screen draws no background of its own any more (App's
  // MainBackground does); it only moves the cycle on.
  render(<WelcomeScreen onNewTerminal={() => {}} />);
  await waitFor(() => expect(usePreferencesStore.getState().welcomeBackgroundId).toBe("darkveil"));
  expect(screen.queryByTestId("ward")).toBeNull();
  expect(screen.queryByTestId("darkveil")).toBeNull();
});

it("leaves your own image in place", async () => {
  usePreferencesStore.setState({ welcomeBackgroundId: "image" });
  render(<WelcomeScreen onNewTerminal={() => {}} />);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  expect(usePreferencesStore.getState().welcomeBackgroundId).toBe("image");
});
