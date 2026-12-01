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
pub fn coded(code: ErrorCode, message: impl Display) -> String {
    format!("[{code}] {message}")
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
