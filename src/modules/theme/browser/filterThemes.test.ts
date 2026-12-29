// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { describe, expect, it } from "vitest";
import type { Theme } from "../types";
import { listBuiltinThemes } from "../themes";
import { hueMatch } from "../themeColor";
import { type BrowserFilter, buildEntries, familyCounts, filterThemes, HUE_MATCH_LIMIT } from "./filterThemes";

const builtins = listBuiltinThemes();
const mine: Theme = {
  id: "custom-mine",
  name: "My Mint",
  variants: { dark: { colors: { background: "#0b1210", foreground: "#e0f0ea", primary: "#3ddc97" } } },
};
const base: BrowserFilter = { query: "", family: null, hue: null, show: "all" };
const entries = buildEntries(builtins, [mine], "dark", ["sakura-pond", "custom-mine"]);
const ids = (filter: Partial<BrowserFilter>) => filterThemes(entries, { ...base, ...filter }).map((e) => e.theme.id);

describe("filterThemes", () => {
  it("shows every theme in one set, built-in and yours together", () => {
    expect(ids({})).toHaveLength(builtins.length + 1);
    expect(ids({})).toContain("custom-mine");
  });

  it("lays themes out round the wheel: every family in order, greys last", () => {
    const families = filterThemes(entries, base).map((e) => e.facts.family);
    const order = ["red", "orange", "yellow", "green", "teal", "blue", "violet", "pink", "neutral"];
    const positions = families.map((f) => order.indexOf(f));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("searches name, description and colour family, every word", () => {
    expect(ids({ query: "sakura" })).toEqual(["sakura-pond"]);
    expect(ids({ query: "pink water" })).toContain("sakura-pond");
    expect(ids({ query: "teal" }).length).toBeGreaterThan(0);
    expect(ids({ query: "no such theme anywhere" })).toEqual([]);
  });

  it("narrows to a hue family", () => {
    const greens = filterThemes(entries, { ...base, family: "green" });
    expect(greens.length).toBeGreaterThan(0);
    expect(greens.every((e) => e.facts.family === "green")).toBe(true);
  });

  it("shows favourites, and yours", () => {
    expect(ids({ show: "favourites" }).sort()).toEqual(["custom-mine", "sakura-pond"]);
    expect(ids({ show: "yours" })).toEqual(["custom-mine"]);
  });

  it("with a hue picked, keeps the close ones and puts the closest first", () => {
    const picked = filterThemes(entries, { ...base, hue: 255 });
    expect(picked.length).toBeGreaterThan(2);
    const scores = picked.map((e) => hueMatch(e.facts, 255));
    expect(scores).toEqual([...scores].sort((a, b) => a - b));
    expect(Math.max(...scores)).toBeLessThanOrEqual(HUE_MATCH_LIMIT);
  });

  it("counts what each chip would show under the other filters", () => {
    const counts = familyCounts(entries, { ...base, show: "favourites" });
    expect(counts.get(null)).toBe(2);
    expect(counts.get("pink")).toBe(1);
    expect(counts.get("green")).toBe(1);
  });
});
