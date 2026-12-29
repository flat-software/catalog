//! Single zero-dependency (`std`-only) Rust helper for the `com.canva.Affinity` Flatpak.
//!
//! Dispatches by `argv[0]` basename:
//! - `apply_extra`: Runs inside Flatpak's offline `apply_extra` sandbox (`FLATPAK_RUN_FLAG_NO_PROC`)
//!   in `/app/extra`. Statically unpacks Microsoft .NET Framework 4.8 (1,649 files + 273 dirs +
//!   2 SHA-256-verified WinRT facades), extracts Affinity 3 MSIX via `/app/libexec/7z`, overlays
//!   `vkd3d-proton` + `AffinityOnLinuxLoader`, and deletes all raw installers and temp directories.
//! - `affinity`: Serializes startup via `flock`, detects cold launch vs. warm handoff via a shared
//!   session lock, refreshes the Wine prefix (atomic `system.reg`/`userdef.reg` replace, surgical
//!   `user.reg` merge preserving all user keys, symlink refresh, read-only updater block), sets
//!   Vulkan/vkd3d-proton/NVIDIA environment variables, launches `affinity-on-linux.exe`, and keeps
//!   the Flatpak PID namespace alive via `exec wineserver -w` when owning the local Wine session.

use std::collections::HashMap;
use std::env;
use std::ffi::{OsStr, OsString};
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read};
use std::os::unix::fs::{symlink, PermissionsExt};
use std::os::unix::io::AsRawFd;
use std::os::unix::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{self, Command};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

const TEMPLATE_DIR: &str = "/app/share/prefix-template";
const OVERLAY_DIR: &str = "/app/share/affinity-overlay";
const FILEMAP_PATH: &str = "/app/share/affinity/dotnet48-filemap.tsv";
const EXTRA_DIR: &str = "/app/extra";
const EXTRA_DOTNET_DIR: &str = "/app/extra/dotnet48";
const EXTRA_AFFINITY_DIR: &str = "/app/extra/affinity";
const SEVENZ_BIN: &str = "/app/libexec/7z";
const CABEXTRACT_BIN: &str = "/app/bin/cabextract";
const WINE_BIN: &str = "/app/wine/bin/wine";
const WINESERVER_BIN: &str = "/app/wine/bin/wineserver";
const WINE_BIN_DIR: &str = "/app/wine/bin";
const DOTNET40_EXE: &str = "dotNetFx40_Full_x86_x64.exe";
const NDP48_EXE: &str = "NDP48-x86-x64-AllOS-ENU.exe";
const NDP48_WIN10_CAB: &str = "x64-Windows10.0-KB4486153-x64.cab";
const AFFINITY_MSIX_PREFERRED: &str = "Affinity.msix";

const LOCK_SH: i32 = 1;
const LOCK_EX: i32 = 2;
const LOCK_NB: i32 = 4;
const LOCK_UN: i32 = 8;
const F_SETFD: i32 = 2;

extern "C" {
    fn flock(fd: i32, operation: i32) -> i32;
    fn fcntl(fd: i32, cmd: i32, ...) -> i32;
}

/// Required HKCU sections and key/value pairs merged surgically into `user.reg` on every cold launch.
/// All other user sections and keys (Affinity preferences, Canva login state, custom DPI, etc.)
/// are preserved untouched.
const REQUIRED_USER_REG: &[(&str, &[(&str, &str)])] = &[
    ("Software\\\\Wine\\\\Drivers", &[("Graphics", "\"x11,wayland\"")]),
    ("Software\\\\Wine\\\\Direct3D", &[("renderer", "\"vulkan\"")]),
    (
        "Software\\\\Wine\\\\X11 Driver",
        &[("Decorated", "\"Y\""), ("Managed", "\"Y\"")],
    ),
    (
        "Software\\\\Wine\\\\DllOverrides",
        &[
            ("*mscoree", "\"native\""),
            ("d3d12", "\"native,builtin\""),
            ("d3d12core", "\"native,builtin\""),
            ("concrt140", "\"native,builtin\""),
            ("msvcp140", "\"native,builtin\""),
            ("msvcp140_1", "\"native,builtin\""),
            ("msvcp140_2", "\"native,builtin\""),
            ("msvcp140_atomic_wait", "\"native,builtin\""),
            ("msvcp140_codecvt_ids", "\"native,builtin\""),
            ("vccorlib140", "\"native,builtin\""),
            ("vcruntime140", "\"native,builtin\""),
            ("vcruntime140_1", "\"native,builtin\""),
            ("vcruntime140_threads", "\"native,builtin\""),
        ],
    ),
    (
        "Software\\\\Wine\\\\Fonts\\\\Replacements",
        &[
            ("Arial", "\"Liberation Sans\""),
            ("Segoe UI", "\"Liberation Sans\""),
            ("Tahoma", "\"Liberation Sans\""),
            ("Verdana", "\"Liberation Sans\""),
            ("Microsoft Sans Serif", "\"Liberation Sans\""),
            ("MS Shell Dlg", "\"Liberation Sans\""),
            ("MS Shell Dlg 2", "\"Liberation Sans\""),
            ("Calibri", "\"Carlito\""),
            ("Cambria", "\"Caladea\""),
            ("Times New Roman", "\"Liberation Serif\""),
            ("Courier New", "\"Liberation Mono\""),
            ("Georgia", "\"Liberation Serif\""),
            ("Trebuchet MS", "\"Liberation Sans\""),
        ],
    ),
];

fn main() {
    let args: Vec<OsString> = env::args_os().collect();
    let invoked_as = args
        .first()
        .and_then(|s| Path::new(s).file_name())
        .and_then(|s| s.to_str())
        .unwrap_or("affinity");

    let exit_code = if invoked_as == "apply_extra" {
        match run_apply_extra() {
            Ok(()) => 0,
            Err(err) => {
                eprintln!("[apply_extra] ERROR: {err}");
                1
            }
        }
    } else {
        match run_launcher(&args[1..]) {
            Ok(code) => code,
            Err(err) => {
                eprintln!("[affinity] ERROR: {err}");
                1
            }
        }
    };

    process::exit(exit_code);
}

