#!/usr/bin/env python3
"""Validate FlatPort catalog apps, manifests, metadata, icons, and policies."""

from __future__ import annotations

import argparse
import datetime
import json
import re
import shutil
import struct
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APPS_DIR = ROOT / "apps"

VALID_PACKAGING = {"hosted", "hosted-oci", "extra-data"}
VALID_BADGES = {"gold", "silver", "compatible", "pending"}
VALID_WAYLAND = {"native", "xwayland-required"}
VALID_SANDBOX = {"strict", "disclosed"}
VALID_HOST_COMMANDS = {"needed", "optional"}
HARDWARE_VERIFIED_ENVS = {"wayland-hardware-verified", "wayland-nvidia"}
MAX_SCREENSHOT_WIDTH = 2560
MAX_SCREENSHOT_HEIGHT = 1800
MAX_WHY_FLATPORT_LEN = 320
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
FORBIDDEN_CAPTION_RE = re.compile(
    r"\b(?:flat-software|flat\.software|rougeos|rouge-os|rouge\s+os)\b",
    re.IGNORECASE,
)
RELEASE_CONVENTIONAL_PREFIX_RE = re.compile(
    r"^(?:feat|fix|chore|docs|ci|perf|refactor|build|style|test|revert|i18n)(?:\([^)]+\))?!?:\s+",
    re.IGNORECASE,
)
RELEASE_GH_ARTIFACT_RE = re.compile(
    r"(?:\bby\s+@[a-zA-Z0-9_-]+|\(@[a-zA-Z0-9_-]+\)|https?://github\.com/[^/\s]+/[^/\s]+/pull/\d+)",
    re.IGNORECASE,
)
RELEASE_CI_ARTIFACT_RE = re.compile(
    r"(?:Harden-Runner|nightly release dry run|dependabot|StepSecurity)",
    re.IGNORECASE,
)
VALID_APPSTREAM_VIDEO_CONTAINERS = {"webm", "matroska"}
VALID_APPSTREAM_VIDEO_CODECS = {"vp9", "av1"}

SANDBOX_PERMISSION_PREFIX = "--metadata=X-Sandbox-Permissions="
ALLOWED_SANDBOX_PERMISSION_KEYS = frozenset({"microphone", "camera", "files", "notifications", "location"})
SANDBOX_PERMISSION_BOOL_KEYS = frozenset({"host-commands-optional"})
VALID_SANDBOX_PERMISSION_LOCALES = frozenset({"de", "es", "fr", "it", "ja", "ko", "pt_BR", "zh_CN", "zh_TW"})
REQUIRED_CATALOG_SANDBOX_LOCALES = ("de", "es", "fr", "ja", "ko", "zh_CN")
MAX_SANDBOX_PERMISSION_REASON_LEN = 120
SANDBOX_PERMISSION_KEY_RE = re.compile(r"^([a-z][a-z0-9_-]*)(?:\[([^\]]*)\])?$")
SANDBOX_PERMISSION_FORBIDDEN_CHARS = frozenset({";", "\uff1b", "\u2014"})
SANDBOX_PERMISSION_BIDI_CHARS = frozenset({
    "\u061c",
    "\u200e",
    "\u200f",
    "\u202a",
    "\u202b",
    "\u202c",
    "\u202d",
    "\u202e",
    "\u2066",
    "\u2067",
    "\u2068",
    "\u2069",
})
SANDBOX_PERMISSION_BAD_PHRASING_RE = re.compile(r"^\s*this\s+app\s+(?:needs|requires)\b", re.IGNORECASE)


def is_valid_https_url(value: object) -> bool:
    return (
        isinstance(value, str)
        and value.startswith("https://")
        and len(value) > len("https://")
        and not any(ch.isspace() for ch in value)
    )


def is_positive_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value > 0


def normalize_custom_videos(raw_videos: object) -> list[dict]:
    if not isinstance(raw_videos, list):
        return []
    out: list[dict] = []
    for item in raw_videos:
        if not isinstance(item, dict):
            continue
        webm_url = item.get("webm_url")
        if not isinstance(webm_url, str) or not webm_url.strip():
            continue
        entry: dict = {}
        hls_url = item.get("hls_url")
        if isinstance(hls_url, str) and hls_url.strip():
            entry["hls_url"] = hls_url.strip()
        entry["webm_url"] = webm_url.strip()
        poster_url = item.get("poster_url")
        if isinstance(poster_url, str) and poster_url.strip():
            entry["poster_url"] = poster_url.strip()
        for dim_key in ("width", "height", "duration"):
            if is_positive_int(item.get(dim_key)):
                entry[dim_key] = item[dim_key]
        raw_caps = item.get("captions")
        if isinstance(raw_caps, dict):
            caps = {
                str(k).strip(): str(v).strip()
                for k, v in raw_caps.items()
                if isinstance(k, str) and k.strip() and isinstance(v, str) and v.strip()
            }
            if caps:
                entry["captions"] = caps
        out.append(entry)
    return out


def normalize_system_requirements(raw: object) -> dict | None:
    if not isinstance(raw, dict):
        return None
    out: dict = {}
    str_keys = ("cpu", "apple_silicon", "ram", "gpu", "vulkan", "opengl", "storage")
    num_keys = ("cpu_cores", "ram_gb", "vram_gb", "storage_gb")
    for tier_key in ("minimum", "recommended"):
        tier_raw = raw.get(tier_key)
        if not isinstance(tier_raw, dict):
            continue
        tier_out: dict = {}
        for k in ("cpu", "cpu_cores", "apple_silicon", "ram", "ram_gb", "gpu", "vram_gb", "vulkan", "opengl", "storage", "storage_gb"):
            val = tier_raw.get(k)
            if k in str_keys and isinstance(val, str) and val.strip():
                tier_out[k] = val.strip()
            elif k in num_keys and isinstance(val, (int, float)) and not isinstance(val, bool) and val > 0:
                tier_out[k] = val
        if tier_out:
            out[tier_key] = tier_out
    if not out:
        return None
    note = raw.get("note")
    if isinstance(note, str) and note.strip():
        out["note"] = note.strip()
    return out


