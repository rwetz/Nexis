import { describe, expect, it, vi } from "vitest";

vi.mock("@/modules/settings/store", () => ({
  loadPreferences: vi.fn(),
  onPreferencesChange: vi.fn(),
}));

import { EPOCH_MODE_KEY, writeEpochMode } from "./epochTheme";

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

describe("writeEpochMode", () => {
  it("writes Nexis's mode under Epoch's key and reports a change", () => {
    const s = memoryStorage();
    expect(writeEpochMode("dark", s)).toBe(true);
    expect(s.getItem(EPOCH_MODE_KEY)).toBe("dark");
  });

  it("reports no change when Epoch already has the mode", () => {
    const s = memoryStorage();
    s.setItem(EPOCH_MODE_KEY, "light");
    expect(writeEpochMode("light", s)).toBe(false);
  });
});
