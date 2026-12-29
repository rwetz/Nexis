// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

// @vitest-environment jsdom
import "@/test/dom";
import { installTauriStub } from "@/test/tauri-stub";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { usePreferencesStore } from "@/modules/settings/preferences";
import { loadPreferences } from "@/modules/settings/store";

// The scene is canvas work jsdom cannot draw; the browser only needs it present.
vi.mock("@/modules/welcome/AppBackground", () => ({ AppBackground: () => <div data-testid="scene" /> }));

const { ThemeProvider } = await import("../ThemeProvider");
const { ThemeBrowser } = await import("./ThemeBrowser");

beforeEach(() => {
  installTauriStub();
  act(() => usePreferencesStore.setState({ favoriteThemes: [] }));
});

function renderBrowser() {
  return render(
    <ThemeProvider>
      <ThemeBrowser />
    </ThemeProvider>,
  );
}

const tileNames = () =>
  within(screen.getByRole("list", { name: "Themes" }))
    .getAllByRole("button", { pressed: undefined })
    .filter((b) => !b.getAttribute("aria-label"))
    .map((b) => b.textContent ?? "");

it("draws the scene behind every theme in one set", () => {
  renderBrowser();
  expect(screen.getByTestId("scene")).toBeTruthy();
  expect(tileNames().length).toBeGreaterThan(40);
});

it("finds themes by name and by colour family", async () => {
  renderBrowser();
  fireEvent.change(screen.getByLabelText("Search themes"), { target: { value: "sakura" } });
  await waitFor(() => expect(tileNames()).toHaveLength(1));
  expect(tileNames()[0]).toContain("Sakura");

  fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
  fireEvent.click(screen.getByRole("button", { name: /^Green \d+$/ }));
  await waitFor(() => expect(tileNames().every((t) => t.endsWith("Green"))).toBe(true));
});

it("hearts a theme into favourites through the preference", async () => {
  renderBrowser();
  fireEvent.change(screen.getByLabelText("Search themes"), { target: { value: "sakura" } });
  await waitFor(() => expect(tileNames()).toHaveLength(1));
  fireEvent.click(screen.getByRole("button", { name: /^Add .* to favourites$/ }));
  await waitFor(async () => expect((await loadPreferences()).favoriteThemes).toEqual(["sakura-pond"]));
  // The window's store follows the pref, and the heart turns into a remove.
  act(() => usePreferencesStore.setState({ favoriteThemes: ["sakura-pond"] }));
  const heart = screen.getByRole("button", { name: /^Remove .* from favourites$/ });
  expect(heart.getAttribute("aria-pressed")).toBe("true");
});

it("applies a theme when its tile is picked", async () => {
  renderBrowser();
  fireEvent.change(screen.getByLabelText("Search themes"), { target: { value: "sakura" } });
  await waitFor(() => expect(tileNames()).toHaveLength(1));
  const tile = within(screen.getByRole("list", { name: "Themes" })).getAllByRole("button")[0];
  fireEvent.click(tile);
  await waitFor(() => expect(tile.getAttribute("aria-pressed")).toBe("true"));
});
