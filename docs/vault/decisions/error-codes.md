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

Codes so far: `NX-FS0xx` filesystem (`fs_read_dir`, `list_subdirs`), `NX-PTY0xx` terminal start-folder checks (`workspace.rs:authorize_spawn_cwd`). Consumers: the explorer's root error (`FileExplorer.tsx:RootError`), the terminal's spawn-failure notice (`useTerminalSession.ts:reportSpawnFailure`), and openPty's stale-cwd fallback, which keys on `NX-PTY001` and announces itself in the pane.

## Alternatives rejected

- A structured error type serialized as JSON for every command: changes 229 signatures and every `.catch` that does `String(e)`. Coding inside the string is incremental and degrades to readable text wherever nothing parses it (logs, toasts).
- Matching on message text in the frontend: that is what the `"cwd not accessible"` check did, and wording is not a contract.

## Consequences

- Adding a code means a variant in `ErrorCode` and an entry in `ERROR_CATALOGUE`; `src/lib/errors.test.ts` reads the Rust enum and fails on a code with no entry.
- Uncoded errors still pass through `describeError` unchanged, so a surface can adopt it before its backend does.
- Keep the path and OS text in the detail: the title alone was never enough to diagnose [[pty]] pitfall #23.
