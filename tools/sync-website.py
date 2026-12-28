#!/usr/bin/env python3
"""Sync catalog app metadata, icons, and screenshots into website/public/ and website/src/data/."""

from __future__ import annotations

import json
import re
import shutil
import struct
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APPS_DIR = ROOT / "apps"
PUBLIC_DIR = ROOT / "website" / "public"
DATA_DIR = ROOT / "website" / "src" / "data"
MEDIA_DIR = PUBLIC_DIR / "media"
FLATPAKREFS_DIR = PUBLIC_DIR / "apps"
REPO_MANIFEST_PATH = PUBLIC_DIR / "repo.flatpakrepo"
SITE_ORIGIN = "https://flatport.org"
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
        "summary": "Works great natively, with specific reviewed system permissions.",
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
    "secret-service-keyring": "Saves login credentials in your system keychain",
    "documents-folder-access": "Can access your Documents folder",
    "pictures-folder-access": "Can access your Pictures folder",
    "videos-folder-access": "Can access your Videos folder",
    "music-folder-access": "Can access your Music folder",
    "media-folders-access": "Can access your media folders (Documents, Pictures, Videos, Music)",
    "direct-camera-v4l2": "Direct webcam access (until upstream supports the Camera portal)",
    "usb-license-dongle": "USB device access for hardware license dongles",
    "xwayland-required": "Runs via compatibility mode (upstream does not yet support native Wayland)",
    "proprietary-extra-data": "Downloads the official vendor binary at install time and verifies its checksum",
}


VALID_PROVENANCE = {"source", "repackaged", "extra-data"}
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


def pick_best_icon(app_dir: Path) -> Path | None:
    icons_dir = app_dir / "icons"
    if not icons_dir.is_dir():
        return None
    svgs = [p for p in sorted(icons_dir.rglob("*.svg")) if "symbolic" not in p.name.lower()]
    if svgs:
        return svgs[0]
    pngs = [p for p in sorted(icons_dir.rglob("*.png")) if "symbolic" not in p.name.lower()]
    if not pngs:
        return None
    return max(pngs, key=png_size)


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

    releases = []
    for rel in root.findall("./releases/release")[:10]:
        notes = []
        rdesc = rel.find("description")
        if rdesc is not None:
            for child in rdesc:
                if child.tag == "p" and child.text:
                    notes.append(" ".join(child.text.split()))
                elif child.tag == "ul":
                    for li in child.findall("li"):
                        if li.text:
                            notes.append("• " + " ".join(li.text.split()))
        releases.append({
            "version": rel.attrib.get("version", ""),
            "date": rel.attrib.get("date", ""),
            "notes": notes,
        })

    captions_by_index: list[dict[str, str]] = []
    themes_by_index: list[str | None] = []
    for shot in root.findall("./screenshots/screenshot"):
        env = (shot.attrib.get("environment") or "").strip().lower()
        if env.endswith(":dark"):
            theme: str | None = "dark"
        elif env.endswith(":light"):
            theme = "light"
        else:
            theme = None
        themes_by_index.append(theme)
        caps: dict[str, str] = {}
        for cap in shot.findall("caption"):
            lang = cap.attrib.get(XML_LANG, "en")
            if cap.text:
                caps[lang] = cap.text.strip()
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
        "releases": releases,
        "captions": captions_by_index,
        "themes": themes_by_index,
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