// ============================================================================
// apply_extra mode: Offline static .NET 4.8 + Affinity MSIX + overlay setup
// ============================================================================

#[derive(Debug, Default, PartialEq, Eq)]
struct FileMap {
    core40: Vec<(String, String)>,
    full48: Vec<(String, String)>,
    empty_dirs: Vec<String>,
    winrt: Vec<(String, String)>,
}

fn parse_filemap_tsv(content: &str) -> Result<FileMap, String> {
    let mut map = FileMap::default();
    for (idx, raw_line) in content.lines().enumerate() {
        let line = raw_line.trim_end_matches('\r');
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let cols: Vec<&str> = line.split('\t').collect();
        match cols.as_slice() {
            ["core40", key, dest] => map.core40.push(((*key).to_string(), (*dest).to_string())),
            ["full48", key, dest] => map.full48.push(((*key).to_string(), (*dest).to_string())),
            ["empty_dir", dir] => map.empty_dirs.push((*dir).to_string()),
            ["winrt", name, sha] => map.winrt.push(((*name).to_string(), (*sha).to_string())),
            ["symlink", _] => {} // Consumed by build-prefix-template.sh at build time
            _ => {
                return Err(format!(
                    "Malformed filemap TSV at line {}: {:?}",
                    idx + 1,
                    line
                ));
            }
        }
    }
    Ok(map)
}

struct CleanupGuard {
    paths: Vec<PathBuf>,
}

impl Drop for CleanupGuard {
    fn drop(&mut self) {
        for p in &self.paths {
            let _ = fs::remove_dir_all(p);
        }
    }
}

fn run_cmd(program: &str, args: &[OsString], tmpdir: &Path, allow_rc1: bool) -> Result<(), String> {
    let output = Command::new(program)
        .args(args)
        .env("TMPDIR", tmpdir)
        .output()
        .map_err(|e| format!("Failed to spawn {program}: {e}"))?;
    let code = output.status.code().unwrap_or(-1);
    if code != 0 && !(allow_rc1 && code == 1) {
        let stdout = String::from_utf8_lossy(&output.stdout);
        let stderr = String::from_utf8_lossy(&output.stderr);
        let out_tail = tail_str(&stdout, 500);
        let err_tail = tail_str(&stderr, 500);
        return Err(format!(
            "Command failed (rc={code}): {program} {args:?}\nSTDOUT: {out_tail}\nSTDERR: {err_tail}"
        ));
    }
    Ok(())
}

fn tail_str(s: &str, max_bytes: usize) -> &str {
    if s.len() <= max_bytes {
        return s;
    }
    let mut start = s.len() - max_bytes;
    while !s.is_char_boundary(start) && start < s.len() {
        start += 1;
    }
    &s[start..]
}

fn extract_cab(cab_path: &Path, dest_dir: &Path, tmpdir: &Path) -> Result<HashMap<String, PathBuf>, String> {
    fs::create_dir_all(dest_dir)
        .map_err(|e| format!("Failed to create {}: {e}", dest_dir.display()))?;
    run_cmd(
        CABEXTRACT_BIN,
        &[
            OsString::from("-q"),
            OsString::from("-d"),
            dest_dir.as_os_str().to_os_string(),
            cab_path.as_os_str().to_os_string(),
        ],
        tmpdir,
        false,
    )?;

    let mut index = HashMap::new();
    let entries = fs::read_dir(dest_dir)
        .map_err(|e| format!("Failed to read {}: {e}", dest_dir.display()))?;
    for entry in entries {
        let entry = entry.map_err(|e| format!("Dir entry error: {e}"))?;
        let path = entry.path();
        if path.is_file() {
            if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                index.insert(name.to_string(), path.clone());
                index.insert(name.to_ascii_lowercase(), path);
            }
        }
    }
    Ok(index)
}

fn place_file(src: &Path, dst: &Path) -> Result<(), String> {
    if let Some(parent) = dst.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create parent {}: {e}", parent.display()))?;
    }
    // Same-filesystem rename avoids doubling peak disk usage; fall back to copy if needed.
    if fs::rename(src, dst).is_err() {
        fs::copy(src, dst).map_err(|e| {
            format!(
                "Failed to copy {} -> {}: {e}",
                src.display(),
                dst.display()
            )
        })?;
    }
    Ok(())
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    fs::create_dir_all(dst).map_err(|e| format!("Failed to create {}: {e}", dst.display()))?;
    let entries = fs::read_dir(src)
        .map_err(|e| format!("Failed to read directory {}: {e}", src.display()))?;
    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read dir entry: {e}"))?;
        let src_path = entry.path();
        let dst_path = dst.join(entry.file_name());
        let ftype = entry
            .file_type()
            .map_err(|e| format!("Failed to stat {}: {e}", src_path.display()))?;
        if ftype.is_dir() {
            copy_dir_recursive(&src_path, &dst_path)?;
        } else if ftype.is_symlink() {
            let target = fs::read_link(&src_path)
                .map_err(|e| format!("Failed to readlink {}: {e}", src_path.display()))?;
            let _ = fs::remove_file(&dst_path);
            symlink(&target, &dst_path)
                .map_err(|e| format!("Failed to symlink {}: {e}", dst_path.display()))?;
        } else {
            fs::copy(&src_path, &dst_path).map_err(|e| {
                format!(
                    "Failed to copy {} -> {}: {e}",
                    src_path.display(),
                    dst_path.display()
                )
            })?;
            if let Ok(meta) = fs::metadata(&src_path) {
                let _ = fs::set_permissions(&dst_path, meta.permissions());
            }
        }
    }
    Ok(())
}

fn find_msix_archive(extra_dir: &Path) -> Result<PathBuf, String> {
    let preferred = extra_dir.join(AFFINITY_MSIX_PREFERRED);
    if preferred.is_file() {
        return Ok(preferred);
    }
    let entries = fs::read_dir(extra_dir)
        .map_err(|e| format!("Failed to read {}: {e}", extra_dir.display()))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_file() {
            if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                if ext.eq_ignore_ascii_case("msix") {
                    return Ok(path);
                }
            }
        }
    }
    Err(format!("No Affinity .msix archive found in {}", extra_dir.display()))
}

