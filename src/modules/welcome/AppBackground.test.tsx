// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

// @vitest-environment jsdom
import "@/test/dom";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { usePreferencesStore } from "@/modules/settings/preferences";

vi.mock("@/modules/theme", () => ({
  getFolderColor: () => "#5227ff",
  useTheme: () => ({ themeId: "test", resolvedMode: "dark", paletteEpoch: 0 }),
}));
vi.mock("@/components/ui/backgrounds/AsciiWard", () => ({ AsciiWardBackground: () => <div data-testid="ward" /> }));
vi.mock("@/components/ui/backgrounds/DarkVeil", () => ({ DarkVeilBackground: () => <div data-testid="darkveil" /> }));
vi.mock("@/components/ui/backgrounds/reactbits/Beams", () => ({
  default: ({ color, mouseInteraction }: { color: string; mouseInteraction: boolean }) => (
    <div data-testid="beams" data-color={color} data-mouse={String(mouseInteraction)} />
  ),
}));
vi.mock("@/modules/theme/bgImageStore", () => ({
  getBgImage: async () => new Blob(["x"], { type: "image/png" }),
}));

import { AppBackground, MainBackground, SidebarBackground } from "./AppBackground";

beforeEach(() => {
  usePreferencesStore.setState({
    welcomeBackgroundId: "ward",
    backgroundImageId: null,
    glassChrome: "off",
    sidebarBackgroundId: null,
    sidebarBackgroundImageId: null,
  });
  URL.createObjectURL = vi.fn(() => "blob:test");
  URL.revokeObjectURL = vi.fn();
});

it("draws the main background bare on the welcome screen with glass off", async () => {
  render(<MainBackground bare />);
  await waitFor(() => expect(screen.getByTestId("ward")).toBeTruthy());
});

it("draws nothing behind solid panes when glass is off", () => {
  const { container } = render(<MainBackground bare={false} />);
  expect(container.firstChild).toBeNull();
});

it("draws under the panes whenever glass is on", async () => {
  usePreferencesStore.setState({ glassChrome: "regular", welcomeBackgroundId: "darkveil" });
  render(<MainBackground bare={false} />);
  await waitFor(() => expect(screen.getByTestId("darkveil")).toBeTruthy());
});

it("shows your own picture, and Ward when there is none", async () => {
  const { container, rerender } = render(<AppBackground id="image" imageId="pic" />);
  await waitFor(() => expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:test"));
  rerender(<AppBackground id="image" imageId={null} />);
  await waitFor(() => expect(screen.getByTestId("ward")).toBeTruthy());
});

it("gives the sidebar a background only when it has its own", async () => {
  const { container, rerender } = render(<SidebarBackground />);
  expect(container.querySelector(".nexis-sidebar-scrim")).toBeNull();
  usePreferencesStore.setState({ sidebarBackgroundId: "darkveil" });
  rerender(<SidebarBackground />);
  await waitFor(() => expect(screen.getByTestId("darkveil")).toBeTruthy());
  expect(container.querySelector(".nexis-sidebar-scrim")).not.toBeNull();
});

it("draws a React Bits scene in the theme's colours, with its hover left on", async () => {
  render(<AppBackground id="beams" imageId={null} />);
  const el = await screen.findByTestId("beams");
  // Beams takes the first lighter tone of the theme's accent.
  expect(el.getAttribute("data-color")).not.toBe("#ffffff");
  // Hover is the component's own default (on); only click effects are off.
  expect(el.getAttribute("data-mouse")).toBe("undefined");
});
