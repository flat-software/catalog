#!/usr/bin/env python3
"""Fetch per-app build provenance and audit reports from dl.flatport.org.

Reads `flatport-commit-map.json`, fetches each commit's `audit.json` in parallel,
deduplicates multiple commits per (app_id, arch) by choosing the latest `checked_at`,
and writes a deterministic snapshot to `website/src/data/provenance.json`.
"""

from __future__ import annotations

import argparse
import http.client
import json
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_COMMIT_MAP_URL = "https://dl.flatport.org/repo/flatport-commit-map.json"
DEFAULT_PROVENANCE_BASE_URL = "https://dl.flatport.org/provenance/commits"
DEFAULT_OUT = ROOT / "website" / "src" / "data" / "provenance.json"
ATTESTATIONS_URL = "https://github.com/flatport/catalog/attestations"
USER_AGENT = "flatport-catalog-sync/1.0"
ARCH_ORDER = ("x86_64", "aarch64")
_THREAD_LOCAL = threading.local()
_SSL_CONTEXT = ssl.create_default_context()


def _parse_iso_timestamp(value: str | None) -> float:
    if not value:
        return float("-inf")
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()
    except ValueError:
        return float("-inf")


def _str_list(raw: object) -> list[str]:
    if not isinstance(raw, list):
        return []
    return [str(item) for item in raw if item is not None]


def _get_keepalive_conn(host: str, port: int | None, timeout: float) -> http.client.HTTPSConnection:
    conns: dict[tuple[str, int | None], http.client.HTTPSConnection] = getattr(_THREAD_LOCAL, "conns", None)
    if conns is None:
        conns = {}
        _THREAD_LOCAL.conns = conns
    key = (host, port)
    conn = conns.get(key)
    if conn is None:
        conn = http.client.HTTPSConnection(host, port, timeout=timeout, context=_SSL_CONTEXT)
        conns[key] = conn
    return conn


def _reset_keepalive_conn(host: str, port: int | None) -> None:
    conns: dict[tuple[str, int | None], http.client.HTTPSConnection] | None = getattr(_THREAD_LOCAL, "conns", None)
    if not conns:
        return
    conn = conns.pop((host, port), None)
    if conn is not None:
        try:
            conn.close()
        except OSError:
            pass


def _fetch_once(url: str, timeout: float) -> tuple[object | None, int | None, str | None, bool]:
    """Return (parsed_json, status_code, error_message, retryable)."""
    headers = {
        "Accept": "application/json",
        "User-Agent": USER_AGENT,
    }
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme == "https" and parsed.hostname:
        path = parsed.path or "/"
        if parsed.query:
            path = f"{path}?{parsed.query}"
        try:
            conn = _get_keepalive_conn(parsed.hostname, parsed.port, timeout)
            conn.request("GET", path, headers=headers)
            resp = conn.getresponse()
            body = resp.read()
            status = resp.status
            if 300 <= status < 400 and resp.getheader("Location"):
                # Fall back to urllib for redirects
                _reset_keepalive_conn(parsed.hostname, parsed.port)
            elif status == 200:
                return json.loads(body.decode("utf-8")), status, None, False
            else:
                retryable = status in (429, 500, 502, 503, 504)
                return None, status, f"HTTP {status} fetching {url}", retryable
        except (http.client.HTTPException, OSError, TimeoutError) as exc:
            _reset_keepalive_conn(parsed.hostname, parsed.port)
            return None, None, f"Failed to fetch {url}: {exc}", True
        except ValueError as exc:
            return None, 200, f"Invalid JSON from {url}: {exc}", False

    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8")), getattr(resp, "status", 200), None, False
    except urllib.error.HTTPError as exc:
        retryable = exc.code in (429, 500, 502, 503, 504)
        return None, exc.code, f"HTTP {exc.code} fetching {url}", retryable
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        return None, None, f"Failed to fetch {url}: {exc}", True
    except ValueError as exc:
        return None, None, f"Invalid JSON from {url}: {exc}", False


def fetch_json(
    url: str,
    timeout: float = 15.0,
    retries: int = 2,
) -> tuple[object | None, int | None, str | None]:
    last_status: int | None = None
    last_err: str | None = None
    for attempt in range(retries + 1):
        data, status, err, retryable = _fetch_once(url, timeout=timeout)
        if err is None:
            return data, status, None
        last_status, last_err = status, err
        if not retryable or attempt >= retries:
            break
        time.sleep(0.5 * (attempt + 1))
    return None, last_status, last_err


def build_report(
    commit_hash: str,
    commit_meta: dict,
    audit: dict,
    provenance_base_url: str,
) -> tuple[str, str, dict] | None:
    app_id = str(audit.get("app_id") or commit_meta.get("app_id") or "").strip()
    arch = str(audit.get("arch") or commit_meta.get("arch") or "").strip()
    ostree_commit = str(audit.get("ostree_commit") or commit_hash).strip()
    if not app_id or not arch or not ostree_commit:
        return None

    base = provenance_base_url.rstrip("/")
    report = {
        "arch": arch,
        "ostree_commit": ostree_commit,
        "checked_at": audit.get("checked_at") if isinstance(audit.get("checked_at"), str) else None,
        "runtime": audit.get("runtime") if isinstance(audit.get("runtime"), str) else None,
        "runtime_eol": bool(audit.get("runtime_eol", False)),
        "electron_version": (
            audit.get("electron_version") if isinstance(audit.get("electron_version"), str) else None
        ),
        "electron_eol": bool(audit.get("electron_eol", False)),
        "network_access": bool(audit.get("network_access", False)),
        "unstripped_updaters": _str_list(audit.get("unstripped_updaters")),
        "warnings": _str_list(audit.get("warnings")),
        "errors": _str_list(audit.get("errors")),
        "passed": bool(audit.get("passed", False)),
        "audit_url": f"{base}/{ostree_commit}/audit.json",
        "sbom_url": f"{base}/{ostree_commit}/sbom.cdx.json",
        "attestations_url": ATTESTATIONS_URL,
    }
    return app_id, arch, report


