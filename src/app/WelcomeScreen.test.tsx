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

it("shows the cycled background and follows a subsequent picker selection", async () => {
  render(<WelcomeScreen onNewTerminal={() => {}} />);
  await waitFor(() => expect(screen.getByTestId("darkveil")).toBeTruthy());
  act(() => usePreferencesStore.setState({ welcomeBackgroundId: "ward" }));
  await waitFor(() => expect(screen.getByTestId("ward")).toBeTruthy());
});
