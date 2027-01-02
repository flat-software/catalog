#!/usr/bin/env python3
"""Sync catalog app metadata, icons, and screenshots into website/public/ and website/src/data/."""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import struct
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from xml.sax.saxutils import escape as xml_escape

ROOT = Path(__file__).resolve().parent.parent
APPS_DIR = ROOT / "apps"
PUBLIC_DIR = ROOT / "website" / "public"
DATA_DIR = ROOT / "website" / "src" / "data"
MEDIA_DIR = PUBLIC_DIR / "media"
FLATPAKREFS_DIR = PUBLIC_DIR / "apps"
REPO_MANIFEST_PATH = PUBLIC_DIR / "repo.flatpakrepo"
GITHUB_STARS_PATH = PUBLIC_DIR / "github-stars.json"
PROVENANCE_PATH = DATA_DIR / "provenance.json"
ARCH_ORDER = ("x86_64", "aarch64")
SITE_ORIGIN = "https://flatport.org"


def short_file_hash(file_path: Path) -> str:
    return hashlib.sha256(file_path.read_bytes()).hexdigest()[:10]
REPO_URL = "https://dl.flatport.org/repo/"
RUNTIME_REPO_URL = "https://dl.flathub.org/repo/flathub.flatpakrepo"
XML_LANG = "{http://www.w3.org/XML/1998/namespace}lang"

TIER_INFO = {
    "gold": {
        "label": "Gold",
        "summary": "Works seamlessly out of the box with our tightest privacy sandbox.",
    },
    "silver": {
        "label": "Silver",
        "summary": "Runs natively on modern displays, with reviewed access to specific folders, hardware, or developer tools.",
    },
    "compatible": {
        "label": "Compatible",
        "summary": "Tested and works reliably using compatibility mode.",
    },
    "pending": {
        "label": "Pending",
        "summary": "Newly packaged; awaiting hands-on verification.",
    },
}

DISCLOSURE_LABELS = {
    "secret-service-keyring": "Uses the shared desktop keychain rather than isolated per-app encrypted storage",
    "host-command-access": "Can run commands and developer tools outside its sandbox",
    "documents-folder-access": "Can access your Documents folder",
    "pictures-folder-access": "Can access your Pictures folder",
    "videos-folder-access": "Can access your Videos folder",
    "music-folder-access": "Can access your Music folder",
    "media-folders-access": "Can access your media folders (Documents, Pictures, Videos, Music)",
    "direct-camera-v4l2": "Direct webcam access (until upstream supports the Camera portal)",
    "usb-license-dongle": "USB device access for hardware license dongles",
    "xwayland-required": "Runs via compatibility mode (upstream does not yet support native Wayland)",
    "proprietary-extra-data": "Downloads the official vendor binary at install time and verifies its checksum",
    "gpu-hardware-access": "Direct GPU hardware access for graphics acceleration or compute",
}


VALID_PROVENANCE = {"source", "repackaged", "extra-data"}
LIGHT_DEFAULT_ENVS = frozenset({
    "gnome",
    "plasma",
    "kde",
    "elementary",
    "xfce",
    "mate",
    "lxde",
    "windows",
    "macos",
})
PROPRIETARY_LICENSE_RE = re.compile(r"LicenseRef-proprietary(?:=(https?://\S+))?", re.IGNORECASE)
LOCAL_LICENSE_URL_RE = re.compile(
    r"^https://raw\.githubusercontent\.com/flatport/catalog/main/apps/([^/]+)/(.+)$"
)


def parse_license_info(raw_license: str, app_id: str, app_dir: Path) -> dict:
    raw = raw_license.strip()
    if not raw:
        return {
            "raw": "",
            "label": "",
            "isProprietary": False,
            "url": None,
            "text": None,
        }

    extracted_url: str | None = None
    is_proprietary = False

    def _replace(match: re.Match[str]) -> str:
        nonlocal extracted_url, is_proprietary
        is_proprietary = True
        if extracted_url is None and match.group(1):
            extracted_url = match.group(1)
        return "Proprietary"

    label = PROPRIETARY_LICENSE_RE.sub(_replace, raw)
    label = re.sub(r"\s+AND\s+", " + ", label)
    label = " ".join(label.split())

    url: str | None = extracted_url
    text: str | None = None

    if url:
        local_match = LOCAL_LICENSE_URL_RE.match(url)
        if local_match and local_match.group(1) == app_id:
            rel_file = local_match.group(2)
            resolved_app_dir = app_dir.resolve()
            candidate = (app_dir / rel_file).resolve()
            try:
                candidate.relative_to(resolved_app_dir)
                in_dir = True
            except ValueError:
                in_dir = False
            if in_dir and candidate.is_file():
                text = candidate.read_text(encoding="utf-8").strip()
                url = None

    return {
        "raw": raw,
        "label": label,
        "isProprietary": is_proprietary,
        "url": url,
        "text": text,
    }


def resolve_provenance(raw_provenance: object, packaging: str) -> str:
    if isinstance(raw_provenance, str) and raw_provenance in VALID_PROVENANCE:
        return raw_provenance
    return "extra-data" if packaging == "extra-data" else "repackaged"


def _strip_yaml_scalar(raw: str) -> str:
    trimmed = raw.strip()
    if not trimmed:
        return ""
    if trimmed[0] in ('"', "'"):
        quote = trimmed[0]
        end_idx = trimmed.find(quote, 1)
        return trimmed[1:end_idx].strip() if end_idx > 0 else trimmed[1:].strip()
    return trimmed.split("#", 1)[0].strip()


def manifest_has_network_access(manifest_path: Path) -> bool:
    if not manifest_path.is_file():
        return True
    raw = manifest_path.read_text(encoding="utf-8")
    if manifest_path.suffix.lower() == ".json":
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError:
            return True
        finish_args = parsed.get("finish-args")
        return isinstance(finish_args, list) and "--share=network" in finish_args

    in_finish_args = False
    for line in raw.splitlines():
        if not in_finish_args:
            match = re.match(r"^finish-args\s*:(.*)$", line)
            if match:
                rest = match.group(1).strip()
                if rest and not rest.startswith("#") and rest.startswith("["):
                    close_idx = rest.find("]")
                    inner = rest[1:close_idx] if close_idx >= 0 else rest[1:]
                    return any(_strip_yaml_scalar(item) == "--share=network" for item in inner.split(","))
                in_finish_args = True
            continue

        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if not line[0].isspace() and not line.startswith("-"):
            break
        item_match = re.match(r"^-\s+(.*)$", stripped)
        if item_match and _strip_yaml_scalar(item_match.group(1)) == "--share=network":
            return True
    return False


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
        if data[12:16] == b"VP8X":
            return (1 + int.from_bytes(data[24:27], "little"), 1 + int.from_bytes(data[27:30], "little"))
    return None


