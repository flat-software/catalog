#!/usr/bin/env python3
"""Sync FlatPort::* <custom> keys from flatport.json into <app-id>.metainfo.xml."""

from __future__ import annotations

import argparse
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent
APPS_DIR = ROOT / "apps"

HARDWARE_VERIFIED_ENVS = {"wayland-hardware-verified", "wayland-nvidia"}

FLATPORT_KEY_ORDER = (
    "FlatPort::tier",
    "FlatPort::wayland",
    "FlatPort::sandbox",
    "FlatPort::disclosures",
    "FlatPort::host-commands",
    "FlatPort::tested-version",
    "FlatPort::tested-arch",
    "FlatPort::tested-date",
    "FlatPort::videos",
    "FlatPort::system-requirements",
)


def _is_positive_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value > 0


def _normalize_custom_videos(raw_videos: object) -> list[dict]:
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
            if _is_positive_int(item.get(dim_key)):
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


def _normalize_system_requirements(raw: object) -> dict | None:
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


def expected_custom_values(meta: dict) -> dict[str, str]:
    val = meta.get("validation") or {}
    out: dict[str, str] = {}

    badge = val.get("badge")
    if badge:
        out["FlatPort::tier"] = str(badge)
    wayland = val.get("wayland")
    if wayland:
        out["FlatPort::wayland"] = str(wayland)
    sandbox = val.get("sandbox")
    if sandbox:
        out["FlatPort::sandbox"] = str(sandbox)

    disclosures = [str(d).strip() for d in (val.get("disclosures") or []) if str(d).strip()]
    if disclosures:
        out["FlatPort::disclosures"] = ",".join(disclosures)

    host_commands = val.get("host_commands")
    if host_commands in ("needed", "optional"):
        out["FlatPort::host-commands"] = str(host_commands)

    tested = val.get("tested") or {}
    env = str(tested.get("environment") or "")
    if badge != "pending" and env in HARDWARE_VERIFIED_ENVS:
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

    store_videos = _normalize_custom_videos((meta.get("store") or {}).get("videos"))
    if store_videos:
        out["FlatPort::videos"] = json.dumps(store_videos, ensure_ascii=False, separators=(",", ":"))

    sys_req = _normalize_system_requirements((meta.get("store") or {}).get("system_requirements"))
    if sys_req:
        out["FlatPort::system-requirements"] = json.dumps(sys_req, ensure_ascii=False, separators=(",", ":"))

    return out


def read_flatport_custom_values(metainfo_path: Path) -> dict[str, str]:
    tree = ET.parse(metainfo_path)
    root = tree.getroot()
    found: dict[str, str] = {}
    for el in root.findall("./custom/value"):
        key = el.get("key") or ""
        if key.startswith("FlatPort::"):
            found[key] = (el.text or "").strip()
    return found


def render_custom_block(existing_non_flatport: list[tuple[str, str]], fp_values: dict[str, str]) -> str:
    lines = ["  <custom>"]
    for k, v in existing_non_flatport:
        lines.append(f'    <value key="{escape(k)}">{escape(v)}</value>')
    for k in FLATPORT_KEY_ORDER:
        if k in fp_values:
            lines.append(f'    <value key="{escape(k)}">{escape(fp_values[k])}</value>')
    lines.append("  </custom>")
    return "\n".join(lines)


def sync_app(app_dir: Path, check_only: bool) -> bool:
    app_id = app_dir.name
    meta_path = app_dir / "flatport.json"
    metainfo_path = app_dir / f"{app_id}.metainfo.xml"
    if not meta_path.is_file() or not metainfo_path.is_file():
        return False

    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    expected = expected_custom_values(meta)
    current_fp = read_flatport_custom_values(metainfo_path)

    if current_fp == expected:
        return False

    if check_only:
        return True

    raw = metainfo_path.read_text(encoding="utf-8")
    tree = ET.fromstring(raw)
    other_values: list[tuple[str, str]] = []
    for el in tree.findall("./custom/value"):
        key = el.get("key") or ""
        if key and not key.startswith("FlatPort::"):
            other_values.append((key, (el.text or "").strip()))

    block = render_custom_block(other_values, expected)
    custom_re = re.compile(r"[ \t]*<custom>.*?</custom>", re.DOTALL)
    if custom_re.search(raw):
        updated = custom_re.sub(block, raw, count=1)
    else:
        updated = re.sub(r"\n</component>", f"\n{block}\n</component>", raw, count=1)

    metainfo_path.write_text(updated, encoding="utf-8")
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync FlatPort::* <custom> keys into AppStream metainfo.xml")
    parser.add_argument("--check", action="store_true", help="Exit non-zero if any metainfo.xml is out of sync")
    parser.add_argument("--app", action="append", help="Specific app ID(s) to process")
    args = parser.parse_args()

    if args.app:
        targets = [APPS_DIR / a for a in args.app]
    else:
        targets = sorted(p for p in APPS_DIR.iterdir() if p.is_dir() and not p.name.startswith("."))

    changed: list[str] = []
    for app_dir in targets:
        if sync_app(app_dir, check_only=args.check):
            changed.append(app_dir.name)

    if args.check:
        if changed:
            print("Out-of-sync FlatPort::* <custom> keys in:", ", ".join(changed), file=sys.stderr)
            print("Run: python3 tools/sync-metainfo-custom.py", file=sys.stderr)
            return 1
        print(f"All {len(targets)} app(s) have in-sync FlatPort::* <custom> metadata.")
        return 0

    print(f"Updated FlatPort::* <custom> keys in {len(changed)} of {len(targets)} app(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
