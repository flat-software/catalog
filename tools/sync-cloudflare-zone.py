#!/usr/bin/env python3
"""Check or enforce declarative Cloudflare zone settings via the `cf` CLI.

Usage:
  python3 tools/sync-cloudflare-zone.py --check
  python3 tools/sync-cloudflare-zone.py --apply
  python3 tools/sync-cloudflare-zone.py --check --zone flatport.org
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CONFIG = ROOT / "infra" / "cloudflare-zones.json"


def run_cf_json(args: list[str]) -> dict[str, Any]:
    proc = subprocess.run(
        ["cf", *args, "-q"],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(
            f"cf {' '.join(args)} failed (exit {proc.returncode}): "
            f"{(proc.stderr or proc.stdout).strip()}"
        )
    raw = proc.stdout.strip()
    start = raw.find("{")
    if start == -1:
        raise RuntimeError(f"Expected JSON object from cf {' '.join(args)}, got: {raw[:200]!r}")
    return json.loads(raw[start:])


def check_or_apply_zone(zone: str, spec: dict[str, Any], apply: bool) -> list[str]:
    drifts: list[str] = []
    settings: dict[str, Any] = spec.get("settings") or {}

    for setting_id, desired in settings.items():
        current_resp = run_cf_json(["zones", "settings", "get", setting_id, "-z", zone])
        current = current_resp.get("value")
        if current == desired:
            print(f"  OK    {zone} {setting_id} = {json.dumps(current)}")
            continue

        msg = f"{zone} {setting_id}: live={json.dumps(current)} desired={json.dumps(desired)}"
        if apply:
            print(f"  APPLY {msg}")
            run_cf_json([
                "zones", "settings", "edit", setting_id,
                "-z", zone,
                "--body", json.dumps({"value": desired}),
            ])
        else:
            print(f"  DRIFT {msg}")
            drifts.append(msg)

    if spec.get("dnssec") is True:
        dnssec_resp = run_cf_json(["dns", "dnssec", "get", "-z", zone])
        status = dnssec_resp.get("status")
        if status in ("active", "pending"):
            print(f"  OK    {zone} dnssec = {status}")
        else:
            msg = f"{zone} dnssec: live={status!r} desired='active'"
            if apply:
                print(f"  APPLY {msg}")
                res = run_cf_json([
                    "dns", "dnssec", "edit",
                    "-z", zone,
                    "--status", "active",
                ])
                if res.get("ds"):
                    print(f"  INFO  DS record: {res['ds']}")
            else:
                print(f"  DRIFT {msg}")
                drifts.append(msg)

    return drifts


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Check or apply declarative Cloudflare zone settings via `cf`."
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--check",
        action="store_true",
        help="Check live Cloudflare zone settings for drift (default)",
    )
    mode.add_argument(
        "--apply",
        action="store_true",
        help="Apply any drifted settings to Cloudflare",
    )
    parser.add_argument(
        "--config",
        type=Path,
        default=DEFAULT_CONFIG,
        help=f"Path to zone config JSON (default: {DEFAULT_CONFIG})",
    )
    parser.add_argument(
        "--zone",
        action="append",
        help="Specific zone name(s) to target (default: all zones in config)",
    )
    args = parser.parse_args()

    if not shutil.which("cf"):
        print("ERROR: `cf` CLI not found in PATH. Install with `brew install cloudflare-cli`.", file=sys.stderr)
        return 1

    cfg = json.loads(args.config.read_text(encoding="utf-8"))
    zones: dict[str, dict[str, Any]] = cfg.get("zones") or {}
    targets = args.zone or list(zones.keys())

    all_drifts: list[str] = []
    for zone in targets:
        if zone not in zones:
            print(f"ERROR: zone {zone!r} not found in {args.config}", file=sys.stderr)
            return 1
        print(f"=== {zone} ({'APPLY' if args.apply else 'CHECK'}) ===")
        all_drifts.extend(check_or_apply_zone(zone, zones[zone], apply=args.apply))

    if all_drifts:
        print(f"\nFound {len(all_drifts)} drifted setting(s). Run with --apply to reconcile.", file=sys.stderr)
        return 1

    print("\nAll Cloudflare zone settings match infra/cloudflare-zones.json.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