def png_size(path: Path) -> int:
    dims = image_dimensions(path)
    return min(dims) if dims else 0


SUPPORTED_STORE_LOCALES = ("en", "fr", "de", "es", "ja", "ko", "zh-Hans")
PRIMARY_PNG_RE = re.compile(r"^(?:icon)?\d+\.png$", re.IGNORECASE)
DESKTOP_KEY_LOCALE_RE = re.compile(r"^([A-Za-z0-9-]+)\[([^\]]+)\]$")


def is_primary_icon(path: Path, app_id: str) -> bool:
    name = path.name.lower()
    if "symbolic" in name:
        return False
    app_id_lower = app_id.lower()
    if name.endswith(".svg"):
        return name in ("icon.svg", "scalable.svg", f"{app_id_lower}.svg")
    if name.endswith(".png"):
        return bool(PRIMARY_PNG_RE.match(name)) or name == f"{app_id_lower}.png"
    return False


def pick_best_icon(app_dir: Path, app_id: str | None = None) -> Path | None:
    icons_dir = app_dir / "icons"
    if not icons_dir.is_dir():
        return None
    resolved_app_id = app_id or app_dir.name
    all_svgs = [p for p in sorted(icons_dir.rglob("*.svg")) if "symbolic" not in p.name.lower()]
    all_pngs = [p for p in sorted(icons_dir.rglob("*.png")) if "symbolic" not in p.name.lower()]

    primary_svgs = [p for p in all_svgs if is_primary_icon(p, resolved_app_id)]
    if primary_svgs:
        return primary_svgs[0]
    primary_pngs = [p for p in all_pngs if is_primary_icon(p, resolved_app_id)]
    if primary_pngs:
        return max(primary_pngs, key=png_size)

    if all_svgs:
        return all_svgs[0]
    if all_pngs:
        return max(all_pngs, key=png_size)
    return None


def normalize_desktop_locale(raw: str) -> tuple[str, int] | None:
    """Normalize a .desktop locale tag to a supported storefront locale with match priority."""
    cleaned = raw.strip().split("@", 1)[0].split(".", 1)[0].replace("_", "-")
    if not cleaned:
        return None
    lower = cleaned.lower()
    if lower in ("zh-cn", "zh-hans", "zh-hans-cn"):
        return ("zh-Hans", 2)
    if lower in ("zh-sg", "zh-hans-sg", "zh"):
        return ("zh-Hans", 1)
    if lower.startswith("zh-"):
        return None
    if lower in ("en", "fr", "de", "es", "ja", "ko"):
        return (lower, 2)
    base = lower.split("-", 1)[0]
    if base in ("en", "fr", "de", "es", "ja", "ko"):
        return (base, 1)
    return None


def pick_sub_app_icon(app_dir: Path, app_id: str, suffix: str, icon_key: str) -> Path | None:
    icons_dir = app_dir / "icons"
    if not icons_dir.is_dir():
        return None
    files = [p for p in sorted(icons_dir.rglob("*")) if p.is_file() and "symbolic" not in p.name.lower()]
    by_lower_name = {p.name.lower(): p for p in files}

    stems: list[str] = []
    def _add_stem(value: str) -> None:
        cleaned = value.strip()
        if cleaned:
            lower = cleaned.lower()
            for ext in (".png", ".svg"):
                if lower.endswith(ext):
                    cleaned = cleaned[: -len(ext)]
                    break
            if cleaned and cleaned.lower() not in [s.lower() for s in stems]:
                stems.append(cleaned)

    _add_stem(suffix)
    if icon_key:
        prefix = f"{app_id}."
        if icon_key.startswith(prefix):
            _add_stem(icon_key[len(prefix) :])
        _add_stem(icon_key)

    for stem in stems:
        s = stem.lower()
        for candidate in (f"{s}512.png", f"{s}-512.png", f"{s}_512.png"):
            if candidate in by_lower_name:
                return by_lower_name[candidate]
        for candidate in (f"{s}256.png", f"{s}-256.png", f"{s}_256.png"):
            if candidate in by_lower_name:
                return by_lower_name[candidate]
        svg_candidate = f"{s}.svg"
        if svg_candidate in by_lower_name:
            return by_lower_name[svg_candidate]
        png_pattern = re.compile(rf"^{re.escape(s)}(?:[-_]?\d+)?\.png$", re.IGNORECASE)
        other_pngs = [p for p in files if png_pattern.match(p.name)]
        if other_pngs:
            return max(other_pngs, key=png_size)
    return None


