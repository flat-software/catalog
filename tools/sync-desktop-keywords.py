#!/usr/bin/env python3
"""Merge flatport.json store.keywords into an app's .desktop Keywords= and .metainfo.xml <keywords>.

Used at Flatpak build time (before flatpak-builder) so every built/updated Flatpak
automatically carries the full curated keyword set in both its desktop launcher
entry and its AppStream catalog metadata.
"""

from __future__ import annotations

import argparse
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APPS_DIR = ROOT / "apps"
XML_LANG = "{http://www.w3.org/XML/1998/namespace}lang"


def dedup_keywords(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for raw in items:
        cleaned = " ".join(raw.replace(";", " ").split())
        if not cleaned:
            continue
        key = cleaned.lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(cleaned)
    return out


def merge_desktop_keywords(desktop_path: Path, extra_keywords: list[str]) -> list[str]:
    """Ensure [Desktop Entry] Keywords= includes all extra_keywords; return merged list."""
    if not desktop_path.is_file():
        return dedup_keywords(extra_keywords)

    lines = desktop_path.read_text(encoding="utf-8").splitlines()
    in_entry = False
    entry_end_idx = len(lines)
    kw_line_idx: int | None = None
    existing_kw: list[str] = []

    for idx, raw in enumerate(lines):
        s = raw.strip()
        if s.startswith("[") and s.endswith("]"):
            if s == "[Desktop Entry]":
                in_entry = True
                continue
            if in_entry:
                entry_end_idx = idx
                break
            continue
        if in_entry and s.startswith("Keywords="):
            kw_line_idx = idx
            existing_kw = [k.strip() for k in s.split("=", 1)[1].split(";") if k.strip()]

    merged = dedup_keywords(existing_kw + extra_keywords)
    if not merged:
        return []

    kw_line = "Keywords=" + ";".join(merged) + ";"
    if kw_line_idx is not None:
        lines[kw_line_idx] = kw_line
    else:
        # Insert right before any trailing blank line before next section
        insert_at = entry_end_idx
        while insert_at > 0 and not lines[insert_at - 1].strip():
            insert_at -= 1
        lines.insert(insert_at, kw_line)

    desktop_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return merged


def merge_metainfo_keywords(metainfo_path: Path, keywords: list[str]) -> None:
    """Ensure .metainfo.xml <keywords> includes all English keywords (preserving xml:lang entries)."""
    if not metainfo_path.is_file() or not keywords:
        return

    tree = ET.parse(metainfo_path)
    root = tree.getroot()
    kw_el = root.find("keywords")
    if kw_el is None:
        kw_el = ET.Element("keywords")
        # Insert before <custom> if present, otherwise at end of <component>
        children = list(root)
        custom_idx = next((i for i, c in enumerate(children) if c.tag == "custom"), len(children))
        root.insert(custom_idx, kw_el)

    existing_en: list[str] = []
    localized: list[tuple[dict[str, str], str]] = []
    for child in list(kw_el):
        if child.tag != "keyword":
            continue
        txt = (child.text or "").strip()
        if not txt:
            continue
        if XML_LANG in child.attrib:
            localized.append((dict(child.attrib), txt))
        else:
            existing_en.append(txt)

    merged_en = dedup_keywords(existing_en + keywords)
    kw_el.clear()
    for term in merged_en:
        el = ET.SubElement(kw_el, "keyword")
        el.text = term
    for attrib, txt in localized:
        el = ET.SubElement(kw_el, "keyword", attrib)
        el.text = txt

    ET.indent(tree, space="  ")
    tree.write(metainfo_path, encoding="utf-8", xml_declaration=True)
    # Ensure trailing newline
    raw = metainfo_path.read_text(encoding="utf-8")
    if not raw.endswith("\n"):
        metainfo_path.write_text(raw + "\n", encoding="utf-8")


def sync_app(app_id: str, include_metainfo: bool = True) -> bool:
    app_dir = APPS_DIR / app_id
    meta_path = app_dir / "flatport.json"
    if not meta_path.is_file():
        print(f"Skipping {app_id}: no flatport.json", file=sys.stderr)
        return False

    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    raw_store_kw = (meta.get("store") or {}).get("keywords")
    store_kw = (
        [k.strip() for k in raw_store_kw if isinstance(k, str) and k.strip()]
        if isinstance(raw_store_kw, list)
        else []
    )

    desktop_path = app_dir / f"{app_id}.desktop"
    merged = merge_desktop_keywords(desktop_path, store_kw)
    if include_metainfo and merged:
        merge_metainfo_keywords(app_dir / f"{app_id}.metainfo.xml", merged)
    print(f"Synced {len(merged)} keyword(s) for {app_id}")
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", required=True, help="App ID (or comma-separated list)")
    parser.add_argument("--desktop-only", action="store_true", help="Only update .desktop, not .metainfo.xml")
    args = parser.parse_args()

    ok = True
    for app_id in (a.strip() for a in args.app.split(",") if a.strip()):
        if not sync_app(app_id, include_metainfo=not args.desktop_only):
            ok = False
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