fn run_apply_extra() -> Result<(), String> {
    let start = Instant::now();
    let extra = Path::new(EXTRA_DIR);
    let tmp_dir = extra.join(".tmp");
    let msix_unpack = extra.join(".msix-unpack");
    let _cleanup = CleanupGuard {
        paths: vec![tmp_dir.clone(), msix_unpack.clone()],
    };

    fs::create_dir_all(&tmp_dir)
        .map_err(|e| format!("Failed to create {}: {e}", tmp_dir.display()))?;

    println!("[apply_extra] Unpacking Microsoft .NET Framework 4.8 statically (zero Wine)...");
    let fmap_raw = fs::read_to_string(FILEMAP_PATH)
        .map_err(|e| format!("Failed to read {FILEMAP_PATH}: {e}"))?;
    let fmap = parse_filemap_tsv(&fmap_raw)?;
    let out_dotnet = Path::new(EXTRA_DOTNET_DIR);
    fs::create_dir_all(out_dotnet)
        .map_err(|e| format!("Failed to create {}: {e}", out_dotnet.display()))?;

    let mut missing: Vec<String> = Vec::new();
    let mut c40_placed: usize = 0;
    let mut f48_placed: usize = 0;
    let mut empty_created: usize = 0;
    let mut winrt_placed: usize = 0;

    // 1. Core40 shims from dotNetFx40_Full_x86_x64.exe
    let dotnet40_path = extra.join(DOTNET40_EXE);
    let d40 = tmp_dir.join("fx40");
    fs::create_dir_all(&d40).map_err(|e| format!("Failed to create {}: {e}", d40.display()))?;
    run_cmd(
        SEVENZ_BIN,
        &[
            OsString::from("e"),
            OsString::from("-y"),
            OsString::from(format!("-o{}", d40.display())),
            dotnet40_path.as_os_str().to_os_string(),
            OsString::from("netfx_Core.mzz"),
        ],
        &tmp_dir,
        true,
    )?;
    let cab40 = extract_cab(&d40.join("netfx_Core.mzz"), &d40.join("cab"), &tmp_dir)?;
    for (fkey, rel_dest) in &fmap.core40 {
        let src = cab40
            .get(fkey)
            .or_else(|| cab40.get(&fkey.to_ascii_lowercase()));
        match src {
            Some(src_path) => {
                place_file(src_path, &out_dotnet.join(rel_dest))?;
                c40_placed += 1;
            }
            None => missing.push(format!("core40:{fkey}")),
        }
    }
    let _ = fs::remove_dir_all(&d40);
    let _ = fs::remove_file(&dotnet40_path);

    // 2. Full48 runtime + GAC + WinRT facades from NDP48-x86-x64-AllOS-ENU.exe
    let ndp48_path = extra.join(NDP48_EXE);
    let d48 = tmp_dir.join("fx48");
    fs::create_dir_all(&d48).map_err(|e| format!("Failed to create {}: {e}", d48.display()))?;
    run_cmd(
        SEVENZ_BIN,
        &[
            OsString::from("e"),
            OsString::from("-y"),
            OsString::from(format!("-o{}", d48.display())),
            ndp48_path.as_os_str().to_os_string(),
            OsString::from("netfx_Full.mzz"),
            OsString::from(NDP48_WIN10_CAB),
        ],
        &tmp_dir,
        true,
    )?;
    let _ = fs::remove_file(&ndp48_path);

    let cab48 = extract_cab(&d48.join("netfx_Full.mzz"), &d48.join("cab"), &tmp_dir)?;
    for (fkey, rel_dest) in &fmap.full48 {
        let src = cab48
            .get(fkey)
            .or_else(|| cab48.get(&fkey.to_ascii_lowercase()));
        match src {
            Some(src_path) => {
                place_file(src_path, &out_dotnet.join(rel_dest))?;
                f48_placed += 1;
            }
            None => missing.push(format!("full48:{fkey}")),
        }
    }
    let _ = fs::remove_dir_all(d48.join("cab"));
    let _ = fs::remove_file(d48.join("netfx_Full.mzz"));

    for rel_dir in &fmap.empty_dirs {
        let target = out_dotnet.join(rel_dir);
        if !target.exists() {
            fs::create_dir_all(&target)
                .map_err(|e| format!("Failed to create {}: {e}", target.display()))?;
            empty_created += 1;
        }
    }

    // 3. WinRT facade DLLs from x64-Windows10.0-KB4486153-x64.cab (SHA-256 verified)
    let winrt_out = d48.join("winrt");
    fs::create_dir_all(&winrt_out)
        .map_err(|e| format!("Failed to create {}: {e}", winrt_out.display()))?;
    let mut winrt_args: Vec<OsString> = vec![
        OsString::from("e"),
        OsString::from("-y"),
        OsString::from(format!("-o{}", winrt_out.display())),
        d48.join(NDP48_WIN10_CAB).as_os_str().to_os_string(),
    ];
    for (name, _) in &fmap.winrt {
        winrt_args.push(OsString::from(format!(
            "msil_{}_b77a5c561934e089_*/*",
            name.to_ascii_lowercase()
        )));
    }
    run_cmd(SEVENZ_BIN, &winrt_args, &tmp_dir, true)?;

    for (name, expected_sha) in &fmap.winrt {
        let src = winrt_out.join(format!("{}.dll", name.to_ascii_lowercase()));
        if !src.is_file() {
            return Err(format!(
                "Missing WinRT facade in {NDP48_WIN10_CAB}: {name}.dll"
            ));
        }
        let got_sha = sha256_file(&src)?;
        if !got_sha.eq_ignore_ascii_case(expected_sha) {
            return Err(format!(
                "SHA-256 mismatch for {name}.dll: got {got_sha}, expected {expected_sha}"
            ));
        }
        let dst = out_dotnet
            .join("windows/Microsoft.NET/assembly/GAC_MSIL")
            .join(name)
            .join("v4.0_4.0.0.0__b77a5c561934e089")
            .join(format!("{name}.dll"));
        place_file(&src, &dst)?;
        winrt_placed += 1;
    }
    let _ = fs::remove_dir_all(&d48);

    if !missing.is_empty() {
        let sample = missing.iter().take(10).cloned().collect::<Vec<_>>().join(", ");
        return Err(format!("Missing {} CAB file(s): [{sample}]", missing.len()));
    }

    println!(
        "[apply_extra] Static .NET 4.8 unpacked in {:.2}s: core40={}, full48={}, winrt={}, empty_dirs={}",
        start.elapsed().as_secs_f64(),
        c40_placed,
        f48_placed,
        winrt_placed,
        empty_created
    );

    // 4. Extract Affinity MSIX via /app/libexec/7z
    let msix_path = find_msix_archive(extra)?;
    println!(
        "[apply_extra] Unpacking Affinity MSIX ({})...",
        msix_path.file_name().unwrap_or_default().to_string_lossy()
    );
    fs::create_dir_all(&msix_unpack)
        .map_err(|e| format!("Failed to create {}: {e}", msix_unpack.display()))?;
    run_cmd(
        SEVENZ_BIN,
        &[
            OsString::from("x"),
            OsString::from("-y"),
            OsString::from(format!("-o{}", msix_unpack.display())),
            msix_path.as_os_str().to_os_string(),
            OsString::from("App/*"),
        ],
        &tmp_dir,
        false,
    )?;

    let aff_dest = Path::new(EXTRA_AFFINITY_DIR);
    if aff_dest.exists() {
        fs::remove_dir_all(aff_dest)
            .map_err(|e| format!("Failed to remove old {}: {e}", aff_dest.display()))?;
    }
    let unpacked_app = msix_unpack.join("App");
    if !unpacked_app.is_dir() {
        return Err(format!(
            "Expected App/ directory inside MSIX archive {}",
            msix_path.display()
        ));
    }
    fs::rename(&unpacked_app, aff_dest).map_err(|e| {
        format!(
            "Failed to move {} -> {}: {e}",
            unpacked_app.display(),
            aff_dest.display()
        )
    })?;
    let _ = fs::remove_file(&msix_path);

    // 5. Overlay vkd3d-proton + AffinityOnLinuxLoader
    println!("[apply_extra] Applying vkd3d-proton + AffinityOnLinuxLoader overlay...");
    copy_dir_recursive(Path::new(OVERLAY_DIR), aff_dest)?;

    println!(
        "[apply_extra] Done in {:.2}s! Affinity + .NET 4.8 ready in {EXTRA_DIR}.",
        start.elapsed().as_secs_f64()
    );
    Ok(())
}