def expected_flatport_custom(meta: dict) -> dict[str, str]:
    val = meta.get("validation") or {}
    out: dict[str, str] = {}
    for src_key, dst_key in (("badge", "FlatPort::tier"), ("wayland", "FlatPort::wayland"), ("sandbox", "FlatPort::sandbox")):
        if val.get(src_key):
            out[dst_key] = str(val[src_key])
    disclosures = [str(d).strip() for d in (val.get("disclosures") or []) if str(d).strip()]
    if disclosures:
        out["FlatPort::disclosures"] = ",".join(disclosures)
    host_commands = val.get("host_commands")
    if host_commands in VALID_HOST_COMMANDS:
        out["FlatPort::host-commands"] = str(host_commands)
    tested = val.get("tested") or {}
    if val.get("badge") != "pending" and str(tested.get("environment") or "") in HARDWARE_VERIFIED_ENVS:
        t_ver = str(tested.get("version") or "").strip()
        t_arches = tested.get("arch") or []
        if isinstance(t_arches, str):
            t_arches = [t_arches]
        t_arches = [str(a).strip() for a in t_arches if str(a).strip()]
        t_date = str(tested.get("date") or "").strip()
        if t_ver:
            out["FlatPort::tested-version"] = t_ver
        if t_arches:
            out["FlatPort::tested-arch"] = ",".join(t_arches)
        if t_date:
            out["FlatPort::tested-date"] = t_date
    store_videos = normalize_custom_videos((meta.get("store") or {}).get("videos"))
    if store_videos:
        out["FlatPort::videos"] = json.dumps(store_videos, ensure_ascii=False, separators=(",", ":"))
    sys_req = normalize_system_requirements((meta.get("store") or {}).get("system_requirements"))
    if sys_req:
        out["FlatPort::system-requirements"] = json.dumps(sys_req, ensure_ascii=False, separators=(",", ":"))
    return out

FORBIDDEN_FINISH_ARGS = [
    (re.compile(r"--filesystem=host(?::(?:ro|rw|create))?$"), "--filesystem=host is not allowed"),
    (re.compile(r"--filesystem=home(?::(?:ro|rw|create))?$"), "--filesystem=home is not allowed"),
    (re.compile(r"--own-name=org\.mpris\.MediaPlayer2\.\*$"), "wildcard MPRIS ownership is not allowed; declare a single bus name"),
    (re.compile(r"--own-name=org\.kde\.\*$"), "wildcard org.kde.* ownership is not allowed"),
]


def _parse_yaml_scalar(raw: str) -> str:
    """Parse a single-line YAML scalar (plain, single-quoted, or double-quoted)."""
    s = raw.strip()
    if not s:
        return ""
    if s[0] == "'":
        i = 1
        chars: list[str] = []
        while i < len(s):
            if s[i] == "'":
                if i + 1 < len(s) and s[i + 1] == "'":
                    chars.append("'")
                    i += 2
                    continue
                return "".join(chars)
            chars.append(s[i])
            i += 1
        return "".join(chars)
    if s[0] == '"':
        i = 1
        escaped = False
        while i < len(s):
            ch = s[i]
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == '"':
                try:
                    return json.loads(s[: i + 1])
                except json.JSONDecodeError:
                    return s[1:i]
            i += 1
        return s[1:]
    comment_match = re.search(r"\s+#", s)
    if comment_match:
        s = s[: comment_match.start()]
    return s.strip()


def extract_manifest_finish_args(manifest_text: str) -> list[str]:
    """Extract finish-args entries from a Flatpak YAML or JSON manifest."""
    stripped = manifest_text.lstrip()
    if stripped.startswith("{"):
        try:
            data = json.loads(manifest_text)
            return [x for x in (data.get("finish-args") or []) if isinstance(x, str)]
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
                val = _parse_yaml_scalar(line[2:])
                if val:
                    args.append(val)
            elif line != "-" and args and indent > finish_indent:
                args[-1] = f"{args[-1]}\n{line}"
    return args


def validate_sandbox_permissions(
    app_id: str,
    finish_args: list[str],
    disclosures: set[str],
) -> list[str]:
    """Validate --metadata=X-Sandbox-Permissions=... finish-args entries."""
    errors: list[str] = []
    seen_raw_keys: set[str] = set()
    base_present: set[str] = set()
    locales_by_base: dict[str, set[str]] = {}
    declared_bases: set[str] = set()

    for arg in finish_args:
        if not arg.lower().startswith("--metadata=x-sandbox-permissions"):
            continue
        if not arg.startswith(SANDBOX_PERMISSION_PREFIX):
            errors.append(
                f"{app_id}: malformed X-Sandbox-Permissions metadata finish-arg {arg!r} "
                f"(expected {SANDBOX_PERMISSION_PREFIX}<key>=<reason>)"
            )
            continue

        payload = arg[len(SANDBOX_PERMISSION_PREFIX) :]
        raw_key, sep, reason = payload.partition("=")
        if not sep or not raw_key:
            errors.append(
                f"{app_id}: malformed X-Sandbox-Permissions entry {arg!r} "
                f"(expected <key>=<reason>)"
            )
            continue

        if raw_key in seen_raw_keys:
            errors.append(f"{app_id}: duplicate X-Sandbox-Permissions key {raw_key!r}")
            continue
        seen_raw_keys.add(raw_key)

        key_match = SANDBOX_PERMISSION_KEY_RE.match(raw_key)
        if not key_match:
            errors.append(
                f"{app_id}: invalid X-Sandbox-Permissions key {raw_key!r} "
                f"(expected <permission> or <permission>[<locale>])"
            )
            continue

        base_key, locale = key_match.group(1), key_match.group(2)
        if base_key in SANDBOX_PERMISSION_BOOL_KEYS:
            if locale is not None:
                errors.append(
                    f"{app_id}: X-Sandbox-Permissions flag {base_key!r} must not have a locale suffix ({raw_key!r})"
                )
            elif reason != "true":
                errors.append(
                    f"{app_id}: X-Sandbox-Permissions flag {base_key!r} must be set to 'true' (got {reason!r})"
                )
            continue

        if base_key not in ALLOWED_SANDBOX_PERMISSION_KEYS:
            errors.append(
                f"{app_id}: unsupported X-Sandbox-Permissions key {base_key!r} "
                f"(allowed: {', '.join(sorted(ALLOWED_SANDBOX_PERMISSION_KEYS | SANDBOX_PERMISSION_BOOL_KEYS))})"
            )
            continue

        declared_bases.add(base_key)
        if locale is None:
            base_present.add(base_key)
        else:
            if locale not in VALID_SANDBOX_PERMISSION_LOCALES:
                errors.append(
                    f"{app_id}: invalid X-Sandbox-Permissions locale {locale!r} in {raw_key!r} "
                    f"(allowed key-file locale tags: {', '.join(sorted(VALID_SANDBOX_PERMISSION_LOCALES))})"
                )
            else:
                locales_by_base.setdefault(base_key, set()).add(locale)

        if not reason or not reason.strip():
            errors.append(f"{app_id}: X-Sandbox-Permissions[{raw_key}] reason must be non-empty")
            continue
        if reason != reason.strip():
            errors.append(
                f"{app_id}: X-Sandbox-Permissions[{raw_key}] reason must not have leading or trailing whitespace"
            )
        if len(reason) > MAX_SANDBOX_PERMISSION_REASON_LEN:
            errors.append(
                f"{app_id}: X-Sandbox-Permissions[{raw_key}] reason exceeds "
                f"{MAX_SANDBOX_PERMISSION_REASON_LEN} characters ({len(reason)})"
            )
        if any(ord(ch) <= 0x1F or ord(ch) == 0x7F for ch in reason):
            errors.append(
                f"{app_id}: X-Sandbox-Permissions[{raw_key}] reason must be single-line with no control characters"
            )
        if any(ch in SANDBOX_PERMISSION_BIDI_CHARS for ch in reason):
            errors.append(
                f"{app_id}: X-Sandbox-Permissions[{raw_key}] reason must not contain Unicode bidi control characters"
            )
        if any(ch in SANDBOX_PERMISSION_FORBIDDEN_CHARS for ch in reason):
            errors.append(
                f"{app_id}: X-Sandbox-Permissions[{raw_key}] reason must not contain semicolons or em-dashes"
            )
        if SANDBOX_PERMISSION_BAD_PHRASING_RE.match(reason):
            errors.append(
                f"{app_id}: X-Sandbox-Permissions[{raw_key}] reason must describe what it is for, "
                f"not start with 'This app needs'"
            )

    for base_key in sorted(declared_bases):
        if base_key not in base_present:
            errors.append(
                f"{app_id}: X-Sandbox-Permissions has localized entries for {base_key!r} "
                f"but is missing the base English key {base_key!r}"
            )
        if base_key in ("microphone", "camera"):
            present_locales = locales_by_base.get(base_key, set())
            missing_locales = [loc for loc in REQUIRED_CATALOG_SANDBOX_LOCALES if loc not in present_locales]
            if missing_locales:
                errors.append(
                    f"{app_id}: X-Sandbox-Permissions {base_key!r} is missing required catalog locale(s): "
                    f"{', '.join(missing_locales)}"
                )

    if "microphone" in declared_bases and "--socket=pulseaudio" not in finish_args:
        errors.append(
            f"{app_id}: X-Sandbox-Permissions declares 'microphone' but finish-args is missing --socket=pulseaudio"
        )

    if "direct-camera-v4l2" in disclosures and "camera" not in declared_bases:
        errors.append(
            f"{app_id}: validation.disclosures includes 'direct-camera-v4l2' so finish-args must declare "
            f"X-Sandbox-Permissions camera reason"
        )

    return errors


