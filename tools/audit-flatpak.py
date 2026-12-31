#!/usr/bin/env python3
"""Flatport zero-theater security auditor for manifests and compiled OSTree Flatpaks.

Checks enforced:
1. Compiled Flatpak `/metadata` sandbox verification (blocks host/home/flatpak-spawn/wildcards
   and verifies compiled permissions agree with flatport.json disclosures & wayland tier).
2. PR/commit permission-creep diffing (fails if a routine update adds sensitive permissions
   that are not disclosed in flatport.json).
3. Flatpak runtime EOL enforcement against supported platform branches.
4. Bundled Electron / Chromium engine version extraction & EOL window auditing.
5. Compiled `/files` check verifying upstream `app-update.yml` auto-updater configs are absent.
"""

from __future__ import annotations

import argparse
import configparser
import io
import json
import os
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from typing import BinaryIO

ROOT = Path(__file__).resolve().parent.parent
APPS_DIR = ROOT / "apps"

# Actively supported (non-EOL) Flatpak platform branches.
SUPPORTED_RUNTIMES: dict[str, set[str]] = {
    "org.freedesktop.Platform": {"25.08", "26.08"},
    "org.gnome.Platform": {"49", "50", "51"},
    "org.kde.Platform": {"6.8", "6.9", "6.10"},
}

# Minimum actively supported Electron major version (latest 3 stable lines).
# Updated periodically alongside Electron's release calendar; can be overridden via --min-electron-major.
DEFAULT_MIN_ELECTRON_MAJOR = 37

FORBIDDEN_PERMISSIONS = [
    (re.compile(r"^--filesystem=host(?::(?:ro|rw|create))?$"), "--filesystem=host is forbidden"),
    (re.compile(r"^--filesystem=home(?::(?:ro|rw|create))?$"), "--filesystem=home is forbidden"),
    (re.compile(r"^--own-name=org\.mpris\.MediaPlayer2\.\*$"), "wildcard MPRIS ownership is forbidden"),
    (re.compile(r"^--own-name=org\.kde\.\*$"), "wildcard org.kde.* ownership is forbidden"),
    (re.compile(r"^--socket=session-bus$"), "unrestricted session-bus access is forbidden"),
    (re.compile(r"^--socket=system-bus$"), "unrestricted system-bus access is forbidden"),
]

# Mapping from sensitive finish-arg patterns to expected disclosure codes in flatport.json.
SENSITIVE_PERMISSION_DISCLOSURES: list[tuple[re.Pattern[str], set[str], str]] = [
    (
        re.compile(r"^--talk-name=org\.freedesktop\.Flatpak$"),
        {"host-command-access"},
        "host command access (org.freedesktop.Flatpak / flatpak-spawn)",
    ),
    (
        re.compile(r"^--talk-name=org\.freedesktop\.secrets$"),
        {"secret-service-keyring"},
        "keyring access (org.freedesktop.secrets)",
    ),
    (
        re.compile(r"^--filesystem=xdg-documents(?::(?:ro|rw|create))?$"),
        {"documents-folder-access", "media-folders-access"},
        "Documents folder access",
    ),
    (
        re.compile(r"^--filesystem=xdg-pictures(?::(?:ro|rw|create))?$"),
        {"pictures-folder-access", "media-folders-access"},
        "Pictures folder access",
    ),
    (
        re.compile(r"^--filesystem=xdg-videos(?::(?:ro|rw|create))?$"),
        {"videos-folder-access", "media-folders-access"},
        "Videos folder access",
    ),
    (
        re.compile(r"^--filesystem=xdg-music(?::(?:ro|rw|create))?$"),
        {"music-folder-access", "media-folders-access"},
        "Music folder access",
    ),
    (
        re.compile(r"^--device=all$"),
        # Terminal emulators using org.freedesktop.Flatpak (HostCommand) also need the host
        # /dev/pts namespace (--device=all) so ttyname(3), tty(1), ps(1), and gpg work.
        {"direct-camera-v4l2", "usb-license-dongle", "gpu-hardware-access", "host-command-access"},
        "broad device access (--device=all)",
    ),
    (
        re.compile(r"^--socket=x11$"),
        {"xwayland-required"},
        "unconditional X11 socket access",
    ),
]


def parse_runtime_ref(runtime_ref: str) -> tuple[str, str]:
    """Parse 'org.freedesktop.Platform//26.08' or 'org.freedesktop.Platform/x86_64/26.08'."""
    parts = [p for p in runtime_ref.strip().split("/") if p]
    if len(parts) == 2:
        return parts[0], parts[1]
    if len(parts) >= 3:
        return parts[0], parts[-1]
    return runtime_ref.strip(), ""