// ============================================================================
// Launcher mode: prefix sync, surgical user.reg merge, NVIDIA detection, Wine
// ============================================================================

struct FlockGuard {
    file: File,
}

impl FlockGuard {
    fn lock_exclusive(path: &Path) -> Result<Self, String> {
        let file = OpenOptions::new()
            .create(true)
            .read(true)
            .write(true)
            .truncate(false)
            .open(path)
            .map_err(|e| format!("Failed to open lockfile {}: {e}", path.display()))?;
        flock_retry(file.as_raw_fd(), LOCK_EX)
            .map_err(|e| format!("Failed to acquire flock on {}: {e}", path.display()))?;
        Ok(Self { file })
    }
}

impl Drop for FlockGuard {
    fn drop(&mut self) {
        let _ = flock_retry(self.file.as_raw_fd(), LOCK_UN);
    }
}

fn flock_retry(fd: i32, op: i32) -> io::Result<()> {
    loop {
        let rc = unsafe { flock(fd, op) };
        if rc == 0 {
            return Ok(());
        }
        let err = io::Error::last_os_error();
        if err.kind() != io::ErrorKind::Interrupted {
            return Err(err);
        }
    }
}

/// Try to claim exclusive ownership of the session lock (non-blocking) to distinguish a cold
/// launch from a warm handoff (e.g. an `affinity://` OAuth callback from a second Flatpak
/// instance while the first instance's `wineserver` is active).
fn try_claim_cold_session(path: &Path) -> Result<Option<File>, String> {
    let file = OpenOptions::new()
        .create(true)
        .read(true)
        .write(true)
        .truncate(false)
        .open(path)
        .map_err(|e| format!("Failed to open session lock {}: {e}", path.display()))?;
    match flock_retry(file.as_raw_fd(), LOCK_EX | LOCK_NB) {
        Ok(()) => Ok(Some(file)),
        Err(e) if e.kind() == io::ErrorKind::WouldBlock => Ok(None),
        Err(e) => Err(format!(
            "Failed to probe session lock {}: {e}",
            path.display()
        )),
    }
}

fn atomic_copy(src: &Path, dst: &Path) -> Result<(), String> {
    let tmp = dst.with_extension("reg.tmp");
    fs::copy(src, &tmp).map_err(|e| format!("Failed to copy {} -> {}: {e}", src.display(), tmp.display()))?;
    fs::rename(&tmp, dst)
        .map_err(|e| format!("Failed to rename {} -> {}: {e}", tmp.display(), dst.display()))?;
    Ok(())
}

fn atomic_write(dst: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp = dst.with_extension("reg.tmp");
    fs::write(&tmp, bytes).map_err(|e| format!("Failed to write {}: {e}", tmp.display()))?;
    fs::rename(&tmp, dst)
        .map_err(|e| format!("Failed to rename {} -> {}: {e}", tmp.display(), dst.display()))?;
    Ok(())
}

fn force_symlink(target: &Path, link_path: &Path) -> Result<(), String> {
    if let Ok(meta) = fs::symlink_metadata(link_path) {
        if meta.file_type().is_dir() {
            fs::remove_dir_all(link_path)
                .map_err(|e| format!("Failed to remove dir {}: {e}", link_path.display()))?;
        } else {
            fs::remove_file(link_path)
                .map_err(|e| format!("Failed to remove {}: {e}", link_path.display()))?;
        }
    }
    symlink(target, link_path).map_err(|e| {
        format!(
            "Failed to symlink {} -> {}: {e}",
            link_path.display(),
            target.display()
        )
    })
}

fn set_writable_recursive(path: &Path) -> Result<(), String> {
    if let Ok(meta) = fs::symlink_metadata(path) {
        if meta.file_type().is_symlink() {
            return Ok(());
        }
        let mut perms = meta.permissions();
        let mode = perms.mode();
        if mode & 0o200 == 0 {
            perms.set_mode(mode | 0o200);
            let _ = fs::set_permissions(path, perms);
        }
        if meta.is_dir() {
            if let Ok(entries) = fs::read_dir(path) {
                for entry in entries.flatten() {
                    set_writable_recursive(&entry.path())?;
                }
            }
        }
    }
    Ok(())
}