def validate_screenshot_environment(raw_env: str) -> str | None:
    """Validate AppStream 1.0 <screenshot environment=...> offline.

    Returns an error reason string if invalid, else None.
    """
    env = raw_env.strip()
    if not env:
        return "empty environment attribute"
    parts = [p.strip().lower() for p in env.split(":")]
    if any(not p for p in parts):
        return "malformed environment attribute (empty segment)"
    if parts[0] in ("light", "dark"):
        return "bare 'light'/'dark' without a desktop prefix (use 'gnome' for light or 'gnome:dark' for dark)"
    if "light" in parts[1:]:
        return (
            f"AppStream 1.0 forbids ':light' style suffix "
            f"(use {parts[0]!r} for light/default or '{parts[0]}:dark' for dark)"
        )
    return None


def image_dimensions(path: Path) -> tuple[int, int] | None:
    data = path.read_bytes()
    if len(data) >= 24 and data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    if len(data) >= 10 and data[:2] == b"\xff\xd8":
        i = 2
        while i < len(data) - 9:
            if data[i] != 0xFF:
                break
            marker = data[i + 1]
            length = struct.unpack(">H", data[i + 2 : i + 4])[0]
            if marker in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack(">HH", data[i + 5 : i + 9])
                return (w, h)
            i += 2 + length
    if len(data) >= 30 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        chunk = data[12:16]
        if chunk == b"VP8X" and len(data) >= 30:
            w = 1 + int.from_bytes(data[24:27], "little")
            h = 1 + int.from_bytes(data[27:30], "little")
            return (w, h)
        if chunk == b"VP8 " and len(data) >= 30:
            w = struct.unpack("<H", data[26:28])[0] & 0x3FFF
            h = struct.unpack("<H", data[28:30])[0] & 0x3FFF
            return (w, h)
        if chunk == b"VP8L" and len(data) >= 25:
            bits = struct.unpack("<I", data[21:25])[0]
            w = (bits & 0x3FFF) + 1
            h = ((bits >> 14) & 0x3FFF) + 1
            return (w, h)
    return None


def png_dimensions(path: Path) -> tuple[int, int] | None:
    return image_dimensions(path)


