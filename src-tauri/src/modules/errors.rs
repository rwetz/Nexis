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

/// One stable code per distinct, user-actionable failure.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErrorCode {
    /// A path that should exist does not (moved, renamed or deleted).
    FsNotFound,
    /// The OS refused access to a path.
    FsPermissionDenied,
    /// A folder was expected but the path is a file.
    FsNotADirectory,
    /// Any other filesystem failure.
    FsOther,
    /// The terminal's starting folder does not exist any more.
    PtyCwdMissing,
    /// The terminal's starting folder is a file, not a folder.
    PtyCwdNotADirectory,
    /// The terminal's starting folder is outside every authorized workspace.
    PtyCwdUnauthorized,
}

impl ErrorCode {
    #[cfg(test)]
    pub const ALL: [ErrorCode; 7] = [
        ErrorCode::FsNotFound,
        ErrorCode::FsPermissionDenied,
        ErrorCode::FsNotADirectory,
        ErrorCode::FsOther,
        ErrorCode::PtyCwdMissing,
        ErrorCode::PtyCwdNotADirectory,
        ErrorCode::PtyCwdUnauthorized,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            ErrorCode::FsNotFound => "NX-FS001",
            ErrorCode::FsPermissionDenied => "NX-FS002",
            ErrorCode::FsNotADirectory => "NX-FS003",
            ErrorCode::FsOther => "NX-FS099",
            ErrorCode::PtyCwdMissing => "NX-PTY001",
            ErrorCode::PtyCwdNotADirectory => "NX-PTY002",
            ErrorCode::PtyCwdUnauthorized => "NX-PTY003",
        }
    }

    /// Filesystem code for an `io::Error`, by kind rather than OS number so it
    /// reads the same on Windows, macOS and Linux.
    pub fn for_io(e: &io::Error) -> ErrorCode {
        match e.kind() {
            io::ErrorKind::NotFound => ErrorCode::FsNotFound,
            io::ErrorKind::PermissionDenied => ErrorCode::FsPermissionDenied,
            io::ErrorKind::NotADirectory => ErrorCode::FsNotADirectory,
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
        for c in ErrorCode::ALL {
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
