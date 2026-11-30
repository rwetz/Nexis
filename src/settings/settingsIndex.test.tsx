// @vitest-environment jsdom
// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import "@/test/dom";
import { installTauriStub } from "@/test/tauri-stub";
import { useSettingsDialogStore } from "@/modules/settings/settingsDialogStore";
import type { SettingsTab } from "@/modules/settings/openSettingsWindow";
import { ThemeProvider } from "@/modules/theme/ThemeProvider";
import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test } from "vitest";
import { SettingsDialog } from "./SettingsDialog";
import {
  SETTINGS_INDEX,
  searchSettings,
  settingAnchorId,
  splitMatch,
} from "./settingsIndex";

describe("searchSettings", () => {
  test("an empty query finds nothing", () => {
    expect(searchSettings("   ")).toEqual([]);
  });

  test("a title prefix outranks a keyword-only hit", () => {
    const hits = searchSettings("glass");
    expect(hits[0]?.title).toBe("Glass tint colour");
    expect(hits.map((h) => h.id)).toContain("glass-material");
  });

  test("finds a setting by a synonym it does not show", () => {
    expect(searchSettings("translucent").map((h) => h.id)).toContain("glass-material");
    expect(searchSettings("wallpaper").map((h) => h.id)).toContain("app-background");
    expect(searchSettings("bigger").map((h) => h.id)).toContain("ui-zoom-level");
  });

  test("every word of the query has to match", () => {
    expect(searchSettings("cursor blink").map((h) => h.title)).toEqual(["Cursor blink"]);
    expect(searchSettings("cursor nonsenseword")).toEqual([]);
  });

  test("does not throw on regex metacharacters", () => {
    expect(() => searchSettings("(osc 52")).not.toThrow();
    expect(searchSettings("(osc 52)").map((h) => h.title)).toContain(
      "Program clipboard access (OSC 52)",
    );
  });

  test("ids are unique within a tab", () => {
    const keys = SETTINGS_INDEX.map((e) => `${e.tab}:${e.id}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

test("settingAnchorId slugs titles the way SettingRow does", () => {
  expect(settingAnchorId("Restore window position & size")).toBe(
    "restore-window-position-and-size",
  );
  expect(settingAnchorId("Program clipboard access (OSC 52)")).toBe(
    "program-clipboard-access-osc-52",
  );
});

test("splitMatch finds the query case-insensitively", () => {
  expect(splitMatch("Glass tint", "TINT")).toEqual(["Glass ", "tint", ""]);
  expect(splitMatch("Glass tint", "zzz")).toBeNull();
});

// The tripwire: an index entry is a promise that search can scroll to that
// setting. A renamed row, a dropped `data-setting-id`, or a section refactor
// silently breaks the jump, so every entry is checked against the real page.
describe("every indexed setting has an anchor on its page", () => {
  beforeEach(() => {
    installTauriStub();
  });

  const tabs = [...new Set(SETTINGS_INDEX.map((e) => e.tab))];
  test.each(tabs)("%s", async (tab: SettingsTab) => {
    act(() => useSettingsDialogStore.setState({ isOpen: true, activeTab: tab }));
    render(
      <ThemeProvider>
        <SettingsDialog />
      </ThemeProvider>,
    );
    await screen.findByLabelText("Search settings");
    const has = (id: string) => !!document.querySelector(`[data-setting-id="${id}"]`);
    const entries = SETTINGS_INDEX.filter((e) => e.tab === tab);
    await waitFor(() => {
      const missing = entries
        .filter((e) => !has(e.id) && !(e.fallback && has(e.fallback)))
        .map((e) => e.id);
      expect(missing).toEqual([]);
    });
  });
});