def validate_desktop_file(app_id: str, desktop_path: Path, icons_dir: Path) -> list[str]:
    """Validate a primary or sub-app (<app-id>.<suffix>.desktop) file offline."""
    errors: list[str] = []
    fname = desktop_path.name
    expected_main = f"{app_id}.desktop"
    suffix: str | None = None
    if fname != expected_main:
        prefix = f"{app_id}."
        if not (fname.startswith(prefix) and fname.endswith(".desktop")):
            errors.append(
                f"{app_id}: unexpected desktop filename {fname!r} "
                f"(must be {expected_main!r} or '{app_id}.<suffix>.desktop')"
            )
            return errors
        suffix = fname[len(prefix) : -len(".desktop")]
        if not suffix or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", suffix):
            errors.append(f"{app_id}: invalid sub-app desktop suffix in {fname!r}")
            return errors

    groups: dict[str, dict[str, str]] = {}
    current_group: str | None = None
    for lineno, raw_line in enumerate(desktop_path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("[") and line.endswith("]"):
            current_group = line[1:-1]
            groups.setdefault(current_group, {})
            continue
        if current_group is None or "=" not in line:
            errors.append(f"{app_id}: {fname}:{lineno}: invalid desktop entry syntax")
            continue
        key, _, val = line.partition("=")
        key = key.strip()
        if not key:
            errors.append(f"{app_id}: {fname}:{lineno}: empty key in desktop entry")
            continue
        groups[current_group][key] = val.strip()

    entry = groups.get("Desktop Entry")
    if entry is None:
        errors.append(f"{app_id}: {fname} missing [Desktop Entry] group")
        return errors

    if entry.get("Type") != "Application":
        errors.append(f"{app_id}: {fname} must set Type=Application (got {entry.get('Type')!r})")
    for req_key in ("Name", "Exec", "Icon"):
        if not entry.get(req_key):
            errors.append(f"{app_id}: {fname} missing required key {req_key}=")

    icon_val = entry.get("Icon") or ""
    if suffix is None:
        if icon_val and icon_val != app_id:
            errors.append(f"{app_id}: {fname} Icon={icon_val!r} must match {app_id!r}")
    else:
        expected_sub_icon = f"{app_id}.{suffix}"
        if icon_val not in (expected_sub_icon, app_id):
            errors.append(
                f"{app_id}: {fname} Icon={icon_val!r} must match {expected_sub_icon!r} (or {app_id!r})"
            )
        if icon_val == expected_sub_icon and icons_dir.is_dir():
            sub_icon_candidates = [
                icons_dir / f"{suffix}256.png",
                icons_dir / f"{suffix}512.png",
                icons_dir / f"{expected_sub_icon}.png",
            ]
            if not any(c.is_file() for c in sub_icon_candidates):
                errors.append(
                    f"{app_id}: {fname} declares Icon={expected_sub_icon!r} but no matching PNG icon "
                    f"({suffix}256.png / {suffix}512.png) found in icons/"
                )

    actions_raw = entry.get("Actions") or ""
    for act in [a.strip() for a in actions_raw.split(";") if a.strip()]:
        act_group = groups.get(f"Desktop Action {act}")
        if act_group is None:
            errors.append(f"{app_id}: {fname} lists Action {act!r} without [Desktop Action {act}]")
        else:
            if not act_group.get("Name") or not act_group.get("Exec"):
                errors.append(f"{app_id}: {fname} [Desktop Action {act}] must define Name= and Exec=")

    return errors


def validate_app(app_dir: Path, run_system_tools: bool) -> list[str]:
    errors: list[str] = []
    app_id = app_dir.name

    meta_json_path = app_dir / "flatport.json"
    if not meta_json_path.is_file():
        return [f"{app_id}: missing flatport.json"]

    try:
        meta = json.loads(meta_json_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        return [f"{app_id}: invalid flatport.json: {e}"]

    if meta.get("id") != app_id:
        errors.append(f"{app_id}: flatport.json id ({meta.get('id')!r}) != directory name")
    if meta.get("packaging") not in VALID_PACKAGING:
        errors.append(f"{app_id}: invalid packaging {meta.get('packaging')!r}")
    if not meta.get("arches"):
        errors.append(f"{app_id}: arches must be non-empty")

    val = meta.get("validation") or {}
    if val.get("badge") not in VALID_BADGES:
        errors.append(f"{app_id}: invalid validation.badge {val.get('badge')!r}")
    if val.get("wayland") not in VALID_WAYLAND:
        errors.append(f"{app_id}: invalid validation.wayland {val.get('wayland')!r}")
    if val.get("sandbox") not in VALID_SANDBOX:
        errors.append(f"{app_id}: invalid validation.sandbox {val.get('sandbox')!r}")
    if val.get("badge") == "gold" and (val.get("wayland") != "native" or val.get("sandbox") != "strict"):
        errors.append(f"{app_id}: gold badge requires wayland=native and sandbox=strict")
    if val.get("badge") == "silver" and val.get("wayland") != "native":
        errors.append(f"{app_id}: silver badge requires wayland=native")
    if val.get("sandbox") == "disclosed" and not (val.get("disclosures") or []):
        errors.append(f"{app_id}: sandbox=disclosed must list at least one entry in validation.disclosures")
    if "developer_approved" in val and val["developer_approved"] is not None:
        dev_approved = val["developer_approved"]
        if not isinstance(dev_approved, dict):
            errors.append(f"{app_id}: validation.developer_approved must be an object")
        else:
            proof_url = dev_approved.get("proof_url")
            if (
                not isinstance(proof_url, str)
                or not proof_url.startswith("https://")
                or len(proof_url) <= len("https://")
                or any(ch.isspace() for ch in proof_url)
            ):
                errors.append(
                    f"{app_id}: validation.developer_approved.proof_url must be a valid https:// URL"
                )
            if "date" in dev_approved and dev_approved["date"] is not None:
                approved_date = dev_approved["date"]
                valid_date = False
                if isinstance(approved_date, str) and ISO_DATE_RE.match(approved_date):
                    try:
                        datetime.date.fromisoformat(approved_date)
                        valid_date = True
                    except ValueError:
                        valid_date = False
                if not valid_date:
                    errors.append(
                        f"{app_id}: validation.developer_approved.date must be a valid YYYY-MM-DD date"
                    )

    manifest_name = (meta.get("build") or {}).get("manifest") or f"{app_id}.yml"
    manifest_path = app_dir / manifest_name
    desktop_path = app_dir / f"{app_id}.desktop"
    metainfo_path = app_dir / f"{app_id}.metainfo.xml"

    for label, p in [("manifest", manifest_path), ("desktop", desktop_path), ("metainfo", metainfo_path)]:
        if not p.is_file():
            errors.append(f"{app_id}: missing {label} file ({p.name})")

    # Policy scan on manifest finish-args
    if manifest_path.is_file():
        manifest_text = manifest_path.read_text(encoding="utf-8", errors="ignore")
        for line in manifest_text.splitlines():
            stripped = line.strip()
            if stripped.startswith("#"):
                continue
            token = stripped.lstrip("- ").strip().strip("'\"")
            for pattern, reason in FORBIDDEN_FINISH_ARGS:
                if pattern.search(token):
                    errors.append(f"{app_id}: forbidden finish-arg {token!r} ({reason})")
            if re.search(r"--talk-name=org\.freedesktop\.Flatpak\b", token):
                if isinstance(val, dict):
                    discs = set(val.get("disclosures") or [])
                    if "host-command-access" not in discs or val.get("sandbox") != "disclosed":
                        errors.append(
                            f"{app_id}: --talk-name=org.freedesktop.Flatpak must be flagged with "
                            f"validation.sandbox='disclosed' and 'host-command-access' in disclosures"
                        )
        finish_args = extract_manifest_finish_args(manifest_text)
        discs = set(val.get("disclosures") or []) if isinstance(val, dict) else set()
        errors.extend(validate_sandbox_permissions(app_id, finish_args, discs))
        has_host_commands = any(arg == "--talk-name=org.freedesktop.Flatpak" for arg in finish_args)
        has_host_commands_optional_mark = any(
            arg == "--metadata=X-Sandbox-Permissions=host-commands-optional=true" for arg in finish_args
        )
        host_commands_val = val.get("host_commands") if isinstance(val, dict) else None
        if host_commands_val is not None and host_commands_val not in VALID_HOST_COMMANDS:
            errors.append(
                f"{app_id}: validation.host_commands must be one of {sorted(VALID_HOST_COMMANDS)} "
                f"(got {host_commands_val!r})"
            )
        if has_host_commands:
            if host_commands_val not in VALID_HOST_COMMANDS:
                errors.append(
                    f"{app_id}: --talk-name=org.freedesktop.Flatpak requires validation.host_commands "
                    f"('needed' or 'optional') in flatport.json"
                )
            elif host_commands_val == "optional" and not has_host_commands_optional_mark:
                errors.append(
                    f"{app_id}: validation.host_commands='optional' requires "
                    f"--metadata=X-Sandbox-Permissions=host-commands-optional=true in manifest finish-args"
                )
            elif host_commands_val == "needed" and has_host_commands_optional_mark:
                errors.append(
                    f"{app_id}: validation.host_commands='needed' must not set "
                    f"--metadata=X-Sandbox-Permissions=host-commands-optional=true in manifest finish-args"
                )
        else:
            if host_commands_val is not None:
                errors.append(
                    f"{app_id}: validation.host_commands is set ({host_commands_val!r}) but manifest "
                    f"does not request --talk-name=org.freedesktop.Flatpak"
                )
            if has_host_commands_optional_mark:
                errors.append(
                    f"{app_id}: manifest sets host-commands-optional=true without --talk-name=org.freedesktop.Flatpak"
                )
        # Electron apps shipping app.asar must strip app-update.yml to disable electron-updater
        combined_build_text = manifest_text
        apply_extra_path = app_dir / "apply_extra.sh"
        if apply_extra_path.is_file():
            combined_build_text += "\n" + apply_extra_path.read_text(encoding="utf-8", errors="ignore")
        if "app.asar" in combined_build_text and "app-update.yml" not in combined_build_text:
            errors.append(f"{app_id}: Electron app referencing app.asar must remove resources/app-update.yml to disable auto-updater")
        # Reject installing SVG icons into /app/share/icons/hicolor/scalable/apps/
        # (Flatpak apps must install PNG icons only to avoid compositor/launcher SVG rendering issues).
        for build_line in combined_build_text.splitlines():
            b_stripped = build_line.strip()
            if not b_stripped or b_stripped.startswith("#"):
                continue
            if (
                "/app/share/icons/hicolor/scalable/apps/" in b_stripped
                and ".svg" in b_stripped.lower()
                and not re.match(r"^(?:-\s+)?rm\b", b_stripped)
            ):
                errors.append(
                    f"{app_id}: manifest must not install *.svg into /app/share/icons/hicolor/scalable/apps/ "
                    f"(install 256x256 and 512x512 PNG icons instead)"
                )
                break

    # Parse metainfo XML
    if metainfo_path.is_file():
        try:
            tree = ET.parse(metainfo_path)
            root = tree.getroot()
            cid = (root.findtext("id") or "").strip()
            if cid != app_id:
                errors.append(f"{app_id}: metainfo <id> ({cid!r}) != {app_id!r}")
            name = (root.findtext("name") or "").strip()
            summary = (root.findtext("summary") or "").strip()
            if not name:
                errors.append(f"{app_id}: metainfo missing <name>")
            if not summary:
                errors.append(f"{app_id}: metainfo missing <summary>")
            desc = root.find("description")
            if desc is None or not list(desc):
                errors.append(f"{app_id}: metainfo missing <description>")
            rel = root.find("./releases/release")
            if rel is None or not rel.get("version") or not rel.get("date"):
                errors.append(f"{app_id}: metainfo missing <releases><release version=... date=...>")
            for rel_el in root.findall("./releases/release"):
                rel_ver = (rel_el.get("version") or "?").strip()
                rdesc = rel_el.find("description")
                if rdesc is None:
                    continue
                for node in rdesc.iter():
                    if node.tag not in ("p", "li"):
                        continue
                    note_text = "".join(node.itertext()).strip()
                    if not note_text:
                        continue
                    snippet = note_text[:90] + ("..." if len(note_text) > 90 else "")
                    if RELEASE_CONVENTIONAL_PREFIX_RE.search(note_text):
                        errors.append(
                            f"{app_id}: release {rel_ver} contains raw conventional-commit prefix: {snippet!r}"
                        )
                    if RELEASE_GH_ARTIFACT_RE.search(note_text):
                        errors.append(
                            f"{app_id}: release {rel_ver} contains GitHub PR/author attribution artifact: {snippet!r}"
                        )
                    if RELEASE_CI_ARTIFACT_RE.search(note_text):
                        errors.append(
                            f"{app_id}: release {rel_ver} contains CI-only artifact: {snippet!r}"
                        )
            screenshots = root.findall("./screenshots/screenshot")
            if not screenshots:
                errors.append(f"{app_id}: metainfo must define at least one screenshot")
            for shot in screenshots:
                if "environment" in shot.attrib:
                    raw_env = shot.attrib.get("environment") or ""
                    env_err = validate_screenshot_environment(raw_env)
                    if env_err:
                        errors.append(f"{app_id}: invalid screenshot environment {raw_env!r} ({env_err})")
                for vid in shot.findall("video"):
                    container = (vid.attrib.get("container") or "").strip().lower()
                    codec = (vid.attrib.get("codec") or "").strip().lower()
                    if container and container not in VALID_APPSTREAM_VIDEO_CONTAINERS:
                        errors.append(
                            f"{app_id}: invalid <screenshot><video container={container!r}> "
                            f"(expected webm or matroska)"
                        )
                    if codec and codec not in VALID_APPSTREAM_VIDEO_CODECS:
                        errors.append(
                            f"{app_id}: invalid <screenshot><video codec={codec!r}> "
                            f"(expected vp9 or av1)"
                        )
                    vid_url = (vid.text or "").strip()
                    if not is_valid_https_url(vid_url):
                        errors.append(
                            f"{app_id}: <screenshot><video> URL must be a valid https:// URL (got {vid_url!r})"
                        )
                    for dim_attr in ("width", "height"):
                        if dim_attr in vid.attrib:
                            raw_dim = (vid.attrib.get(dim_attr) or "").strip()
                            if not raw_dim.isdigit() or int(raw_dim) <= 0:
                                errors.append(
                                    f"{app_id}: <screenshot><video {dim_attr}={raw_dim!r}> must be a positive integer"
                                )
            for rel_parent in ("requires", "recommends", "supports"):
                for inet in root.findall(f"./{rel_parent}/internet"):
                    val = (inet.text or "").strip()
                    if val not in ("always", "offline-only", "first-run"):
                        errors.append(
                            f"{app_id}: invalid <{rel_parent}><internet>{val}</internet> "
                            f"(must be always, offline-only, or first-run)"
                        )
            categories = [c.text.strip() for c in root.findall("./categories/category") if c.text and c.text.strip()]
            if not categories:
                errors.append(f"{app_id}: metainfo must define at least one <categories><category>")
            mi_raw = metainfo_path.read_text(encoding="utf-8", errors="ignore")
            if "flat-software" in mi_raw or "flat.software" in mi_raw:
                errors.append(f"{app_id}: metainfo still references legacy flat-software/flat.software domain")
            # Enforce FlatPort::* <custom> keys strictly match flatport.json and reject EVERY
            # flathub::* key in both <custom> and legacy <metadata> (only Flatport repo
            # publishing may ever emit verification keys from a trusted governance list).
            actual_fp_custom: dict[str, str] = {}
            for container_tag in ("custom", "metadata"):
                for el in root.findall(f"./{container_tag}/value"):
                    k = (el.get("key") or "").strip()
                    if k.lower().startswith("flathub::"):
                        errors.append(
                            f"{app_id}: package metainfo must not set {k!r} in <{container_tag}> "
                            f"(flathub::* keys are reserved and stripped during catalog publishing)"
                        )
                    if container_tag == "custom" and k.startswith("FlatPort::"):
                        if k in actual_fp_custom:
                            errors.append(f"{app_id}: duplicate AppStream <custom> key {k!r}")
                        actual_fp_custom[k] = (el.text or "").strip()
            expected_fp_custom = expected_flatport_custom(meta)
            if actual_fp_custom != expected_fp_custom:
                errors.append(
                    f"{app_id}: metainfo <custom> FlatPort::* keys out of sync with flatport.json "
                    f"(run python3 tools/sync-metainfo-custom.py)"
                )
            if (meta.get("store") or {}).get("pricing"):
                cr_el = root.find("content_rating")
                mp_val = ""
                if cr_el is not None:
                    for attr_el in cr_el.findall("content_attribute"):
                        if (attr_el.attrib.get("id") or "").strip() == "money-purchasing":
                            mp_val = (attr_el.text or "").strip().lower()
                if mp_val not in ("mild", "intense"):
                    errors.append(
                        f"{app_id}: app declares store.pricing but metainfo <content_rating> "
                        f"is missing <content_attribute id=\"money-purchasing\">mild|intense</content_attribute>"
                    )
        except ET.ParseError as e:
            errors.append(f"{app_id}: invalid XML in {metainfo_path.name}: {e}")

    # Store screenshots check (Retina/HiDPI quality gate: >= 1600px wide unless explicitly exempted)
    store_cfg = meta.get("store") or {}
    if "keywords" in store_cfg and store_cfg["keywords"] is not None:
        store_keywords = store_cfg["keywords"]
        if not isinstance(store_keywords, list):
            errors.append(f"{app_id}: store.keywords must be an array of strings")
        else:
            if len(store_keywords) > 30:
                errors.append(f"{app_id}: store.keywords has too many entries ({len(store_keywords)} > 30)")
            for k_idx, kw in enumerate(store_keywords):
                if not isinstance(kw, str) or not kw.strip():
                    errors.append(f"{app_id}: store.keywords[{k_idx}] must be a non-empty string")
                elif len(kw.strip()) > 60:
                    errors.append(f"{app_id}: store.keywords[{k_idx}] exceeds 60 characters")
    if "why_flatport" in store_cfg and store_cfg["why_flatport"] is not None:
        why_flatport = store_cfg["why_flatport"]
        if not isinstance(why_flatport, str) or not why_flatport.strip():
            errors.append(f"{app_id}: store.why_flatport must be a non-empty string")
        elif len(why_flatport) > MAX_WHY_FLATPORT_LEN:
            errors.append(
                f"{app_id}: store.why_flatport exceeds {MAX_WHY_FLATPORT_LEN} characters ({len(why_flatport)})"
            )
    if "pricing" in store_cfg and store_cfg["pricing"] is not None:
        pricing_cfg = store_cfg["pricing"]
        valid_models = {"paid", "subscription", "freemium", "in-app-purchases"}
        valid_periods = {"month", "year", "one-time", "from-month", "from-year", "from-one-time", "varies"}
        if not isinstance(pricing_cfg, dict):
            errors.append(f"{app_id}: store.pricing must be an object")
        else:
            if pricing_cfg.get("model") not in valid_models:
                errors.append(f"{app_id}: store.pricing.model must be one of {sorted(valid_models)}")
            if not isinstance(pricing_cfg.get("free_tier"), bool):
                errors.append(f"{app_id}: store.pricing.free_tier must be a boolean")
            if "headline" in pricing_cfg and pricing_cfg["headline"] is not None:
                hl = pricing_cfg["headline"]
                if not isinstance(hl, dict) or hl.get("period") not in valid_periods:
                    errors.append(f"{app_id}: store.pricing.headline.period must be one of {sorted(valid_periods)}")
            if "url" in pricing_cfg and pricing_cfg["url"] is not None:
                if not is_valid_https_url(pricing_cfg["url"]):
                    errors.append(f"{app_id}: store.pricing.url must be a valid https:// URL")
            plans = pricing_cfg.get("plans")
            if not isinstance(plans, list) or not plans:
                errors.append(f"{app_id}: store.pricing.plans must be a non-empty array")
            else:
                for p_idx, p_entry in enumerate(plans):
                    p_prefix = f"{app_id}: store.pricing.plans[{p_idx}]"
                    if not isinstance(p_entry, dict):
                        errors.append(f"{p_prefix} must be an object")
                        continue
                    if not isinstance(p_entry.get("name"), str) or not p_entry["name"].strip():
                        errors.append(f"{p_prefix}.name must be a non-empty string")
                    if "period" in p_entry and p_entry["period"] is not None:
                        if p_entry["period"] not in valid_periods:
                            errors.append(f"{p_prefix}.period must be one of {sorted(valid_periods)}")
                    if "prices" in p_entry and p_entry["prices"] is not None:
                        p_prices = p_entry["prices"]
                        if not isinstance(p_prices, dict):
                            errors.append(f"{p_prefix}.prices must be an object mapping currency code to price string")
                        else:
                            for curr, val in p_prices.items():
                                if not isinstance(curr, str) or len(curr) != 3 or not curr.isalpha():
                                    errors.append(f"{p_prefix}.prices has invalid currency key {curr!r}")
                                elif not isinstance(val, str) or not val.strip():
                                    errors.append(f"{p_prefix}.prices[{curr!r}] must be a non-empty string")
    if "system_requirements" in store_cfg and store_cfg["system_requirements"] is not None:
        sysreq_cfg = store_cfg["system_requirements"]
        if not isinstance(sysreq_cfg, dict):
            errors.append(f"{app_id}: store.system_requirements must be an object")
        else:
            has_any_tier = False
            for tier_key in ("minimum", "recommended"):
                if tier_key in sysreq_cfg and sysreq_cfg[tier_key] is not None:
                    tier_obj = sysreq_cfg[tier_key]
                    if not isinstance(tier_obj, dict):
                        errors.append(f"{app_id}: store.system_requirements.{tier_key} must be an object")
                        continue
                    has_any_tier = True
                    for spec_k, spec_v in tier_obj.items():
                        if spec_k in ("cpu", "apple_silicon", "ram", "gpu", "vulkan", "opengl", "storage"):
                            if not isinstance(spec_v, str) or not spec_v.strip():
                                errors.append(f"{app_id}: store.system_requirements.{tier_key}.{spec_k} must be a non-empty string")
                        elif spec_k in ("cpu_cores", "ram_gb", "vram_gb", "storage_gb"):
                            if not isinstance(spec_v, (int, float)) or isinstance(spec_v, bool) or spec_v <= 0:
                                errors.append(f"{app_id}: store.system_requirements.{tier_key}.{spec_k} must be a positive number")
                        else:
                            errors.append(f"{app_id}: store.system_requirements.{tier_key} has unknown key {spec_k!r}")
            if not has_any_tier:
                errors.append(f"{app_id}: store.system_requirements must define minimum and/or recommended")
    if "videos" in store_cfg and store_cfg["videos"] is not None:
        store_videos = store_cfg["videos"]
        if not isinstance(store_videos, list):
            errors.append(f"{app_id}: store.videos must be an array")
        else:
            for v_idx, v_entry in enumerate(store_videos):
                prefix = f"{app_id}: store.videos[{v_idx}]"
                if not isinstance(v_entry, dict):
                    errors.append(f"{prefix} must be an object")
                    continue
                if not is_valid_https_url(v_entry.get("webm_url")):
                    errors.append(f"{prefix}.webm_url is required and must be a valid https:// URL")
                if "hls_url" in v_entry and v_entry["hls_url"] is not None:
                    if not is_valid_https_url(v_entry["hls_url"]):
                        errors.append(f"{prefix}.hls_url must be a valid https:// URL")
                if "poster_url" in v_entry and v_entry["poster_url"] is not None:
                    if not is_valid_https_url(v_entry["poster_url"]):
                        errors.append(f"{prefix}.poster_url must be a valid https:// URL")
                for dim_key in ("width", "height", "duration"):
                    if not is_positive_int(v_entry.get(dim_key)):
                        errors.append(f"{prefix}.{dim_key} must be a positive integer")
                if "webm_size_bytes" in v_entry and v_entry["webm_size_bytes"] is not None:
                    if not is_positive_int(v_entry["webm_size_bytes"]):
                        errors.append(f"{prefix}.webm_size_bytes must be a positive integer")
                if "captions" in v_entry and v_entry["captions"] is not None:
                    v_caps = v_entry["captions"]
                    if not isinstance(v_caps, dict):
                        errors.append(f"{prefix}.captions must be an object mapping locale to caption")
                    else:
                        for c_lang, c_text in v_caps.items():
                            if not isinstance(c_lang, str) or not c_lang.strip():
                                errors.append(f"{prefix}.captions contains an empty locale key")
                            elif not isinstance(c_text, str) or not c_text.strip():
                                errors.append(f"{prefix}.captions[{c_lang!r}] must be a non-empty string")
                            elif FORBIDDEN_CAPTION_RE.search(c_text):
                                errors.append(
                                    f"{prefix}.captions[{c_lang!r}] contains a forbidden internal/legacy name"
                                )
    store_shots = store_cfg.get("screenshots") or []
    compact_exempt = set(store_cfg.get("compact_screenshots") or [])
    legacy_lowres = bool(store_cfg.get("screenshot_upgrade_pending", False))
    if not store_shots:
        errors.append(f"{app_id}: flatport.json store.screenshots must list at least one local screenshot")
    for rel_shot in store_shots:
        sp = app_dir / rel_shot
        if not sp.is_file() or sp.stat().st_size == 0:
            errors.append(f"{app_id}: missing or empty screenshot {rel_shot}")
            continue
        dims = image_dimensions(sp)
        if not dims:
            errors.append(f"{app_id}: could not read image dimensions of {rel_shot}")
            continue
        w, h = dims
        if w < 1600 and rel_shot not in compact_exempt and not legacy_lowres:
            errors.append(f"{app_id}: screenshot {rel_shot} is low-res ({w}x{h}); must be >= 1600px wide (Retina 2K+ preferred)")
        if w > MAX_SCREENSHOT_WIDTH or h > MAX_SCREENSHOT_HEIGHT:
            errors.append(
                f"{app_id}: screenshot {rel_shot} exceeds max size ({w}x{h} > {MAX_SCREENSHOT_WIDTH}x{MAX_SCREENSHOT_HEIGHT}); "
                f"run `python3 tools/resize-screenshots.py --app {app_id}`"
            )
        if h > 0 and rel_shot not in compact_exempt:
            ratio = w / h
            if ratio < 1.25 or ratio > 2.40:
                print(f"WARN {app_id}: screenshot {rel_shot} has unusual aspect ratio ({w}x{h}, {ratio:.2f}:1; prefer 16:10 or 16:9)")

    # High-res square PNG icon check (PNG >= 256x256 required; SVG-only is not allowed)
    icons_dir = app_dir / "icons"
    has_hires_png = False
    if icons_dir.is_dir():
        for icon in icons_dir.rglob("*"):
            if not icon.is_file():
                continue
            if icon.suffix.lower() == ".svg":
                try:
                    svg_root = ET.parse(icon).getroot()
                    vb = (svg_root.attrib.get("viewBox") or "").replace(",", " ").split()
                    if len(vb) == 4:
                        vw, vh = float(vb[2]), float(vb[3])
                        if abs(vw - vh) > 1.0:
                            errors.append(f"{app_id}: SVG icon {icon.name} is not square (viewBox {vw:g}x{vh:g})")
                except Exception:
                    pass
            elif icon.suffix.lower() == ".png":
                dims = png_dimensions(icon)
                if dims:
                    if dims[0] != dims[1]:
                        errors.append(f"{app_id}: PNG icon {icon.name} is not square ({dims[0]}x{dims[1]})")
                    if dims[0] >= 256 and dims[1] >= 256:
                        has_hires_png = True
    if not has_hires_png:
        errors.append(f"{app_id}: icons/ must contain at least a 256x256 PNG icon (SVG-only is not allowed)")

    # Validate primary and any sub-app (<app-id>.*.desktop) desktop files
    desktop_files = sorted(p for p in app_dir.glob("*.desktop") if p.is_file())
    for dp in desktop_files:
        errors.extend(validate_desktop_file(app_id, dp, icons_dir))

    # Shell script syntax check
    for sh in app_dir.rglob("*.sh"):
        res = subprocess.run(["bash", "-n", str(sh)], capture_output=True, text=True)
        if res.returncode != 0:
            errors.append(f"{app_id}: bash -n failed on {sh.relative_to(app_dir)}: {res.stderr.strip()}")

    # Translations JSON check
    trans_dir = app_dir / "translations"
    if trans_dir.is_dir():
        for tf in sorted(trans_dir.glob("*.json")):
            try:
                tdata = json.loads(tf.read_text(encoding="utf-8"))
                if not isinstance(tdata, dict):
                    errors.append(f"{app_id}: {tf.name} must be a JSON object")
            except json.JSONDecodeError as e:
                errors.append(f"{app_id}: invalid JSON in translations/{tf.name}: {e}")

    # System Flatpak/AppStream validators when available (Linux / CI container)
    if run_system_tools:
        if shutil.which("desktop-file-validate"):
            for dp in desktop_files:
                res = subprocess.run(["desktop-file-validate", str(dp)], capture_output=True, text=True)
                if res.returncode != 0:
                    errors.append(f"{app_id}: desktop-file-validate failed on {dp.name}:\n{res.stdout}{res.stderr}".strip())
        if metainfo_path.is_file() and shutil.which("appstreamcli"):
            res = subprocess.run(["appstreamcli", "validate", "--no-net", str(metainfo_path)], capture_output=True, text=True)
            if res.returncode != 0:
                errors.append(f"{app_id}: appstreamcli validate failed:\n{res.stdout}{res.stderr}".strip())

    return errors


# Standard open protocols that multiple competing apps may legitimately handle.
SHARED_URI_SCHEMES: frozenset[str] = frozenset({
    "http", "https", "mailto", "ftp", "ftps", "sftp", "smb", "ssh",
    "tel", "callto", "sms", "geo", "magnet", "irc", "ircs",
    "news", "nntp", "feed", "rss", "atom", "webcal", "webcals",
    "mid", "cid", "rtsp", "mms", "dav", "davs", "file",
    "about", "unknown", "xdg-open",
})

# Explicitly reviewed custom URI schemes shared with an approved third-party client.
# Any duplicate custom scheme outside this allowlist fails CI to prevent scheme hijacking.
ALLOWED_SHARED_CUSTOM_SCHEMES: dict[str, frozenset[str]] = {
    "spotify": frozenset({"com.spotify.Client", "rocks.spotifast.Spotifast"}),
    "whatsapp": frozenset({"rocks.zapfast.ZapFast", "org.luminusos.ZapTide"}),
}

SCHEME_HANDLER_RE = re.compile(r"x-scheme-handler/([A-Za-z0-9+.-]+)", re.IGNORECASE)


def extract_app_uri_schemes(app_dir: Path) -> set[str]:
    """Return lowercase custom/standard URI schemes declared by an app."""
    schemes: set[str] = set()
    for p in app_dir.iterdir():
        if not p.is_file():
            continue
        if p.suffix in (".desktop", ".xml") or p.name == "xdg-settings":
            try:
                text = p.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue
            for m in SCHEME_HANDLER_RE.findall(text):
                schemes.add(m.lower())
    return schemes


def validate_uri_scheme_collisions(target_ids: set[str]) -> list[str]:
    """Reject duplicate custom x-scheme-handler/* claims across the catalog."""
    errors: list[str] = []
    scheme_owners: dict[str, list[str]] = {}
    for app_dir in sorted(p for p in APPS_DIR.iterdir() if p.is_dir() and not p.name.startswith(".")):
        for scheme in sorted(extract_app_uri_schemes(app_dir)):
            if scheme in SHARED_URI_SCHEMES:
                continue
            scheme_owners.setdefault(scheme, []).append(app_dir.name)

    for scheme, owners in sorted(scheme_owners.items()):
        if len(owners) <= 1:
            continue
        if not (set(owners) & target_ids):
            continue
        allowed = ALLOWED_SHARED_CUSTOM_SCHEMES.get(scheme)
        if allowed and set(owners).issubset(allowed):
            continue
        errors.append(
            f"Duplicate custom URI scheme 'x-scheme-handler/{scheme}' claimed by multiple apps: "
            f"{', '.join(owners)}. Custom app URI schemes must be unique to prevent scheme hijacking "
            f"(unless explicitly allowlisted in tools/validate.py)."
        )
    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate FlatPort catalog apps")
    parser.add_argument("paths", nargs="*", help="Optional app ID(s) or paths to app directories")
    parser.add_argument("--app", action="append", help="Specific app ID(s) to validate (default: all)")
    parser.add_argument("--no-system-tools", action="store_true", help="Skip desktop-file-validate and appstreamcli")
    args = parser.parse_args()

    selected: list[Path] = []
    for raw in (args.app or []) + (args.paths or []):
        p = Path(raw)
        if p.is_dir():
            selected.append(p.resolve())
        elif (ROOT / raw).is_dir():
            selected.append((ROOT / raw).resolve())
        else:
            selected.append(APPS_DIR / p.name)

    if selected:
        targets = selected
    else:
        targets = sorted(p for p in APPS_DIR.iterdir() if p.is_dir() and not p.name.startswith("."))

    if not targets:
        print("No apps found to validate.", file=sys.stderr)
        return 1

    all_errors: list[str] = []
    for app_dir in targets:
        errs = validate_app(app_dir, run_system_tools=not args.no_system_tools)
        if errs:
            all_errors.extend(errs)
            print(f"FAIL {app_dir.name} ({len(errs)} error(s))")
        else:
            print(f"PASS {app_dir.name}")

    all_errors.extend(validate_uri_scheme_collisions({p.name for p in targets}))

    if all_errors:
        print("\nValidation errors:", file=sys.stderr)
        for e in all_errors:
            print(f"  - {e}", file=sys.stderr)
        return 1

    print(f"\nValidated {len(targets)} app(s) cleanly.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
