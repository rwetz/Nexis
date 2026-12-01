// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

// Panic-lint gate: no `.unwrap()`/`.expect()` in production code here.
// Tests may still panic (allow-*-in-tests in clippy.toml). CI's
// `clippy -- -D warnings` turns a new one into a build failure.
#![warn(clippy::unwrap_used, clippy::expect_used)]

use std::fmt::{Display, Formatter};
use std::path::PathBuf;

use crate::modules::errors::{coded, ErrorCode};

#[derive(Debug)]
pub enum GitError {
    NotInstalled,
    TooOld {
        found: String,
        required: &'static str,
    },
    NotADirectory(String),
    NotARepository(String),
    PathOutsideWorkspace(PathBuf),
    InvalidPath(String),
    FileTooLarge {
        path: PathBuf,
        size: u64,
        max: u64,
    },
    SymlinkRejected(PathBuf),
    NoUpstream,
    AuthRequired(String),
    HostKeyUnverified,
    IdentityUnknown,
    TimedOut(&'static str),
    EmptyCommitMessage,
    CommandFailed {
        context: &'static str,
        detail: String,
    },
    Spawn(String),
    Io(std::io::Error),
}

impl GitError {
    /// The permanent `NX-GIT…` code for this failure (I/O failures take the
    /// filesystem code for their kind).
    pub fn code(&self) -> ErrorCode {
        match self {
            GitError::NotInstalled => ErrorCode::GitNotInstalled,
            GitError::TooOld { .. } => ErrorCode::GitTooOld,
            GitError::NotADirectory(_) => ErrorCode::GitNotADirectory,
            GitError::NotARepository(_) => ErrorCode::GitNotARepository,
            GitError::PathOutsideWorkspace(_) => ErrorCode::GitPathOutsideWorkspace,
            GitError::InvalidPath(_) => ErrorCode::GitInvalidPath,
            GitError::FileTooLarge { .. } => ErrorCode::GitFileTooLarge,
            GitError::SymlinkRejected(_) => ErrorCode::GitSymlinkRejected,
            GitError::NoUpstream => ErrorCode::GitNoUpstream,
            GitError::AuthRequired(_) => ErrorCode::GitAuthRequired,
            GitError::HostKeyUnverified => ErrorCode::GitHostKeyUnverified,
            GitError::IdentityUnknown => ErrorCode::GitIdentityUnknown,
            GitError::TimedOut(_) => ErrorCode::GitTimedOut,
            GitError::EmptyCommitMessage => ErrorCode::GitEmptyCommitMessage,
            GitError::CommandFailed { .. } => ErrorCode::GitCommandFailed,
            GitError::Spawn(_) => ErrorCode::GitSpawnFailed,
            GitError::Io(e) => ErrorCode::for_io(e),
        }
    }

    pub fn command(context: &'static str, detail: impl Into<String>) -> Self {
        GitError::CommandFailed {
            context,
            detail: detail.into(),
        }
    }
}

impl Display for GitError {
    fn fmt(&self, f: &mut Formatter<'_>) -> std::fmt::Result {
        match self {
            GitError::NotInstalled => write!(
                f,
                "git is not available on PATH. Install Git and retry."
            ),
            GitError::TooOld { found, required } => write!(
                f,
                "git {found} is too old; Nexis needs git {required} or newer.",
            ),
            GitError::NotADirectory(p) => write!(f, "not a directory: {p}"),
            // Run outside a repository, `git diff` silently falls back to
            // `--no-index` mode, which rejects `--cached` and answers with its
            // own ~80-line usage block. Saying what is actually wrong beats
            // passing that through.
            GitError::NotARepository(p) => write!(f, "not a git repository: {p}"),
            GitError::PathOutsideWorkspace(p) => write!(
                f,
                "path is outside the authorized workspace: {}",
                p.display()
            ),
            GitError::InvalidPath(p) => write!(f, "invalid path: {p}"),
            GitError::FileTooLarge { path, size, max } => write!(
                f,
                "file too large to diff ({size} bytes, max {max}): {}",
                path.display()
            ),
            GitError::SymlinkRejected(p) => {
                write!(f, "refusing to follow symlink: {}", p.display())
            }
            GitError::NoUpstream => write!(
                f,
                "no upstream configured. Run `git push -u <remote> <branch>` in the terminal first."
            ),
            GitError::AuthRequired(detail) => write!(
                f,
                "authentication required: {detail}. Configure a credential helper or SSH key."
            ),
            GitError::HostKeyUnverified => write!(
                f,
                "host key verification failed. Run the command once in the terminal to trust the host."
            ),
            // Git prints a 12-line block for this, of which only the two
            // commands matter. It is reworded rather than passed through
            // because the panel shows one error at a time and the original
            // buries the remedy in the middle.
            GitError::IdentityUnknown => write!(
                f,
                "git has no author identity configured, so it cannot record a commit. \
                 Set one in the terminal:\n\n  \
                 git config --global user.name \"Your Name\"\n  \
                 git config --global user.email \"you@example.com\"\n\n\
                 Run it in the environment the repository lives in: a WSL workspace \
                 reads the distro's ~/.gitconfig, not the one on Windows. \
                 Omit --global to set the identity for this repository only."
            ),
            GitError::TimedOut(op) => write!(f, "{op} timed out"),
            GitError::EmptyCommitMessage => write!(f, "commit message cannot be empty"),
            GitError::CommandFailed { context, detail } => {
                if detail.is_empty() {
                    write!(f, "{context}")
                } else {
                    write!(f, "{context}: {detail}")
                }
            }
            GitError::Spawn(err) => write!(f, "failed to spawn git: {err}"),
            GitError::Io(err) => write!(f, "io error: {err}"),
        }
    }
}

impl std::error::Error for GitError {}

impl From<std::io::Error> for GitError {
    fn from(value: std::io::Error) -> Self {
        GitError::Io(value)
    }
}

impl From<GitError> for String {
    /// The IPC form: the code, then the message (`Display` stays code-free
    /// for logs).
    fn from(value: GitError) -> Self {
        coded(value.code(), &value)
    }
}

pub type Result<T> = std::result::Result<T, GitError>;

#[cfg(test)]
mod tests {
    use super::*;

    /// The frontend matches this exact phrase to raise the "git not installed"
    /// notice with an install command (`noteGitErrorIfMissing` in
    /// `src/lib/missingTools.ts`). Git errors cross IPC as plain strings, so
    /// the wording is the only thing linking the two sides — changing it here
    /// without updating there silently returns git to a degraded-but-unexplained
    /// state. Update both, or neither.
    #[test]
    fn not_installed_message_stays_in_sync_with_the_frontend_matcher() {
        assert!(
            GitError::NotInstalled
                .to_string()
                .contains("git is not available on PATH"),
            "frontend degradation notice matches on this phrase"
        );
    }

    #[test]
    fn ipc_string_leads_with_the_code_and_keeps_the_message() {
        let s: String = GitError::NoUpstream.into();
        assert!(s.starts_with("[NX-GIT004] no upstream configured"), "{s}");
        let s: String = GitError::NotInstalled.into();
        assert!(s.contains("git is not available on PATH"), "{s}");
        let s: String = GitError::Io(std::io::Error::from(std::io::ErrorKind::NotFound)).into();
        assert!(s.starts_with("[NX-FS001]"), "{s}");
    }
}