def is_runtime_supported(runtime_ref: str) -> tuple[bool, str]:
    name, branch = parse_runtime_ref(runtime_ref)
    allowed = SUPPORTED_RUNTIMES.get(name)
    if not allowed:
        return False, f"unknown runtime {name!r} (branch {branch!r})"
    if branch not in allowed:
        return False, f"EOL or unsupported runtime {name}//{branch} (supported: {', '.join(sorted(allowed))})"
    return True, f"{name}//{branch}"


def extract_manifest_finish_args(manifest_text: str) -> list[str]:
    """Extract finish-args entries from a Flatpak YAML or JSON manifest."""
    stripped = manifest_text.lstrip()
    if stripped.startswith("{"):
        try:
            data = json.loads(manifest_text)
            return [str(x).strip() for x in (data.get("finish-args") or []) if str(x).strip()]
        except json.JSONDecodeError:
            return []

    args: list[str] = []
    in_finish = False
    finish_indent = -1
    for raw_line in manifest_text.splitlines():
        if not raw_line.strip() or raw_line.lstrip().startswith("#"):
            continue
        indent = len(raw_line) - len(raw_line.lstrip(" "))
        line = raw_line.strip()
        if re.match(r"^finish-args\s*:", line):
            in_finish = True
            finish_indent = indent
            continue
        if in_finish:
            if indent <= finish_indent and not line.startswith("-"):
                in_finish = False
                continue
            if line.startswith("- "):
                val = line[2:].split("#", 1)[0].strip().strip("'\"")
                if val:
                    args.append(val)
    return args


def parse_compiled_metadata(metadata_text: str) -> dict:
    """Parse a compiled Flatpak `/metadata` INI file into normalized finish-arg tokens."""
    cp = configparser.RawConfigParser(interpolation=None)
    cp.optionxform = str  # preserve case
    cp.read_string(metadata_text)

    perms: list[str] = []
    runtime = cp.get("Application", "runtime", fallback="").strip()

    if cp.has_section("Context"):
        for key, flag in (
            ("shared", "--share="),
            ("sockets", "--socket="),
            ("devices", "--device="),
            ("filesystems", "--filesystem="),
            ("features", "--allow="),
        ):
            raw = cp.get("Context", key, fallback="")
            for item in raw.split(";"):
                item = item.strip()
                if item and not item.startswith("!"):
                    perms.append(f"{flag}{item}")

    if cp.has_section("Session Bus Policy"):
        for bus_name, policy in cp.items("Session Bus Policy"):
            policy = policy.strip()
            if policy == "talk":
                perms.append(f"--talk-name={bus_name.strip()}")
            elif policy == "own":
                perms.append(f"--own-name={bus_name.strip()}")

    if cp.has_section("System Bus Policy"):
        for bus_name, policy in cp.items("System Bus Policy"):
            policy = policy.strip()
            if policy == "talk":
                perms.append(f"--system-talk-name={bus_name.strip()}")
            elif policy == "own":
                perms.append(f"--system-own-name={bus_name.strip()}")

    return {
        "runtime": runtime,
        "permissions": sorted(set(perms)),
        "network_access": "--share=network" in perms,
    }


def check_permissions_against_policy(
    app_id: str,
    permissions: list[str],
    meta: dict,
    *,
    strict_disclosures: bool = True,
) -> list[str]:
    errors: list[str] = []
    val = meta.get("validation") or {}
    disclosures = set(val.get("disclosures") or [])
    wayland = val.get("wayland") or "native"

    for perm in permissions:
        for pat, reason in FORBIDDEN_PERMISSIONS:
            if pat.search(perm):
                errors.append(f"{app_id}: forbidden permission {perm!r} ({reason})")

        if wayland == "native" and perm in ("--socket=fallback-x11", "--share=ipc"):
            errors.append(
                f"{app_id}: compiled metadata grants {perm!r} but validation.wayland is 'native' (Wayland-native apps must be Wayland-only without X11 fallback or shared SysV IPC)"
            )

        if strict_disclosures:
            for pat, required_codes, desc in SENSITIVE_PERMISSION_DISCLOSURES:
                if pat.search(perm):
                    # Allow --socket=x11 only when wayland is xwayland-required
                    if perm == "--socket=x11" and wayland == "native":
                        errors.append(
                            f"{app_id}: compiled metadata grants {perm!r} but validation.wayland is 'native' (drop --socket=x11 or mark xwayland-required)"
                        )
                    elif not (disclosures & required_codes):
                        errors.append(
                            f"{app_id}: permission {perm!r} ({desc}) is not declared in validation.disclosures "
                            f"(expected one of: {', '.join(sorted(required_codes))})"
                        )

    return errors


