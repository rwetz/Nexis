// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

// @vitest-environment jsdom
// The theme bridge (nexis-design RULES R6.15). Nexis runs its own theme
// engine, so nothing guarantees the tokens the package's glass components read
// exist here: v1.34.0 took @nexis/design 0.6.0 with none of them and no test
// noticed. This reads the components' own source and fails if a --glass*
// token they use is defined neither by the token sheets Nexis imports nor
// inline by the components themselves, and if the sheets stop deriving from
// the colours every Nexis theme sets.

import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { applyTheme, clearTheme } from "./applyTheme";
import { listBuiltinThemes } from "./themes";

const ROOT = resolve(__dirname, "../../..");
const DESIGN = join(ROOT, "node_modules/@nexis/design/src");
const read = (p: string) => readFileSync(p, "utf8");

const componentFiles = readdirSync(join(DESIGN, "components/ui"))
  .filter((f) => (f === "liquid-glass.tsx" || f.startsWith("glass-")) && !f.includes(".test."))
  .map((f) => join(DESIGN, "components/ui", f));
const libFiles = ["lib/liquid-glass.ts", "lib/glass-textures.ts"].map((f) => join(DESIGN, f));

const used = new Set<string>();
for (const f of [...componentFiles, ...libFiles]) {
  for (const m of read(f).matchAll(/var\((--glass[a-z0-9-]*)/g)) used.add(m[1]);
}

const sheets = [join(DESIGN, "styles/glass-tokens.css"), join(DESIGN, "styles/glass.css")].map(read).join("\n");
const defined = new Set([...sheets.matchAll(/(--glass[a-z0-9-]*)\s*:/g)].map((m) => m[1]));
// Set inline by the components at runtime (the press light's pointer, a
// textured pane's cell size): not tokens a theme provides.
const inline = new Set<string>();
for (const f of [...componentFiles, ...libFiles]) {
  for (const m of read(f).matchAll(/["'`](--glass[a-z0-9-]*)["'`]\s*[:\],)]/g)) inline.add(m[1]);
}

describe("nexis-design glass tokens (RULES R6.15)", () => {
  it("globals.css imports the package's glass token sheet", () => {
    expect(read(join(ROOT, "src/styles/globals.css"))).toContain('@import "@nexis/design/styles/glass-tokens.css"');
  });

  it("finds the glass components to check", () => {
    expect(componentFiles.length).toBeGreaterThan(5);
    expect(used.size).toBeGreaterThan(5);
  });

  it("defines every --glass token the components read", () => {
    const missing = [...used].filter((t) => !defined.has(t) && !inline.has(t));
    expect(missing, `glass tokens with no definition in Nexis: ${missing.join(", ")}`).toEqual([]);
  });

  it("derives the glass from colours every Nexis theme sets", () => {
    const derivesFrom = new Set([...read(join(DESIGN, "styles/glass-tokens.css")).matchAll(/var\((--(?!glass)[a-z0-9-]+)/g)].map((m) => m[1]));
    expect([...derivesFrom].sort()).toEqual(["--foreground", "--popover"]);
    // A variant without colours falls back to the stylesheet's own.
    const css = read(join(ROOT, "src/styles/globals.css"));
    expect(css).toMatch(/:root\s*\{[^}]*--popover:[^}]*\}/);
    expect(css).toMatch(/\.dark\s*\{[^}]*--foreground:[^}]*\}/);
    const root = document.documentElement.style;
    for (const theme of listBuiltinThemes()) {
      for (const mode of ["dark", "light"] as const) {
        if (!theme.variants[mode]?.colors) continue;
        clearTheme();
        applyTheme(theme, mode);
        expect(root.getPropertyValue("--foreground"), `${theme.id} ${mode} --foreground`).not.toBe("");
        expect(root.getPropertyValue("--popover"), `${theme.id} ${mode} --popover`).not.toBe("");
      }
    }
    clearTheme();
  });
});

describe("glass panes stay see-through", () => {
  // The bottom panel's root and its sessions paint solid bg-card/bg-background,
  // which covered the glass pane under them edge to edge (reported 2026-12-02).
  it("lets the bottom panel's own solid fills give way under glass", () => {
    const css = read(join(ROOT, "src/styles/globals.css"));
    expect(css).toMatch(/html\[data-glass-chrome\] \[data-bottom-panel\],/);
    expect(css).toContain('[data-bottom-panel] [role="tabpanel"] :is(.bg-card, .bg-background)');
    expect(read(join(ROOT, "src/modules/bottom-panel/BottomPanel.tsx"))).toContain("data-bottom-panel");
  });
});
