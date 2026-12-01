// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

// Panic-lint gate: no `.unwrap()`/`.expect()` in production code here.
// Tests may still panic (allow-*-in-tests in clippy.toml). CI's
// `clippy -- -D warnings` turns a new one into a build failure.
#![warn(clippy::unwrap_used, clippy::expect_used)]

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::modules::errors::{coded, ErrorCode};

// Short TTL keeps the auth-check TOCTOU window tight while still coalescing the
// burst of canonicalize calls within a single panel refresh (~100ms).
const CANONICAL_TTL: Duration = Duration::from_secs(1);
const CANONICAL_CACHE_CAP: usize = 256;

struct CanonicalEntry {
    canonical: PathBuf,
    inserted_at: Instant,
}

#[derive(Default)]
pub struct WorkspaceRegistry {
    roots: Mutex<HashSet<PathBuf>>,
    canonical_cache: Mutex<HashMap<PathBuf, CanonicalEntry>>,
}

impl WorkspaceRegistry {
    pub fn authorize<P: AsRef<Path>>(&self, path: P) -> std::io::Result<PathBuf> {
        let canonical = std::fs::canonicalize(path.as_ref())?;
        let mut set = self.roots.lock().unwrap_or_else(|e| e.into_inner());
        set.insert(canonical.clone());
        Ok(canonical)
    }

    pub fn is_authorized(&self, target: &Path) -> bool {
        let set = self.roots.lock().unwrap_or_else(|e| e.into_inner());
        set.iter().any(|root| target.starts_with(root))
    }

    pub fn canonicalize_cached<P: AsRef<Path>>(&self, path: P) -> std::io::Result<PathBuf> {
        let key = path.as_ref().to_path_buf();
        {
            let cache = self
                .canonical_cache
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            if let Some(entry) = cache.get(&key) {
                if entry.inserted_at.elapsed() < CANONICAL_TTL {
                    return Ok(entry.canonical.clone());
                }
            }
        }
        let canonical = std::fs::canonicalize(&key)?;
        let mut cache = self
            .canonical_cache
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        if cache.len() >= CANONICAL_CACHE_CAP {
            cache.retain(|_, entry| entry.inserted_at.elapsed() < CANONICAL_TTL);
            if cache.len() >= CANONICAL_CACHE_CAP {
                cache.clear();
            }
        }
        cache.insert(
            key,
            CanonicalEntry {
                canonical: canonical.clone(),
                inserted_at: Instant::now(),
            },
        );
        Ok(canonical)
    }
}

// `None` means "use bootstrapped default". `Some` is canonicalized to defeat
// symlink/`..` traversal and must sit under an authorized root.
pub fn authorize_spawn_cwd(
    registry: &WorkspaceRegistry,
    cwd: Option<&str>,
    workspace: &WorkspaceEnv,
) -> Result<Option<PathBuf>, String> {
    let Some(cwd) = cwd.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    let resolved = resolve_path(cwd, workspace);
    let canonical = std::fs::canonicalize(&resolved).map_err(|e| {
        // Name the path: "os error 3" alone once took a LevelDB excavation of
        // the webview's localStorage to diagnose (pitfall #23). The phrase
        // "cwd not accessible" is what openPty's stale-cwd fallback keys on
        // (alongside the code), so keep it.
        coded(
            ErrorCode::PtyCwdMissing,
            format!("cwd not accessible: {} ({e})", resolved.display()),
        )
    })?;
    if !canonical.is_dir() {
        return Err(coded(
            ErrorCode::PtyCwdNotADirectory,
            format!("cwd is not a directory: {}", canonical.display()),
        ));
    }
    if !registry.is_authorized(&canonical) {
        return Err(coded(
            ErrorCode::PtyCwdUnauthorized,
            format!(
                "cwd is outside the authorized workspace: {}",
                canonical.display()
            ),
        ));
    }
    Ok(Some(canonical))
}

pub fn bootstrap_registry(registry: &WorkspaceRegistry) {
    let _ = registry.authorize(resolve_launch_dir());
    if let Some(home) = dirs::home_dir() {
        let _ = registry.authorize(home);
    }
}

#[tauri::command]
pub async fn workspace_authorize(
    path: String,
    workspace: Option<WorkspaceEnv>,
    registry: tauri::State<'_, WorkspaceRegistry>,
) -> Result<String, String> {
    let workspace = WorkspaceEnv::from_option(workspace);
    let resolved = resolve_path(&path, &workspace);
    let canonical = registry.authorize(&resolved).map_err(|e| e.to_string())?;
    Ok(canonical_to_frontend(canonical))
}

#[tauri::command]
pub async fn workspace_current_dir(
    registry: tauri::State<'_, WorkspaceRegistry>,
) -> Result<String, String> {
    let launch = resolve_launch_dir();
    let canonical = registry.authorize(&launch).map_err(|e| e.to_string())?;
    Ok(canonical_to_frontend(canonical))
}

// Snapshotted once at app startup so the live `current_dir()` drifting later
// (file dialogs, plugin chdir) can't shift the value seen by IPC or spawn.
static LAUNCH_CWD: OnceLock<Option<PathBuf>> = OnceLock::new();

/// `GetCurrentDirectoryW` can return `\\?\`-prefixed paths on Windows. Strip the
/// verbatim prefix so the path is usable everywhere (CreateProcessW cwd, prompt
/// display, git operations). No-op off Windows — kept as a named function rather
/// than an inline closure so clippy doesn't (correctly) see the non-Windows body
/// as an identity `map`.
fn normalize_launch_dir(p: PathBuf) -> PathBuf {
    #[cfg(windows)]
    {
        let s = p.to_string_lossy();
        if let Some(stripped) = s.strip_prefix(r"\\?\") {
            return PathBuf::from(stripped);
        }
    }
    p
}

pub fn init_launch_cwd() {
    LAUNCH_CWD.get_or_init(|| {
        std::env::current_dir()
            .ok()
            .filter(|p| is_usable_launch_dir(p))
            .map(normalize_launch_dir)
    });
}

