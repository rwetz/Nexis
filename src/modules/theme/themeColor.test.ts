// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { describe, expect, it } from "vitest";
import {
  hueDistance,
  hueFamily,
  hueMatch,
  oklchOf,
  parseColor,
  previewBackground,
  previewColors,
  themeColorFacts,
} from "./themeColor";
import { getBuiltinTheme, listBuiltinThemes } from "./themes";

describe("parseColor", () => {
  it("reads hex and rgb forms", () => {
    expect(parseColor("#fff")).toEqual([1, 1, 1]);
    expect(parseColor("#000000ff")).toEqual([0, 0, 0]);
    expect(parseColor("rgba(255, 0, 0, 0.5)")).toEqual([1, 0, 0]);
    expect(parseColor("var(--x)")).toBeNull();
    expect(parseColor(undefined)).toBeNull();
  });
});

describe("hue families", () => {
  it.each([
    ["#ff0000", "red"],
    ["#ffa500", "orange"],
    ["#ffff00", "yellow"],
    ["#00c000", "green"],
    ["#00d0d0", "teal"],
    ["#2060ff", "blue"],
    ["#8a2be2", "violet"],
    ["#ff69b4", "pink"],
    ["#808080", "neutral"],
  ])("%s is %s", (hex, family) => {
    expect(hueFamily(oklchOf(hex))).toBe(family);
  });

  it("measures hue the short way round", () => {
    expect(hueDistance(350, 10)).toBe(20);
    expect(hueDistance(10, 350)).toBe(20);
    expect(hueDistance(0, 180)).toBe(180);
  });
});

describe("themes by colour", () => {
  it("files the built-in themes where their accents say", () => {
    const at = (id: string) => {
      const t = getBuiltinTheme(id);
      if (!t) throw new Error(`no theme ${id}`);
      return themeColorFacts(t, "dark").family;
    };
    expect(at("vermillion")).toBe("red");
    expect(at("tangerine")).toBe("orange");
    expect(at("thicket")).toBe("green");
    expect(at("sakura-pond")).toBe("pink");
  });

  it("puts every chromatic built-in theme in some family", () => {
    for (const t of listBuiltinThemes()) {
      const facts = themeColorFacts(t, "dark");
      if (facts.accent && facts.accent.c >= 0.04) expect(facts.family, t.id).not.toBe("neutral");
    }
  });

  it("ranks a theme by its accent first, then by its surfaces", () => {
    const sakura = getBuiltinTheme("sakura-pond");
    if (!sakura) throw new Error("no sakura-pond");
    const facts = themeColorFacts(sakura, "dark");
    expect(facts.surfaceHue).not.toBeNull();
    // Pink accent: a pink pick is an exact match; a teal pick still finds it
    // through its teal water, but further off.
    expect(hueMatch(facts, facts.accent?.h ?? 0)).toBeLessThan(1);
    expect(hueMatch(facts, facts.surfaceHue ?? 0)).toBe(25);
  });
});

describe("previews blend more than one colour", () => {
  it("gives every built-in theme a second colour distinct from its accent", () => {
    for (const t of listBuiltinThemes()) {
      for (const mode of ["dark", "light"] as const) {
        const { accent, second } = previewColors(t, mode);
        expect(second, `${t.id} ${mode}`).not.toBe(accent);
        expect(previewBackground(t, mode)).toContain(second);
      }
    }
  });

  it("uses the surfaces' own hue for a two-hue theme", () => {
    const sakura = getBuiltinTheme("sakura-pond");
    if (!sakura) throw new Error("no sakura-pond");
    const facts = themeColorFacts(sakura, "dark");
    expect(previewColors(sakura, "dark").second).toContain(`${facts.surfaceHue?.toFixed(1)}`);
  });
});
