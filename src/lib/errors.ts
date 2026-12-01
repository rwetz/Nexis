// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

/**
 * Nexis error codes, frontend half.
 *
 * The backend tags user-actionable failures as `[NX-XXX] message` (see
 * `src-tauri/src/modules/errors.rs`). This module parses the tag and pairs it
 * with a human title and a hint on what to do, so a surface can say "This
 * folder no longer exists" instead of "The system cannot find the path
 * specified. (os error 3)".
 *
 * Codes are permanent: never renumber or reuse one. Every code the backend can
 * emit needs an entry here; `errors.test.ts` reads the Rust enum and fails if
 * one is missing.
 */

export type ErrorInfo = {
  /** Short statement of what went wrong, in the user's terms. */
  title: string;
  /** What the user can do about it. */
  hint: string;
};

export const ERROR_CATALOGUE: Record<string, ErrorInfo> = {
  "NX-FS001": {
    title: "This folder or file no longer exists",
    hint: "It may have been moved, renamed or deleted. Open its new location, or pick another folder.",
  },
  "NX-FS002": {
    title: "Nexis is not allowed to read this location",
    hint: "Check the folder's permissions, or open a folder your account can access.",
  },
  "NX-FS003": {
    title: "Expected a folder, found a file",
    hint: "Pick the folder that contains this file instead.",
  },
  "NX-FS099": {
    title: "This location could not be read",
    hint: "The details below come from the operating system.",
  },
  "NX-PTY001": {
    title: "The terminal's starting folder no longer exists",
    hint: "It may have been moved or deleted. The shell starts in your default folder instead; open a workspace to change it.",
  },
  "NX-PTY002": {
    title: "The terminal's starting folder is a file",
    hint: "Open the folder that contains it as the workspace.",
  },
  "NX-PTY003": {
    title: "This folder is outside your workspaces",
    hint: "Open it as a workspace first, then start the terminal there.",
  },
};

export type DescribedError = {
  /** `NX-…` code, or null for an uncoded error. */
  code: string | null;
  /** Catalogue title, or the raw message when the error is uncoded. */
  title: string;
  /** Catalogue hint, or null when there is nothing to add. */
  hint: string | null;
  /** The backend message without its tag (path and OS text), for the details line. */
  detail: string;
};

const CODE_RE = /^\s*(?:Error:\s*)?\[(NX-[A-Z]+\d{3})\]\s*/;

/** Extract the `NX-…` code from any thrown value, or null. */
export function errorCode(error: unknown): string | null {
  return CODE_RE.exec(errorText(error))?.[1] ?? null;
}

/** Turn any thrown value into something a surface can show. */
export function describeError(error: unknown): DescribedError {
  const text = errorText(error);
  const match = CODE_RE.exec(text);
  if (!match) return { code: null, title: text, hint: null, detail: text };
  const code = match[1];
  const detail = text.slice(match[0].length);
  const info = ERROR_CATALOGUE[code];
  return info
    ? { code, title: info.title, hint: info.hint, detail }
    : { code, title: detail, hint: null, detail };
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