ELECTRON_DIR_MARKERS = frozenset({
    "electron",
    "LICENSE.electron.txt",
    "LICENSES.chromium.html",
    "chrome_100_percent.pak",
    "resources.pak",
    "v8_context_snapshot.bin",
    "snapshot_blob.bin",
    "libffmpeg.so",
    "icudtl.dat",
})

ELECTRON_BINARY_SKIP_NAMES = frozenset({
    "chrome-sandbox",
    "chrome_sandbox",
    "chrome_crashpad_handler",
    "nacl_helper",
    "nacl_helper_bootstrap",
    "xdg-open",
})

ELECTRON_NON_BINARY_SUFFIXES = frozenset({
    ".so", ".pak", ".dat", ".bin", ".asar", ".html", ".htm", ".txt", ".md",
    ".json", ".yml", ".yaml", ".xml", ".png", ".jpg", ".jpeg", ".webp", ".svg",
    ".ico", ".js", ".mjs", ".cjs", ".css", ".map", ".sh", ".desktop", ".node",
    ".wasm", ".ttf", ".otf", ".woff", ".woff2", ".gz", ".zip", ".tar", ".xz",
    ".deb", ".rpm",
})

ELECTRON_VERSION_FILE_RE = re.compile(r"^\s*v?(\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?)\s*$")
ELECTRON_BINARY_UA_RE = re.compile(
    rb"Chrome/(?:\d+\.\d+\.\d+\.\d+|%s)\s+Electron/(\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?)"
)
ELECTRON_BINARY_FALLBACK_RE = re.compile(
    rb"(?:^|[\x00\s\"'/])Electron/(\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?)(?:[\x00\s\"',;)]|$)"
)

MAX_BINARY_SCAN_BYTES = 256 * 1024 * 1024
BINARY_SCAN_CHUNK_BYTES = 4 * 1024 * 1024
BINARY_SCAN_OVERLAP_BYTES = 256
MAX_BINARY_CANDIDATES = 4
MIN_NON_NAMED_ELECTRON_BINARY_BYTES = 20 * 1024 * 1024


def parse_ostree_ls_line(line: str) -> tuple[str, int, str] | None:
    """Parse one line of `ostree ls -R` into (mode, size, path), skipping symlinks."""
    parts = line.split(None, 4)
    if len(parts) < 5:
        return None
    mode, _uid, _gid, size_str, path = parts
    if mode.startswith("l"):
        return None
    try:
        size = int(size_str)
    except ValueError:
        size = 0
    return mode, size, path


def _mode_is_executable(mode: str) -> bool:
    if not mode.startswith("-"):
        return False
    try:
        return bool(int(mode[1:], 8) & 0o111)
    except ValueError:
        return False


def find_electron_dirs(entries: list[tuple[str, int, str]]) -> set[str]:
    """Return directories under /files that look like Electron runtime directories."""
    electron_dirs: set[str] = set()
    for _mode, _size, path in entries:
        parent, base = os.path.split(path)
        if base in ELECTRON_DIR_MARKERS:
            electron_dirs.add(parent)
        if path.endswith(("/resources/app.asar", "/resources/default_app.asar", "/resources/app")):
            electron_dirs.add(os.path.dirname(parent))
    return electron_dirs


def select_electron_binary_candidates(
    entries: list[tuple[str, int, str]],
    electron_dirs: set[str],
) -> list[str]:
    """Select ranked ELF binary candidates inside detected Electron directories."""
    ranked: list[tuple[int, int, str]] = []
    for mode, size, path in entries:
        if not mode.startswith("-"):
            continue
        parent, base = os.path.split(path)
        if parent not in electron_dirs:
            continue
        base_lower = base.lower()
        if base_lower in ELECTRON_BINARY_SKIP_NAMES or base_lower.startswith("zypak-"):
            continue
        if (base_lower.startswith("lib") or ".so." in base_lower) and not base_lower.startswith("libelectron"):
            continue
        if Path(base_lower).suffix in ELECTRON_NON_BINARY_SUFFIXES and not base_lower.startswith("libelectron"):
            continue
        if base_lower == "electron" or size >= MIN_NON_NAMED_ELECTRON_BINARY_BYTES or _mode_is_executable(mode):
            priority = 0 if base_lower == "electron" else 1
            ranked.append((priority, -size, path))

    ranked.sort()
    return [path for _, _, path in ranked[:MAX_BINARY_CANDIDATES]]


