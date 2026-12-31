#!/usr/bin/env python3
"""Backfill historical upstream <releases> into apps/*/*.metainfo.xml from GitHub Releases.

Preserves all existing <release> entries (and their xml:lang translations) untouched,
only inserting strictly older upstream releases (date <= current latest release date)
up to --max-releases per app so release history and maintenance cadence are accurate.
"""

from __future__ import annotations

import argparse
from datetime import date
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APPS_DIR = ROOT / "apps"

GH_URL_RE = re.compile(r"https?://github\.com/([^/\s]+)/([^/\s#?]+)")

# Explicit GitHub release repos for apps whose metainfo URLs don't point to the releases repo
EXTRA_GH_REPOS: dict[str, str] = {
    "md.obsidian.Obsidian": "obsidianmd/obsidian-releases",
    "info.beyondallreason.BAR": "beyond-all-reason/BYAR-Chobby",
}

MARKDOWN_LINK_RE = re.compile(r"\[([^\]]+)\]\([^)]+\)")
MARKDOWN_CODE_RE = re.compile(r"`([^`]+)`")
MARKDOWN_EMPH_RE = re.compile(r"(\*\*|__|\*|_)")
HTML_TAG_RE = re.compile(r"<[^>]+>")
PR_NOISE_RE = re.compile(r"\s*\((?:#\d+|PR\s*#\d+|https?://[^\s)]+|@[a-zA-Z0-9_-]+(?:\s*,?\s*@[a-zA-Z0-9_-]+)*)\)\s*", re.IGNORECASE)
COMMIT_LINK_RE = re.compile(r"\s*(?:contributed\s+)?by\s+@[\w-]+(?:\[bot\])?(?:\s+with\s+@[\w-]+)?(?:\s+in\s+(?:https?://\S+|#\d+))?\.?", re.IGNORECASE)
PR_URL_RE = re.compile(r"https?://github\.com/[^/\s]+/[^/\s]+/pull/\d+", re.IGNORECASE)
URL_RE = re.compile(r"https?://\S+")

# Conventional-commit prefixes to drop outright (non-user-facing) vs strip and rewrite
SKIP_CONV_PREFIX_RE = re.compile(
    r"^(?:ci|docs?|chore|build|test|tests|revert|style|packaging|deps|sonar|nix)(?:\([^)]+\))?!?:\s+",
    re.IGNORECASE,
)
STRIP_CONV_PREFIX_RE = re.compile(
    r"^(?:feat|fix|perf|refactor|i18n|security)(?:\([^)]+\))?!?:\s+",
    re.IGNORECASE,
)
JIRA_TICKET_RE = re.compile(r"^(?:\[[A-Z]+-\d+\]\s*)+")
SKIP_LINE_RE = re.compile(
    r"(?:full changelog|new contributors|what'?s changed|checksums?|sha256|downloads?|install|assets?|"
    r"verify|sponsors?|funding|merge pull request|bump\s+|harden-runner|nightly release dry run|"
    r"dependabot|stepsecurity|renovate\[bot\]|autocraft-bot|integration batch|made their first contribution|"
    r"thanks to @|chocolatey|mac app store|macos\s+dmg|notarization|windows\s+nsis|windows\s+installer|"
    r"windows\s+msix|webview2|vsredist|freebsd\s+aarch64|sonarcloud|coderabbit|claude\.md|agents\.md|"
    r"\bon\s+macos\b|\bfor\s+macos\b|\bmacos[- ]only\b|\bon\s+windows\b|\bfor\s+windows\b|\bwindows[- ]only\b)",
    re.IGNORECASE,
)


def discover_github_repo(app_id: str, root: ET.Element) -> str | None:
    if app_id in EXTRA_GH_REPOS:
        return EXTRA_GH_REPOS[app_id]
    for url_type in ("vcs-browser", "bugtracker", "homepage"):
        for el in root.findall(f"./url[@type='{url_type}']"):
            m = GH_URL_RE.match((el.text or "").strip())
            if m:
                owner, repo = m.group(1), m.group(2).removesuffix(".git")
                return f"{owner}/{repo}"
    return None


