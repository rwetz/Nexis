// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

// @vitest-environment jsdom
import "@/test/dom";
import { expect, it } from "vitest";
import { loadPreferences, setThemeId } from "@/modules/settings/store";
import { installTauriStub } from "@/test/tauri-stub";
import { applyFamilyLook } from "./familyLook";

function share(id: string, values: Record<string, string>) {
  localStorage.setItem("nexis:family-look", id);
  for (const [k, v] of Object.entries(values)) localStorage.setItem(`nexis:${k}`, v);
}

it("applies each shared look once, and only values Nexis knows", async () => {
  installTauriStub();
  share("a", { mode: "dark", theme: "glacier", contrast: "high", "glass-chrome": "frosted" });
  await applyFamilyLook();
  expect(await loadPreferences()).toMatchObject({
    theme: "dark",
    themeId: "glacier",
    contrast: "high",
    glassChrome: "frosted",
  });

  // The user's own pick survives the next launch with the same look.
  await setThemeId("absinthe");
  await applyFamilyLook();
  expect((await loadPreferences()).themeId).toBe("absinthe");

  share("b", { mode: "light", theme: "not-a-nexis-theme", "glass-chrome": "bogus" });
  await applyFamilyLook();
  expect(await loadPreferences()).toMatchObject({
    theme: "light",
    themeId: "absinthe",
    glassChrome: "frosted",
  });
});
