#!/usr/bin/env python3
"""Detect drift between catalog git `main` and the live OSTree repo at dl.flatport.org.

Compares every app's configured architectures and latest `<release version="...">`
in `apps/<id>/<id>.metainfo.xml` against the live OSTree `summary` and
`appstream2/{x86_64,aarch64}` metadata on `dl.flatport.org/repo/`.

Flags three classes of drift once older than `--grace-minutes` (default: 120):
1. `missing-app`: App in git `main` has 0 published arches in OSTree `summary`.
2. `missing-arch`: One or more configured `arches` in `flatport.json` are absent from `summary`.
3. `version-drift`: Live `appstream2/{arch}` version differs from git `main`'s latest `<release>`.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APPS_DIR = ROOT / "apps"
DEFAULT_REPO_BASE_URL = "https://dl.flatport.org/repo"


def _load_fetch_provenance():
    spec = importlib.util.spec_from_file_location("fetch_provenance", ROOT / "tools" / "fetch-provenance.py")
    if spec is None or spec.loader is None:
        raise RuntimeError("Unable to load tools/fetch-provenance.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _first_release_version(xml_text: str) -> str:
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return ""
    rel = root.find("./releases/release")
    if rel is None:
        return ""
    return (rel.attrib.get("version") or "").strip()


def _git_version_introduced(rel_metainfo: str, target_version: str) -> tuple[int | None, str | None]:
    """Return (commit_epoch, short_sha) of the commit that introduced `target_version` in `rel_metainfo`."""
    res = subprocess.run(
        ["git", "log", "-n", "12", "--format=%H %ct", "--", rel_metainfo],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return None, None
    lines = [ln.strip() for ln in res.stdout.splitlines() if ln.strip()]
    if not lines:
        return None, None

    matched_epoch: int | None = None
    matched_sha: str | None = None
    for line in lines:
        parts = line.split()
        if len(parts) != 2:
            continue
        sha, ts_str = parts
        try:
            ts = int(ts_str)
        except ValueError:
            continue
        show = subprocess.run(
            ["git", "show", f"{sha}:{rel_metainfo}"],
            cwd=ROOT,
            capture_output=True,
            text=True,
        )
        if show.returncode != 0:
            break
        ver = _first_release_version(show.stdout)
        if ver == target_version:
            matched_epoch = ts
            matched_sha = sha[:7]
        else:
            break

    if matched_epoch is not None:
        return matched_epoch, matched_sha
    # Fallback to most recent commit touching metainfo
    first_sha, first_ts = lines[0].split()
    return int(first_ts), first_sha[:7]


def _git_latest_touch(rel_paths: list[str]) -> tuple[int | None, str | None]:
    res = subprocess.run(
        ["git", "log", "-n", "1", "--format=%H %ct", "--", *rel_paths],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    if res.returncode != 0 or not res.stdout.strip():
        return None, None
    sha, ts_str = res.stdout.strip().split()
    return int(ts_str), sha[:7]


def _fmt_age(age_seconds: float | None) -> str:
    if age_seconds is None or age_seconds < 0:
        return "unknown"
    mins = int(age_seconds // 60)
    if mins < 60:
        return f"{mins}m"
    hours, rem = divmod(mins, 60)
    if hours < 48:
        return f"{hours}h {rem:02d}m"
    days, rem_h = divmod(hours, 24)
    return f"{days}d {rem_h}h"


def build_markdown(
    stale: list[dict],
    in_grace: list[dict],
    grace_minutes: int,
    checked_at: str,
    run_url: str = "",
) -> str:
    lines: list[str] = [
        "## Flatport Repo Drift Check",
        "",
        f"- **Checked at:** `{checked_at}`",
        f"- **Grace window:** `{grace_minutes}` minutes",
        f"- **Stale drift (> {grace_minutes}m):** **{len(stale)}** app(s)",
        f"- **In-flight / within grace (<= {grace_minutes}m):** {len(in_grace)} app(s)",
    ]
    if run_url:
        lines.append(f"- **Workflow run:** {run_url}")
    lines.append("")

    if stale:
        lines.extend([
            "### Stale Drift (Action Required)",
            "",
            "| App ID | Kind | Git `main` | Live `x86_64` | Live `aarch64` | Introduced | Age |",
            "| --- | --- | --- | --- | --- | --- | --- |",
        ])
        for row in stale:
            lines.append(
                f"| `{row['app_id']}` | `{row['kind']}` | `{row['git_version'] or '-'}` "
                f"| `{row['live'].get('x86_64') or ('(not configured)' if 'x86_64' not in row['arches'] else 'MISSING')}` "
                f"| `{row['live'].get('aarch64') or ('(not configured)' if 'aarch64' not in row['arches'] else 'MISSING')}` "
                f"| `{row['commit'] or '-'}` | {row['age_human']} |"
            )
        lines.append("")
    else:
        lines.extend([
            "All catalog apps in `main` older than the grace window match live `dl.flatport.org/repo/`.",
            "",
        ])

    if in_grace:
        lines.extend([
            "### Within Grace Window (Likely Building / Publishing)",
            "",
            "| App ID | Kind | Git `main` | Live `x86_64` | Live `aarch64` | Introduced | Age |",
            "| --- | --- | --- | --- | --- | --- | --- |",
        ])
        for row in in_grace:
            lines.append(
                f"| `{row['app_id']}` | `{row['kind']}` | `{row['git_version'] or '-'}` "
                f"| `{row['live'].get('x86_64') or ('(not configured)' if 'x86_64' not in row['arches'] else 'MISSING')}` "
                f"| `{row['live'].get('aarch64') or ('(not configured)' if 'aarch64' not in row['arches'] else 'MISSING')}` "
                f"| `{row['commit'] or '-'}` | {row['age_human']} |"
            )
        lines.append("")

    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description="Check drift between git main and live dl.flatport.org OSTree repo")
    parser.add_argument("--repo-base-url", default=DEFAULT_REPO_BASE_URL)
    parser.add_argument("--grace-minutes", type=int, default=120, help="Minutes before drift is considered stale")
    parser.add_argument("--timeout", type=float, default=20.0)
    parser.add_argument("--out-md", type=Path, default=None, help="Write Markdown report to this path")
    parser.add_argument("--out-json", type=Path, default=None, help="Write JSON report to this path")
    parser.add_argument("--run-url", default="", help="Optional CI run URL to include in report")
    parser.add_argument("--no-fail", action="store_true", help="Always exit 0 even when stale drift exists")
    args = parser.parse_args()

    fp = _load_fetch_provenance()
    base = args.repo_base_url.rstrip("/")

    summary_bytes, _, err = fp.fetch_bytes(f"{base}/summary", timeout=args.timeout)
    if err is not None or summary_bytes is None:
        print(f"ERROR: failed to fetch {base}/summary: {err}", file=sys.stderr)
        return 2
    _, _, published_apps = fp.parse_ostree_summary_sizes(summary_bytes)

    published_versions, appstream_err = fp.fetch_live_appstream_versions(
        base,
        timeout=args.timeout,
        known_app_ids=set(published_apps),
    )
    if appstream_err is not None or not published_versions:
        print(f"ERROR: failed to fetch live appstream2 versions: {appstream_err}", file=sys.stderr)
        return 2

    now = time.time()
    grace_secs = max(0, args.grace_minutes) * 60
    checked_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    stale: list[dict] = []
    in_grace: list[dict] = []

    for app_dir in sorted(p for p in APPS_DIR.iterdir() if p.is_dir() and not p.name.startswith(".")):
        meta_path = app_dir / "flatport.json"
        metainfo_path = app_dir / f"{app_dir.name}.metainfo.xml"
        if not meta_path.is_file() or not metainfo_path.is_file():
            continue

        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        app_id = meta.get("id") or app_dir.name
        arches = [a for a in (meta.get("arches") or ["x86_64"]) if isinstance(a, str)]
        git_ver = _first_release_version(metainfo_path.read_text(encoding="utf-8"))

        pub_arches = set(published_apps.get(app_id) or [])
        live_vers = dict(published_versions.get(app_id) or {})

        missing_arches = [a for a in arches if a not in pub_arches]
        drifted_arches = [
            a for a in arches
            if a in pub_arches and git_ver and live_vers.get(a, "") != git_ver
        ]

        kind: str | None = None
        if len(missing_arches) == len(arches):
            kind = "missing-app"
        elif missing_arches:
            kind = "missing-arch"
        elif drifted_arches:
            kind = "version-drift"

        if kind is None:
            continue

        rel_metainfo = str(metainfo_path.relative_to(ROOT))
        rel_flatport = str(meta_path.relative_to(ROOT))
        if kind == "version-drift" and git_ver:
            ts, sha = _git_version_introduced(rel_metainfo, git_ver)
        else:
            ts, sha = _git_latest_touch([rel_flatport, rel_metainfo])

        age_secs = (now - ts) if ts is not None else None
        row = {
            "app_id": app_id,
            "kind": kind,
            "arches": arches,
            "missing_arches": missing_arches,
            "drifted_arches": drifted_arches,
            "git_version": git_ver,
            "live": live_vers,
            "commit": sha,
            "introduced_epoch": ts,
            "age_seconds": int(age_secs) if age_secs is not None else None,
            "age_human": _fmt_age(age_secs),
        }
        if age_secs is not None and age_secs <= grace_secs:
            in_grace.append(row)
        else:
            stale.append(row)

    stale.sort(key=lambda r: (-(r["age_seconds"] or 0), r["app_id"]))
    in_grace.sort(key=lambda r: (-(r["age_seconds"] or 0), r["app_id"]))

    md = build_markdown(stale, in_grace, args.grace_minutes, checked_at, run_url=args.run_url)
    print(md)

    if args.out_md is not None:
        args.out_md.parent.mkdir(parents=True, exist_ok=True)
        args.out_md.write_text(md + "\n", encoding="utf-8")

    if args.out_json is not None:
        payload = {
            "checked_at": checked_at,
            "grace_minutes": args.grace_minutes,
            "stale_count": len(stale),
            "in_grace_count": len(in_grace),
            "stale": stale,
            "in_grace": in_grace,
        }
        args.out_json.parent.mkdir(parents=True, exist_ok=True)
        args.out_json.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    if stale and not args.no_fail:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