def deduplicate_keywords(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for raw in items:
        cleaned = " ".join(raw.split())
        if not cleaned:
            continue
        key = cleaned.lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(cleaned)
    return out


DESKTOP_KEYWORD_LOCALE_RE = re.compile(r"^(Keywords|GenericName)\[([^\]]+)\]$")


def parse_desktop_keywords(app_dir: Path, app_id: str) -> tuple[list[str], dict[str, list[str]]]:
    primary = f"{app_id}.desktop"
    desktops = sorted(
        (
            p
            for p in app_dir.glob("*.desktop")
            if p.name == primary or p.name.startswith(f"{app_id}.")
        ),
        key=lambda p: (0 if p.name == primary else 1, p.name),
    )
    base_terms: list[str] = []
    localized_terms: dict[str, list[str]] = {}
    for dp in desktops:
        is_primary = dp.name == primary
        in_entry = False
        for raw_line in dp.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("[") and line.endswith("]"):
                if line == "[Desktop Entry]":
                    in_entry = True
                    continue
                if in_entry:
                    break
                continue
            if not in_entry or "=" not in line:
                continue
            key, val = (p.strip() for p in line.split("=", 1))
            if not val:
                continue
            if key == "Keywords":
                base_terms.extend(k.strip() for k in val.split(";") if k.strip())
            elif key == "GenericName" or (not is_primary and key == "Name"):
                base_terms.append(val)
            else:
                m = DESKTOP_KEYWORD_LOCALE_RE.match(key)
                if m:
                    field, raw_loc = m.group(1), m.group(2)
                    norm = normalize_desktop_locale(raw_loc)
                    if not norm or norm[0] == "en":
                        continue
                    loc = norm[0]
                    bucket = localized_terms.setdefault(loc, [])
                    if field == "Keywords":
                        bucket.extend(k.strip() for k in val.split(";") if k.strip())
                    else:
                        bucket.append(val)
    keywords_i18n = {
        loc: deduped
        for loc, vals in localized_terms.items()
        if (deduped := deduplicate_keywords(vals))
    }
    return deduplicate_keywords(base_terms), keywords_i18n


def parse_included_apps(
    app_dir: Path,
    app_id: str,
    app_media: Path,
    fallback_icon_path: str | None,
) -> list[dict]:
    primary_filename = f"{app_id}.desktop"
    prefix = f"{app_id}."
    included: list[dict] = []

    for desktop_path in sorted(app_dir.glob("*.desktop")):
        fname = desktop_path.name
        if fname == primary_filename or not fname.startswith(prefix):
            continue
        suffix = fname[len(prefix) : -len(".desktop")]
        if not suffix:
            continue

        in_entry = False
        entry_type = ""
        no_display = False
        hidden = False
        icon_key = ""
        base_name = ""
        base_comment = ""
        base_generic = ""
        localized_names: dict[str, tuple[int, str]] = {}
        localized_comments: dict[str, tuple[int, str]] = {}
        localized_generics: dict[str, tuple[int, str]] = {}

        for raw_line in desktop_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("[") and line.endswith("]"):
                if line == "[Desktop Entry]":
                    in_entry = True
                    continue
                if in_entry:
                    break
                continue
            if not in_entry or "=" not in line:
                continue

            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip()
            if not val:
                continue

            if key == "Type":
                entry_type = val
            elif key == "NoDisplay":
                no_display = val.lower() == "true"
            elif key == "Hidden":
                hidden = val.lower() == "true"
            elif key == "Icon":
                icon_key = val
            elif key == "Name":
                base_name = val
            elif key == "Comment":
                base_comment = val
            elif key == "GenericName":
                base_generic = val
            else:
                match = DESKTOP_KEY_LOCALE_RE.match(key)
                if match:
                    field, raw_loc = match.group(1), match.group(2)
                    norm = normalize_desktop_locale(raw_loc)
                    if not norm:
                        continue
                    loc, prio = norm
                    if field == "Name":
                        if loc not in localized_names or prio > localized_names[loc][0]:
                            localized_names[loc] = (prio, val)
                    elif field == "Comment":
                        if loc not in localized_comments or prio > localized_comments[loc][0]:
                            localized_comments[loc] = (prio, val)
                    elif field == "GenericName":
                        if loc not in localized_generics or prio > localized_generics[loc][0]:
                            localized_generics[loc] = (prio, val)

        if entry_type != "Application" or no_display or hidden or not base_name:
            continue

        names: dict[str, str] = {"en": base_name}
        for loc in SUPPORTED_STORE_LOCALES:
            if loc == "en":
                continue
            if loc in localized_names:
                names[loc] = localized_names[loc][1]

        summary = base_comment or base_generic
        summaries: dict[str, str] = {}
        if summary:
            summaries["en"] = summary
        for loc in SUPPORTED_STORE_LOCALES:
            if loc == "en":
                continue
            if loc in localized_comments:
                summaries[loc] = localized_comments[loc][1]
            elif loc in localized_generics:
                summaries[loc] = localized_generics[loc][1]

        sub_icon_path = fallback_icon_path or ""
        src_icon = pick_sub_app_icon(app_dir, app_id, suffix, icon_key)
        if src_icon is not None:
            apps_media_dir = app_media / "apps"
            apps_media_dir.mkdir(parents=True, exist_ok=True)
            dest_name = f"{suffix}.{short_file_hash(src_icon)}{src_icon.suffix.lower()}"
            shutil.copy2(src_icon, apps_media_dir / dest_name)
            sub_icon_path = f"/media/{app_id}/apps/{dest_name}"

        included.append({
            "id": f"{app_id}.{suffix}",
            "name": base_name,
            "names": names,
            "summary": summary,
            "summaries": summaries,
            "icon_path": sub_icon_path,
        })

    included.sort(key=lambda item: (item["name"].lower(), item["id"].lower()))
    return included


def normalize_appstream_language(raw: str) -> str:
    cleaned = raw.strip().replace("_", "-")
    if not cleaned:
        return ""
    lower = cleaned.lower()
    if lower in ("zh-cn", "zh-sg", "zh-hans"):
        return "zh-Hans"
    if lower in ("zh-tw", "zh-hk", "zh-mo", "zh-hant"):
        return "zh-Hant"
    if lower == "en-us":
        return "en"
    parts = cleaned.split("-")
    if len(parts) == 2 and len(parts[1]) == 2:
        return f"{parts[0].lower()}-{parts[1].upper()}"
    return cleaned


def read_github_stars() -> dict[str, dict]:
    if not GITHUB_STARS_PATH.is_file():
        return {}
    try:
        parsed = json.loads(GITHUB_STARS_PATH.read_text(encoding="utf-8"))
        repos = parsed.get("repos")
        return repos if isinstance(repos, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def read_provenance() -> dict[str, dict]:
    if not PROVENANCE_PATH.is_file():
        return {}
    try:
        parsed = json.loads(PROVENANCE_PATH.read_text(encoding="utf-8"))
        apps = parsed.get("apps")
        return apps if isinstance(apps, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def read_published_apps() -> dict[str, list[str]] | None:
    if os.environ.get("FLATPORT_INCLUDE_UNPUBLISHED") == "1":
        return None
    if not PROVENANCE_PATH.is_file():
        return None
    try:
        parsed = json.loads(PROVENANCE_PATH.read_text(encoding="utf-8"))
        raw = parsed.get("published_apps")
        if not isinstance(raw, dict):
            return None
        out: dict[str, list[str]] = {}
        for app_id, arches in raw.items():
            if isinstance(app_id, str) and isinstance(arches, list):
                clean = [a for a in arches if isinstance(a, str) and a.strip()]
                if clean:
                    out[app_id] = clean
        return out or None
    except (OSError, json.JSONDecodeError):
        return None


def read_published_versions() -> dict[str, dict[str, str]] | None:
    if os.environ.get("FLATPORT_INCLUDE_UNPUBLISHED") == "1":
        return None
    if not PROVENANCE_PATH.is_file():
        return None
    try:
        parsed = json.loads(PROVENANCE_PATH.read_text(encoding="utf-8"))
        raw = parsed.get("published_versions")
        if not isinstance(raw, dict):
            return None
        out: dict[str, dict[str, str]] = {}
        for app_id, arch_map in raw.items():
            if isinstance(app_id, str) and isinstance(arch_map, dict):
                clean = {
                    str(arch): str(ver).strip()
                    for arch, ver in arch_map.items()
                    if isinstance(arch, str) and isinstance(ver, str) and ver.strip()
                }
                if clean:
                    out[app_id] = clean
        return out or None
    except (OSError, json.JSONDecodeError):
        return None


def reconcile_published_releases(
    app_id: str,
    releases: list[dict],
    published_versions: dict[str, dict[str, str]] | None,
    effective_arches: list[str],
    pinned_log: list[str],
) -> list[dict]:
    if not published_versions:
        return releases
    live_by_arch = published_versions.get(app_id)
    if not live_by_arch:
        return releases
    relevant = [live_by_arch[a] for a in effective_arches if live_by_arch.get(a)]
    live_versions = relevant or [v for v in live_by_arch.values() if v]
    if not live_versions:
        return releases

    version_to_idx = {r.get("version", ""): idx for idx, r in enumerate(releases)}
    if all(v in version_to_idx for v in live_versions):
        start_idx = max(version_to_idx[v] for v in live_versions)
        if start_idx > 0:
            git_v = releases[0].get("version", "?") if releases else "?"
            live_v = releases[start_idx].get("version", "?")
            pinned_log.append(f"{app_id} (git={git_v} -> live={live_v})")
            return releases[start_idx:]
        return releases

    primary_live = live_by_arch.get("x86_64") or live_by_arch.get("aarch64") or live_versions[0]
    if primary_live in version_to_idx:
        idx = version_to_idx[primary_live]
        if idx > 0:
            git_v = releases[0].get("version", "?") if releases else "?"
            pinned_log.append(f"{app_id} (git={git_v} -> live={primary_live})")
        return releases[idx:]
    git_v = releases[0].get("version", "?") if releases else "?"
    pinned_log.append(f"{app_id} (git={git_v} -> live={primary_live} [unlisted in metainfo])")
    return [{"version": primary_live, "date": "", "notes": [], "notes_i18n": {}}]


def _size_bytes_or_none(raw: object) -> int | None:
    if isinstance(raw, int) and not isinstance(raw, bool) and raw > 0:
        return raw
    return None


def ordered_build_reports(app_provenance: object) -> list[dict]:
    if not isinstance(app_provenance, dict):
        return []
    ordered_arches = [a for a in ARCH_ORDER if a in app_provenance]
    ordered_arches.extend(sorted(a for a in app_provenance if a not in ARCH_ORDER))
    reports: list[dict] = []
    for arch in ordered_arches:
        entry = app_provenance.get(arch)
        if isinstance(entry, dict):
            normalized = dict(entry)
            normalized["installed_size"] = _size_bytes_or_none(entry.get("installed_size"))
            normalized["download_size"] = _size_bytes_or_none(entry.get("download_size"))
            reports.append(normalized)
    return reports


def primary_app_sizes(build_reports: list[dict]) -> tuple[int | None, int | None]:
    """Return top-level (installed_size, download_size) preferring x86_64 then aarch64."""
    by_arch = {
        str(report.get("arch")): report
        for report in build_reports
        if isinstance(report, dict) and report.get("arch")
    }
    ordered_candidates = [by_arch[a] for a in ARCH_ORDER if a in by_arch]
    ordered_candidates.extend(
        report for report in build_reports if isinstance(report, dict) and report.get("arch") not in ARCH_ORDER
    )

    installed_size: int | None = None
    download_size: int | None = None
    for report in ordered_candidates:
        if installed_size is None:
            installed_size = _size_bytes_or_none(report.get("installed_size"))
        if download_size is None:
            download_size = _size_bytes_or_none(report.get("download_size"))
        if installed_size is not None and download_size is not None:
            break
    return installed_size, download_size


def parse_metainfo(metainfo_path: Path) -> dict:
    tree = ET.parse(metainfo_path)
    root = tree.getroot()

    names: dict[str, str] = {}
    for el in root.findall("name"):
        lang = el.attrib.get(XML_LANG, "en")
        if el.text:
            names[lang] = el.text.strip()

    summaries: dict[str, str] = {}
    for el in root.findall("summary"):
        lang = el.attrib.get(XML_LANG, "en")
        if el.text:
            summaries[lang] = el.text.strip()

    descriptions: dict[str, list[str]] = {}
    desc = root.find("description")
    if desc is not None:
        for child in desc:
            lang = child.attrib.get(XML_LANG, "en")
            if child.tag == "p" and child.text:
                descriptions.setdefault(lang, []).append(" ".join(child.text.split()))
            elif child.tag == "ul":
                for li in child.findall("li"):
                    li_lang = li.attrib.get(XML_LANG, lang)
                    if li.text:
                        descriptions.setdefault(li_lang, []).append("• " + " ".join(li.text.split()))

    urls = {u.attrib.get("type", "homepage"): (u.text or "").strip() for u in root.findall("url") if u.text}
    categories = [c.text.strip() for c in root.findall("./categories/category") if c.text]
    meta_keywords: list[str] = []
    meta_keywords_i18n: dict[str, list[str]] = {}
    for kw_el in root.findall("./keywords/keyword"):
        txt = (kw_el.text or "").strip()
        if not txt:
            continue
        klang = kw_el.attrib.get(XML_LANG, "en")
        if klang == "en":
            meta_keywords.append(txt)
        else:
            norm = normalize_desktop_locale(klang)
            loc = norm[0] if norm else klang
            if loc == "en":
                meta_keywords.append(txt)
            else:
                meta_keywords_i18n.setdefault(loc, []).append(txt)
    languages: list[str] = []
    seen_langs: set[str] = set()
    for lang_el in root.findall("./languages/lang"):
        if lang_el.text:
            norm = normalize_appstream_language(lang_el.text)
            if norm and norm not in seen_langs:
                seen_langs.add(norm)
                languages.append(norm)

    oars_attrs: dict[str, str] = {}
    cr_el = root.find("content_rating")
    if cr_el is not None:
        for attr_el in cr_el.findall("content_attribute"):
            attr_id = (attr_el.attrib.get("id") or "").strip()
            attr_val = (attr_el.text or "").strip().lower()
            if attr_id and attr_val in ("mild", "moderate", "intense"):
                oars_attrs[attr_id] = attr_val

    releases = []
    for rel in root.findall("./releases/release")[:30]:
        notes_by_lang: dict[str, list[str]] = {}
        rdesc = rel.find("description")
        if rdesc is not None:
            for child in rdesc:
                lang = child.attrib.get(XML_LANG, "en")
                if child.tag == "p":
                    txt = " ".join("".join(child.itertext()).split())
                    if txt:
                        notes_by_lang.setdefault(lang, []).append(txt)
                elif child.tag == "ul":
                    for li in child.findall("li"):
                        li_lang = li.attrib.get(XML_LANG, lang)
                        txt = " ".join("".join(li.itertext()).split())
                        if txt:
                            notes_by_lang.setdefault(li_lang, []).append("• " + txt)
        releases.append({
            "version": rel.attrib.get("version", ""),
            "date": rel.attrib.get("date", ""),
            "notes": notes_by_lang.get("en", []),
            "notes_i18n": notes_by_lang,
        })

    captions_by_index: list[dict[str, str]] = []
    themes_by_index: list[str | None] = []
    metainfo_videos: list[dict] = []
    for shot in root.findall("./screenshots/screenshot"):
        caps: dict[str, str] = {}
        for cap in shot.findall("caption"):
            lang = cap.attrib.get(XML_LANG, "en")
            if cap.text:
                caps[lang] = cap.text.strip()

        video_el = shot.find("video")
        image_el = shot.find("image")
        if video_el is not None and image_el is None:
            vid_url = (video_el.text or "").strip()
            if vid_url:
                raw_w = (video_el.attrib.get("width") or "").strip()
                raw_h = (video_el.attrib.get("height") or "").strip()
                metainfo_videos.append({
                    "hls_url": None,
                    "webm_url": vid_url,
                    "poster_url": None,
                    "width": int(raw_w) if raw_w.isdigit() and int(raw_w) > 0 else None,
                    "height": int(raw_h) if raw_h.isdigit() and int(raw_h) > 0 else None,
                    "duration": None,
                    "captions": caps,
                })
            continue

        env = (shot.attrib.get("environment") or "").strip().lower()
        if env.endswith(":dark"):
            theme: str | None = "dark"
        elif env in LIGHT_DEFAULT_ENVS or env.endswith(":light"):
            theme = "light"
        else:
            theme = None
        themes_by_index.append(theme)
        captions_by_index.append(caps)

    return {
        "name": names.get("en", ""),
        "names": names,
        "summary": summaries.get("en", ""),
        "summaries": summaries,
        "description": descriptions.get("en", []),
        "descriptions": descriptions,
        "license": (root.findtext("project_license") or "").strip(),
        "developer": (root.findtext("./developer/name") or root.findtext("developer_name") or "").strip(),
        "urls": urls,
        "categories": categories,
        "keywords": deduplicate_keywords(meta_keywords),
        "keywords_i18n": {
            loc: deduped
            for loc, vals in meta_keywords_i18n.items()
            if (deduped := deduplicate_keywords(vals))
        },
        "languages": languages,
        "releases": releases,
        "captions": captions_by_index,
        "themes": themes_by_index,
        "videos": metainfo_videos,
        "content_rating": {"type": "oars-1.1", "attributes": oars_attrs} if cr_el is not None else None,
    }


def read_repo_gpg_key() -> str:
    raw = REPO_MANIFEST_PATH.read_text(encoding="utf-8")
    for line in raw.splitlines():
        if line.startswith("GPGKey="):
            key = line[len("GPGKey=") :].strip()
            if key:
                return key
    raise RuntimeError(f"Missing GPGKey= entry in {REPO_MANIFEST_PATH}")


def build_flatpakref(title: str, app_id: str, gpg_key: str) -> str:
    safe_title = " ".join((title or app_id).splitlines()).strip()
    return "\n".join([
        "[Flatpak Ref]",
        f"Title={safe_title}",
        f"Name={app_id}",
        "Branch=stable",
        f"Url={REPO_URL}",
        "SuggestRemoteName=flatport",
        f"GPGKey={gpg_key}",
        f"RuntimeRepo={RUNTIME_REPO_URL}",
        "IsRuntime=false",
        "",
    ])


def release_iso_date(date_str: str | None, fallback_iso: str) -> str:
    if not date_str:
        return fallback_iso
    trimmed = date_str.strip()
    if re.match(r"^\d{4}-\d{2}-\d{2}$", trimmed):
        return f"{trimmed}T00:00:00Z"
    return fallback_iso


def build_atom_feed(apps: list[dict], generated_at: str) -> str:
    ordered = sorted(
        apps,
        key=lambda a: (
            (a.get("latest_release") or {}).get("date") or "",
            a.get("name") or "",
        ),
        reverse=True,
    )
    entries = []
    for app in ordered:
        page_url = f"{SITE_ORIGIN}/apps/{app['slug']}"
        latest = app.get("latest_release") or {}
        updated = release_iso_date(latest.get("date"), generated_at)
        version_suffix = f" v{latest['version']}" if latest.get("version") else ""
        title = f"{app['name']}{version_suffix}"
        summary = app.get("summary") or f"{app['name']} on Flatport"
        entry_lines = [
            "  <entry>",
            f"    <id>{xml_escape(page_url)}</id>",
            f"    <title>{xml_escape(title)}</title>",
            f'    <link href="{xml_escape(page_url)}" rel="alternate" type="text/html"/>',
            f"    <updated>{xml_escape(updated)}</updated>",
        ]
        if app.get("developer"):
            entry_lines.append(f"    <author><name>{xml_escape(app['developer'])}</name></author>")
        entry_lines.append(f"    <summary>{xml_escape(summary)}</summary>")
        entry_lines.append("  </entry>")
        entries.append("\n".join(entry_lines))

    return "\n".join([
        '<?xml version="1.0" encoding="utf-8"?>',
        '<feed xmlns="http://www.w3.org/2005/Atom">',
        "  <title>Flatport Catalog</title>",
        "  <subtitle>Curated, patched, and hardware-verified Flatpak desktop apps</subtitle>",
        f"  <id>{SITE_ORIGIN}/feed.xml</id>",
        f"  <icon>{SITE_ORIGIN}/repo.svg</icon>",
        f'  <link href="{SITE_ORIGIN}/feed.xml" rel="self" type="application/atom+xml"/>',
        f'  <link href="{SITE_ORIGIN}/" rel="alternate" type="text/html"/>',
        f"  <updated>{xml_escape(generated_at)}</updated>",
        *entries,
        "</feed>",
        "",
    ])


def build_updates_atom_feed(apps: list[dict], generated_at: str) -> str:
    ordered = sorted(
        apps,
        key=lambda a: (
            (a.get("latest_release") or {}).get("date") or "",
            (a.get("name") or "").lower(),
        ),
        reverse=True,
    )[:30]
    entries = []
    for app in ordered:
        slug = app["slug"].lower()
        page_url = f"{SITE_ORIGIN}/apps/{slug}"
        latest = app.get("latest_release") or {}
        version = (latest.get("version") or "").strip()
        updated = release_iso_date(latest.get("date"), generated_at)
        entry_id = f"{page_url}#v{version}" if version else page_url
        version_suffix = f" v{version}" if version else ""
        title = f"{app['name']}{version_suffix}"
        summary = app.get("summary") or f"{app['name']} on Flatport"
        icon_url = app.get("icon")
        notes = latest.get("notes") or []

        html_parts = []
        if icon_url:
            html_parts.append(
                f'<p><img src="{xml_escape(icon_url)}" alt="{xml_escape(app["name"])}" width="48" height="48" /></p>'
            )
        html_parts.append(f"<p>{xml_escape(summary)}</p>")
        if notes:
            items = "".join(
                f"<li>{xml_escape(line.lstrip('•').strip())}</li>"
                for line in notes
                if line.strip()
            )
            if items:
                html_parts.append(f"<ul>{items}</ul>")
        content_html = "".join(html_parts)

        entry_lines = [
            "  <entry>",
            f"    <id>{xml_escape(entry_id)}</id>",
            f"    <title>{xml_escape(title)}</title>",
            f'    <link href="{xml_escape(page_url)}" rel="alternate" type="text/html"/>',
        ]
        if icon_url:
            entry_lines.append(f'    <link href="{xml_escape(icon_url)}" rel="icon"/>')
        entry_lines.append(f"    <updated>{xml_escape(updated)}</updated>")
        if app.get("developer"):
            entry_lines.append(f"    <author><name>{xml_escape(app['developer'])}</name></author>")
        entry_lines.append(f"    <summary>{xml_escape(summary)}</summary>")
        entry_lines.append(f'    <content type="html">{xml_escape(content_html)}</content>')
        entry_lines.append("  </entry>")
        entries.append("\n".join(entry_lines))

    return "\n".join([
        '<?xml version="1.0" encoding="utf-8"?>',
        '<feed xmlns="http://www.w3.org/2005/Atom">',
        "  <title>Flatport App Updates</title>",
        "  <subtitle>Latest 30 verified Flatpak app releases on Flatport</subtitle>",
        f"  <id>{SITE_ORIGIN}/updates.xml</id>",
        f"  <icon>{SITE_ORIGIN}/repo.svg</icon>",
        f'  <link href="{SITE_ORIGIN}/updates.xml" rel="self" type="application/atom+xml"/>',
        f'  <link href="{SITE_ORIGIN}/" rel="alternate" type="text/html"/>',
        f"  <updated>{xml_escape(generated_at)}</updated>",
        *entries,
        "</feed>",
        "",
    ])


def build_llms_txt(apps: list[dict]) -> str:
    gold = sum(1 for a in apps if a["validation"].get("badge") == "gold")
    silver = sum(1 for a in apps if a["validation"].get("badge") == "silver")
    compatible = sum(1 for a in apps if a["validation"].get("badge") == "compatible")
    ordered = sorted(apps, key=lambda a: (a.get("name") or "").lower())
    lines = [
        "# Flatport",
        "",
        "> Curated, patched, and hardware-verified Flatpak desktop apps for Linux.",
        "",
        "## Repository",
        f"- Website: {SITE_ORIGIN}/",
        f"- OSTree Remote URL: {REPO_URL}",
        f"- Repo Manifest (.flatpakrepo): {SITE_ORIGIN}/repo.flatpakrepo",
        f"- Catalog JSON: {SITE_ORIGIN}/catalog.json",
        f"- Atom Feed: {SITE_ORIGIN}/feed.xml",
        f"- App Updates Feed: {SITE_ORIGIN}/updates.xml",
        f"- Setup Command: flatpak remote-add --if-not-exists flatport {SITE_ORIGIN}/repo.flatpakrepo",
        "",
        "## Validation Tiers",
        f"- Gold ({gold}): Native Wayland, strict privacy sandbox, no extra host permissions.",
        f"- Silver ({silver}): Native Wayland with specific audited system permissions.",
        f"- Compatible ({compatible}): Verified via X11 compatibility mode (XWayland) or specialized hardware access.",
        "",
        f"## Apps ({len(apps)})",
    ]
    for app in ordered:
        latest = app.get("latest_release") or {}
        version = f" v{latest['version']}" if latest.get("version") else ""
        tier = app["validation"].get("tier_label", "Pending")
        lines.append(
            f"- [{app['name']}{version}]({SITE_ORIGIN}/apps/{app['slug']}) (`{app['id']}`, {tier}): "
            f"{app['summary']} — Install ref: {app['flatpakref_url']}"
        )
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    gpg_key = read_repo_gpg_key()
    github_stars_map = read_github_stars()
    provenance_map = read_provenance()
    published_apps_map = read_published_apps()
    published_versions_map = read_published_versions()
    skipped_unpublished: list[str] = []
    pinned_versions: list[str] = []
    if MEDIA_DIR.exists():
        shutil.rmtree(MEDIA_DIR)
    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    if FLATPAKREFS_DIR.exists():
        shutil.rmtree(FLATPAKREFS_DIR)
    FLATPAKREFS_DIR.mkdir(parents=True, exist_ok=True)

    catalog_apps = []
    for app_dir in sorted(p for p in APPS_DIR.iterdir() if p.is_dir() and not p.name.startswith(".")):
        meta_path = app_dir / "flatport.json"
        metainfo_path = app_dir / f"{app_dir.name}.metainfo.xml"
        if not meta_path.is_file() or not metainfo_path.is_file():
            continue

        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        app_id = meta["id"]
        effective_arches = meta["arches"]
        if published_apps_map is not None:
            published_arches = published_apps_map.get(app_id)
            if not published_arches:
                skipped_unpublished.append(app_id)
                continue
            published_set = set(published_arches)
            effective_arches = [a for a in meta["arches"] if a in published_set]
            if not effective_arches:
                skipped_unpublished.append(app_id)
                continue
        manifest_name = (meta.get("build") or {}).get("manifest") or f"{app_id}.yml"
        network_access = manifest_has_network_access(app_dir / manifest_name)
        provenance = resolve_provenance(meta.get("provenance"), meta["packaging"])
        app_media = MEDIA_DIR / app_id
        app_media.mkdir(parents=True, exist_ok=True)

        info = parse_metainfo(metainfo_path)
        desktop_kw, desktop_kw_i18n = parse_desktop_keywords(app_dir, app_id)
        raw_store_kw = (meta.get("store") or {}).get("keywords")
        store_kw = [k.strip() for k in raw_store_kw if isinstance(k, str) and k.strip()] if isinstance(raw_store_kw, list) else []
        merged_keywords = deduplicate_keywords(store_kw + info["keywords"] + desktop_kw)
        merged_keywords_i18n: dict[str, list[str]] = {}
        for loc in sorted(set(info["keywords_i18n"]) | set(desktop_kw_i18n)):
            merged = deduplicate_keywords(info["keywords_i18n"].get(loc, []) + desktop_kw_i18n.get(loc, []))
            if merged:
                merged_keywords_i18n[loc] = merged
        license_info = parse_license_info(info["license"], app_id, app_dir)

        icon_url = None
        icon_path = None
        best_icon = pick_best_icon(app_dir, app_id)
        if best_icon:
            dest_icon = app_media / f"icon.{short_file_hash(best_icon)}{best_icon.suffix.lower()}"
            shutil.copy2(best_icon, dest_icon)
            icon_path = f"/media/{app_id}/{dest_icon.name}"
            icon_url = f"{SITE_ORIGIN}{icon_path}"

        included_apps = parse_included_apps(app_dir, app_id, app_media, icon_path)

        shots_out = []
        store_shots = (meta.get("store") or {}).get("screenshots") or []
        for idx, rel_shot in enumerate(store_shots):
            src = app_dir / rel_shot
            if not src.is_file():
                continue
            shots_dir = app_media / "screenshots"
            shots_dir.mkdir(parents=True, exist_ok=True)
            hashed_name = f"{src.stem}.{short_file_hash(src)}{src.suffix.lower()}"
            dest = shots_dir / hashed_name
            shutil.copy2(src, dest)
            dims = image_dimensions(src)
            w, h = dims if dims else (None, None)
            caps = info["captions"][idx] if idx < len(info["captions"]) else {}
            theme = info["themes"][idx] if idx < len(info["themes"]) else None
            shot_path = f"/media/{app_id}/screenshots/{hashed_name}"
            shots_out.append({
                "path": shot_path,
                "url": f"{SITE_ORIGIN}{shot_path}",
                "width": w,
                "height": h,
                "retina": bool(w and w >= 2000),
                "theme": theme,
                "captions": caps,
            })

        videos_out = []
        raw_store_videos = (meta.get("store") or {}).get("videos")
        if isinstance(raw_store_videos, list) and raw_store_videos:
            for item in raw_store_videos:
                if not isinstance(item, dict):
                    continue
                webm_url = item.get("webm_url")
                if not isinstance(webm_url, str) or not webm_url.strip():
                    continue
                raw_caps = item.get("captions")
                caps = (
                    {
                        str(k).strip(): str(v).strip()
                        for k, v in raw_caps.items()
                        if isinstance(k, str) and k.strip() and isinstance(v, str) and v.strip()
                    }
                    if isinstance(raw_caps, dict)
                    else {}
                )
                hls_url = item.get("hls_url")
                poster_url = item.get("poster_url")
                width = item.get("width")
                height = item.get("height")
                duration = item.get("duration")
                webm_size = item.get("webm_size_bytes")
                videos_out.append({
                    "hls_url": hls_url.strip() if isinstance(hls_url, str) and hls_url.strip() else None,
                    "webm_url": webm_url.strip(),
                    "poster_url": poster_url.strip() if isinstance(poster_url, str) and poster_url.strip() else None,
                    "width": width if isinstance(width, int) and not isinstance(width, bool) and width > 0 else None,
                    "height": height if isinstance(height, int) and not isinstance(height, bool) and height > 0 else None,
                    "duration": duration if isinstance(duration, int) and not isinstance(duration, bool) and duration > 0 else None,
                    **(
                        {"webm_size_bytes": webm_size}
                        if isinstance(webm_size, int) and not isinstance(webm_size, bool) and webm_size > 0
                        else {}
                    ),
                    "captions": caps,
                })
        elif info["videos"]:
            videos_out = info["videos"]

        val = dict(meta["validation"])
        tier_key = val.get("badge", "pending")
        tier_meta = TIER_INFO.get(tier_key, TIER_INFO["pending"])
        val["tier_label"] = tier_meta["label"]
        val["tier_summary"] = tier_meta["summary"]
        val["disclosure_notes"] = [
            DISCLOSURE_LABELS.get(code, code.replace("-", " ").capitalize())
            for code in (val.get("disclosures") or [])
        ]
        raw_dev_approved = val.get("developer_approved")
        if (
            isinstance(raw_dev_approved, dict)
            and isinstance(raw_dev_approved.get("proof_url"), str)
            and raw_dev_approved["proof_url"].strip()
        ):
            dev_approved: dict | None = {"proof_url": raw_dev_approved["proof_url"].strip()}
            if isinstance(raw_dev_approved.get("date"), str) and raw_dev_approved["date"].strip():
                dev_approved["date"] = raw_dev_approved["date"].strip()
            val["developer_approved"] = dev_approved
        else:
            val["developer_approved"] = None

        raw_why = (meta.get("store") or {}).get("why_flatport")
        why_flatport = raw_why.strip() if isinstance(raw_why, str) and raw_why.strip() else None
        raw_why_i18n = (meta.get("store") or {}).get("why_flatport_i18n")
        why_flatport_i18n = (
            {
                str(k): str(v).strip()
                for k, v in raw_why_i18n.items()
                if isinstance(k, str) and isinstance(v, str) and v.strip()
            }
            if isinstance(raw_why_i18n, dict)
            else {}
        )
        raw_pricing = (meta.get("store") or {}).get("pricing")
        pricing_out = raw_pricing if isinstance(raw_pricing, dict) and raw_pricing.get("model") else None
        raw_sysreq = (meta.get("store") or {}).get("system_requirements")
        sysreq_out = (
            raw_sysreq
            if isinstance(raw_sysreq, dict) and (raw_sysreq.get("minimum") or raw_sysreq.get("recommended"))
            else None
        )

        slug = app_id.lower()
        flatpakref_path = f"/apps/{slug}.flatpakref"
        flatpakref_url = f"{SITE_ORIGIN}{flatpakref_path}"
        (FLATPAKREFS_DIR / f"{slug}.flatpakref").write_text(
            build_flatpakref(info["name"], app_id, gpg_key),
            encoding="utf-8",
        )

        star_entry = github_stars_map.get(app_id) or {}
        github_stars = star_entry.get("stars") if isinstance(star_entry.get("stars"), int) else None
        github_repo = star_entry.get("repo") if isinstance(star_entry.get("repo"), str) else None
        build_reports = ordered_build_reports(provenance_map.get(app_id))
        installed_size, download_size = primary_app_sizes(build_reports)

        live_releases = reconcile_published_releases(
            app_id,
            info["releases"],
            published_versions_map,
            effective_arches,
            pinned_versions,
        )

        catalog_apps.append({
            "id": app_id,
            "slug": slug,
            "name": info["name"],
            "names": info["names"],
            "summary": info["summary"],
            "summaries": info["summaries"],
            "description": info["description"],
            "descriptions": info["descriptions"],
            "developer": info["developer"],
            "license": info["license"],
            "license_info": license_info,
            "categories": info["categories"],
            **({"keywords": merged_keywords} if merged_keywords else {}),
            **({"keywords_i18n": merged_keywords_i18n} if merged_keywords_i18n else {}),
            "urls": info["urls"],
            "packaging": meta["packaging"],
            "provenance": provenance,
            "network_access": network_access,
            "arches": effective_arches,
            "runtime": meta["runtime"],
            "languages": info["languages"],
            "github_stars": github_stars,
            "github_repo": github_repo,
            "why_flatport": why_flatport,
            "why_flatport_i18n": why_flatport_i18n,
            **({"pricing": pricing_out} if pricing_out else {}),
            **({"system_requirements": sysreq_out} if sysreq_out else {}),
            **({"content_rating": info["content_rating"]} if info.get("content_rating") else {}),
            "validation": val,
            "installed_size": installed_size,
            "download_size": download_size,
            "build_reports": build_reports,
            "icon": icon_url,
            "icon_path": icon_path,
            "flatpakref_path": flatpakref_path,
            "flatpakref_url": flatpakref_url,
            "screenshots": shots_out,
            "videos": videos_out,
            "included_apps": included_apps,
            "latest_release": live_releases[0] if live_releases else None,
            "latest_release_date": (live_releases[0].get("date") or None) if live_releases else None,
            "releases": live_releases,
        })

    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    catalog_payload = {
        "generated_at": generated_at,
        "count": len(catalog_apps),
        "repo_url": "https://dl.flatport.org/repo/",
        "repo_manifest_url": f"{SITE_ORIGIN}/repo.flatpakrepo",
        "apps": catalog_apps,
    }
    serialized = json.dumps(catalog_payload, indent=2, ensure_ascii=False) + "\n"
    out_file = PUBLIC_DIR / "catalog.json"
    out_file.write_text(serialized, encoding="utf-8")
    (PUBLIC_DIR / "feed.xml").write_text(build_atom_feed(catalog_apps, generated_at), encoding="utf-8")
    (PUBLIC_DIR / "updates.xml").write_text(build_updates_atom_feed(catalog_apps, generated_at), encoding="utf-8")
    (PUBLIC_DIR / "llms.txt").write_text(build_llms_txt(catalog_apps), encoding="utf-8")
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    data_file = DATA_DIR / "catalog.json"
    data_file.write_text(serialized, encoding="utf-8")
    if skipped_unpublished:
        print(
            f"Skipped {len(skipped_unpublished)} unpublished app(s) not yet in OSTree repo: "
            f"{', '.join(skipped_unpublished)}"
        )
    if pinned_versions:
        print(
            f"Pinned {len(pinned_versions)} app(s) to live OSTree repo version(s): "
            f"{', '.join(pinned_versions)}"
        )
    print(
        f"Synced {len(catalog_apps)} app(s) -> {out_file.relative_to(ROOT)} + "
        f"{data_file.relative_to(ROOT)} + media/ + apps/*.flatpakref + feed.xml + updates.xml + llms.txt"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