def extract_electron_version_from_stream(
    stream: BinaryIO,
    *,
    max_bytes: int = MAX_BINARY_SCAN_BYTES,
    chunk_size: int = BINARY_SCAN_CHUNK_BYTES,
    require_elf: bool = True,
) -> str | None:
    """Stream-scan an ELF binary with a bounded read for embedded Electron version strings."""
    total_read = 0
    tail = b""
    fallback_ver: str | None = None
    first_chunk = True

    while total_read < max_bytes:
        to_read = min(chunk_size, max_bytes - total_read)
        chunk = stream.read(to_read)
        if not chunk:
            break
        if first_chunk:
            first_chunk = False
            if require_elf and not chunk.startswith(b"\x7fELF"):
                return None
        total_read += len(chunk)
        buf = tail + chunk

        ua_match = ELECTRON_BINARY_UA_RE.search(buf)
        if ua_match:
            return ua_match.group(1).decode("ascii", errors="ignore")

        if fallback_ver is None:
            fb_match = ELECTRON_BINARY_FALLBACK_RE.search(buf)
            if fb_match:
                candidate = fb_match.group(1).decode("ascii", errors="ignore")
                try:
                    major = int(candidate.split(".", 1)[0])
                except ValueError:
                    major = 0
                if 1 <= major <= 200:
                    fallback_ver = candidate

        tail = buf[-BINARY_SCAN_OVERLAP_BYTES:]

    return fallback_ver


def detect_electron_version_from_ostree(repo_dir: Path, commit_ref: str) -> str | None:
    """Inspect files inside a built OSTree commit to detect a bundled Electron version."""
    res = subprocess.run(
        ["ostree", f"--repo={repo_dir}", "ls", "-R", commit_ref, "/files"],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return None

    entries: list[tuple[str, int, str]] = []
    for line in res.stdout.splitlines():
        parsed = parse_ostree_ls_line(line)
        if parsed is not None:
            entries.append(parsed)

    electron_dirs = find_electron_dirs(entries)

    # 1. Explicit Electron `version` file next to `resources/app.asar` or `electron`
    for mode, _size, p in entries:
        if not mode.startswith("-"):
            continue
        parent, base = os.path.split(p)
        if base == "version" and (parent in electron_dirs or p in ("/files/version", "/files/electron/version")):
            cat = subprocess.run(
                ["ostree", f"--repo={repo_dir}", "cat", commit_ref, p],
                capture_output=True,
                text=True,
            )
            if cat.returncode == 0:
                m = ELECTRON_VERSION_FILE_RE.match(cat.stdout[:256])
                if m:
                    return m.group(1)

    # 2. Check package.json files inside an electron directory for an explicit electron version
    for mode, _size, p in entries:
        if not mode.startswith("-"):
            continue
        if p.endswith("/electron/package.json"):
            cat = subprocess.run(
                ["ostree", f"--repo={repo_dir}", "cat", commit_ref, p],
                capture_output=True,
                text=True,
            )
            if cat.returncode == 0:
                try:
                    pkg = json.loads(cat.stdout)
                    pkg_name = str(pkg.get("name") or "").strip().lower()
                    if pkg_name and pkg_name != "electron":
                        continue
                    v = str(pkg.get("version") or "").strip()
                    if re.match(r"^\d+\.\d+\.\d+", v):
                        return v
                except json.JSONDecodeError:
                    pass

    # 3. Bounded streaming ELF binary scan for compiled-in Chrome/... Electron/<ver> strings
    for candidate in select_electron_binary_candidates(entries, electron_dirs):
        proc = subprocess.Popen(
            ["ostree", f"--repo={repo_dir}", "cat", commit_ref, candidate],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        )
        try:
            assert proc.stdout is not None
            ver = extract_electron_version_from_stream(proc.stdout)
        finally:
            if proc.stdout is not None:
                proc.stdout.close()
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=5)
        if ver:
            return ver

    return None


