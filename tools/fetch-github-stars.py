#!/usr/bin/env python3
"""Fetch live GitHub star counts for open-source apps in the FlatPort catalog."""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APPS_DIR = ROOT / "apps"
DEFAULT_OUT = ROOT / "website" / "public" / "github-stars.json"

GITHUB_REPO_RE = re.compile(
    r"^https?://(?:www\.)?github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?(?:/.*)?$"
)
URL_TYPE_PRIORITY = ("vcs-browser", "bugtracker", "homepage")
SKIP_OWNERS = {"orgs", "topics", "marketplace", "sponsors", "features", "settings"}


def resolve_github_token() -> str | None:
    for env_key in ("GITHUB_TOKEN", "GH_TOKEN"):
        token = (os.environ.get(env_key) or "").strip()
        if token:
            return token

    if shutil.which("gh"):
        try:
            res = subprocess.run(
                ["gh", "auth", "token"],
                capture_output=True,
                text=True,
                timeout=5,
                check=False,
            )
            if res.returncode == 0:
                token = res.stdout.strip()
                if token:
                    return token
        except (OSError, subprocess.SubprocessError):
            pass

    return None


def extract_github_repo(url: str) -> tuple[str, str] | None:
    match = GITHUB_REPO_RE.match(url.strip())
    if not match:
        return None
    owner, repo = match.group(1), match.group(2)
    if owner.lower() in SKIP_OWNERS or not repo:
        return None
    return owner, repo


def discover_app_repos(targets: list[Path]) -> dict[str, tuple[str, str]]:
    found: dict[str, tuple[str, str]] = {}
    for app_dir in targets:
        app_id = app_dir.name
        metainfo_path = app_dir / f"{app_id}.metainfo.xml"
        if not metainfo_path.is_file():
            continue
        try:
            root = ET.parse(metainfo_path).getroot()
        except ET.ParseError as exc:
            print(f"WARN {app_id}: failed to parse {metainfo_path.name}: {exc}", file=sys.stderr)
            continue

        urls_by_type: dict[str, list[str]] = {}
        for el in root.findall("url"):
            utype = (el.get("type") or "").strip()
            text = (el.text or "").strip()
            if utype and text:
                urls_by_type.setdefault(utype, []).append(text)

        for utype in URL_TYPE_PRIORITY:
            matched: tuple[str, str] | None = None
            for candidate in urls_by_type.get(utype, []):
                matched = extract_github_repo(candidate)
                if matched:
                    break
            if matched:
                found[app_id] = matched
                break

    return found


def fetch_repo_info(
    owner: str,
    repo: str,
    token: str | None,
    timeout: float = 15.0,
) -> tuple[dict | None, bool, str | None]:
    """Return (repo_payload, rate_limited, error_message)."""
    api_url = f"https://api.github.com/repos/{owner}/{repo}"
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "flatport-catalog-stars",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(api_url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        full_name = str(data.get("full_name") or f"{owner}/{repo}")
        html_url = str(data.get("html_url") or f"https://github.com/{full_name}")
        stars = int(data.get("stargazers_count") or 0)
        return {"repo": full_name, "url": html_url, "stars": stars}, False, None
    except urllib.error.HTTPError as exc:
        remaining = exc.headers.get("X-RateLimit-Remaining") if exc.headers else None
        is_rate_limit = exc.code == 429 or (exc.code == 403 and remaining == "0")
        msg = f"HTTP {exc.code} for {owner}/{repo}"
        if is_rate_limit:
            reset = exc.headers.get("X-RateLimit-Reset") if exc.headers else None
            msg = f"GitHub API rate limit reached ({exc.code}, reset={reset or 'unknown'})"
        return None, is_rate_limit, msg
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        return None, False, f"Network/parse error for {owner}/{repo}: {exc}"


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Fetch GitHub star counts for open-source apps in apps/*/*.metainfo.xml"
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_OUT,
        help=f"Output JSON file path (default: {DEFAULT_OUT.relative_to(ROOT)})",
    )
    parser.add_argument(
        "--stdout",
        action="store_true",
        help="Write JSON output to stdout instead of a file",
    )
    parser.add_argument(
        "--app",
        action="append",
        help="Specific app ID(s) to query (default: all apps)",
    )
    args = parser.parse_args()

    if args.app:
        targets = [APPS_DIR / a for a in args.app]
    else:
        targets = sorted(
            p for p in APPS_DIR.iterdir() if p.is_dir() and not p.name.startswith(".")
        )

    app_repos = discover_app_repos(targets)
    token = resolve_github_token()

    # Deduplicate GitHub API calls across unique owner/repo pairs
    unique_repos: dict[str, tuple[str, str]] = {}
    for owner, repo in app_repos.values():
        key = f"{owner.lower()}/{repo.lower()}"
        unique_repos.setdefault(key, (owner, repo))

    fetched: dict[str, dict] = {}
    rate_limited = False

    if unique_repos:
        max_workers = 6 if token else 2
        with ThreadPoolExecutor(max_workers=max_workers) as pool:
            future_map = {
                pool.submit(fetch_repo_info, owner, repo, token): key
                for key, (owner, repo) in unique_repos.items()
            }
            for fut in as_completed(future_map):
                key = future_map[fut]
                info, hit_rate_limit, err = fut.result()
                if hit_rate_limit:
                    if not rate_limited:
                        print(f"WARN: {err}", file=sys.stderr)
                        rate_limited = True
                    continue
                if err:
                    print(f"WARN: {err}", file=sys.stderr)
                    continue
                if info is not None:
                    fetched[key] = info

    repos_out: dict[str, dict] = {}
    for app_id in sorted(app_repos):
        owner, repo = app_repos[app_id]
        key = f"{owner.lower()}/{repo.lower()}"
        if key in fetched:
            repos_out[app_id] = fetched[key]

    payload = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "repos": repos_out,
    }
    serialized = json.dumps(payload, indent=2, ensure_ascii=False) + "\n"

    if args.stdout:
        sys.stdout.write(serialized)
    else:
        out_path = args.out if args.out.is_absolute() else (Path.cwd() / args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(serialized, encoding="utf-8")
        print(
            f"Wrote {len(repos_out)}/{len(app_repos)} GitHub repo star count(s) -> {out_path}",
            file=sys.stderr,
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
