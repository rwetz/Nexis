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
  /**
   * What the user can do about it. Empty when the backend's own message
   * already carries the remedy (git's identity and upstream errors do), so it
   * is not said twice.
   */
  hint: string;
};

export const ERROR_CATALOGUE: Record<string, ErrorInfo> = {
  "NX-FS001": {
    title: "This folder or file no longer exists",
    hint: "It may have been moved, renamed or deleted. Open its new location, or pick another folder.",
  },
  "NX-FS002": {
    title: "Nexis is not allowed to access this location",
    hint: "Check the folder's permissions, or open a folder your account can access.",
  },
  "NX-FS003": {
    title: "Expected a folder, found a file",
    hint: "Pick the folder that contains this file instead.",
  },
  "NX-FS004": {
    title: "Something with that name already exists",
    hint: "Pick a different name, or move the existing item out of the way first.",
  },
  "NX-FS005": {
    title: "This file is too large for Nexis to open or save",
    hint: "Open it in an app made for large files, or split it.",
  },
  "NX-FS099": {
    title: "This location could not be read or written",
    hint: "The operating system's own message is included with the path.",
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

  "NX-GIT001": {
    title: "Git is not installed",
    hint: "Install Git, make sure it is on PATH, then restart Nexis.",
  },
  "NX-GIT002": { title: "Git is too old", hint: "Update Git, then restart Nexis." },
  "NX-GIT003": {
    title: "This folder is not a git repository",
    hint: "Open a folder inside a repository, or run git init in the terminal.",
  },
  "NX-GIT004": { title: "This branch has no upstream", hint: "" },
  "NX-GIT005": { title: "The remote needs you to sign in", hint: "" },
  "NX-GIT006": { title: "The remote's SSH host key is not trusted yet", hint: "" },
  "NX-GIT007": { title: "Git doesn't know who you are", hint: "" },
  "NX-GIT008": {
    title: "Git took too long and was stopped",
    hint: "Check your network connection, or run the same command in the terminal to see where it hangs.",
  },
  "NX-GIT009": { title: "The commit message is empty", hint: "Write a message, then commit." },
  "NX-GIT010": {
    title: "This file is too large to diff",
    hint: "Compare it in the terminal with git diff.",
  },
  "NX-GIT011": {
    title: "This path is outside your workspace",
    hint: "Open the repository that contains it as the workspace.",
  },
  "NX-GIT012": {
    title: "Nexis won't follow this symlink",
    hint: "Open the folder the link points to directly.",
  },
  "NX-GIT013": { title: "Git can't use this path", hint: "" },
  "NX-GIT014": {
    title: "Expected a folder for this git operation",
    hint: "Pick the repository folder rather than a file inside it.",
  },
  "NX-GIT015": {
    title: "Git could not be started",
    hint: "Check that Git is installed and that its folder is readable.",
  },
  "NX-GIT099": { title: "Git reported an error", hint: "" },

  "NX-NET001": {
    title: "Nexis blocks requests to this address",
    hint: "Cloud metadata endpoints and reserved names are never reachable from Nexis.",
  },
  "NX-NET002": {
    title: "This address is on your local network",
    hint: "Cloud providers must use a public address. Use a local provider (Ollama, LM Studio) for a server on this machine or network.",
  },
  "NX-NET003": {
    title: "The server's name could not be found",
    hint: "Check the URL for typos and that you are online.",
  },
  "NX-NET004": {
    title: "Could not connect to the server",
    hint: "Check that the server is running and the URL in Settings is right, and that no firewall or proxy is blocking it.",
  },
  "NX-NET005": {
    title: "The server took too long to answer",
    hint: "Try again. A local model may still be loading.",
  },
  "NX-NET006": {
    title: "This URL is not valid",
    hint: "Use an http:// or https:// address without a username or password in it.",
  },
  "NX-NET099": { title: "The request failed", hint: "" },

  "NX-WSL001": { title: "WSL is only available on Windows", hint: "" },
  "NX-WSL002": {
    title: "WSL could not be started",
    hint: "Check that WSL is installed: run wsl --status in PowerShell.",
  },
  "NX-WSL003": {
    title: "A command inside your WSL distro failed",
    hint: "If the distro was stopped, the next attempt usually starts it.",
  },
  "NX-WSL004": {
    title: "That WSL distro name is not valid",
    hint: "Pick the distro from the workspace switcher.",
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

// Anywhere in the text, not just at the start: the AI SDK and other wrappers
// prepend their own words ("Cannot connect to API: [NX-NET004] ...").
const CODE_RE = /\[(NX-[A-Z]+\d{3})\]\s*/;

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
  const detail = (text.slice(0, match.index) + text.slice(match.index + match[0].length))
    .replace(/^\s*Error:\s*/, "")
    .trim();
  const info = ERROR_CATALOGUE[code];
  return info
    ? { code, title: info.title, hint: info.hint || null, detail }
    : { code, title: detail, hint: null, detail };
}

/**
 * One string for a toast, a status line or a panel: title, hint, then the
 * backend detail with its code. An uncoded error comes back unchanged. The
 * newline separates the plain-language part from the detail where the surface
 * keeps line breaks, and reads as a space where it does not.
 */
export function formatError(error: unknown): string {
  const e = describeError(error);
  if (!e.code) return e.detail;
  const lead = e.hint ? `${e.title}. ${e.hint}` : `${e.title}.`;
  return `${lead}\n${e.detail} (${e.code})`;
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