def fetch_github_releases(repo: str, pages: int = 2) -> list[dict]:
    out: list[dict] = []
    for page in range(1, pages + 1):
        res = subprocess.run(
            ["gh", "api", f"repos/{repo}/releases?per_page=100&page={page}"],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0 or not res.stdout.strip():
            break
        try:
            data = json.loads(res.stdout)
        except ValueError:
            break
        if not isinstance(data, list) or not data:
            break
        out.extend(data)
        if len(data) < 100:
            break
    return out


def normalize_version(tag: str, sample_existing: str) -> str:
    t = tag.strip()
    # Strip common repo prefixes like "desktop-v1.2.3", "release-1.2.3", "app-v1.2.3", "v1.2.3"
    for pat in (
        r"^[A-Za-z0-9_.-]+[-/]v(\d)",
        r"^release[-_]?(\d)",
        r"^v(\d)",
    ):
        m = re.match(pat, t, re.IGNORECASE)
        if m:
            t = t[m.start(1):]
            break
    # Match leading 'v' convention of existing metainfo if present
    if sample_existing.startswith("v") and not t.startswith("v") and re.match(r"^\d", t):
        t = f"v{t}"
    elif not sample_existing.startswith("v") and t.startswith("v") and re.match(r"^v\d", t):
        t = t[1:]
    return t


def is_prerelease_version(ver: str) -> bool:
    return bool(re.search(r"(?:alpha|beta|rc|pre|nightly|canary|dev|preview)", ver, re.IGNORECASE))


def clean_note_line(raw: str) -> tuple[str | None, bool]:
    """Clean a single upstream release-note line.

    Returns (cleaned_text_or_None_if_skipped, needs_manual_polish).
    """
    line = raw.strip()
    line = re.sub(r"^[-*•+]\s+", "", line)
    line = re.sub(r"^#+\s*", "", line)
    line = HTML_TAG_RE.sub("", line)
    line = MARKDOWN_LINK_RE.sub(r"\1", line)
    line = MARKDOWN_CODE_RE.sub(r"\1", line)

    if SKIP_CONV_PREFIX_RE.match(line) or SKIP_LINE_RE.search(line):
        return None, True

    needs_polish = False
    stripped_ticket = JIRA_TICKET_RE.sub("", line)
    if stripped_ticket != line:
        needs_polish = True
        line = stripped_ticket

    if SKIP_CONV_PREFIX_RE.match(line):
        return None, True

    stripped_conv = STRIP_CONV_PREFIX_RE.sub("", line)
    if stripped_conv != line:
        needs_polish = True
        line = stripped_conv

    before_gh = line
    line = COMMIT_LINK_RE.sub("", line)
    line = PR_URL_RE.sub("", line)
    line = PR_NOISE_RE.sub(" ", line)
    if line != before_gh:
        needs_polish = True

    line = URL_RE.sub("", line)
    line = MARKDOWN_EMPH_RE.sub("", line)
    # Remove trailing "in" left behind when PR URL was stripped after "by @user in <url>"
    line = re.sub(r"\s+\bin\s*$", "", line, flags=re.IGNORECASE)
    # Normalize forbidden punctuation for mainstream prose (no em-dashes or semicolons)
    line = line.replace("\u2014", ", ").replace(";", ",").replace("\uff1b", ",")
    line = re.sub(r"\s+", " ", line).strip(" -–—:·,")
    if not line:
        return None, True
    if line[0].islower():
        line = line[0].upper() + line[1:]
    if len(line) > 180:
        line = line[:177].rsplit(" ", 1)[0].rstrip(".,;:") + "..."
        needs_polish = True
    return line, needs_polish


def extract_release_bullets(body: str, max_bullets: int = 3) -> tuple[list[str], bool]:
    """Extract clean user-facing bullets from an upstream release body.

    Returns (bullets, needs_manual_polish).
    """
    if not body:
        return [], True
    bullets: list[str] = []
    seen: set[str] = set()
    needs_polish = False
    for raw_line in body.splitlines():
        s = raw_line.strip()
        if not s or s.startswith(("<!--", "|", "```", "---", "***", "![", "<img", "<details", "</details")):
            continue
        if s.startswith("#"):
            continue
        if not s.startswith(("-", "*", "•", "+")) and len(bullets) > 0:
            continue
        cleaned, line_flagged = clean_note_line(s)
        if line_flagged:
            needs_polish = True
        if not cleaned or len(cleaned) < 12:
            continue
        key = cleaned.lower()
        if key in seen:
            continue
        seen.add(key)
        bullets.append(cleaned)
        if len(bullets) >= max_bullets:
            break
    if not bullets:
        needs_polish = True
    return bullets, needs_polish


def parse_iso_date(raw: str | None) -> date | None:
    if not raw or len(raw) < 10:
        return None
    try:
        return date.fromisoformat(raw[:10])
    except ValueError:
        return None


def backfill_app(app_dir: Path, max_releases: int = 15, dry_run: bool = False) -> tuple[str, int, int, str]:
    app_id = app_dir.name
    xmls = list(app_dir.glob("*.metainfo.xml"))
    if not xmls:
        return app_id, 0, 0, "no-metainfo"
    xml_path = xmls[0]

    tree = ET.parse(xml_path)
    root = tree.getroot()
    repo = discover_github_repo(app_id, root)
    if not repo:
        return app_id, 0, 0, "no-github"

    releases_el = root.find("releases")
    if releases_el is None:
        return app_id, 0, 0, "no-releases-tag"

    existing_els = list(releases_el.findall("release"))
    existing_count = len(existing_els)
    if existing_count >= max_releases:
        return app_id, existing_count, 0, f"already-has-{existing_count}"

    existing_versions: set[str] = set()
    latest_existing_date: date | None = None
    sample_ver = ""
    allow_prerelease = False
    for rel in existing_els:
        v = (rel.get("version") or "").strip()
        if v:
            if not sample_ver:
                sample_ver = v
            if is_prerelease_version(v):
                allow_prerelease = True
            existing_versions.add(v.lower())
            existing_versions.add(v.lstrip("v").lower())
        d = parse_iso_date(rel.get("date"))
        if d and (latest_existing_date is None or d > latest_existing_date):
            latest_existing_date = d

    gh_releases = fetch_github_releases(repo)
    if not gh_releases:
        return app_id, existing_count, 0, f"no-gh-releases ({repo})"

    to_add: list[tuple[date, str, list[str], str]] = []
    polish_versions: list[str] = []
    seen_new_vers: set[str] = set()
    for rel in gh_releases:
        if rel.get("draft"):
            continue
        if rel.get("prerelease") and not allow_prerelease:
            continue
        tag = str(rel.get("tag_name") or "").strip()
        if not tag:
            continue
        ver = normalize_version(tag, sample_ver)
        if not ver or not re.search(r"\d", ver):
            continue
        if is_prerelease_version(ver) and not allow_prerelease:
            continue
        if ver.lower() in existing_versions or ver.lstrip("v").lower() in existing_versions:
            continue
        if ver.lower() in seen_new_vers:
            continue
        pub_date = parse_iso_date(str(rel.get("published_at") or rel.get("created_at") or ""))
        if pub_date is None:
            continue
        # Only backfill releases on or before our currently packaged latest release date
        if latest_existing_date is not None and pub_date > latest_existing_date:
            continue
        seen_new_vers.add(ver.lower())
        bullets, needs_polish = extract_release_bullets(str(rel.get("body") or ""))
        if needs_polish:
            polish_versions.append(ver)
        html_url = str(rel.get("html_url") or "").strip()
        to_add.append((pub_date, ver, bullets, html_url))
        if existing_count + len(to_add) >= max_releases:
            break

    if not to_add:
        return app_id, existing_count, 0, f"0-older-found ({repo})"

    if polish_versions:
        print(
            f"  WARN {app_id}: manual editorial polish recommended for release(s): "
            f"{', '.join(polish_versions)} (review before committing; see docs/COPYWRITING.md)",
            file=sys.stderr,
        )

    if not dry_run:
        # Preserve original indentation and existing elements; append older releases cleanly
        new_nodes: list[ET.Element] = []
        for pub_date, ver, bullets, html_url in to_add:
            rel_el = ET.Element("release", {"version": ver, "date": pub_date.isoformat()})
            if html_url.startswith("https://"):
                url_el = ET.SubElement(rel_el, "url", {"type": "details"})
                url_el.text = html_url
            desc_el = ET.SubElement(rel_el, "description")
            ul_el = ET.SubElement(desc_el, "ul")
            if bullets:
                for b in bullets:
                    li_el = ET.SubElement(ul_el, "li")
                    li_el.text = b
            else:
                li_el = ET.SubElement(ul_el, "li")
                li_el.text = "Internal stability and maintenance improvements."
            new_nodes.append(rel_el)

        # Combine existing + new sorted by date descending (keeping existing order on ties so top release stays first)
        all_items: list[tuple[date, int, int, ET.Element]] = []
        for idx, el in enumerate(existing_els):
            d = parse_iso_date(el.get("date")) or date(1970, 1, 1)
            all_items.append((d, 0, idx, el))
        for idx, el in enumerate(new_nodes):
            d = parse_iso_date(el.get("date")) or date(1970, 1, 1)
            all_items.append((d, 1, idx, el))
        all_items.sort(key=lambda item: (-item[0].toordinal(), item[1], item[2]))

        for el in existing_els:
            releases_el.remove(el)
        for _, _, _, el in all_items[:max_releases]:
            releases_el.append(el)

        ET.indent(releases_el, space="  ", level=1)
        releases_el.tail = "\n"
        tree.write(xml_path, encoding="utf-8", xml_declaration=True)
        raw_out = xml_path.read_text(encoding="utf-8")
        if not raw_out.endswith("\n"):
            xml_path.write_text(raw_out + "\n", encoding="utf-8")

    return app_id, existing_count, len(to_add), f"ok ({repo})"


def main() -> int:
    parser = argparse.ArgumentParser(description="Backfill historical <releases> from GitHub into metainfo.xml")
    parser.add_argument("--app", action="append", default=[], help="Specific app ID(s) to backfill")
    parser.add_argument("--max-releases", type=int, default=15, help="Max total releases to keep per app")
    parser.add_argument("--dry-run", action="store_true", help="Report additions without modifying files")
    args = parser.parse_args()

    targets = [APPS_DIR / a for a in args.app] if args.app else sorted(
        d for d in APPS_DIR.iterdir() if d.is_dir() and (d / "flatport.json").is_file()
    )

    updated = 0
    total_added = 0
    for app_dir in targets:
        app_id, before, added, status = backfill_app(app_dir, max_releases=args.max_releases, dry_run=args.dry_run)
        if added > 0:
            updated += 1
            total_added += added
            print(f"  + {app_id:40s} {before:2d} -> {before + added:2d} (+{added:2d})  {status}")
        elif status != "no-github":
            print(f"  . {app_id:40s} {before:2d}          {status}")
    print(f"\nSummary: updated {updated} app(s), added {total_added} historical release(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