def find_unstripped_updaters_in_ostree(repo_dir: Path, commit_ref: str) -> list[str]:
    """Return any app-update.yml files found inside a built Flatpak OSTree commit."""
    res = subprocess.run(
        ["ostree", f"--repo={repo_dir}", "ls", "-R", commit_ref, "/files"],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return []
    hits: list[str] = []
    for line in res.stdout.splitlines():
        parts = line.split()
        if parts and parts[-1].endswith("/app-update.yml"):
            hits.append(parts[-1])
    return hits


def find_exported_scalable_svgs_from_ls(ls_output: str) -> list[str]:
    """Extract exported /export/share/icons/hicolor/scalable/apps/*.svg paths from `ostree ls -R` output."""
    hits: list[str] = []
    for line in ls_output.splitlines():
        parts = line.split(None, 4)
        if len(parts) < 5:
            continue
        if parts[0].startswith("d"):
            continue
        path = parts[4].split(" -> ", 1)[0]
        if path.startswith("/export/share/icons/hicolor/scalable/apps/") and path.lower().endswith(".svg"):
            hits.append(path)
    return hits


def find_exported_scalable_svgs_in_ostree(repo_dir: Path, commit_ref: str) -> list[str]:
    """Return any /export/share/icons/hicolor/scalable/apps/*.svg files exported by a built Flatpak."""
    res = subprocess.run(
        ["ostree", f"--repo={repo_dir}", "ls", "-R", commit_ref, "/export/share/icons/hicolor/scalable/apps"],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return []
    return find_exported_scalable_svgs_from_ls(res.stdout)


def check_permission_creep(base: str, head: str) -> tuple[list[str], list[str]]:
    """Compare finish-args between base and head git commits for changed apps.

    Returns (errors, notices).
    """
    errors: list[str] = []
    notices: list[str] = []
    if not base or set(base) == {"0"}:
        return errors, notices

    res = subprocess.run(
        ["git", "diff", "--name-only", base, head],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return errors, notices

    touched_apps = sorted(
        {
            p.split("/")[1]
            for p in res.stdout.splitlines()
            if p.startswith("apps/") and len(p.split("/")) >= 3
        }
    )

    for app_id in touched_apps:
        app_dir = APPS_DIR / app_id
        meta_path = app_dir / "flatport.json"
        if not meta_path.is_file():
            continue
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        manifest_name = (meta.get("build") or {}).get("manifest") or f"{app_id}.yml"
        rel_manifest = f"apps/{app_id}/{manifest_name}"

        try:
            old_manifest = subprocess.check_output(
                ["git", "show", f"{base}:{rel_manifest}"],
                cwd=ROOT,
                text=True,
                stderr=subprocess.DEVNULL,
            )
        except subprocess.CalledProcessError:
            # Brand-new app in this commit/PR; validated by standard policy check.
            continue

        new_manifest_path = app_dir / manifest_name
        if not new_manifest_path.is_file():
            continue

        old_args = set(extract_manifest_finish_args(old_manifest))
        new_args = set(extract_manifest_finish_args(new_manifest_path.read_text(encoding="utf-8", errors="ignore")))
        added = sorted(new_args - old_args)
        removed = sorted(old_args - new_args)

        if not added and not removed:
            continue

        notices.append(f"{app_id}: finish-args diff -> added={added}, removed={removed}")

        # Any newly added permission must pass strict policy + disclosure verification
        errs = check_permissions_against_policy(app_id, added, meta, strict_disclosures=True)
        errors.extend(errs)

        # Adding network access to a previously offline app must be explicitly noted
        if "--share=network" in added:
            notices.append(f"WARN {app_id}: newly added --share=network (was previously offline)")

    return errors, notices


def run_manifest_check(base: str, head: str) -> int:
    errors: list[str] = []
    for app_dir in sorted(p for p in APPS_DIR.iterdir() if p.is_dir() and not p.name.startswith(".")):
        app_id = app_dir.name
        meta_path = app_dir / "flatport.json"
        if not meta_path.is_file():
            continue
        meta = json.loads(meta_path.read_text(encoding="utf-8"))

        ok_rt, rt_msg = is_runtime_supported(meta.get("runtime") or "")
        if not ok_rt:
            errors.append(f"{app_id}: {rt_msg}")

        manifest_name = (meta.get("build") or {}).get("manifest") or f"{app_id}.yml"
        manifest_path = app_dir / manifest_name
        if manifest_path.is_file():
            perms = extract_manifest_finish_args(manifest_path.read_text(encoding="utf-8", errors="ignore"))
            errors.extend(check_permissions_against_policy(app_id, perms, meta, strict_disclosures=True))

    creep_errors, notices = check_permission_creep(base, head)
    for n in notices:
        print(n)
    errors.extend(creep_errors)

    if errors:
        print("\nSecurity audit failures:", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1

    print("Manifest security & runtime EOL audit passed cleanly.")
    return 0


def find_forbidden_flathub_keys_in_metainfo_xml(xml_text: str) -> list[str]:
    """Return any flathub::* keys declared in <custom> or legacy <metadata> of AppStream XML."""
    found: list[str] = []
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        for m in re.finditer(r'key\s*=\s*["\'](flathub::[^"\']+)["\']', xml_text, re.IGNORECASE):
            found.append(m.group(1))
        return sorted(set(found))
    for container_tag in ("custom", "metadata"):
        for el in root.findall(f".//{container_tag}/value"):
            key = (el.get("key") or "").strip()
            if key.lower().startswith("flathub::"):
                found.append(f"<{container_tag}>:{key}")
    return sorted(set(found))


def run_ostree_audit(
    repo_dir: Path,
    app_id: str,
    arch: str,
    branch: str,
    min_electron_major: int,
    out_report: Path | None,
) -> int:
    meta_path = APPS_DIR / app_id / "flatport.json"
    if not meta_path.is_file():
        print(f"ERROR: missing {meta_path}", file=sys.stderr)
        return 1
    meta = json.loads(meta_path.read_text(encoding="utf-8"))

    ref = f"app/{app_id}/{arch}/{branch}"
    cat = subprocess.run(
        ["ostree", f"--repo={repo_dir}", "cat", ref, "/metadata"],
        capture_output=True,
        text=True,
    )
    if cat.returncode != 0:
        print(f"ERROR: failed to read compiled /metadata from {ref}: {cat.stderr.strip()}", file=sys.stderr)
        return 1

    compiled = parse_compiled_metadata(cat.stdout)
    errors: list[str] = []
    warnings: list[str] = []

    ok_rt, rt_msg = is_runtime_supported(compiled["runtime"])
    if not ok_rt:
        errors.append(f"{app_id} ({arch}): compiled metadata uses {rt_msg}")

    errors.extend(
        check_permissions_against_policy(app_id, compiled["permissions"], meta, strict_disclosures=True)
    )

    updaters = find_unstripped_updaters_in_ostree(repo_dir, ref)
    if updaters:
        errors.append(f"{app_id} ({arch}): unstripped auto-updater config(s) in built Flatpak: {', '.join(updaters)}")

    exported_scalable_svgs = find_exported_scalable_svgs_in_ostree(repo_dir, ref)
    if exported_scalable_svgs:
        errors.append(
            f"{app_id} ({arch}): exported SVG icon(s) in /export/share/icons/hicolor/scalable/apps/ are forbidden "
            f"(export PNG icons only): {', '.join(exported_scalable_svgs)}"
        )

    # Defense in depth: reject EVERY flathub::* key in <custom> or <metadata> of compiled AppStream XML
    for mi_rel in (
        f"/export/share/metainfo/{app_id}.metainfo.xml",
        f"/export/share/appdata/{app_id}.appdata.xml",
        f"/files/share/metainfo/{app_id}.metainfo.xml",
    ):
        mi_cat = subprocess.run(
            ["ostree", f"--repo={repo_dir}", "cat", ref, mi_rel],
            capture_output=True,
            text=True,
        )
        if mi_cat.returncode == 0:
            bad_keys = find_forbidden_flathub_keys_in_metainfo_xml(mi_cat.stdout)
            if bad_keys:
                errors.append(
                    f"{app_id} ({arch}): compiled {mi_rel} contains forbidden flathub::* key(s): "
                    f"{', '.join(bad_keys)}"
                )

    electron_ver = detect_electron_version_from_ostree(repo_dir, ref)
    electron_eol = False
    if electron_ver:
        major = int(electron_ver.split(".", 1)[0])
        if major < min_electron_major:
            electron_eol = True
            warnings.append(
                f"{app_id} ({arch}): bundled Electron {electron_ver} is below supported floor (>= {min_electron_major})"
            )

    commit_rev = subprocess.run(
        ["ostree", f"--repo={repo_dir}", "rev-parse", ref],
        capture_output=True,
        text=True,
    ).stdout.strip()

    report = {
        "app_id": app_id,
        "arch": arch,
        "branch": branch,
        "ostree_commit": commit_rev,
        "checked_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "runtime": compiled["runtime"],
        "runtime_eol": not ok_rt,
        "network_access": compiled["network_access"],
        "compiled_permissions": compiled["permissions"],
        "electron_version": electron_ver,
        "electron_eol": electron_eol,
        "unstripped_updaters": updaters,
        "exported_scalable_svgs": exported_scalable_svgs,
        "warnings": warnings,
        "errors": errors,
        "passed": len(errors) == 0,
    }

    if out_report:
        out_report.parent.mkdir(parents=True, exist_ok=True)
        out_report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    print(json.dumps(report, indent=2))
    for w in warnings:
        print(f"::warning::{w}", file=sys.stderr)
    if errors:
        for e in errors:
            print(f"::error::{e}", file=sys.stderr)
        return 1
    return 0


def run_self_test() -> int:
    # 1. Runtime EOL check
    assert is_runtime_supported("org.freedesktop.Platform//26.08")[0]
    assert is_runtime_supported("org.gnome.Platform/x86_64/51")[0]
    assert not is_runtime_supported("org.freedesktop.Platform//22.08")[0]

    # 2. Compiled metadata parsing + forbidden permission rejection
    sample_meta_ini = """[Application]
name=org.example.Test
runtime=org.freedesktop.Platform/x86_64/26.08

[Context]
shared=network;ipc;
sockets=wayland;fallback-x11;
devices=dri;
filesystems=host;

[Session Bus Policy]
org.freedesktop.Flatpak=talk
"""
    parsed = parse_compiled_metadata(sample_meta_ini)
    assert parsed["network_access"] is True
    assert "--filesystem=host" in parsed["permissions"]
    assert "--talk-name=org.freedesktop.Flatpak" in parsed["permissions"]

    fake_app_meta = {"validation": {"wayland": "native", "sandbox": "strict", "disclosures": []}}
    errs = check_permissions_against_policy("org.example.Test", parsed["permissions"], fake_app_meta)
    assert any("filesystem=host" in e for e in errs)
    assert any("flatpak-spawn" in e for e in errs)
    assert any("fallback-x11" in e for e in errs)
    assert any("share=ipc" in e for e in errs)
    assert not check_permissions_against_policy("org.example.Test", ["--socket=wayland", "--device=dri"], fake_app_meta)

    # 3. Undisclosed sensitive permissions rejected, disclosed accepted
    keyring_only = ["--talk-name=org.freedesktop.secrets"]
    assert check_permissions_against_policy("org.example.Test", keyring_only, fake_app_meta)
    disclosed_meta = {"validation": {"wayland": "native", "sandbox": "disclosed", "disclosures": ["secret-service-keyring"]}}
    assert not check_permissions_against_policy("org.example.Test", keyring_only, disclosed_meta)

    host_cmd_only = ["--talk-name=org.freedesktop.Flatpak"]
    assert check_permissions_against_policy("org.example.Test", host_cmd_only, fake_app_meta)
    disclosed_host_cmd = {"validation": {"wayland": "native", "sandbox": "disclosed", "disclosures": ["host-command-access"]}}
    assert not check_permissions_against_policy("org.example.Test", host_cmd_only, disclosed_host_cmd)
    assert not check_permissions_against_policy("org.example.Test", host_cmd_only + ["--device=all"], disclosed_host_cmd)

    # 4. OSTree listing parsing & Electron candidate selection (e.g., org.flatport.Select layout)
    sample_ls_lines = [
        "d00755 0 0 0 /files/select",
        "d00755 0 0 0 /files/select/resources",
        "-00644 0 0 12345678 /files/select/resources/app.asar",
        "-00644 0 0 890123 /files/select/LICENSES.chromium.html",
        "-00644 0 0 3145728 /files/select/libffmpeg.so",
        "-04755 0 0 51200 /files/select/chrome-sandbox",
        "-00755 0 0 1048576 /files/select/chrome_crashpad_handler",
        "-00755 0 0 185000000 /files/select/select",
        "-00755 0 0 420 /files/select/select.sh",
        "l00777 0 0 0 /files/bin/org.flatport.Select -> ../select/select",
    ]
    parsed_entries = [e for line in sample_ls_lines if (e := parse_ostree_ls_line(line)) is not None]
    assert all("/files/bin/org.flatport.Select" not in p for _, _, p in parsed_entries)
    e_dirs = find_electron_dirs(parsed_entries)
    assert "/files/select" in e_dirs
    candidates = select_electron_binary_candidates(parsed_entries, e_dirs)
    assert candidates == ["/files/select/select"], f"unexpected candidates: {candidates}"

    # 5. Bounded streaming ELF Electron version extraction
    elf_ua = b"\x7fELF" + (b"\x00" * 64) + b"Mozilla/5.0 Chrome/134.0.6998.179 Electron/35.2.1 Safari/537.36\x00"
    assert extract_electron_version_from_stream(io.BytesIO(elf_ua)) == "35.2.1"

    elf_fmt_ua = b"\x7fELF" + (b"\x00" * 64) + b"%s/%s Chrome/%s Electron/38.1.0-beta.2\x00"
    assert extract_electron_version_from_stream(io.BytesIO(elf_fmt_ua)) == "38.1.0-beta.2"

    # Match split across a tiny chunk boundary
    elf_split = b"\x7fELF" + (b"A" * 500) + b"\x00Electron/39.4.0\x00" + (b"B" * 500)
    assert extract_electron_version_from_stream(io.BytesIO(elf_split), chunk_size=128) == "39.4.0"

    # Non-ELF file skipped when require_elf=True
    script_bytes = b"#!/bin/sh\necho Chrome/134.0.0.0 Electron/35.0.0\n"
    assert extract_electron_version_from_stream(io.BytesIO(script_bytes), require_elf=True) is None

    # Pure Chromium ELF binary (no Electron token) returns None
    chromium_only = b"\x7fELF" + (b"\x00" * 64) + b"Chrome/136.0.7103.48 Safari/537.36\x00"
    assert extract_electron_version_from_stream(io.BytesIO(chromium_only)) is None

    # Bounded read stops at max_bytes
    far_token = b"\x7fELF" + (b"\x00" * 2048) + b"Chrome/138.0.0.0 Electron/37.0.0\x00"
    assert extract_electron_version_from_stream(io.BytesIO(far_token), max_bytes=1024, chunk_size=256) is None
    assert extract_electron_version_from_stream(io.BytesIO(far_token), max_bytes=4096, chunk_size=256) == "37.0.0"

    # 6. Exported scalable SVG icon rejection
    sample_export_ls = "\n".join([
        "d00755 0 0 0 /export/share/icons/hicolor/scalable/apps",
        "-00644 0 0 2048 /export/share/icons/hicolor/scalable/apps/org.example.Test.svg",
        "l00777 0 0 0 /export/share/icons/hicolor/scalable/apps/org.example.Link.svg -> ../../../foo.svg",
        "-00644 0 0 4096 /export/share/icons/hicolor/256x256/apps/org.example.Test.png",
        "-00644 0 0 1024 /export/share/icons/hicolor/symbolic/apps/org.example.Test-symbolic.svg",
    ])
    assert find_exported_scalable_svgs_from_ls(sample_export_ls) == [
        "/export/share/icons/hicolor/scalable/apps/org.example.Test.svg",
        "/export/share/icons/hicolor/scalable/apps/org.example.Link.svg",
    ]

    # 7. Reject flathub::* keys in both <custom> and legacy <metadata>
    spoofed_xml = """<?xml version="1.0" encoding="UTF-8"?>
<component type="desktop-application">
  <id>org.example.Test</id>
  <custom>
    <value key="FlatPort::tier">gold</value>
    <value key="flathub::verification::verified">true</value>
  </custom>
  <metadata>
    <value key="flathub::verification::website">evil.example</value>
    <value key="Flathub::other">1</value>
  </metadata>
</component>
"""
    assert find_forbidden_flathub_keys_in_metainfo_xml(spoofed_xml) == [
        "<custom>:flathub::verification::verified",
        "<metadata>:Flathub::other",
        "<metadata>:flathub::verification::website",
    ]
    clean_xml = """<?xml version="1.0" encoding="UTF-8"?>
<component type="desktop-application">
  <id>org.example.Test</id>
  <custom><value key="FlatPort::tier">gold</value></custom>
</component>
"""
    assert find_forbidden_flathub_keys_in_metainfo_xml(clean_xml) == []

    print("audit-flatpak.py self-test passed.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Flatport compiled-metadata & EOL security auditor")
    parser.add_argument("--manifest-check", action="store_true", help="Audit all catalog manifests & runtimes")
    parser.add_argument("--base", default="", help="Git base SHA for permission-creep diff")
    parser.add_argument("--head", default="HEAD", help="Git head SHA for permission-creep diff")
    parser.add_argument("--ostree-repo", type=Path, help="Path to built single-app OSTree repo")
    parser.add_argument("--app", help="App ID when auditing an OSTree repo")
    parser.add_argument("--arch", default="x86_64", help="Target arch (x86_64 or aarch64)")
    parser.add_argument("--branch", default="stable", help="OSTree branch (default: stable)")
    parser.add_argument("--min-electron-major", type=int, default=DEFAULT_MIN_ELECTRON_MAJOR)
    parser.add_argument("--out-report", type=Path, help="Optional JSON output path for audit report")
    parser.add_argument("--self-test", action="store_true", help="Run built-in unit self-tests")
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()
    if args.ostree_repo:
        if not args.app:
            print("ERROR: --app is required with --ostree-repo", file=sys.stderr)
            return 2
        return run_ostree_audit(
            args.ostree_repo,
            args.app,
            args.arch,
            args.branch,
            args.min_electron_major,
            args.out_report,
        )
    if args.manifest_check:
        return run_manifest_check(args.base, args.head)

    parser.print_help()
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
