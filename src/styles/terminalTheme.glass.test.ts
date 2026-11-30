// @vitest-environment jsdom
// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { afterEach, describe, expect, test, vi } from "vitest";
import { buildTerminalTheme, glassSeeThrough } from "./terminalTheme";

const root = document.documentElement;

afterEach(() => {
  root.removeAttribute("data-glass-chrome");
  root.removeAttribute("data-os");
  root.removeAttribute("data-contrast");
  vi.unstubAllGlobals();
});

// The terminal is the biggest opaque surface in the window; under glass it
// has to clear to nothing so the glass shell and the scene show through.
describe("terminal under window glass", () => {
  test("is solid with glass off", () => {
    expect(glassSeeThrough()).toBe(false);
    expect(buildTerminalTheme().background).not.toBe("rgba(0, 0, 0, 0)");
  });

  test("is see-through with glass on", () => {
    root.setAttribute("data-glass-chrome", "regular");
    expect(glassSeeThrough()).toBe(true);
    expect(buildTerminalTheme().background).toBe("rgba(0, 0, 0, 0)");
  });

  test.each([
    ["data-os", "linux"],
    ["data-contrast", "high"],
  ])("stays solid where glass gives way (%s=%s)", (attr, value) => {
    root.setAttribute("data-glass-chrome", "regular");
    root.setAttribute(attr, value);
    expect(glassSeeThrough()).toBe(false);
  });

  test("stays solid when the OS asks for reduced transparency", () => {
    root.setAttribute("data-glass-chrome", "regular");
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("reduced-transparency"),
      addEventListener() {},
      removeEventListener() {},
    }));
    expect(glassSeeThrough()).toBe(false);
  });
});
