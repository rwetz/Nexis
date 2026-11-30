// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { describe, expect, it, test } from "vitest";
import { autoZoomFor, isWelcomeBgId, nextWelcomeBg, parseEffectColors, parseHexColor } from "./store";

describe("autoZoomFor", () => {
  test("a 4K screen at 100% OS scaling gets 150%", () => {
    expect(autoZoomFor(3840)).toBe(1.5);
  });

  // The OS already scaled the screen down to 2560 CSS px; zooming again
  // would apply the scaling twice.
  test("a 4K screen at 150% OS scaling stays at 100%", () => {
    expect(autoZoomFor(2560)).toBe(1);
  });

  test("ordinary screens stay at 100%", () => {
    expect(autoZoomFor(1920)).toBe(1);
    expect(autoZoomFor(1366)).toBe(1);
  });

  test("snaps to 5% steps and never passes 200%", () => {
    expect(autoZoomFor(3440)).toBe(1.35); // 3440 / 2560 = 1.344
    expect(autoZoomFor(7680)).toBe(2);
  });

  test("an unknown screen width falls back to 100%", () => {
    expect(autoZoomFor(0)).toBe(1);
    expect(autoZoomFor(Number.NaN)).toBe(1);
  });
});

describe("parseEffectColors", () => {
  test("accepts three hex colours and lower-cases them", () => {
    expect(parseEffectColors(["#AABBCC", "#000000", "#ffffff"])).toEqual([
      "#aabbcc",
      "#000000",
      "#ffffff",
    ]);
  });

  test("anything else means follow the theme", () => {
    expect(parseEffectColors(null)).toBeNull();
    expect(parseEffectColors(["#fff", "#000000", "#ffffff"])).toBeNull();
    expect(parseEffectColors(["#000000", "#ffffff"])).toBeNull();
    expect(parseEffectColors("#000000")).toBeNull();
  });
});

describe("merged background", () => {
  it("never cycles away from your own image", () => {
    expect(nextWelcomeBg("image", ["lib:a"])).toBe("image");
    expect(isWelcomeBgId("image")).toBe(true);
  });
  it("reads a tint colour only as #rrggbb", () => {
    expect(parseHexColor("#AbCdEf")).toBe("#abcdef");
    expect(parseHexColor("red")).toBeNull();
    expect(parseHexColor(null)).toBeNull();
  });
});