def main() -> int:
    gpg_key = read_repo_gpg_key()
    if MEDIA_DIR.exists():
        shutil.rmtree(MEDIA_DIR)
    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    if FLATPAKREFS_DIR.exists():
        shutil.rmtree(FLATPAKREFS_DIR)
    FLATPAKREFS_DIR.mkdir(parents=True, exist_ok=True)

    catalog_apps = []
    for app_dir in sorted(p for p in APPS_DIR.iterdir() if p.is_dir() and not p.name.startswith(".")):
        meta_path = app_dir / "flatsoftware.json"
        metainfo_path = app_dir / f"{app_dir.name}.metainfo.xml"
        if not meta_path.is_file() or not metainfo_path.is_file():
            continue

        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        app_id = meta["id"]
        manifest_name = (meta.get("build") or {}).get("manifest") or f"{app_id}.yml"
        network_access = manifest_has_network_access(app_dir / manifest_name)
        provenance = resolve_provenance(meta.get("provenance"), meta["packaging"])
        app_media = MEDIA_DIR / app_id
        app_media.mkdir(parents=True, exist_ok=True)

        info = parse_metainfo(metainfo_path)
        license_info = parse_license_info(info["license"], app_id, app_dir)

        icon_url = None
        icon_path = None
        best_icon = pick_best_icon(app_dir)
        if best_icon:
            dest_icon = app_media / f"icon{best_icon.suffix.lower()}"
            shutil.copy2(best_icon, dest_icon)
            icon_path = f"/media/{app_id}/{dest_icon.name}"
            icon_url = f"{SITE_ORIGIN}{icon_path}"

        shots_out = []
        store_shots = (meta.get("store") or {}).get("screenshots") or []
        for idx, rel_shot in enumerate(store_shots):
            src = app_dir / rel_shot
            if not src.is_file():
                continue
            shots_dir = app_media / "screenshots"
            shots_dir.mkdir(parents=True, exist_ok=True)
            dest = shots_dir / src.name
            shutil.copy2(src, dest)
            dims = image_dimensions(src)
            w, h = dims if dims else (None, None)
            caps = info["captions"][idx] if idx < len(info["captions"]) else {}
            theme = info["themes"][idx] if idx < len(info["themes"]) else None
            shot_path = f"/media/{app_id}/screenshots/{src.name}"
            shots_out.append({
                "path": shot_path,
                "url": f"{SITE_ORIGIN}{shot_path}",
                "width": w,
                "height": h,
                "retina": bool(w and w >= 2000),
                "theme": theme,
                "captions": caps,
            })

        val = dict(meta["validation"])
        tier_key = val.get("badge", "pending")
        tier_meta = TIER_INFO.get(tier_key, TIER_INFO["pending"])
        val["tier_label"] = tier_meta["label"]
        val["tier_summary"] = tier_meta["summary"]
        val["disclosure_notes"] = [
            DISCLOSURE_LABELS.get(code, code.replace("-", " ").capitalize())
            for code in (val.get("disclosures") or [])
        ]

        flatpakref_path = f"/apps/{app_id}.flatpakref"
        flatpakref_url = f"{SITE_ORIGIN}{flatpakref_path}"
        (FLATPAKREFS_DIR / f"{app_id}.flatpakref").write_text(
            build_flatpakref(info["name"], app_id, gpg_key),
            encoding="utf-8",
        )

        catalog_apps.append({
            "id": app_id,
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
            "urls": info["urls"],
            "packaging": meta["packaging"],
            "provenance": provenance,
            "network_access": network_access,
            "arches": meta["arches"],
            "runtime": meta["runtime"],
            "validation": val,
            "icon": icon_url,
            "icon_path": icon_path,
            "flatpakref_path": flatpakref_path,
            "flatpakref_url": flatpakref_url,
            "screenshots": shots_out,
            "latest_release": info["releases"][0] if info["releases"] else None,
            "releases": info["releases"],
        })

    catalog_payload = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "count": len(catalog_apps),
        "repo_url": "https://dl.flatport.org/repo/",
        "repo_manifest_url": f"{SITE_ORIGIN}/repo.flatpakrepo",
        "apps": catalog_apps,
    }
    serialized = json.dumps(catalog_payload, indent=2, ensure_ascii=False) + "\n"
    out_file = PUBLIC_DIR / "catalog.json"
    out_file.write_text(serialized, encoding="utf-8")
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    data_file = DATA_DIR / "catalog.json"
    data_file.write_text(serialized, encoding="utf-8")
    print(
        f"Synced {len(catalog_apps)} app(s) -> {out_file.relative_to(ROOT)} + "
        f"{data_file.relative_to(ROOT)} + media/ + apps/*.flatpakref"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