def is_newer_report(candidate: dict, existing: dict) -> bool:
    cand_key = (
        _parse_iso_timestamp(candidate.get("checked_at")),
        candidate.get("checked_at") or "",
        candidate.get("ostree_commit") or "",
    )
    prev_key = (
        _parse_iso_timestamp(existing.get("checked_at")),
        existing.get("checked_at") or "",
        existing.get("ostree_commit") or "",
    )
    return cand_key > prev_key


def fetch_commit_audit(
    commit_hash: str,
    commit_meta: dict,
    provenance_base_url: str,
    timeout: float,
) -> tuple[str, tuple[str, str, dict] | None, str | None]:
    audit_url = f"{provenance_base_url.rstrip('/')}/{commit_hash}/audit.json"
    raw, status, err = fetch_json(audit_url, timeout=timeout)
    if err is not None:
        return commit_hash, None, err
    if not isinstance(raw, dict):
        return commit_hash, None, f"Unexpected JSON shape from {audit_url} (status={status})"
    built = build_report(commit_hash, commit_meta, raw, provenance_base_url)
    if built is None:
        return commit_hash, None, f"Missing app_id/arch/ostree_commit in {audit_url}"
    return commit_hash, built, None


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Fetch per-app provenance and build audit reports from dl.flatport.org"
    )
    parser.add_argument(
        "--commit-map-url",
        default=DEFAULT_COMMIT_MAP_URL,
        help=f"Commit map JSON URL (default: {DEFAULT_COMMIT_MAP_URL})",
    )
    parser.add_argument(
        "--provenance-base-url",
        default=DEFAULT_PROVENANCE_BASE_URL,
        help=f"Base URL for commit provenance artifacts (default: {DEFAULT_PROVENANCE_BASE_URL})",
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
        "--workers",
        type=int,
        default=12,
        help="Number of concurrent HTTP workers (default: 12)",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=15.0,
        help="HTTP timeout in seconds (default: 15)",
    )
    args = parser.parse_args()

    raw_map, _, err = fetch_json(args.commit_map_url, timeout=args.timeout)
    if err is not None or not isinstance(raw_map, dict):
        print(f"ERROR: {err or f'Unexpected JSON shape from {args.commit_map_url}'}", file=sys.stderr)
        return 1

    raw_commits = raw_map.get("commits")
    if not isinstance(raw_commits, dict):
        print(f"ERROR: Missing 'commits' map in {args.commit_map_url}", file=sys.stderr)
        return 1

    commit_items = [
        (str(commit_hash).strip(), meta)
        for commit_hash, meta in raw_commits.items()
        if isinstance(commit_hash, str) and commit_hash.strip() and isinstance(meta, dict)
    ]

    per_app: dict[str, dict[str, dict]] = {}
    succeeded_commits = 0
    skipped_commits = 0

    if commit_items:
        max_workers = max(1, args.workers)
        with ThreadPoolExecutor(max_workers=max_workers) as pool:
            futures = [
                pool.submit(
                    fetch_commit_audit,
                    commit_hash,
                    meta,
                    args.provenance_base_url,
                    args.timeout,
                )
                for commit_hash, meta in commit_items
            ]
            for fut in as_completed(futures):
                commit_hash, built, fetch_err = fut.result()
                if fetch_err is not None or built is None:
                    skipped_commits += 1
                    print(f"WARN {commit_hash[:12]}: {fetch_err or 'invalid audit payload'}", file=sys.stderr)
                    continue
                succeeded_commits += 1
                app_id, arch, report = built
                arch_map = per_app.setdefault(app_id, {})
                existing = arch_map.get(arch)
                if existing is None or is_newer_report(report, existing):
                    arch_map[arch] = report

        if succeeded_commits == 0:
            print(
                f"ERROR: 0/{len(commit_items)} provenance audit reports fetched; aborting without overwriting output.",
                file=sys.stderr,
            )
            return 1

    apps_out: dict[str, dict[str, dict]] = {}
    total_arch_reports = 0
    for app_id in sorted(per_app):
        arch_map = per_app[app_id]
        ordered_arches = [a for a in ARCH_ORDER if a in arch_map]
        ordered_arches.extend(sorted(a for a in arch_map if a not in ARCH_ORDER))
        apps_out[app_id] = {arch: arch_map[arch] for arch in ordered_arches}
        total_arch_reports += len(ordered_arches)

    payload = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "apps": apps_out,
    }
    serialized = json.dumps(payload, indent=2, ensure_ascii=False) + "\n"

    if args.stdout:
        sys.stdout.write(serialized)
    else:
        out_path = args.out if args.out.is_absolute() else (Path.cwd() / args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(serialized, encoding="utf-8")
        print(
            f"Wrote provenance for {len(apps_out)} app(s) ({total_arch_reports} per-arch report(s); "
            f"{succeeded_commits}/{len(commit_items)} commit(s) fetched, {skipped_commits} skipped) -> {out_path}",
            file=sys.stderr,
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
