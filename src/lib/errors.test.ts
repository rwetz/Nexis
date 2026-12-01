// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ERROR_CATALOGUE, describeError, errorCode, formatError } from "./errors";

describe("Nexis error codes", () => {
  it("has a catalogue entry for every code the backend can emit", () => {
    const rust = readFileSync(
      resolve(__dirname, "../../src-tauri/src/modules/errors.rs"),
      "utf8",
    );
    const emitted = [...rust.matchAll(/=> "(NX-[A-Z]+\d{3})"/g)].map((m) => m[1]);
    expect(emitted.length).toBeGreaterThan(0);
    for (const code of emitted) {
      expect(ERROR_CATALOGUE, `missing catalogue entry for ${code}`).toHaveProperty(code);
    }
  });

  it("describes a coded backend error with title, hint and the untagged detail", () => {
    const d = describeError(
      "[NX-FS001] Not found: C:/Users/me/Dev/gone (The system cannot find the path specified. (os error 3))",
    );
    expect(d.code).toBe("NX-FS001");
    expect(d.title).toMatch(/no longer exists/);
    expect(d.hint).toBeTruthy();
    expect(d.detail).toBe(
      "Not found: C:/Users/me/Dev/gone (The system cannot find the path specified. (os error 3))",
    );
  });

  it("reads codes off Error objects too", () => {
    expect(errorCode(new Error("[NX-PTY001] cwd not accessible: /gone"))).toBe("NX-PTY001");
  });

  it("finds a code a wrapper put words in front of", () => {
    const d = describeError(new Error("Cannot connect to API: [NX-NET004] error sending request"));
    expect(d.code).toBe("NX-NET004");
    expect(d.detail).toBe("Cannot connect to API: error sending request");
  });

  it("formats a coded error as title, hint, then detail with its code", () => {
    expect(formatError("[NX-FS004] Already exists: C:/a")).toBe(
      "Something with that name already exists. Pick a different name, or move the existing item out of the way first.\nAlready exists: C:/a (NX-FS004)",
    );
    // A code whose backend message carries the remedy gets no extra hint.
    expect(formatError("[NX-GIT004] no upstream configured. Run git push -u")).toBe(
      "This branch has no upstream.\nno upstream configured. Run git push -u (NX-GIT004)",
    );
    expect(formatError("plain failure")).toBe("plain failure");
  });

  it("passes uncoded errors through unchanged", () => {
    const d = describeError("shell not found");
    expect(d).toEqual({ code: null, title: "shell not found", hint: null, detail: "shell not found" });
  });

  it("falls back to the detail for a code the catalogue does not know yet", () => {
    const d = describeError("[NX-ZZ999] something new");
    expect(d.code).toBe("NX-ZZ999");
    expect(d.title).toBe("something new");
    expect(d.hint).toBeNull();
  });
});
