#!/usr/bin/env python3
"""Fetch optional 30-day install statistics from dl.flatport.org/stats/totals.json.

Gracefully preserves any existing local stats file or writes an empty
`{"apps": {}}` payload and exits 0 if the stats endpoint is not yet live (404)
or temporarily unreachable.
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_URL = "https://dl.flatport.org/stats/totals.json"
DEFAULT_OUT = ROOT / "website" / "public" / "install-stats.json"


def empty_payload() -> dict[str, object]:
    return {
        "generated_at": None,
        "window_days": 30,
        "apps": {},
    }


def normalize_payload(raw: object) -> dict[str, object] | None:
    if not isinstance(raw, dict):
        return None
    raw_apps = raw.get("apps")
    if not isinstance(raw_apps, dict):
        return None

    apps_out: dict[str, dict[str, int]] = {}
    for app_id, entry in sorted(raw_apps.items()):
        if not isinstance(app_id, str) or not app_id or not isinstance(entry, dict):
            continue
        def _nonneg_int(key: str) -> int:
            val = entry.get(key, 0)
            try:
                num = int(val)
                return num if num > 0 else 0
            except (TypeError, ValueError):
                return 0

        apps_out[app_id] = {
            "installs_30d": _nonneg_int("installs_30d"),
            "updates_30d": _nonneg_int("updates_30d"),
            "installs_total": _nonneg_int("installs_total"),
            "updates_total": _nonneg_int("updates_total"),
        }

    generated_at = raw.get("generated_at")
    window_days = raw.get("window_days", 30)
    return {
        "generated_at": generated_at if isinstance(generated_at, str) else None,
        "window_days": int(window_days) if isinstance(window_days, int) and window_days > 0 else 30,
        "apps": apps_out,
    }


def has_valid_existing(path: Path) -> bool:
    if not path.is_file():
        return False
    try:
        parsed = json.loads(path.read_text(encoding="utf-8"))
        return normalize_payload(parsed) is not None
    except (OSError, ValueError):
        return False


def fetch_totals(url: str, timeout: float = 10.0) -> tuple[dict[str, object] | None, str | None]:
    req = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "flatport-catalog-install-stats",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        normalized = normalize_payload(raw)
        if normalized is None:
            return None, f"Unexpected JSON shape from {url}"
        return normalized, None
    except urllib.error.HTTPError as exc:
        return None, f"HTTP {exc.code} fetching {url}"
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        return None, f"Failed to fetch {url}: {exc}"


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Fetch aggregate install stats from dl.flatport.org/stats/totals.json"
    )
    parser.add_argument(
        "--url",
        default=DEFAULT_URL,
        help=f"Totals JSON URL (default: {DEFAULT_URL})",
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
        "--timeout",
        type=float,
        default=10.0,
        help="HTTP timeout in seconds (default: 10)",
    )
    args = parser.parse_args()

    payload, err = fetch_totals(args.url, timeout=args.timeout)
    if args.stdout:
        if err:
            print(f"INFO: {err}; emitting empty install stats map.", file=sys.stderr)
        sys.stdout.write(json.dumps(payload or empty_payload(), indent=2, ensure_ascii=False) + "\n")
        return 0

    out_path = args.out if args.out.is_absolute() else (Path.cwd() / args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    if payload is None:
        if has_valid_existing(out_path):
            print(f"INFO: {err}; preserving existing {out_path}", file=sys.stderr)
            return 0
        payload = empty_payload()
        print(f"INFO: {err}; writing empty stats map -> {out_path}", file=sys.stderr)
    else:
        apps_map = payload["apps"]
        count = len(apps_map) if isinstance(apps_map, dict) else 0
        print(f"Wrote install stats for {count} app(s) -> {out_path}", file=sys.stderr)

    out_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
