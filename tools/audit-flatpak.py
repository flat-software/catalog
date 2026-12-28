#!/usr/bin/env python3
"""Flatport zero-theater security auditor for manifests and compiled OSTree Flatpaks.

Checks enforced:
1. Compiled Flatpak `/metadata` sandbox verification (blocks host/home/flatpak-spawn/wildcards
   and verifies compiled permissions agree with flatsoftware.json disclosures & wayland tier).
2. PR/commit permission-creep diffing (fails if a routine update adds sensitive permissions
   that are not disclosed in flatsoftware.json).
3. Flatpak runtime EOL enforcement against supported platform branches.
4. Bundled Electron / Chromium engine version extraction & EOL window auditing.
5. Compiled `/files` check verifying upstream `app-update.yml` auto-updater configs are absent.
"""

from __future__ import annotations

import argparse
import configparser
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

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
    (re.compile(r"^--talk-name=org\.freedesktop\.Flatpak$"), "host command execution (flatpak-spawn) is forbidden"),
    (re.compile(r"^--filesystem=host(?::(?:ro|rw|create))?$"), "--filesystem=host is forbidden"),
    (re.compile(r"^--filesystem=home(?::(?:ro|rw|create))?$"), "--filesystem=home is forbidden"),
    (re.compile(r"^--own-name=org\.mpris\.MediaPlayer2\.\*$"), "wildcard MPRIS ownership is forbidden"),
    (re.compile(r"^--own-name=org\.kde\.\*$"), "wildcard org.kde.* ownership is forbidden"),
    (re.compile(r"^--socket=session-bus$"), "unrestricted session-bus access is forbidden"),
    (re.compile(r"^--socket=system-bus$"), "unrestricted system-bus access is forbidden"),
]

# Mapping from sensitive finish-arg patterns to expected disclosure codes in flatsoftware.json.
SENSITIVE_PERMISSION_DISCLOSURES: list[tuple[re.Pattern[str], set[str], str]] = [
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
        {"direct-camera-v4l2", "usb-license-dongle"},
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

        if strict_disclosures:
            for pat, required_codes, desc in SENSITIVE_PERMISSION_DISCLOSURES:
                if pat.search(perm):
                    # Allow --socket=x11 only when wayland is xwayland-required, or fallback-x11
                    if perm == "--socket=x11" and wayland == "native":
                        errors.append(
                            f"{app_id}: compiled metadata grants {perm!r} but validation.wayland is 'native' (use fallback-x11 or mark xwayland-required)"
                        )
                    elif not (disclosures & required_codes):
                        errors.append(
                            f"{app_id}: permission {perm!r} ({desc}) is not declared in validation.disclosures "
                            f"(expected one of: {', '.join(sorted(required_codes))})"
                        )

    return errors


def detect_electron_version_from_ostree(repo_dir: Path, commit_ref: str) -> str | None:
    """Inspect files inside a built OSTree commit to detect a bundled Electron version."""
    res = subprocess.run(
        ["ostree", f"--repo={repo_dir}", "ls", "-R", commit_ref, "/files"],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return None

    paths: list[str] = []
    for line in res.stdout.splitlines():
        parts = line.split()
        if parts:
            paths.append(parts[-1])

    # 1. Explicit Electron `version` file next to `resources/app.asar` or `electron`
    for p in paths:
        if p.endswith("/version") or p == "/files/version":
            cat = subprocess.run(
                ["ostree", f"--repo={repo_dir}", "cat", commit_ref, p],
                capture_output=True,
                text=True,
            )
            if cat.returncode == 0:
                m = re.search(r"v?(\d+\.\d+\.\d+)", cat.stdout.strip())
                if m:
                    return m.group(1)

    # 2. Check package.json files inside /files for an explicit electron version
    for p in paths:
        if p.endswith("/electron/package.json"):
            cat = subprocess.run(
                ["ostree", f"--repo={repo_dir}", "cat", commit_ref, p],
                capture_output=True,
                text=True,
            )
            if cat.returncode == 0:
                try:
                    pkg = json.loads(cat.stdout)
                    v = str(pkg.get("version") or "").strip()
                    if re.match(r"^\d+\.\d+\.\d+", v):
                        return v
                except json.JSONDecodeError:
                    pass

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
        meta_path = app_dir / "flatsoftware.json"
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
        meta_path = app_dir / "flatsoftware.json"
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


def run_ostree_audit(
    repo_dir: Path,
    app_id: str,
    arch: str,
    branch: str,
    min_electron_major: int,
    out_report: Path | None,
) -> int:
    meta_path = APPS_DIR / app_id / "flatsoftware.json"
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

    # 3. Undisclosed keyring permission rejected, disclosed accepted
    keyring_only = ["--talk-name=org.freedesktop.secrets"]
    assert check_permissions_against_policy("org.example.Test", keyring_only, fake_app_meta)
    disclosed_meta = {"validation": {"wayland": "native", "sandbox": "disclosed", "disclosures": ["secret-service-keyring"]}}
    assert not check_permissions_against_policy("org.example.Test", keyring_only, disclosed_meta)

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