pub fn launch_cwd_snapshot() -> Option<PathBuf> {
    LAUNCH_CWD.get().and_then(|o| o.clone())
}

fn resolve_launch_dir() -> PathBuf {
    if let Some(cwd) = launch_cwd_snapshot() {
        return cwd;
    }
    if let Some(cwd) = std::env::current_dir()
        .ok()
        .filter(|p| is_usable_launch_dir(p))
    {
        return cwd;
    }
    dirs::home_dir().unwrap_or_else(|| PathBuf::from("/"))
}

fn is_usable_launch_dir(path: &Path) -> bool {
    if !path.is_dir() || path == Path::new("/") {
        return false;
    }
    if is_executable_dir(path) {
        return false;
    }
    let s = path.to_string_lossy();
    if s.contains(".app/Contents/") {
        return false;
    }
    if cfg!(debug_assertions) && path.file_name().and_then(|s| s.to_str()) == Some("src-tauri") {
        return false;
    }
    true
}

fn is_executable_dir(path: &Path) -> bool {
    let Ok(exe) = std::env::current_exe() else {
        return false;
    };
    let Some(exe_dir) = exe.parent() else {
        return false;
    };
    match (std::fs::canonicalize(path), std::fs::canonicalize(exe_dir)) {
        (Ok(a), Ok(b)) => a == b,
        _ => false,
    }
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum WorkspaceEnv {
    #[default]
    Local,
    Wsl {
        distro: String,
    },
}

impl WorkspaceEnv {
    pub fn from_option(workspace: Option<Self>) -> Self {
        workspace.unwrap_or_default()
    }

    pub fn is_wsl(&self) -> bool {
        matches!(self, Self::Wsl { .. })
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct WslDistro {
    pub name: String,
    pub default: bool,
    pub running: bool,
}

/// Frontend string form of a canonicalized Windows path.
///
/// `fs::canonicalize` returns `\\?\`-prefixed verbatim paths, and slash-flipping
/// that prefix yields `//?/C:/…` — which is *not* a verbatim prefix anymore:
/// Windows parses it as a UNC path to server `?`, share `C:`, so every later
/// canonicalize rejects it with ERROR_PATH_NOT_FOUND (os error 3) and a PTY
/// spawned with it as cwd never starts. Strip the prefix before handing a
/// canonical path to the webview (pitfall #23). The only sanctioned
/// `.replace('\\', "/")` on canonicalized output lives here; the pitfall-19
/// tripwire fails the build if the pattern appears anywhere else.
pub fn canonical_to_frontend(canonical: PathBuf) -> String {
    normalize_launch_dir(canonical)
        .to_string_lossy()
        .replace('\\', "/")
}

/// Slash-separated form of a path destined for a git CLI argument (git
/// normalizes separators itself). Unlike `canonical_to_frontend`, this does
/// not promise verbatim-prefix stripping as a *contract* — but it heals one
/// anyway if it finds it, so no caller can ever mint the poisoned `//?/`
/// hybrid through this helper (pitfall #23).
pub fn relative_slashes(p: &Path) -> String {
    let s = p.to_string_lossy();
    let s = s.strip_prefix(r"\\?\").unwrap_or(&s);
    let s = s.strip_prefix("//?/").unwrap_or(s);
    s.replace('\\', "/")
}

#[cfg(windows)]
pub fn resolve_path(path: &str, workspace: &WorkspaceEnv) -> PathBuf {
    // Heal mangled verbatim prefixes (`//?/C:/…`, produced by slash-flipping a
    // `\\?\` path — see pitfall #23): as-is, Windows reads it as a UNC path and
    // every canonicalize fails with os error 3. Stripping leaves an ordinary
    // absolute path that resolves normally.
    let healed = path.strip_prefix("//?/").unwrap_or(path);
    match workspace {
        WorkspaceEnv::Local => PathBuf::from(healed),
        WorkspaceEnv::Wsl { distro } => wsl_path_to_host(distro, healed),
    }
}

#[cfg(not(windows))]
pub fn resolve_path(path: &str, _workspace: &WorkspaceEnv) -> PathBuf {
    PathBuf::from(path)
}

/// True for WSL distro names safe to splice into a UNC path. Real WSL distros
/// are alphanumeric with `.`, `_`, `-` separators (e.g. `Ubuntu-22.04`). Reject
/// anything that could traverse out of the `\\wsl.localhost\<distro>\` prefix
/// (`..`, `\`, `/`, `:`, `?`, `*`, control bytes) or empty names.
#[cfg(windows)]
fn is_safe_distro_name(name: &str) -> bool {
    if name.is_empty() || name.len() > 255 {
        return false;
    }
    if name == "." || name == ".." || name.starts_with('.') {
        return false;
    }
    name.chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-' | ' '))
        && !name.contains("..")
}

#[cfg(windows)]
pub(crate) fn validate_wsl_distro_name(distro: &str) -> Result<(), String> {
    if is_safe_distro_name(distro) {
        Ok(())
    } else {
        Err(coded(
            ErrorCode::WslInvalidDistro,
            format!("unsafe WSL distro name: {distro}"),
        ))
    }
}

#[cfg(windows)]
fn wsl_drvfs_to_windows(path: &str) -> Option<PathBuf> {
    let normalized = path.replace('\\', "/");
    let rest = normalized.strip_prefix("/mnt/")?;
    let mut parts = rest.splitn(2, '/');
    let drive = parts.next()?;
    if drive.len() != 1 {
        return None;
    }
    let drive = drive.chars().next()?;
    if !drive.is_ascii_alphabetic() {
        return None;
    }
    let suffix = parts.next().unwrap_or("").replace('/', "\\");
    let mut host = format!("{}:\\", drive.to_ascii_uppercase());
    if !suffix.is_empty() {
        host.push_str(&suffix);
    }
    Some(PathBuf::from(host))
}

#[cfg(windows)]
pub fn wsl_path_to_unc(distro: &str, path: &str) -> PathBuf {
    // Defense-in-depth: refuse to construct a UNC path with a distro name that
    // could escape the WSL share root via `..`, `\`, or other path metachars.
    // Returns a clearly-invalid path that downstream `is_dir()`/`metadata()`
    // checks will reject. The webview's distro list comes from `wsl.exe --list`
    // and is normally trustworthy, but a locally-registered malicious distro
    // can name itself with traversal characters; this filter blocks that.
    if !is_safe_distro_name(distro) {
        return PathBuf::from(r"\\wsl.localhost\__nexis_invalid_distro__");
    }
    let normalized = path.replace('\\', "/");
    let trimmed = normalized.trim_start_matches('/');
    let primary = PathBuf::from(format!(
        r"\\wsl.localhost\{}\{}",
        distro,
        trimmed.replace('/', r"\")
    ));
    if primary.exists() {
        return primary;
    }
    PathBuf::from(format!(r"\\wsl$\{}\{}", distro, trimmed.replace('/', r"\")))
}

#[cfg(windows)]
pub fn wsl_path_to_host(distro: &str, path: &str) -> PathBuf {
    // `/mnt/<drive>` is drvfs-backed Windows storage. Accessing it through the
    // WSL UNC share can return "Access is denied" on Windows even though the
    // same path is readable inside WSL. Use the native drive path instead.
    wsl_drvfs_to_windows(path).unwrap_or_else(|| wsl_path_to_unc(distro, path))
}

#[cfg(windows)]
pub fn decode_command_output(bytes: &[u8]) -> String {
    if bytes.starts_with(&[0xff, 0xfe]) || looks_utf16le(bytes) {
        let start = if bytes.starts_with(&[0xff, 0xfe]) {
            2
        } else {
            0
        };
        let units: Vec<u16> = bytes[start..]
            .as_chunks::<2>()
            .0
            .iter()
            .map(|&c| u16::from_le_bytes(c))
            .collect();
        String::from_utf16_lossy(&units)
    } else {
        String::from_utf8_lossy(bytes).into_owned()
    }
}

#[cfg(windows)]
fn looks_utf16le(bytes: &[u8]) -> bool {
    if bytes.len() < 4 || !bytes.len().is_multiple_of(2) {
        return false;
    }
    let nul_odd = bytes.iter().skip(1).step_by(2).filter(|b| **b == 0).count();
    nul_odd * 2 >= bytes.len() / 2
}

#[cfg(windows)]
fn run_wsl(args: &[&str]) -> Result<String, String> {
    let mut cmd = crate::modules::proc::command("wsl.exe");
    cmd.args(args);
    let out = cmd
        .output()
        .map_err(|e| coded(ErrorCode::WslSpawnFailed, format!("wsl.exe: {e}")))?;
    if !out.status.success() {
        let stderr = decode_command_output(&out.stderr);
        return Err(coded(ErrorCode::WslCommandFailed, stderr.trim()));
    }
    Ok(decode_command_output(&out.stdout))
}

#[cfg(windows)]
pub(crate) fn wsl_exec_capture(
    distro: &str,
    program: &str,
    args: &[&str],
) -> Result<String, String> {
    validate_wsl_distro_name(distro)?;
    let mut cmd = crate::modules::proc::command("wsl.exe");
    cmd.arg("-d")
        .arg(distro)
        .arg("--exec")
        .arg(program)
        .args(args);
    let out = cmd
        .output()
        .map_err(|e| coded(ErrorCode::WslSpawnFailed, format!("wsl.exe: {e}")))?;
    if !out.status.success() {
        let stderr = decode_command_output(&out.stderr);
        return Err(coded(
            ErrorCode::WslCommandFailed,
            format!("{program} in {distro}: {}", stderr.trim()),
        ));
    }
    Ok(decode_command_output(&out.stdout))
}

#[cfg(windows)]
fn run_wsl_sh(distro: &str, script: &str) -> Result<String, String> {
    // Probe helpers must avoid login-shell startup files. User `.profile`
    // output on stdout would corrupt the parsed value (`$HOME`, login shell).
    // That is only half the exposure: on a cold distro this call is what boots
    // the VM, so the whole systemd boot log lands here too. `script` must
    // therefore emit its answer via `wsl_probe_script` and the caller must read
    // it back with `parse_wsl_probe*` — never positionally.
    wsl_exec_capture(distro, "sh", &["-c", script])
}

/// Opening sentinel wrapped around a WSL probe's answer. See `parse_wsl_probe`.
pub(crate) const WSL_PROBE_OPEN: &str = "<<NEXIS_V:";
/// Closing sentinel wrapped around a WSL probe's answer.
pub(crate) const WSL_PROBE_CLOSE: &str = ":NEXIS_V>>";

/// Wrap a shell word (already quoted by the caller, e.g. `"$HOME"`) in the
/// `printf` that emits its value between the probe sentinels.
///
/// Every `wsl.exe` probe must go through this. Reading the value positionally
/// — "the last non-empty line" — is what broke: see `parse_wsl_probe`.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn wsl_probe_script(shell_word: &str) -> String {
    format!("printf '{WSL_PROBE_OPEN}%s{WSL_PROBE_CLOSE}' {shell_word}")
}

/// Extract a probe's answer from `wsl.exe` output that may also carry an
/// entire distro boot log.
///
/// The probes are the first thing Nexis runs when a workspace switches to WSL,
/// so on a cold distro *they* are the invocation that starts the VM — and with
/// systemd enabled, `wsl.exe` relays the whole boot to their stdout: ~95
/// `[  OK  ]` lines plus kernel printk. The previous reader took the last
/// non-empty line, which is wrong in both directions. `printf %s` emits no
/// trailing newline, so an unterminated console line swallows the value; and
/// printk keeps arriving *after* boot hands off (a real capture has
/// `hv_balloon` at t=4.19s, `misc dxg` at 4.65s and 5.07s, and a WSL
/// `CheckConnection` error at 7.36s, all after `graphical.target`), so the
/// last line is just as likely to be a kernel message.
///
/// A garbage answer here is not a cosmetic problem: `wsl_home` feeds the
/// workspace switch, so a kernel log line became the new terminal tab's cwd,
/// `pty_open` rejected it as "cwd not accessible", and the user got a terminal
/// with a cursor and no prompt (pitfall #1, blank-terminal shape).
///
/// Sentinels fix it because boot output cannot forge them. The span is taken
/// from the *first* opening marker to the *last* closing one, so a value that
/// happens to contain a marker-like substring is returned whole rather than
/// truncated.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn parse_wsl_probe(output: &str) -> Option<String> {
    let start = output.find(WSL_PROBE_OPEN)? + WSL_PROBE_OPEN.len();
    let rest = &output[start..];
    let end = rest.rfind(WSL_PROBE_CLOSE)?;
    let value = rest[..end].trim();
    if value.is_empty() {
        None
    } else {
        Some(value.to_string())
    }
}

/// `parse_wsl_probe` for answers that must name a path inside the distro.
///
/// Every probe Nexis runs asks for one (`$HOME`, the login shell, `$ZDOTDIR`,
/// `command -v python3`), so requiring POSIX-absolute costs nothing and is a
/// second, independent guard: no kernel log line or systemd status line starts
/// with `/`. A multi-line answer is refused too — the probes emit one value,
/// and anything else means the output was spliced.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn parse_wsl_probe_path(output: &str) -> Option<String> {
    parse_wsl_probe(output).filter(|v| v.starts_with('/') && !v.contains('\n'))
}

#[cfg(windows)]
fn list_distros_blocking() -> Result<Vec<WslDistro>, String> {
    let out = run_wsl(&["--list", "--verbose"])?;
    let mut distros = Vec::new();
    for raw in out.lines().skip(1) {
        let line = raw.trim();
        if line.is_empty() {
            continue;
        }
        let default = line.starts_with('*');
        let line = line.trim_start_matches('*').trim();
        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() < 3 {
            continue;
        }
        // The VERSION column is a bare integer. Requiring it filters out
        // console noise that `--list` can pick up (a `[  OK  ] Started
        // cron.service - Regular background program processing daemon.` line
        // splits into more than three fields and would otherwise register as a
        // distro). Checking VERSION rather than STATE keeps this locale-safe:
        // WSL translates the state words, it does not translate the number.
        if parts[parts.len() - 1].parse::<u32>().is_err() {
            continue;
        }
        let state_idx = parts.len() - 2;
        let name = parts[..state_idx].join(" ");
        let state = parts[state_idx];
        distros.push(WslDistro {
            name,
            default,
            running: state.eq_ignore_ascii_case("Running"),
        });
    }
    Ok(distros)
}

#[tauri::command]
pub async fn wsl_list_distros() -> Result<Vec<WslDistro>, String> {
    #[cfg(not(windows))]
    {
        Ok(Vec::new())
    }
    #[cfg(windows)]
    {
        tauri::async_runtime::spawn_blocking(list_distros_blocking)
            .await
            .map_err(|e| e.to_string())?
    }
}

#[tauri::command]
pub async fn wsl_default_distro() -> Result<Option<String>, String> {
    #[cfg(not(windows))]
    {
        Ok(None)
    }
    #[cfg(windows)]
    {
        tauri::async_runtime::spawn_blocking(|| {
            let distros = list_distros_blocking()?;
            Ok(distros
                .iter()
                .find(|d| d.default)
                .map(|d| d.name.clone())
                .or_else(|| distros.first().map(|d| d.name.clone())))
        })
        .await
        .map_err(|e| e.to_string())?
    }
}

#[tauri::command]
pub async fn wsl_home(distro: String) -> Result<String, String> {
    // Spawns wsl.exe — seconds on a cold distro, so never on the main thread.
    crate::modules::heavy(move || wsl_home_blocking(distro)).await
}

/// Blocking body of `wsl_home`, for callers already off the main thread
/// (pty_open's spawn_blocking, shell_session_open's heavy closure).
pub fn wsl_home_blocking(distro: String) -> Result<String, String> {
    #[cfg(not(windows))]
    {
        let _ = distro;
        Err(coded(
            ErrorCode::WslUnavailable,
            "WSL is only available on Windows",
        ))
    }
    #[cfg(windows)]
    {
        let out = run_wsl_sh(&distro, &wsl_probe_script("\"$HOME\""))?;
        parse_wsl_probe_path(&out).ok_or_else(|| format!("could not resolve WSL home for {distro}"))
    }
}

#[cfg(windows)]
pub fn wsl_login_shell(distro: String) -> Result<String, String> {
    const SCRIPT: &str = r#"uid="$(id -u 2>/dev/null || printf '')"
entry=''
if [ -n "$uid" ] && command -v getent >/dev/null 2>&1; then
  entry="$(getent passwd "$uid" 2>/dev/null || true)"
fi
if [ -z "$entry" ] && [ -n "$uid" ] && [ -r /etc/passwd ]; then
  entry="$(awk -F: -v u="$uid" '$3 == u { print; exit }' /etc/passwd 2>/dev/null)"
fi
shell=''
if [ -n "$entry" ]; then
  shell="${entry##*:}"
fi
if [ -z "$shell" ] && [ -n "$SHELL" ]; then
  shell="$SHELL"
fi
if [ -z "$shell" ]; then
  shell=/bin/sh
fi
"#;

    let out = run_wsl_sh(
        &distro,
        &format!("{SCRIPT}\n{}", wsl_probe_script("\"$shell\"")),
    )?;
    // `/bin/sh` rather than an error: a distro whose passwd entry we cannot
    // read still deserves a working terminal, and `sh` always exists. What we
    // must never do is hand the spawn a value we failed to parse — that used
    // to become `--exec <kernel log line>`, which exits instantly and renders
    // as a blank terminal.
    Ok(parse_wsl_probe_path(&out).unwrap_or_else(|| {
        log::warn!("WSL login-shell probe for {distro} returned no usable value; using /bin/sh");
        "/bin/sh".to_string()
    }))
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn distro_validator_accepts_real_names() {
        assert!(is_safe_distro_name("Ubuntu"));
        assert!(is_safe_distro_name("Ubuntu-22.04"));
        assert!(is_safe_distro_name("Debian"));
        assert!(is_safe_distro_name("Alpine_3.18"));
        assert!(is_safe_distro_name("openSUSE-Tumbleweed"));
    }

    #[test]
    fn distro_validator_rejects_path_traversal() {
        assert!(!is_safe_distro_name(".."));
        assert!(!is_safe_distro_name("..\\..\\Windows"));
        assert!(!is_safe_distro_name("../foo"));
        assert!(!is_safe_distro_name("foo/bar"));
        assert!(!is_safe_distro_name("foo\\bar"));
        assert!(!is_safe_distro_name("foo..bar"));
    }

    #[test]
    fn distro_validator_rejects_special_chars() {
        assert!(!is_safe_distro_name("foo:bar"));
        assert!(!is_safe_distro_name("foo?bar"));
        assert!(!is_safe_distro_name("foo*bar"));
        assert!(!is_safe_distro_name("foo\0bar"));
        assert!(!is_safe_distro_name(""));
        assert!(!is_safe_distro_name(".hidden"));
    }

    #[test]
    fn wsl_path_to_unc_blocks_traversal_distro() {
        // Malicious distro name must produce a path that is_dir() will reject,
        // never escape the WSL share root.
        let p = wsl_path_to_unc("..\\..\\..\\Windows", "/etc/passwd");
        let s = p.to_string_lossy();
        assert!(s.contains("__nexis_invalid_distro__"), "got: {s}");
        assert!(!s.contains("\\..\\"), "got: {s}");
    }

    #[test]
    fn wsl_path_to_unc_accepts_valid_distro() {
        let p = wsl_path_to_unc("Ubuntu", "/etc/hosts");
        let s = p.to_string_lossy();
        assert!(!s.contains("__nexis_invalid_distro__"), "got: {s}");
    }

    #[test]
    fn resolve_path_keeps_local_paths_unchanged() {
        let path = r"C:\Users\vinicios\repo";
        assert_eq!(
            resolve_path(path, &WorkspaceEnv::Local),
            PathBuf::from(path)
        );
    }

    #[test]
    fn resolve_path_heals_mangled_verbatim_prefix() {
        // Pitfall #23: "//?/C:/…" is a `\\?\` verbatim path with its
        // backslashes flipped. As-is, Windows parses it as a UNC path to
        // server "?" and every canonicalize fails with os error 3; healing
        // strips the prefix and leaves an ordinary absolute path.
        assert_eq!(
            resolve_path("//?/C:/Users/vinicios/repo", &WorkspaceEnv::Local),
            PathBuf::from("C:/Users/vinicios/repo")
        );
    }

    #[test]
    fn canonical_to_frontend_strips_verbatim_prefix() {
        // The exact shape that poisoned stored workspaces before pitfall #23.
        assert_eq!(
            canonical_to_frontend(PathBuf::from(r"\\?\C:\Users\vinicios\repo")),
            "C:/Users/vinicios/repo"
        );
        // Off-Windows (and already-clean) input passes through unchanged.
        assert_eq!(
            canonical_to_frontend(PathBuf::from("/home/vinicios/repo")),
            "/home/vinicios/repo"
        );
    }

    #[test]
    fn resolve_path_maps_wsl_paths_to_host() {
        let workspace = WorkspaceEnv::Wsl {
            distro: "Ubuntu".into(),
        };
        assert_eq!(
            resolve_path("/home/vinicios/repo", &workspace),
            wsl_path_to_host("Ubuntu", "/home/vinicios/repo")
        );
    }

    #[test]
    fn wsl_drvfs_root_maps_to_windows_drive() {
        assert_eq!(wsl_drvfs_to_windows("/mnt/c"), Some(PathBuf::from(r"C:\")));
    }

    #[test]
    fn wsl_drvfs_child_maps_to_windows_drive() {
        assert_eq!(
            wsl_drvfs_to_windows("/mnt/d/Users/vinicios/repo"),
            Some(PathBuf::from(r"D:\Users\vinicios\repo"))
        );
    }

    #[test]
    fn wsl_drvfs_rejects_non_drive_mounts() {
        assert_eq!(wsl_drvfs_to_windows("/mnt/wsl"), None);
        assert_eq!(wsl_drvfs_to_windows("/home/vinicios"), None);
    }

    // ── wsl_path_to_host: POSIX (distro) path → Windows host path ─────────

    #[test]
    fn wsl_path_to_host_maps_drvfs_children_to_the_native_drive() {
        // /mnt/<drive> is drvfs-backed Windows storage; the UNC share can
        // return "Access is denied" for it, so the native drive path wins.
        // The drvfs branch short-circuits before any filesystem probe, so
        // this is deterministic without a live distro.
        assert_eq!(
            wsl_path_to_host("Ubuntu", "/mnt/c/Users/ryan/repo"),
            PathBuf::from(r"C:\Users\ryan\repo")
        );
        assert_eq!(
            wsl_path_to_host("Ubuntu", "/mnt/e/projects"),
            PathBuf::from(r"E:\projects")
        );
    }

    #[test]
    fn wsl_path_to_host_maps_drvfs_root_to_drive_root() {
        assert_eq!(wsl_path_to_host("Ubuntu", "/mnt/d"), PathBuf::from(r"D:\"));
    }

    #[test]
    fn wsl_path_to_host_sends_linux_paths_to_a_wsl_unc_share() {
        let p = wsl_path_to_host("NoSuchDistroAnywhere", "/home/ryan/repo");
        let s = p.to_string_lossy();
        // Which share wins depends on whether the distro is installed here;
        // either form is correct, a POSIX path leaking through is not.
        assert!(
            s.starts_with(r"\\wsl.localhost\NoSuchDistroAnywhere\")
                || s.starts_with(r"\\wsl$\NoSuchDistroAnywhere\"),
            "got: {s}"
        );
    }

    #[test]
    fn resolve_path_wsl_posix_resolves_like_the_host_mapping() {
        let ws = WorkspaceEnv::Wsl {
            distro: "Ubuntu".into(),
        };
        // drvfs child: native drive, deterministically.
        assert_eq!(
            resolve_path("/mnt/c/Users/ryan/x", &ws),
            PathBuf::from(r"C:\Users\ryan\x")
        );
        // Pure Linux path: lands on one of the two WSL shares, never /mnt.
        let p = resolve_path("/home/ryan/x", &ws);
        let s = p.to_string_lossy();
        assert!(
            s.starts_with(r"\\wsl.localhost\Ubuntu\") || s.starts_with(r"\\wsl$\Ubuntu\"),
            "got: {s}"
        );
    }

    // ── decode_command_output: wsl.exe speaks UTF-16LE ─────────────────────

    #[test]
    fn decode_command_output_reads_utf16le_bom() {
        let mut bytes = vec![0xFF, 0xFE];
        bytes.extend("Ubuntu-22.04".encode_utf16().flat_map(u16::to_le_bytes));
        assert_eq!(decode_command_output(&bytes), "Ubuntu-22.04");
    }

    #[test]
    fn decode_command_output_heuristically_detects_bomless_utf16le() {
        // `wsl --list` output has no BOM; the NUL-in-every-odd-byte shape is
        // what the heuristic keys on.
        let bytes: Vec<u8> = "Stopped"
            .encode_utf16()
            .flat_map(u16::to_le_bytes)
            .collect();
        assert_eq!(decode_command_output(&bytes), "Stopped");
    }

    #[test]
    fn decode_command_output_passes_plain_utf8_through() {
        assert_eq!(decode_command_output(b"/usr/bin/zsh"), "/usr/bin/zsh");
        assert_eq!(
            decode_command_output(b"line1\r\nline2\r\n"),
            "line1\r\nline2\r\n"
        );
    }

    #[test]
    fn decode_command_output_is_lossy_not_fatal_on_invalid_utf8() {
        // 0xC3 followed by 0x28 is an invalid UTF-8 sequence; from_utf8_lossy
        // must substitute U+FFFD for just the bad byte rather than erroring
        // or dropping output (pitfall #13's contract, applied to WSL output).
        assert_eq!(
            decode_command_output(&[0x68, 0xC3, 0x28, 0x69]),
            "h\u{FFFD}(i"
        );
    }

    #[test]
    fn looks_utf16le_rejects_odd_length_and_short_input() {
        assert!(!looks_utf16le(&[0x61, 0x00, 0x62]));
        assert!(!looks_utf16le(&[0x61, 0x00]));
        assert!(!looks_utf16le(b"ok"));
    }
}

#[cfg(test)]
mod auth_tests {
    use super::*;
    use std::env;
    use std::fs;

    fn tempdir(label: &str) -> PathBuf {
        let mut p = env::temp_dir();
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        p.push(format!("nexis-auth-{label}-{nanos}-{}", std::process::id()));
        fs::create_dir_all(&p).expect("create tempdir");
        fs::canonicalize(&p).expect("canonicalize tempdir")
    }

    #[test]
    fn authorize_spawn_cwd_accepts_none() {
        let reg = WorkspaceRegistry::default();
        assert!(authorize_spawn_cwd(&reg, None, &WorkspaceEnv::Local)
            .unwrap()
            .is_none());
    }

    #[test]
    fn authorize_spawn_cwd_accepts_empty_string() {
        let reg = WorkspaceRegistry::default();
        assert!(authorize_spawn_cwd(&reg, Some("   "), &WorkspaceEnv::Local)
            .unwrap()
            .is_none());
    }

    #[test]
    fn authorize_spawn_cwd_accepts_authorized_path() {
        let dir = tempdir("ok");
        let reg = WorkspaceRegistry::default();
        reg.authorize(&dir).expect("authorize root");
        let s = dir.to_string_lossy().into_owned();
        let resolved = authorize_spawn_cwd(&reg, Some(&s), &WorkspaceEnv::Local)
            .expect("authorized")
            .expect("returned canonical");
        assert_eq!(resolved, dir);
    }

    #[test]
    fn authorize_spawn_cwd_accepts_subdir_of_authorized_root() {
        let root = tempdir("subroot");
        let sub = root.join("inside");
        fs::create_dir_all(&sub).expect("subdir");
        let canonical_sub = fs::canonicalize(&sub).expect("canon sub");
        let reg = WorkspaceRegistry::default();
        reg.authorize(&root).expect("authorize root");
        let s = canonical_sub.to_string_lossy().into_owned();
        let resolved = authorize_spawn_cwd(&reg, Some(&s), &WorkspaceEnv::Local)
            .expect("subdir authorized")
            .expect("returned canonical");
        assert_eq!(resolved, canonical_sub);
    }

    #[test]
    fn authorize_spawn_cwd_rejects_unauthorized_path() {
        let allowed = tempdir("allowed");
        let foreign = tempdir("foreign");
        let reg = WorkspaceRegistry::default();
        reg.authorize(&allowed).expect("authorize root");
        let s = foreign.to_string_lossy().into_owned();
        let err = authorize_spawn_cwd(&reg, Some(&s), &WorkspaceEnv::Local)
            .expect_err("should reject unauthorized cwd");
        assert!(err.contains("outside"), "got: {err}");
    }

    #[test]
    fn authorize_spawn_cwd_rejects_missing_path() {
        let mut missing = env::temp_dir();
        missing.push(format!(
            "nexis-missing-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        ));
        let reg = WorkspaceRegistry::default();
        let s = missing.to_string_lossy().into_owned();
        let err = authorize_spawn_cwd(&reg, Some(&s), &WorkspaceEnv::Local)
            .expect_err("should reject missing path");
        assert!(err.contains("cwd not accessible"), "got: {err}");
        // The error must name the path — "os error 3" alone is undiagnosable.
        assert!(err.contains(&s), "got: {err}");
    }

    // Windows-only: the verbatim prefix this heals is an artifact of
    // Windows `canonicalize`, and `resolve_path`'s healing of it is
    // itself cfg(windows). Elsewhere canonicalize returns a plain path,
    // so the precondition below cannot hold.
    #[test]
    #[cfg(windows)]
    fn authorize_spawn_cwd_heals_mangled_verbatim_prefix() {
        // Pitfall #23 end-to-end: `fs::canonicalize` returns `\\?\`-prefixed
        // paths, so slash-flipping them (as the frontend does) produces exactly
        // this poisoned form. It must still resolve to the real directory.
        let dir = tempdir("verbatim");
        let reg = WorkspaceRegistry::default();
        reg.authorize(&dir).expect("authorize root");
        let poisoned = dir.to_string_lossy().replace('\\', "/");
        assert!(
            poisoned.starts_with("//?/"),
            "precondition: canonicalize stopped returning verbatim paths: {poisoned}"
        );
        let resolved = authorize_spawn_cwd(&reg, Some(&poisoned), &WorkspaceEnv::Local)
            .expect("mangled verbatim cwd must heal")
            .expect("returned canonical");
        assert_eq!(resolved, dir);
    }

    #[test]
    fn authorize_spawn_cwd_blocks_symlink_escape() {
        let allowed = tempdir("symroot");
        let outside = tempdir("symtarget");
        let link = allowed.join("escape");
        #[cfg(unix)]
        std::os::unix::fs::symlink(&outside, &link).expect("symlink");
        #[cfg(windows)]
        std::os::windows::fs::symlink_dir(&outside, &link).expect("symlink");
        let reg = WorkspaceRegistry::default();
        reg.authorize(&allowed).expect("authorize root");
        let s = link.to_string_lossy().into_owned();
        let err = authorize_spawn_cwd(&reg, Some(&s), &WorkspaceEnv::Local)
            .expect_err("symlink-escape must be rejected");
        assert!(err.contains("outside"), "got: {err}");
    }
}

// Pure tests for the prefix-matching heart of the sandbox. These don't touch
// the filesystem (they insert synthetic roots directly), so they run fast and
// deterministically on every platform — no canonicalize, no symlink privilege.
#[cfg(test)]
mod registry_authorization_tests {
    use super::*;

    /// Build a registry seeded with synthetic in-memory roots, bypassing the
    /// `authorize()` path which would otherwise canonicalize against a real
    /// directory. Accessible because this is a child module of `workspace`.
    fn registry_with_roots(roots: &[&str]) -> WorkspaceRegistry {
        let reg = WorkspaceRegistry::default();
        {
            let mut set = reg.roots.lock().expect("lock roots");
            for r in roots {
                set.insert(PathBuf::from(r));
            }
        }
        reg
    }

    #[test]
    fn accepts_root_and_descendants() {
        let reg = registry_with_roots(&["/ws/project"]);
        assert!(reg.is_authorized(Path::new("/ws/project")));
        assert!(reg.is_authorized(Path::new("/ws/project/src")));
        assert!(reg.is_authorized(Path::new("/ws/project/src/main.rs")));
    }

    #[test]
    fn rejects_string_prefix_sibling() {
        // The classic sandbox escape: a sibling whose name merely shares a
        // *string* prefix with the root must NOT be authorized. This is the
        // regression guard against ever swapping `Path::starts_with`
        // (component-wise) for a naive `str::starts_with`.
        let reg = registry_with_roots(&["/ws/project"]);
        assert!(!reg.is_authorized(Path::new("/ws/project-evil")));
        assert!(!reg.is_authorized(Path::new("/ws/projectXYZ")));
        assert!(!reg.is_authorized(Path::new("/ws/project.bak")));
    }

    #[test]
    fn rejects_ancestor_and_unrelated() {
        let reg = registry_with_roots(&["/ws/project"]);
        assert!(!reg.is_authorized(Path::new("/ws"))); // ancestor of the root
        assert!(!reg.is_authorized(Path::new("/"))); // filesystem root
        assert!(!reg.is_authorized(Path::new("/other/place")));
    }

    #[test]
    fn empty_registry_authorizes_nothing() {
        let reg = WorkspaceRegistry::default();
        assert!(!reg.is_authorized(Path::new("/ws/project")));
        assert!(!reg.is_authorized(Path::new("/")));
    }

    #[test]
    fn matches_any_of_multiple_roots() {
        let reg = registry_with_roots(&["/a/one", "/b/two"]);
        assert!(reg.is_authorized(Path::new("/a/one/x")));
        assert!(reg.is_authorized(Path::new("/b/two")));
        assert!(!reg.is_authorized(Path::new("/c/three")));
        // String-prefix sibling of an authorized root is still rejected.
        assert!(!reg.is_authorized(Path::new("/a/oneself")));
    }

    struct Rng(u64);
    impl Rng {
        fn next_u64(&mut self) -> u64 {
            let mut x = self.0;
            x ^= x << 13;
            x ^= x >> 7;
            x ^= x << 17;
            self.0 = x;
            x
        }
    }

    /// Reference: is `target` equal to, or a component-wise descendant of,
    /// `root`? Independent of `Path::starts_with` so the fuzz test actually
    /// cross-checks the implementation rather than restating it.
    fn component_descendant_or_equal(target: &Path, root: &Path) -> bool {
        let t: Vec<_> = target.components().collect();
        let r: Vec<_> = root.components().collect();
        r.len() <= t.len() && r.iter().zip(t.iter()).all(|(a, b)| a == b)
    }

    #[test]
    fn fuzz_is_authorized_matches_component_reference() {
        const SEGMENTS: &[&str] = &["a", "ab", "abc", "b", "project", "project-evil", "x"];
        let mut rng = Rng(0x1234_5678_9ABC_DEF0);

        let build = |rng: &mut Rng, n: usize| -> String {
            let mut s = String::from("/");
            for i in 0..n {
                if i > 0 {
                    s.push('/');
                }
                s.push_str(SEGMENTS[(rng.next_u64() as usize) % SEGMENTS.len()]);
            }
            s
        };

        for _ in 0..5_000 {
            let root_len = 1 + (rng.next_u64() as usize) % 3;
            let root = build(&mut rng, root_len);
            let target_len = (rng.next_u64() as usize) % 5;
            let target = build(&mut rng, target_len);
            let reg = registry_with_roots(&[root.as_str()]);
            let got = reg.is_authorized(Path::new(&target));
            let want = component_descendant_or_equal(Path::new(&target), Path::new(&root));
            assert_eq!(got, want, "root={root} target={target}");
        }
    }
}

#[cfg(test)]
mod probe_tests {
    use super::*;

    /// Verbatim tail of a real cold-start capture (Ubuntu 26.04, systemd 259.5,
    /// `debug` on the kernel command line). The load-bearing detail is the
    /// ordering: kernel printk and WSL's own userspace logging keep arriving
    /// *after* `graphical.target`, which is the point the probe's `printf`
    /// runs. Reading the last non-empty line returns the t=7.36s error line.
    const BOOT_TAIL: &str = "\
[  OK  ] Reached target multi-user.target - Multi-User System.
[  OK  ] Reached target graphical.target - Graphical Interface.
[    4.189662] hv_balloon: Cold memory discard hypercall failed with status 1a00000005
[    4.656259] misc dxg: dxgk: dxgkio_is_feature_enabled: Ioctl failed: -22
CheckConnection: v4 succeeded
[    7.367566] WSL (194) ERROR: CheckConnection: getaddrinfo() failed: -5
";

    fn wrap(value: &str) -> String {
        format!("{WSL_PROBE_OPEN}{value}{WSL_PROBE_CLOSE}")
    }

    #[test]
    fn reads_a_clean_answer() {
        assert_eq!(
            parse_wsl_probe(&wrap("/home/ryan")).as_deref(),
            Some("/home/ryan")
        );
    }

    #[test]
    fn reads_an_answer_buried_in_a_boot_log() {
        let out = format!("{BOOT_TAIL}{}", wrap("/home/ryan"));
        assert_eq!(parse_wsl_probe_path(&out).as_deref(), Some("/home/ryan"));
    }

    /// The regression this whole change exists for. printk that lands after the
    /// probe's `printf` used to become the answer, and `wsl_home`'s answer is
    /// what the workspace switch resets the terminal's cwd to.
    #[test]
    fn printk_after_the_answer_does_not_become_the_answer() {
        let out = format!("{BOOT_TAIL}{}{BOOT_TAIL}", wrap("/home/ryan"));
        assert_eq!(parse_wsl_probe_path(&out).as_deref(), Some("/home/ryan"));
    }

    /// `printf %s` emits no trailing newline, so the answer can be spliced onto
    /// an unterminated console line on either side.
    #[test]
    fn answer_glued_to_surrounding_console_lines() {
        let out = format!(
            "[    4.656259] misc dxg: dxgk: dxgkio_is_feature_enabled: Ioctl failed: -22{}[    7.367566] WSL (194) ERROR",
            wrap("/usr/bin/zsh")
        );
        assert_eq!(parse_wsl_probe_path(&out).as_deref(), Some("/usr/bin/zsh"));
    }

    #[test]
    fn a_boot_log_with_no_answer_in_it_parses_to_nothing() {
        assert_eq!(parse_wsl_probe(BOOT_TAIL), None);
        assert_eq!(parse_wsl_probe_path(BOOT_TAIL), None);
    }

    #[test]
    fn an_empty_answer_parses_to_nothing() {
        assert_eq!(parse_wsl_probe(&wrap("")), None);
        assert_eq!(parse_wsl_probe(&wrap("   \n  ")), None);
    }

    /// Second, independent guard: every probe asks for a path, and nothing in a
    /// boot log starts with `/`.
    #[test]
    fn a_non_absolute_answer_is_refused_as_a_path() {
        assert_eq!(
            parse_wsl_probe(&wrap("[    7.367566] WSL (194) ERROR")).as_deref(),
            Some("[    7.367566] WSL (194) ERROR")
        );
        assert_eq!(
            parse_wsl_probe_path(&wrap("[    7.367566] WSL (194) ERROR")),
            None
        );
        assert_eq!(parse_wsl_probe_path(&wrap("C:\\Users\\Ryan")), None);
    }

    #[test]
    fn a_multiline_answer_is_refused_as_a_path() {
        assert_eq!(parse_wsl_probe_path(&wrap("/home/ryan\n/etc")), None);
    }

    /// First-open to last-close, so a value carrying a marker-like substring
    /// comes back whole rather than truncated.
    #[test]
    fn an_answer_containing_a_marker_is_not_truncated() {
        let value = format!("/home/{WSL_PROBE_CLOSE}dir");
        assert_eq!(
            parse_wsl_probe_path(&wrap(&value)).as_deref(),
            Some(value.as_str())
        );
    }

    #[test]
    fn script_builder_and_parser_agree() {
        let script = wsl_probe_script("\"$HOME\"");
        assert!(script.starts_with("printf '"));
        assert!(script.contains(WSL_PROBE_OPEN));
        assert!(script.contains(WSL_PROBE_CLOSE));
        assert!(script.ends_with(" \"$HOME\""));
        // No quote in the sentinels: the script wraps them in single quotes.
        assert!(!WSL_PROBE_OPEN.contains('\'') && !WSL_PROBE_CLOSE.contains('\''));
        // No `%` either, or printf would read it as a conversion.
        assert!(!WSL_PROBE_OPEN.contains('%') && !WSL_PROBE_CLOSE.contains('%'));
    }
}