fn sync_prefix(prefix: &Path, cold_launch: bool) -> Result<(), String> {
    let template = Path::new(TEMPLATE_DIR);
    let extra_dotnet = Path::new(EXTRA_DOTNET_DIR);
    let extra_affinity = Path::new(EXTRA_AFFINITY_DIR);

    for rel in [
        "dosdevices",
        "drive_c/windows/temp",
        "drive_c/windows/logs",
        "drive_c/Program Files/Affinity/Affinity/aol/config",
        "drive_c/Program Files/Affinity/Affinity/aol/logs",
        "drive_c/Program Files (x86)",
        "drive_c/ProgramData/Affinity/Affinity/3.0",
        "drive_c/users",
    ] {
        fs::create_dir_all(prefix.join(rel))
            .map_err(|e| format!("Failed to create prefix dir {rel}: {e}"))?;
    }

    // Never trigger OSTree mtime=0 wineboot --update against read-only system32
    fs::write(prefix.join(".update-timestamp"), b"disable\n")
        .map_err(|e| format!("Failed to write .update-timestamp: {e}"))?;

    if cold_launch {
        // Verified safe: zero Affinity/Canva state lives in system.reg or userdef.reg.
        // Atomically replace both hives from template on every cold launch so Flatpak
        // updates seamlessly propagate registry fixes.
        atomic_copy(&template.join("system.reg"), &prefix.join("system.reg"))?;
        atomic_copy(&template.join("userdef.reg"), &prefix.join("userdef.reg"))?;

        // Surgical user.reg sync: copy fresh template if missing, otherwise preserve all
        // user-written sections/keys while ensuring critical Wine/vkd3d-proton settings.
        let user_reg = prefix.join("user.reg");
        if !user_reg.is_file() {
            atomic_copy(&template.join("user.reg"), &user_reg)?;
        } else {
            let existing = fs::read_to_string(&user_reg)
                .map_err(|e| format!("Failed to read {}: {e}", user_reg.display()))?;
            let now_ts = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_secs())
                .unwrap_or(1_700_000_000);
            let merged = merge_user_reg(&existing, REQUIRED_USER_REG, now_ts);
            if merged != existing {
                atomic_write(&user_reg, merged.as_bytes())?;
            }
        }
    }

    // Copy Public profile tree once if missing
    let public_dst = prefix.join("drive_c/users/Public");
    let public_src = template.join("drive_c/users/Public");
    if !public_dst.is_dir() && public_src.is_dir() {
        copy_dir_recursive(&public_src, &public_dst)?;
        set_writable_recursive(&public_dst)?;
    }

    // Refresh DOS drive links
    force_symlink(Path::new("../drive_c"), &prefix.join("dosdevices/c:"))?;
    force_symlink(Path::new("/"), &prefix.join("dosdevices/z:"))?;

    // Refresh top-level C:\windows entries from RO template (keeping temp/logs writable and Microsoft.NET in /app/extra)
    let tpl_win = template.join("drive_c/windows");
    if let Ok(entries) = fs::read_dir(&tpl_win) {
        for entry in entries.flatten() {
            let name = entry.file_name();
            if name == OsStr::new("temp")
                || name == OsStr::new("logs")
                || name == OsStr::new("Microsoft.NET")
            {
                continue;
            }
            force_symlink(&entry.path(), &prefix.join("drive_c/windows").join(&name))?;
        }
    }
    force_symlink(
        &extra_dotnet.join("windows/Microsoft.NET"),
        &prefix.join("drive_c/windows/Microsoft.NET"),
    )?;

    // Link .NET RedistList in Program Files (x86) if present
    let extra_pf86_dotnet = extra_dotnet.join("Program Files (x86)/Microsoft.NET");
    if extra_pf86_dotnet.is_dir() {
        force_symlink(
            &extra_pf86_dotnet,
            &prefix.join("drive_c/Program Files (x86)/Microsoft.NET"),
        )?;
    }

    for (pf_rel, skip) in [
        ("drive_c/Program Files", "Affinity"),
        ("drive_c/Program Files (x86)", "Microsoft.NET"),
    ] {
        let tpl_pf = template.join(pf_rel);
        if let Ok(entries) = fs::read_dir(&tpl_pf) {
            for entry in entries.flatten() {
                let name = entry.file_name();
                if name == OsStr::new(skip) {
                    continue;
                }
                force_symlink(&entry.path(), &prefix.join(pf_rel).join(&name))?;
            }
        }
    }

    // Link Affinity install files into C:\Program Files\Affinity\Affinity, keeping aol/{config,logs} writable per-user
    let aff_dir = prefix.join("drive_c/Program Files/Affinity/Affinity");
    if let Ok(entries) = fs::read_dir(extra_affinity) {
        for entry in entries.flatten() {
            let name = entry.file_name();
            if name == OsStr::new("aol") {
                if let Ok(sub_entries) = fs::read_dir(entry.path()) {
                    for sub in sub_entries.flatten() {
                        let sname = sub.file_name();
                        if sname == OsStr::new("config") || sname == OsStr::new("logs") {
                            continue;
                        }
                        force_symlink(&sub.path(), &aff_dir.join("aol").join(&sname))?;
                    }
                }
            } else {
                force_symlink(&entry.path(), &aff_dir.join(&name))?;
            }
        }
    }

    // Belt-and-suspenders: empty read-only (0444) update metadata files alongside HKLM No Update Check=1
    let progdata_aff = prefix.join("drive_c/ProgramData/Affinity/Affinity/3.0");
    for fname in ["update-unpackaged-x64.json", "update-packaged-x64.json"] {
        let p = progdata_aff.join(fname);
        if !p.exists() {
            fs::write(&p, b"").map_err(|e| format!("Failed to create {}: {e}", p.display()))?;
            fs::set_permissions(&p, fs::Permissions::from_mode(0o444))
                .map_err(|e| format!("Failed to chmod 0444 {}: {e}", p.display()))?;
        }
    }

    Ok(())
}

