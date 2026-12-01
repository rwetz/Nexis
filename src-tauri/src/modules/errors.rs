// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

//! Nexis error codes.
//!
//! Most commands return `Result<_, String>`, and the raw OS text ("The system
//! cannot find the path specified. (os error 3)") is all the user ever saw:
//! no path, no idea which part of Nexis failed, nothing to search for. A coded
//! error keeps the `String` contract (no command signature changes) but leads
//! with a stable tag:
//!
//! ```text
//! [NX-FS001] Folder not found: C:/Users/me/Dev/old-repo (The system cannot find the path specified. (os error 3))
//! ```
//!
//! The frontend (`src/lib/errors.ts`) parses the tag and looks the code up in
//! its catalogue for a title and a hint on what to do. Codes are permanent:
//! never renumber or reuse one, only add. `src/lib/errors.test.ts` fails if a
//! code here has no catalogue entry.

use std::fmt::{Display, Formatter};
use std::io;
use std::path::Path;

macro_rules! error_codes {
    ($( $(#[doc = $doc:literal])* $variant:ident => $code:literal, )*) => {
        /// One stable code per distinct, user-actionable failure.
        #[derive(Debug, Clone, Copy, PartialEq, Eq)]
        pub enum ErrorCode {
            $( $(#[doc = $doc])* $variant, )*
        }

        impl ErrorCode {
            #[cfg(test)]
            pub const ALL: &'static [ErrorCode] = &[$(ErrorCode::$variant),*];

            pub fn as_str(self) -> &'static str {
                match self {
                    $( ErrorCode::$variant => $code, )*
                }
            }
        }
    };
}

// Codes are permanent. Add new ones at the end of their family; never
// renumber, reuse or delete one. Each needs an entry in ERROR_CATALOGUE in
// `src/lib/errors.ts` (enforced by `src/lib/errors.test.ts`).
error_codes! {
    /// A path that should exist does not (moved, renamed or deleted).
    FsNotFound => "NX-FS001",
    /// The OS refused access to a path.
    FsPermissionDenied => "NX-FS002",
    /// A folder was expected but the path is a file.
    FsNotADirectory => "NX-FS003",
    /// Creating or renaming onto a path that is already taken.
    FsAlreadyExists => "NX-FS004",
    /// A file over Nexis's read or write cap.
    FsTooLarge => "NX-FS005",
    /// Any other filesystem failure.
    FsOther => "NX-FS099",

    /// The terminal's starting folder does not exist any more.
    PtyCwdMissing => "NX-PTY001",
    /// The terminal's starting folder is a file, not a folder.
    PtyCwdNotADirectory => "NX-PTY002",
    /// The terminal's starting folder is outside every authorized workspace.
    PtyCwdUnauthorized => "NX-PTY003",

    /// Git is not on PATH.
    GitNotInstalled => "NX-GIT001",
    /// Git is older than Nexis supports.
    GitTooOld => "NX-GIT002",
    /// The folder is not inside a git repository.
    GitNotARepository => "NX-GIT003",
    /// The branch has no upstream to push to or pull from.
    GitNoUpstream => "NX-GIT004",
    /// The remote wants credentials Nexis does not have.
    GitAuthRequired => "NX-GIT005",
    /// SSH does not trust the remote's host key yet.
    GitHostKeyUnverified => "NX-GIT006",
    /// No user.name / user.email configured, so git cannot commit.
    GitIdentityUnknown => "NX-GIT007",
    /// A git operation took too long and was stopped.
    GitTimedOut => "NX-GIT008",
    /// Commit attempted with an empty message.
    GitEmptyCommitMessage => "NX-GIT009",
    /// A file too large to diff.
    GitFileTooLarge => "NX-GIT010",
    /// A path outside the authorized workspace.
    GitPathOutsideWorkspace => "NX-GIT011",
    /// A symlink Nexis refused to follow.
    GitSymlinkRejected => "NX-GIT012",
    /// A path git cannot use.
    GitInvalidPath => "NX-GIT013",
    /// A folder was expected for a git operation.
    GitNotADirectory => "NX-GIT014",
    /// Git could not be started at all.
    GitSpawnFailed => "NX-GIT015",
    /// Git ran and reported a failure.
    GitCommandFailed => "NX-GIT099",

    /// The address is blocked outright (cloud metadata, a reserved name).
    NetHostBlocked => "NX-NET001",
    /// A local or private address used where only public ones are allowed.
    NetPrivateAddress => "NX-NET002",
    /// The host name did not resolve.
    NetDnsFailed => "NX-NET003",
    /// The server could not be reached (refused, reset, TLS failure).
    NetConnectFailed => "NX-NET004",
    /// The request took too long.
    NetTimedOut => "NX-NET005",
    /// The URL is malformed or uses a scheme Nexis will not fetch.
    NetInvalidUrl => "NX-NET006",
    /// Any other failure while sending or receiving.
    NetOther => "NX-NET099",

    /// WSL is only available on Windows.
    WslUnavailable => "NX-WSL001",
    /// wsl.exe could not be started.
    WslSpawnFailed => "NX-WSL002",
    /// A command inside the distro failed.
    WslCommandFailed => "NX-WSL003",
    /// The distro name is not one Nexis will pass to wsl.exe.
    WslInvalidDistro => "NX-WSL004",

    /// The terminal could not start one of its I/O threads, or another
    /// terminal-internal failure.
    PtyOther => "NX-PTY099",

    /// The ML engine (Axon) is missing, or the path is not the engine.
    MlEngineMissing => "NX-ML001",
    /// No prebuilt engine exists for this OS/architecture.
    MlNoPrebuilt => "NX-ML002",
    /// Downloading the engine failed.
    MlDownloadFailed => "NX-ML003",
    /// The downloaded or chosen file is not a working engine.
    MlInvalidEngine => "NX-ML004",
    /// The ML project folder cannot be used.
    MlProjectDir => "NX-ML005",
    /// The chosen interpreter is not Python.
    MlNotPython => "NX-ML006",
    /// The training or install session already ended.
    MlSessionGone => "NX-ML007",
    /// Any other ML Lab failure.
    MlOther => "NX-ML099",

    /// A benchmark backend (Axon, llama-bench, ONNX Runtime) is not available.
    BenchToolMissing => "NX-BENCH001",
    /// The benchmark was cancelled.
    BenchCancelled => "NX-BENCH002",
    /// The model could not be loaded or has an unusable shape.
    BenchModelInvalid => "NX-BENCH003",
    /// The backend ran and failed.
    BenchRunFailed => "NX-BENCH004",
    /// Any other benchmark failure.
    BenchOther => "NX-BENCH099",

    /// The OS credential store (Windows Credential Manager, macOS Keychain,
    /// Secret Service) refused or is unavailable.
    SecKeychain => "NX-SEC001",
    /// Any other failure storing or reading a secret.
    SecOther => "NX-SEC099",

    /// Nexis's own app data (history, snapshots, autosave, audit log,
    /// diagnostics) could not be read or written.
    DataOther => "NX-DATA099",

    /// The share server's port could not be opened.
    SharePortUnavailable => "NX-SHARE001",
    /// The share token is malformed.
    ShareTokenInvalid => "NX-SHARE002",
    /// Any other file-sharing failure.
    ShareOther => "NX-SHARE099",

    /// The running Nexis refused a deep link or second-instance hand-off.
    LinkRefused => "NX-LINK001",
    /// Any other deep-link failure.
    LinkOther => "NX-LINK099",

    /// A language server could not be started.
    LspStartFailed => "NX-LSP001",
    /// A language server stopped answering.
    LspTimedOut => "NX-LSP002",
    /// Any other language-server failure.
    LspOther => "NX-LSP099",

    /// A debug adapter could not be started.
    DapStartFailed => "NX-DAP001",
    /// A debug adapter stopped answering.
    DapTimedOut => "NX-DAP002",
    /// Any other debugger failure.
    DapOther => "NX-DAP099",

    /// An agent shell command was empty.
    ShellEmptyCommand => "NX-SHELL001",
    /// An agent shell's working folder is not a folder.
    ShellBadCwd => "NX-SHELL002",
    /// Any other agent-shell failure.
    ShellOther => "NX-SHELL099",

    /// The GitHub CLI (gh) is not installed.
    AtlasGhMissing => "NX-ATLAS001",
    /// gh took too long.
    AtlasGhTimedOut => "NX-ATLAS002",
    /// atlas.toml could not be parsed.
    AtlasConfigInvalid => "NX-ATLAS003",
    /// Any other Atlas failure.
    AtlasOther => "NX-ATLAS099",

    /// A search pattern (regex or glob) is invalid.
    SearchBadPattern => "NX-SEARCH001",
    /// Any other search failure.
    SearchOther => "NX-SEARCH099",

    /// A terminal recording could not be saved.
    RecOther => "NX-REC099",

    /// An internal failure (a background task died, a lock was poisoned).
    AppInternal => "NX-APP099",
}

impl ErrorCode {
    /// Filesystem code for an `io::Error`, by kind rather than OS number so it
    /// reads the same on Windows, macOS and Linux.
    pub fn for_io(e: &io::Error) -> ErrorCode {
        match e.kind() {
            io::ErrorKind::NotFound => ErrorCode::FsNotFound,
            io::ErrorKind::PermissionDenied => ErrorCode::FsPermissionDenied,
            io::ErrorKind::NotADirectory => ErrorCode::FsNotADirectory,
            io::ErrorKind::AlreadyExists => ErrorCode::FsAlreadyExists,
            _ => ErrorCode::FsOther,
        }
    }
}

impl Display for ErrorCode {
    fn fmt(&self, f: &mut Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.as_str())
    }
}

/// `[NX-XXX] message`, the wire form the frontend parses.
///
/// If `message` already carries a tag (an inner, more specific failure that an
/// outer layer is adding context to), that tag wins: it moves to the front and
/// `code` is dropped, so "[NX-ML099] spawn: [NX-FS001] Not found: …" can never
/// happen and the user sees the code that says what actually went wrong.
pub fn coded(code: ErrorCode, message: impl Display) -> String {
    let message = message.to_string();
    if let Some((existing, rest)) = take_tag(&message) {
        return format!("[{existing}] {rest}");
    }
    format!("[{code}] {message}")
}

/// Splits the first `[NX-…]` tag out of `s`, returning it and `s` without it.
fn take_tag(s: &str) -> Option<(&str, String)> {
    let start = s.find("[NX-")?;
    let len = s[start..].find(']')?;
    let tag = &s[start + 1..start + len];
    let valid = tag.len() > 3
        && tag[3..]
            .chars()
            .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit());
    if !valid {
        return None;
    }
    let after = s[start + len + 1..].trim_start();
    Some((tag, format!("{}{after}", &s[..start])))
}

/// A filesystem failure on `path`, coded by kind, naming the path, and keeping
/// the OS text at the end for anyone searching the exact wording.
pub fn io_at(e: &io::Error, path: &Path) -> String {
    let code = ErrorCode::for_io(e);
    let what = match code {
        ErrorCode::FsNotFound => "Not found",
        ErrorCode::FsPermissionDenied => "Permission denied",
        ErrorCode::FsNotADirectory => "Not a folder",
        ErrorCode::FsAlreadyExists => "Already exists",
        _ => "Could not access",
    };
    coded(code, format!("{what}: {} ({e})", path.display()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codes_are_unique_and_well_formed() {
        let mut seen = std::collections::HashSet::new();
        for &c in ErrorCode::ALL {
            let s = c.as_str();
            assert!(seen.insert(s), "duplicate code {s}");
            assert!(s.starts_with("NX-"), "{s}");
            assert!(
                s[3..]
                    .chars()
                    .all(|ch| ch.is_ascii_uppercase() || ch.is_ascii_digit()),
                "{s}"
            );
        }
    }

    #[test]
    fn an_inner_code_wins_over_the_outer_one() {
        let inner = coded(ErrorCode::FsNotFound, "Not found: /x");
        let outer = coded(ErrorCode::FsOther, format!("spawn engine: {inner}"));
        assert_eq!(outer, "[NX-FS001] spawn engine: Not found: /x");
        // Text that merely looks bracketed is not a tag.
        let s = coded(ErrorCode::FsOther, "[NX-lower] x");
        assert_eq!(s, "[NX-FS099] [NX-lower] x");
    }

    #[test]
    fn io_errors_are_coded_by_kind_and_name_the_path() {
        let e = io::Error::from(io::ErrorKind::NotFound);
        let msg = io_at(&e, Path::new("C:/gone"));
        assert!(msg.starts_with("[NX-FS001] Not found: C:/gone ("), "{msg}");

        let e = io::Error::from(io::ErrorKind::PermissionDenied);
        assert!(io_at(&e, Path::new("/root")).starts_with("[NX-FS002]"));

        let e = io::Error::from(io::ErrorKind::Interrupted);
        assert!(io_at(&e, Path::new("/x")).starts_with("[NX-FS099]"));
    }
}
