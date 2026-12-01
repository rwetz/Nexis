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

  "NX-PTY099": {
    title: "The terminal hit an internal problem",
    hint: "Close the tab and open a new one. If it keeps happening, the system may be short on memory or threads.",
  },

  "NX-ML001": {
    title: "The ML engine (Axon) was not found",
    hint: "Install it from ML Lab, or point ML Lab at the engine binary.",
  },
  "NX-ML002": {
    title: "There is no prebuilt ML engine for this computer",
    hint: "Build Axon from source, then point ML Lab at the binary.",
  },
  "NX-ML003": {
    title: "The ML engine could not be downloaded",
    hint: "Check your connection and try again.",
  },
  "NX-ML004": {
    title: "That file is not a working ML engine",
    hint: "It was removed. Download the engine again from ML Lab.",
  },
  "NX-ML005": {
    title: "The ML project folder can't be used",
    hint: "Check it still exists and is inside your workspace.",
  },
  "NX-ML006": {
    title: "That is not a Python interpreter",
    hint: "Pick a python or python3 executable in ML Lab's environment picker.",
  },
  "NX-ML007": {
    title: "This ML run has already ended",
    hint: "Start a new run.",
  },
  "NX-ML099": { title: "ML Lab hit a problem", hint: "" },

  "NX-BENCH001": {
    title: "This benchmark backend is not available",
    hint: "Locate or install it in the Backends panel.",
  },
  "NX-BENCH002": { title: "The benchmark was cancelled", hint: "" },
  "NX-BENCH003": {
    title: "The model could not be loaded",
    hint: "Check the file is a complete model in a format this backend supports.",
  },
  "NX-BENCH004": { title: "The benchmark run failed", hint: "" },
  "NX-BENCH099": { title: "The benchmark hit a problem", hint: "" },

  "NX-SEC001": {
    title: "Your system's credential store refused the request",
    hint: "Unlock it (Keychain, Credential Manager or your keyring) and try again.",
  },
  "NX-SEC099": { title: "A stored secret could not be read or saved", hint: "" },

  "NX-DATA099": {
    title: "Nexis could not read or write its own data",
    hint: "Check there is free disk space and that Nexis's data folder is writable.",
  },

  "NX-SHARE001": {
    title: "The share server could not open its port",
    hint: "Another app may be using it. Pick a different port or close that app.",
  },
  "NX-SHARE002": {
    title: "The share token is not valid",
    hint: "Use at least 16 letters and digits.",
  },
  "NX-SHARE099": { title: "Sharing hit a problem", hint: "" },

  "NX-LINK001": { title: "The running Nexis refused the link", hint: "" },
  "NX-LINK099": { title: "The link could not be opened", hint: "" },

  "NX-LSP001": {
    title: "The language server could not start",
    hint: "Check it is installed and on PATH.",
  },
  "NX-LSP002": {
    title: "The language server stopped answering",
    hint: "It restarts on its own. If it keeps happening, reopen the file.",
  },
  "NX-LSP099": { title: "The language server hit a problem", hint: "" },

  "NX-DAP001": {
    title: "The debugger could not start",
    hint: "Check the debug adapter is installed and on PATH.",
  },
  "NX-DAP002": {
    title: "The debugger stopped answering",
    hint: "Stop the session and start it again.",
  },
  "NX-DAP099": { title: "The debugger hit a problem", hint: "" },

  "NX-SHELL001": { title: "The command was empty", hint: "" },
  "NX-SHELL002": {
    title: "The command's working folder is not a folder",
    hint: "Run it from a folder that exists.",
  },
  "NX-SHELL099": { title: "The command could not be run", hint: "" },

  "NX-ATLAS001": {
    title: "The GitHub CLI (gh) is not installed",
    hint: "Install gh and run gh auth login to see pull requests in Atlas.",
  },
  "NX-ATLAS002": {
    title: "GitHub took too long to answer",
    hint: "Atlas tries again on the next refresh.",
  },
  "NX-ATLAS003": {
    title: "atlas.toml has an error",
    hint: "Open it from Atlas and fix the line named below.",
  },
  "NX-ATLAS099": { title: "Atlas hit a problem", hint: "" },

  "NX-SEARCH001": {
    title: "The search pattern is not valid",
    hint: "Check the regular expression or glob for an unclosed bracket or stray character.",
  },
  "NX-SEARCH099": { title: "The search failed", hint: "" },

  "NX-REC099": {
    title: "The recording could not be saved",
    hint: "Check the folder exists and has free space.",
  },

  "NX-APP099": {
    title: "Nexis hit an internal problem",
    hint: "Try again. If it keeps happening, restart Nexis.",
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