fn detect_nvidia() -> bool {
    if Path::new("/dev/nvidia0").exists() {
        return true;
    }
    let gl_root = Path::new("/usr/lib/x86_64-linux-gnu/GL");
    if gl_root.join("vulkan/icd.d/nvidia_icd.json").exists() {
        return true;
    }
    if let Ok(entries) = fs::read_dir(gl_root) {
        for entry in entries.flatten() {
            if entry.path().join("vulkan/icd.d/nvidia_icd.json").exists() {
                return true;
            }
        }
    }
    false
}

fn has_local_wine_child() -> bool {
    let my_pid = process::id();
    let entries = match fs::read_dir("/proc") {
        Ok(e) => e,
        Err(_) => return false,
    };
    for entry in entries.flatten() {
        let name = entry.file_name();
        let pid_str = match name.to_str() {
            Some(s) if !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit()) => s,
            _ => continue,
        };
        if pid_str.parse::<u32>().ok() == Some(my_pid) {
            continue;
        }
        let cmdline_path = entry.path().join("cmdline");
        if let Ok(bytes) = fs::read(cmdline_path) {
            if contains_subslice(&bytes, b"Affinity.exe")
                || contains_subslice(&bytes, b"wineserver")
            {
                return true;
            }
        }
    }
    false
}

fn contains_subslice(haystack: &[u8], needle: &[u8]) -> bool {
    !needle.is_empty() && haystack.windows(needle.len()).any(|w| w == needle)
}

fn resolve_data_home() -> Result<PathBuf, String> {
    if let Some(xdg) = env::var_os("XDG_DATA_HOME") {
        if !xdg.is_empty() {
            return Ok(PathBuf::from(xdg));
        }
    }
    let home = env::var_os("HOME").ok_or_else(|| "Neither XDG_DATA_HOME nor HOME is set".to_string())?;
    Ok(PathBuf::from(home).join(".local/share"))
}

fn run_launcher(user_args: &[OsString]) -> Result<i32, String> {
    let data_home = resolve_data_home()?;
    let prefix = data_home.join("prefix");
    let init_lock_path = data_home.join(".prefix-init.lock");
    let session_lock_path = data_home.join(".session.lock");

    fs::create_dir_all(&prefix)
        .map_err(|e| format!("Failed to create {}: {e}", prefix.display()))?;

    // Serialize prefix sync across concurrent invocations (e.g. rapid double-clicks or OAuth callback)
    let session_file = {
        let _init_guard = FlockGuard::lock_exclusive(&init_lock_path)?;
        let claimed = try_claim_cold_session(&session_lock_path)?;
        let is_cold = claimed.is_some();
        sync_prefix(&prefix, is_cold)?;
        if let Some(ref f) = claimed {
            // Downgrade to shared lock while this Wine session stays alive; warm handoffs
            // will observe EWOULDBLOCK on LOCK_EX|LOCK_NB and skip clobbering live hives.
            flock_retry(f.as_raw_fd(), LOCK_SH)
                .map_err(|e| format!("Failed to downgrade session lock: {e}"))?;
        }
        claimed
    };

    let mut path_env = OsString::from(WINE_BIN_DIR);
    if let Some(existing_path) = env::var_os("PATH") {
        if !existing_path.is_empty() {
            path_env.push(":");
            path_env.push(existing_path);
        }
    }

    let mut wine_cmd = Command::new(WINE_BIN);
    wine_cmd
        .arg("C:\\Program Files\\Affinity\\Affinity\\affinity-on-linux.exe")
        .args(user_args)
        .env("WINEPREFIX", &prefix)
        .env("PATH", &path_env);

    if env::var_os("WINEDEBUG").map_or(true, |v| v.is_empty()) {
        wine_cmd.env("WINEDEBUG", "-all");
    }
    if env::var_os("VKD3D_DISABLE_EXTENSIONS").map_or(true, |v| v.is_empty()) {
        wine_cmd.env(
            "VKD3D_DISABLE_EXTENSIONS",
            "VK_KHR_present_id,VK_KHR_present_wait",
        );
    }
    if detect_nvidia() && env::var_os("VKD3D_CONFIG").map_or(true, |v| v.is_empty()) {
        wine_cmd.env("VKD3D_CONFIG", "swapchain_legacy");
    }

    let status = wine_cmd
        .status()
        .map_err(|e| format!("Failed to launch {WINE_BIN}: {e}"))?;
    let rc = status.code().unwrap_or(1);

    // affinity-on-linux.exe spawns Affinity.exe and exits once the window is up.
    // If Affinity.exe or wineserver is running inside THIS sandbox's PID namespace,
    // exec `wineserver -w` so bwrap does not tear down the PID namespace prematurely.
    // On a warm handoff (e.g. affinity:// OAuth from a second instance), Affinity.exe
    // runs in the first instance's PID namespace, so we exit immediately.
    if has_local_wine_child() {
        if let Some(ref f) = session_file {
            // Clear FD_CLOEXEC so `wineserver -w` inherits the shared session lock fd
            // until the Wine session finishes and flushes its registry hives to disk.
            unsafe {
                fcntl(f.as_raw_fd(), F_SETFD, 0);
            }
        }
        let mut wait_cmd = Command::new(WINESERVER_BIN);
        wait_cmd
            .arg("-w")
            .env("WINEPREFIX", &prefix)
            .env("PATH", &path_env);
        let err = wait_cmd.exec();
        return Err(format!("Failed to exec {WINESERVER_BIN} -w: {err}"));
    }

    Ok(rc)
}

// ============================================================================
// Surgical Wine user.reg merger (preserves all user sections & custom keys)
// ============================================================================

struct RegSection {
    header: String,
    key_lower: String,
    body: Vec<String>,
}

fn parse_section_header(line: &str) -> Option<String> {
    if !line.starts_with('[') {
        return None;
    }
    let close = line.find(']')?;
    Some(line[1..close].to_ascii_lowercase())
}

