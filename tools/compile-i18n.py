#!/usr/bin/env python3
"""Compile per-app translations/*.json into AppStream xml:lang elements in metainfo.xml."""

from __future__ import annotations

import argparse
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APPS_DIR = ROOT / "apps"
XML_LANG = "{http://www.w3.org/XML/1998/namespace}lang"


def compile_app(app_dir: Path, check_only: bool = False) -> bool:
    app_id = app_dir.name
    trans_dir = app_dir / "translations"
    metainfo_path = app_dir / f"{app_id}.metainfo.xml"
    if not trans_dir.is_dir() or not metainfo_path.is_file():
        return True

    lang_files = sorted(trans_dir.glob("*.json"))
    if not lang_files:
        return True

    original = metainfo_path.read_text(encoding="utf-8")
    tree = ET.parse(metainfo_path)
    root = tree.getroot()

    # Remove existing translated nodes so compilation is strictly idempotent
    for elem in list(root.findall("summary")):
        if XML_LANG in elem.attrib:
            root.remove(elem)

    desc = root.find("description")
    if desc is not None:
        for child in list(desc):
            if XML_LANG in child.attrib:
                desc.remove(child)

    shots = root.findall("./screenshots/screenshot")
    for shot in shots:
        for cap in list(shot.findall("caption")):
            if XML_LANG in cap.attrib:
                shot.remove(cap)

    # Locate base <summary> index
    children = list(root)
    summary_idx = next((i for i, el in enumerate(children) if el.tag == "summary"), None)

    for lf in lang_files:
        lang = lf.stem
        data = json.loads(lf.read_text(encoding="utf-8"))

        if "summary" in data and summary_idx is not None:
            el = ET.Element("summary", {XML_LANG: lang})
            el.text = str(data["summary"]).strip()
            summary_idx += 1
            root.insert(summary_idx, el)

        if "description" in data and desc is not None:
            paragraphs = data["description"]
            if isinstance(paragraphs, list):
                for p_text in paragraphs:
                    p_el = ET.SubElement(desc, "p", {XML_LANG: lang})
                    p_el.text = str(p_text).strip()

        if "captions" in data and isinstance(data["captions"], list):
            for shot, cap_text in zip(shots, data["captions"]):
                if cap_text:
                    c_el = ET.SubElement(shot, "caption", {XML_LANG: lang})
                    c_el.text = str(cap_text).strip()

    ET.indent(tree, space="  ")
    rendered = '<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(root, encoding="unicode") + "\n"

    if check_only:
        if rendered != original:
            print(f"OUT OF SYNC: {metainfo_path.relative_to(ROOT)}", file=sys.stderr)
            return False
        return True

    metainfo_path.write_text(rendered, encoding="utf-8")
    print(f"Compiled {len(lang_files)} locale(s) into {metainfo_path.relative_to(ROOT)}")
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="Compile app translations into metainfo.xml")
    parser.add_argument("--app", action="append", help="Specific app ID(s)")
    parser.add_argument("--check", action="store_true", help="Exit non-zero if metainfo.xml is out of sync")
    args = parser.parse_args()

    targets = [APPS_DIR / a for a in args.app] if args.app else sorted(p for p in APPS_DIR.iterdir() if p.is_dir())
    ok = True
    for d in targets:
        if not compile_app(d, check_only=args.check):
            ok = False
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
