---
type: decision
description: User-actionable backend errors carry a permanent NX-… code inside the existing String error, decoded to a title and hint by a frontend catalogue
---

# Backend errors carry `NX-…` codes inside the String

**Date:** 2026-11
**Status:** active

## Context

Nearly every Tauri command returns `Result<_, String>` (229 as of 2026-11), and the string was usually the raw OS text. A moved workspace showed only "The system cannot find the path specified. (os error 3)" in the file tree, with no path, no part of Nexis named, nothing to search for.

## Decision

A coded error is still a `String`, led by a tag: `[NX-FS001] Not found: <path> (<os text>)`. Rust builds it with `src-tauri/src/modules/errors.rs` (`coded`, `io_at`, the `ErrorCode` enum); the frontend decodes it with `src/lib/errors.ts:describeError` (title, hint, untagged detail, code). Surfaces show title, then hint, then detail plus code. Codes are permanent: add, never renumber or reuse.

Families (the `error_codes!` list in `errors.rs` is the registry):
- `NX-FS0xx` filesystem: `io_at` codes an `io::Error` by kind; used by `fs/tree.rs`, `fs/file.rs` (read, write, the atomic-write commit, AI reads), `fs/mutate.rs` (create, rename, delete).
- `NX-PTY0xx` terminal start folder: `workspace.rs:authorize_spawn_cwd`.
- `NX-GIT0xx`: `GitError::code()`, applied in `From<GitError> for String` (the IPC boundary), so `Display` stays code-free for logs. I/O inside git takes the `NX-FS` code for its kind.
- `NX-NET0xx` the HTTP proxy (`net.rs`): SSRF refusals, DNS, URL validation, and `reqwest_err` for send/receive (timeout vs connect vs other). The streaming `AiStreamEvent::Error` carries the same coded text.
- `NX-WSL0xx`: `run_wsl` / `wsl_exec_capture` spawn and in-distro failures, distro-name validation.
- One family per remaining backend area, each with a `…099` fallback and specific codes for the user-actionable cases: `NX-ML` (`ml.rs`), `NX-BENCH` (`benchmark/`), `NX-SEC` (`secrets.rs`; keyring failures are `SEC001`), `NX-LSP` / `NX-DAP`, `NX-SHELL` (`shell/`), `NX-ATLAS` (`atlas/`), `NX-SEARCH` (`fs/grep.rs`, `fs/search.rs`), `NX-SHARE` (`http_share.rs`), `NX-LINK` (`links.rs`), `NX-REC` (`recording.rs`), `NX-DATA099` (ledger, snapshots, autosave, audit, diagnostics), `NX-PTY099` (PTY threads, shell-integration install), `NX-APP099` (`heavy` join failures, `traffic_lights`, `fswatch`). As of 2026-11 every `Result<_, String>` error the backend builds is coded.

`coded()` keeps an existing tag: when an outer layer adds context to an already coded message, the inner (more specific) tag moves to the front instead of a second one being stacked. So wrap freely; do not strip tags before re-wrapping.

Cross-platform trap: a site behind `#[cfg(unix)]` / `#[cfg(target_os = "linux")]` does not compile on the Windows dev box, so an import used only there passes local clippy and fails CI's. Where every use of a helper is platform-gated, call it by its full path (`crate::modules::errors::io_at`, as in `ml.rs` and `secrets.rs`) instead of importing it.

Frontend: `formatError` (title, hint, newline, detail and code) is the one string for toasts, status lines and panels; the explorer's toasts, git panel (`normalizeError` in both source-control hooks), documents, Atlas, editor dialogs, ML Lab's engine/create/serve states, the debugger panel and REPL, the share server, settings (provider keys, diagnostics export, background library) and the AI chat error card (`chatError.ts`) go through it. Log lines (`pushLog` in the ML store, `console.*`) keep the raw tagged text on purpose: it is what someone searches for. The explorer's root error (`FileExplorer.tsx:RootError`) and the terminal's spawn-failure notice (`useTerminalSession.ts:reportSpawnFailure`) lay the parts out themselves. openPty's stale-cwd fallback keys on `NX-PTY001`.

Detection is unanchored: wrappers prepend their own words ("Cannot connect to API: [NX-NET004] …"), so `describeError` finds the tag anywhere and removes it from the detail. Every existing frontend matcher on error text is a substring check, which is why a leading tag broke none of them; keep new matchers on the code, not the wording.

## Alternatives rejected

- A structured error type serialized as JSON for every command: changes 229 signatures and every `.catch` that does `String(e)`. Coding inside the string is incremental and degrades to readable text wherever nothing parses it (logs, toasts).
- Matching on message text in the frontend: that is what the `"cwd not accessible"` check did, and wording is not a contract.

## Consequences

- Adding a code means a variant in `ErrorCode` and an entry in `ERROR_CATALOGUE`; `src/lib/errors.test.ts` reads the Rust enum and fails on a code with no entry.
- Uncoded errors still pass through `describeError` unchanged, so a surface can adopt it before its backend does.
- Keep the path and OS text in the detail: the title alone was never enough to diagnose [[pty]] pitfall #23.