fn parse_quoted_value_name(line: &str) -> Option<String> {
    let bytes = line.as_bytes();
    if bytes.first() != Some(&b'"') {
        return None;
    }
    let mut i = 1;
    let mut name = String::new();
    while i < bytes.len() {
        match bytes[i] {
            b'\\' if i + 1 < bytes.len() => {
                name.push('\\');
                name.push(bytes[i + 1] as char);
                i += 2;
            }
            b'"' => {
                if bytes.get(i + 1) == Some(&b'=') {
                    return Some(name);
                }
                return None;
            }
            c => {
                name.push(c as char);
                i += 1;
            }
        }
    }
    None
}

fn merge_user_reg(existing: &str, patches: &[(&str, &[(&str, &str)])], timestamp: u64) -> String {
    let mut preamble: Vec<String> = Vec::new();
    let mut sections: Vec<RegSection> = Vec::new();

    for raw_line in existing.lines() {
        let line = raw_line.trim_end_matches('\r');
        if let Some(key_lower) = parse_section_header(line) {
            sections.push(RegSection {
                header: line.to_string(),
                key_lower,
                body: Vec::new(),
            });
        } else if let Some(sec) = sections.last_mut() {
            sec.body.push(line.to_string());
        } else {
            preamble.push(line.to_string());
        }
    }

    for (sec_key, entries) in patches {
        let target_lower = sec_key.to_ascii_lowercase();
        if let Some(sec) = sections.iter_mut().find(|s| s.key_lower == target_lower) {
            for (val_name, val_rhs) in *entries {
                let target_val_lower = val_name.to_ascii_lowercase();
                let replacement = format!("\"{val_name}\"={val_rhs}");

                // Find existing entry (skipping backslash-continued lines of preceding values)
                let mut found_range: Option<(usize, usize)> = None;
                let mut i = 0;
                while i < sec.body.len() {
                    let line = &sec.body[i];
                    let mut end = i + 1;
                    if !line.starts_with(';') && !line.starts_with('#') {
                        while end < sec.body.len() && sec.body[end - 1].ends_with('\\') {
                            end += 1;
                        }
                    }
                    if let Some(parsed_name) = parse_quoted_value_name(line) {
                        if parsed_name.to_ascii_lowercase() == target_val_lower {
                            found_range = Some((i, end));
                            break;
                        }
                    }
                    i = end;
                }

                if let Some((start, end)) = found_range {
                    sec.body.splice(start..end, std::iter::once(replacement));
                } else {
                    // Insert before trailing blank lines to keep Wine's section spacing tidy
                    let mut insert_at = sec.body.len();
                    while insert_at > 0 && sec.body[insert_at - 1].trim().is_empty() {
                        insert_at -= 1;
                    }
                    sec.body.insert(insert_at, replacement);
                }
            }
        } else {
            // Ensure previous section ends with a blank line before appending a new section
            if let Some(last) = sections.last_mut() {
                if !last.body.last().map_or(false, |l| l.trim().is_empty()) {
                    last.body.push(String::new());
                }
            }
            let mut body: Vec<String> = entries
                .iter()
                .map(|(k, v)| format!("\"{k}\"={v}"))
                .collect();
            body.push(String::new());
            sections.push(RegSection {
                header: format!("[{sec_key}] {timestamp}"),
                key_lower: target_lower,
                body,
            });
        }
    }

    let mut out = String::with_capacity(existing.len() + 1024);
    for line in &preamble {
        out.push_str(line);
        out.push('\n');
    }
    for sec in &sections {
        out.push_str(&sec.header);
        out.push('\n');
        for line in &sec.body {
            out.push_str(line);
            out.push('\n');
        }
    }
    out
}

// ============================================================================
// Pure-Rust FIPS 180-4 SHA-256 (zero external crates)
// ============================================================================

const SHA256_K: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

struct Sha256 {
    state: [u32; 8],
    buf: [u8; 64],
    buf_len: usize,
    total_bytes: u64,
}

impl Sha256 {
    fn new() -> Self {
        Self {
            state: [
                0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
                0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
            ],
            buf: [0u8; 64],
            buf_len: 0,
            total_bytes: 0,
        }
    }

    fn compress(&mut self, block: &[u8; 64]) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                block[i * 4],
                block[i * 4 + 1],
                block[i * 4 + 2],
                block[i * 4 + 3],
            ]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }

        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = self.state;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = h
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(SHA256_K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);

            h = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }

        self.state[0] = self.state[0].wrapping_add(a);
        self.state[1] = self.state[1].wrapping_add(b);
        self.state[2] = self.state[2].wrapping_add(c);
        self.state[3] = self.state[3].wrapping_add(d);
        self.state[4] = self.state[4].wrapping_add(e);
        self.state[5] = self.state[5].wrapping_add(f);
        self.state[6] = self.state[6].wrapping_add(g);
        self.state[7] = self.state[7].wrapping_add(h);
    }

    fn update(&mut self, mut data: &[u8]) {
        self.total_bytes = self.total_bytes.wrapping_add(data.len() as u64);
        if self.buf_len > 0 {
            let take = (64 - self.buf_len).min(data.len());
            self.buf[self.buf_len..self.buf_len + take].copy_from_slice(&data[..take]);
            self.buf_len += take;
            data = &data[take..];
            if self.buf_len == 64 {
                let block = self.buf;
                self.compress(&block);
                self.buf_len = 0;
            }
        }
        while data.len() >= 64 {
            let mut block = [0u8; 64];
            block.copy_from_slice(&data[..64]);
            self.compress(&block);
            data = &data[64..];
        }
        if !data.is_empty() {
            self.buf[..data.len()].copy_from_slice(data);
            self.buf_len = data.len();
        }
    }

    fn finalize_hex(mut self) -> String {
        let bit_len = self.total_bytes.wrapping_mul(8);
        self.buf[self.buf_len] = 0x80;
        self.buf_len += 1;
        if self.buf_len > 56 {
            self.buf[self.buf_len..64].fill(0);
            let block = self.buf;
            self.compress(&block);
            self.buf_len = 0;
        }
        self.buf[self.buf_len..56].fill(0);
        self.buf[56..64].copy_from_slice(&bit_len.to_be_bytes());
        let block = self.buf;
        self.compress(&block);

        let mut hex = String::with_capacity(64);
        for word in self.state {
            for b in word.to_be_bytes() {
                const HEX: &[u8; 16] = b"0123456789abcdef";
                hex.push(HEX[(b >> 4) as usize] as char);
                hex.push(HEX[(b & 0x0f) as usize] as char);
            }
        }
        hex
    }
}

