// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { describe, expect, test } from "vitest";
import { readOverlayEffect } from "./store";

const from = (entries: Record<string, unknown>) =>
  (<T,>(k: string) => entries[k] as T | undefined);

// Overlay effects used to be a third `backgroundKind` ("animated"), sharing
// one opacity with the background image. They are their own setting now.
describe("readOverlayEffect", () => {
  test("defaults to off", () => {
    expect(readOverlayEffect(from({}))).toEqual({
      overlayEffect: null,
      overlayEffectStrength: 0.5,
    });
  });

  test("carries an old animated background over, at its old strength", () => {
    expect(
      readOverlayEffect(
        from({ backgroundKind: "animated", backgroundAnimatedId: "threads", backgroundOpacity: 0.3 }),
      ),
    ).toEqual({ overlayEffect: "threads", overlayEffectStrength: 0.3 });
  });

  test("an old animated background with no id carried over as Aurora", () => {
    expect(readOverlayEffect(from({ backgroundKind: "animated" })).overlayEffect).toBe("aurora");
  });

  test("the new setting wins over the old shape, including an explicit off", () => {
    expect(
      readOverlayEffect(
        from({ backgroundKind: "animated", backgroundAnimatedId: "threads", overlayEffect: null }),
      ).overlayEffect,
    ).toBeNull();
    expect(
      readOverlayEffect(from({ overlayEffect: "particles", overlayEffectStrength: 0.8 })),
    ).toEqual({ overlayEffect: "particles", overlayEffectStrength: 0.8 });
  });

  test("an unknown stored effect reads as off", () => {
    expect(readOverlayEffect(from({ overlayEffect: "dotgrid" })).overlayEffect).toBeNull();
  });
});
