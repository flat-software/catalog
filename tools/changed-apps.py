#!/usr/bin/env python3
"""Determine which catalog apps to validate, build (per-arch), or check and emit GitHub Actions matrix JSON."""

from __future__ import annotations

import argparse
import json
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APPS_DIR = ROOT / "apps"

RUNNER_FOR_ARCH = {
    "x86_64": "ubuntu-latest",
    "aarch64": "ubuntu-24.04-arm",
}


def load_all_apps() -> dict[str, dict]:
    apps: dict[str, dict] = {}
    for d in sorted(APPS_DIR.iterdir()):
        meta_path = d / "flatport.json"
        if d.is_dir() and meta_path.is_file():
            apps[d.name] = json.loads(meta_path.read_text(encoding="utf-8"))
    return apps


def git_changed_files(base: str, head: str) -> list[str]:
    if not base or set(base) == {"0"}:
        return []
    res = subprocess.run(
        ["git", "diff", "--name-only", base, head],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return []
    return [line.strip() for line in res.stdout.splitlines() if line.strip()]


def base_entry(app_id: str, meta: dict) -> dict:
    build = meta.get("build") or {}
    pre = build.get("pre_build_service") or {}
    return {
        "id": app_id,
        "id_lower": app_id.lower(),
        "manifest": build.get("manifest") or f"{app_id}.yml",
        "container": build.get("container") or "ghcr.io/flathub-infra/flatpak-github-actions:freedesktop-26.08",
        "arches": meta.get("arches") or ["x86_64"],
        "extra_disk_space": bool(build.get("extra_disk_space", False)),
        "use_hostfs_mount": bool(build.get("use_hostfs_mount", False)),
        "builder_action": build.get("builder_action") or "flatpak/flatpak-github-actions/flatpak-builder@v6",
        "pre_build_dir": pre.get("working_directory") or "",
        "pre_build_wait_on": pre.get("wait_on") or "",
        "pre_build_node": str(pre.get("node_version") or "26"),
        "checker_uses_local_server": bool(build.get("checker_uses_local_server", False)),
    }


def expand_arches(entries: list[dict]) -> list[dict]:
    expanded: list[dict] = []
    for e in entries:
        for arch in e["arches"]:
            if arch not in RUNNER_FOR_ARCH:
                continue
            item = dict(e)
            item["arch"] = arch
            item["runner"] = RUNNER_FOR_ARCH[arch]
            item["artifact_name"] = f"ostree-{e['id']}-{arch}"
            expanded.append(item)
    return expanded


def flatport_build_config_changed(base: str, head: str, rel_path: str) -> bool:
    """Return True if flatport.json changed build-affecting fields (arches/build/runtime), not just store/validation."""
    if not base or set(base) == {"0"}:
        return True
    parts = rel_path.split("/")
    app_prefix = "/".join(parts[:2])
    old_candidates = [f"{app_prefix}/flatport.json", f"{app_prefix}/flatsoftware.json"]
    old_raw = None
    for cand in old_candidates:
        try:
            old_raw = subprocess.check_output(
                ["git", "show", f"{base}:{cand}"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL
            )
            break
        except Exception:
            continue
    if old_raw is None:
        return True
    try:
        new_raw = subprocess.check_output(
            ["git", "show", f"{head}:{app_prefix}/flatport.json"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL
        )
        old = json.loads(old_raw)
        new = json.loads(new_raw)
    except Exception:
        return True
    build_keys = ("arches", "runtime", "packaging", "build")
    return any(old.get(k) != new.get(k) for k in build_keys)


def _strip_flatport_custom_xml(raw_xml: str) -> str | None:
    """Return canonical XML with all `FlatPort::*` <custom><value> nodes removed."""
    try:
        root = ET.fromstring(raw_xml)
    except ET.ParseError:
        return None
    for custom in list(root.findall("./custom")):
        for val in list(custom.findall("value")):
            if (val.get("key") or "").startswith("FlatPort::"):
                custom.remove(val)
        if len(custom) == 0:
            root.remove(custom)
    # Normalize inter-tag whitespace so removing/adding indented <value> lines compares equal.
    for el in root.iter():
        if el.text is not None and not el.text.strip():
            el.text = ""
        if el.tail is not None and not el.tail.strip():
            el.tail = ""
    return ET.canonicalize(ET.tostring(root, encoding="unicode"))


def metainfo_only_flatport_custom_changed(base: str, head: str, rel_path: str) -> bool:
    """Return True if a .metainfo.xml change only modified FlatPort::* <custom> values."""
    if not base or set(base) == {"0"}:
        return False
    try:
        old_raw = subprocess.check_output(
            ["git", "show", f"{base}:{rel_path}"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL
        )
        new_raw = subprocess.check_output(
            ["git", "show", f"{head}:{rel_path}"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL
        )
    except Exception:
        return False
    old_norm = _strip_flatport_custom_xml(old_raw)
    new_norm = _strip_flatport_custom_xml(new_raw)
    return old_norm is not None and new_norm is not None and old_norm == new_norm


def is_store_only_change(base: str, head: str, rel_path: str) -> bool:
    """Return True if a file under apps/<id>/ only affects storefront/website metadata, not the Flatpak binary."""
    parts = rel_path.split("/")
    if len(parts) < 3:
        return False
    sub = parts[2]
    if sub in ("screenshots", "translations"):
        return True
    if sub in ("flatport.json", "flatsoftware.json"):
        return not flatport_build_config_changed(base, head, rel_path)
    if sub.endswith(".metainfo.xml"):
        return metainfo_only_flatport_custom_changed(base, head, rel_path)
    return False


def is_ostree_custom_metadata_file(rel_path: str) -> bool:
    """Return True if a store-only file affects FlatPort::* custom tags injected into OSTree appstream2."""
    parts = rel_path.split("/")
    if len(parts) < 3:
        return False
    sub = parts[2]
    return sub in ("flatport.json", "flatsoftware.json") or sub.endswith(".metainfo.xml")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="", help="Git base SHA")
    parser.add_argument("--head", default="HEAD", help="Git head SHA")
    parser.add_argument("--app", default="", help="Explicit single app ID (for workflow_dispatch)")
    parser.add_argument("--all", action="store_true", help="Include all apps")
    parser.add_argument("--mode", choices=["validate", "build", "check"], default="build")
    args = parser.parse_args()

    all_apps = load_all_apps()

    needs_metadata_refresh = False
    if args.app:
        requested = [a.strip() for a in args.app.split(",") if a.strip()]
        selected_ids = sorted(a for a in requested if a in all_apps)
    elif args.all:
        selected_ids = sorted(all_apps)
    else:
        changed = git_changed_files(args.base, args.head)
        if args.mode == "validate" and any(
            f.startswith(("tools/", "shared/", ".github/workflows/validate.yml")) for f in changed
        ):
            selected_ids = sorted(all_apps)
        else:
            touched = set()
            for f in changed:
                if f.startswith("apps/"):
                    parts = f.split("/")
                    if len(parts) >= 2 and parts[1] in all_apps:
                        if args.mode == "build" and is_store_only_change(args.base, args.head, f):
                            if is_ostree_custom_metadata_file(f):
                                needs_metadata_refresh = True
                            continue
                        touched.add(parts[1])
                elif f.startswith("shared/"):
                    names = {Path(f).name}
                    # Also follow transitive references within shared/ (e.g. patch -> module json)
                    shared_dir = ROOT / "shared"
                    if shared_dir.is_dir():
                        changed_names = True
                        while changed_names:
                            changed_names = False
                            for sf in shared_dir.rglob("*"):
                                if not sf.is_file() or sf.name in names:
                                    continue
                                txt = sf.read_text(encoding="utf-8", errors="ignore")
                                if any(n in txt for n in names):
                                    names.add(sf.name)
                                    changed_names = True
                    for aid, meta in all_apps.items():
                        mpath = APPS_DIR / aid / ((meta.get("build") or {}).get("manifest") or f"{aid}.yml")
                        if mpath.is_file():
                            mtxt = mpath.read_text(encoding="utf-8", errors="ignore")
                            if any(n in mtxt for n in names):
                                touched.add(aid)
            selected_ids = sorted(touched)

    entries = [base_entry(aid, all_apps[aid]) for aid in selected_ids]
    standard = expand_arches([e for e in entries if not e["use_hostfs_mount"]])
    custom = expand_arches([e for e in entries if e["use_hostfs_mount"]])

    # Only trigger standalone refresh_metadata when no binary builds are already running
    # (publish-ostree automatically refreshes FlatPort::* custom metadata whenever any build publishes).
    standalone_refresh = needs_metadata_refresh and len(entries) == 0

    out = {
        "all": entries,
        "standard": standard,
        "custom": custom,
        "has_standard": len(standard) > 0,
        "has_custom": len(custom) > 0,
        "needs_metadata_refresh": standalone_refresh,
        "has_any": len(entries) > 0 or standalone_refresh,
        "app_ids": selected_ids,
    }
    print(json.dumps(out))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