fn sha256_file(path: &Path) -> Result<String, String> {
    let mut file =
        File::open(path).map_err(|e| format!("Failed to open {} for SHA-256: {e}", path.display()))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
        let n = file
            .read(&mut buf)
            .map_err(|e| format!("Failed to read {} for SHA-256: {e}", path.display()))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hasher.finalize_hex())
}

// ============================================================================
// Unit tests (`rustc --test affinity-helper.rs`)
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sha256_nist_vectors() {
        let mut h = Sha256::new();
        h.update(b"");
        assert_eq!(
            h.finalize_hex(),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );

        let mut h2 = Sha256::new();
        h2.update(b"abc");
        assert_eq!(
            h2.finalize_hex(),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );

        let mut h3 = Sha256::new();
        h3.update(b"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq");
        assert_eq!(
            h3.finalize_hex(),
            "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
        );
    }

    #[test]
    fn test_parse_filemap_tsv() {
        let sample = "\
# comment line
core40\t_003_mscoree_dll_amd64\twindows/system32/mscoree.dll
full48\tmscorlib_amd64\twindows/Microsoft.NET/Framework64/v4.0.30319/mscorlib.dll
empty_dir\tProgramData/Microsoft/NetFramework/BreadcrumbStore
winrt\tSystem.Runtime.WindowsRuntime\t1e1e6b4ac4e758fe1066e315f7928c393e1216dbe55c318803dd107123e1a8e3
symlink\twindows/system32/mscoree.dll
";
        let fm = parse_filemap_tsv(sample).expect("valid TSV");
        assert_eq!(fm.core40.len(), 1);
        assert_eq!(fm.full48.len(), 1);
        assert_eq!(fm.empty_dirs.len(), 1);
        assert_eq!(fm.winrt.len(), 1);
        assert_eq!(fm.core40[0].0, "_003_mscoree_dll_amd64");
        assert_eq!(fm.winrt[0].0, "System.Runtime.WindowsRuntime");
    }

    #[test]
    fn test_merge_user_reg_preserves_user_keys_and_updates_template_overrides() {
        let existing = "\
WINE REGISTRY Version 2
;; All keys relative to \\\\User\\\\S-1-5-21-0-0-0-1000

#arch=win64

[Control Panel\\\\Desktop] 1735430000
#time=1db59c0a1234567
\"LogPixels\"=dword:00000090

[Software\\\\Serif\\\\Affinity\\\\Affinity] 1735430100
\"CanvaAuthState\"=\"preserve-me\"
\"BinaryBlob\"=hex:01,02,03,\\
  04,05,06

[Software\\\\Wine\\\\Direct3D] 1735430000
\"renderer\"=\"gl\"
\"CustomUserSetting\"=\"keep\"

[Software\\\\Wine\\\\DllOverrides] 1735430000
\"*MSCOREE\"=\"builtin\"
\"my_custom_plugin\"=\"native\"
";

        let merged = merge_user_reg(existing, REQUIRED_USER_REG, 1_767_000_000);

        // User sections, custom DPI, multi-line hex, and custom plugin overrides preserved
        assert!(merged.contains("\"LogPixels\"=dword:00000090"));
        assert!(merged.contains("\"CanvaAuthState\"=\"preserve-me\""));
        assert!(merged.contains("\"BinaryBlob\"=hex:01,02,03,\\\n  04,05,06"));
        assert!(merged.contains("\"CustomUserSetting\"=\"keep\""));
        assert!(merged.contains("\"my_custom_plugin\"=\"native\""));

        // Overridden template keys updated in-place (case-insensitively, no duplicates)
        assert!(merged.contains("\"renderer\"=\"vulkan\""));
        assert!(!merged.contains("\"renderer\"=\"gl\""));
        assert!(merged.contains("\"*mscoree\"=\"native\""));
        assert!(!merged.contains("\"*MSCOREE\"=\"builtin\""));
        assert!(merged.contains("\"d3d12\"=\"native,builtin\""));
        assert!(merged.contains("\"d3d12core\"=\"native,builtin\""));
        assert!(merged.contains("\"vcruntime140\"=\"native,builtin\""));

        // Missing template sections cleanly appended
        assert!(merged.contains("[Software\\\\Wine\\\\Drivers] 1767000000"));
        assert!(merged.contains("\"Graphics\"=\"x11,wayland\""));
        assert!(merged.contains("[Software\\\\Wine\\\\Fonts\\\\Replacements] 1767000000"));
        assert!(merged.contains("\"Segoe UI\"=\"Liberation Sans\""));

        // Idempotent on second merge
        let merged_again = merge_user_reg(&merged, REQUIRED_USER_REG, 1_767_000_999);
        assert_eq!(merged, merged_again);
    }

    #[test]
    fn test_merge_user_reg_case_insensitive_section_and_crlf() {
        let existing = "WINE REGISTRY Version 2\r\n\r\n[software\\\\wine\\\\direct3d] 123\r\n\"Renderer\"=\"gdi\"\r\n";
        let merged = merge_user_reg(existing, &[("Software\\\\Wine\\\\Direct3D", &[("renderer", "\"vulkan\"")])], 999);
        assert!(merged.contains("\"renderer\"=\"vulkan\""));
        assert!(!merged.contains("\"Renderer\"=\"gdi\""));
        assert_eq!(merged.matches("direct3d").count() + merged.matches("Direct3D").count(), 1);
    }

    #[test]
    fn test_real_dotnet48_filemap_tsv() {
        let tsv_path = Path::new(file!()).with_file_name("dotnet48-filemap.tsv");
        assert!(tsv_path.is_file(), "expected {}", tsv_path.display());
        let content = fs::read_to_string(&tsv_path).expect("read real dotnet48-filemap.tsv");
        let fm = parse_filemap_tsv(&content).expect("parse real dotnet48-filemap.tsv");
        assert_eq!(fm.core40.len(), 12);
        assert_eq!(fm.full48.len(), 1635);
        assert_eq!(fm.empty_dirs.len(), 273);
        assert_eq!(fm.winrt.len(), 2);
    }
}
