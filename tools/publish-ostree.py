#!/usr/bin/env python3
"""Atomic OSTree repository publisher for flat (Cloudflare R2 + GPG signing).

Invariants:
- Pulls newly built single-app Flatpak repos into a central OSTree state directory.
- Signs commits and summary with GPG, generates static deltas, rebuilds appstream2/.
- Verifies repository integrity (ostree fsck) before any upload.
- Uploads objects, deltas, and appstream2 FIRST (without deleting old objects),
  and uploads summary / summary.idx LAST for atomic client cutover.
- Deferred pruning via --clean removes unreferenced objects after cutover.
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def run(cmd: list[str], env: dict[str, str] | None = None, check: bool = True) -> subprocess.CompletedProcess:
    print("+", " ".join(cmd), flush=True)
    return subprocess.run(cmd, env=env, check=check)


def init_repo(repo_dir: Path) -> None:
    if not (repo_dir / "config").is_file():
        repo_dir.mkdir(parents=True, exist_ok=True)
        run(["ostree", f"--repo={repo_dir}", "init", "--mode=archive-z2"])


def list_refs(repo_dir: Path) -> list[str]:
    res = subprocess.run(
        ["ostree", f"--repo={repo_dir}", "refs"],
        capture_output=True,
        text=True,
        check=True,
    )
    return [r.strip() for r in res.stdout.splitlines() if r.strip()]


def pull_built_repos(state_repo: Path, built_repos: list[Path], gpg_keys: list[str], gpg_homedir: str | None) -> int:
    imported = 0
    for src in built_repos:
        if not (src / "config").is_file():
            print(f"Skipping non-repo path: {src}", file=sys.stderr)
            continue
        refs = [r for r in list_refs(src) if r.startswith(("app/", "runtime/"))]
        if not refs:
            print(f"No app/runtime refs in {src}", file=sys.stderr)
            continue
        for ref in refs:
            cmd = [
                "flatpak",
                "build-commit-from",
                f"--src-repo={src}",
                f"--src-ref={ref}",
            ]
            for key in gpg_keys:
                cmd.append(f"--gpg-sign={key}")
            if gpg_homedir:
                cmd.append(f"--gpg-homedir={gpg_homedir}")
            cmd.extend([str(state_repo), ref])
            run(cmd)
            imported += 1
    return imported


def update_repo_metadata(state_repo: Path, gpg_keys: list[str], gpg_homedir: str | None, prune_depth: int, title: str) -> None:
    cmd = [
        "flatpak",
        "build-update-repo",
        "--generate-static-deltas",
        "--prune",
        f"--prune-depth={prune_depth}",
        f"--title={title}",
    ]
    for key in gpg_keys:
        cmd.append(f"--gpg-sign={key}")
    if gpg_homedir:
        cmd.append(f"--gpg-homedir={gpg_homedir}")
    cmd.append(str(state_repo))
    run(cmd)
    run(["ostree", f"--repo={state_repo}", "fsck"])


def s3_env() -> dict[str, str]:
    env = os.environ.copy()
    env.setdefault("AWS_DEFAULT_REGION", "auto")
    return env


def sync_from_r2(state_repo: Path, r2_uri: str, endpoint_url: str) -> None:
    state_repo.mkdir(parents=True, exist_ok=True)
    run(
        ["aws", "s3", "sync", r2_uri, str(state_repo), "--endpoint-url", endpoint_url],
        env=s3_env(),
    )


def upload_atomic_to_r2(state_repo: Path, r2_uri: str, endpoint_url: str) -> None:
    """Upload immutable content first (no deletes), then summary + summary.idx last."""
    env = s3_env()
    # 1. Immutable objects, static deltas, refs, appstream2, config — NEVER delete during upload
    run(
        [
            "aws", "s3", "sync",
            str(state_repo), r2_uri,
            "--endpoint-url", endpoint_url,
            "--exclude", "summary",
            "--exclude", "summary.sig",
            "--exclude", "summary.idx",
            "--exclude", "summary.idx.sig",
            "--cache-control", "public, max-age=31536000, immutable",
        ],
        env=env,
    )
    # 2. Mutable refs & config with short cache
    for sub in ("refs", "summaries"):
        if (state_repo / sub).exists():
            run(
                [
                    "aws", "s3", "sync",
                    str(state_repo / sub), f"{r2_uri.rstrip('/')}/{sub}",
                    "--endpoint-url", endpoint_url,
                    "--cache-control", "public, max-age=300",
                ],
                env=env,
            )
    if (state_repo / "config").is_file():
        run(
            [
                "aws", "s3", "cp",
                str(state_repo / "config"), f"{r2_uri.rstrip('/')}/config",
                "--endpoint-url", endpoint_url,
                "--cache-control", "public, max-age=300",
            ],
            env=env,
        )
    # 3. Atomic cutover: summary + summary.idx LAST
    for fname in ("summary.sig", "summary", "summary.idx.sig", "summary.idx"):
        fpath = state_repo / fname
        if fpath.is_file():
            run(
                [
                    "aws", "s3", "cp",
                    str(fpath), f"{r2_uri.rstrip('/')}/{fname}",
                    "--endpoint-url", endpoint_url,
                    "--cache-control", "public, max-age=60",
                ],
                env=env,
            )


def clean_r2(state_repo: Path, r2_uri: str, endpoint_url: str) -> None:
    """Deferred cleanup: remove objects no longer referenced by state_repo."""
    run(
        [
            "aws", "s3", "sync",
            str(state_repo), r2_uri,
            "--endpoint-url", endpoint_url,
            "--delete",
        ],
        env=s3_env(),
    )


def run_self_test() -> int:
    """Verify OSTree init, GPG signing, static deltas, and fsck in a temp dir."""
    with tempfile.TemporaryDirectory(prefix="flat-ostree-test-") as td:
        tmp = Path(td)
        gnupg = tmp / "gnupg"
        gnupg.mkdir(mode=0o700)
        batch = tmp / "gpg-batch"
        batch.write_text(
            "Key-Type: eddsa\n"
            "Key-Curve: ed25519\n"
            "Name-Real: Flat Test Key\n"
            "Name-Email: test@flat.software\n"
            "Expire-Date: 0\n"
            "%no-protection\n"
            "%commit\n",
            encoding="utf-8",
        )
        run(["gpg", "--homedir", str(gnupg), "--batch", "--gen-key", str(batch)])
        out = subprocess.check_output(
            ["gpg", "--homedir", str(gnupg), "--list-keys", "--with-colons"],
            text=True,
        )
        fpr = next(line.split(":")[9] for line in out.splitlines() if line.startswith("fpr:"))
        repo = tmp / "repo"
        init_repo(repo)
        update_repo_metadata(repo, [fpr], str(gnupg), prune_depth=4, title="flat test")
        assert (repo / "summary.idx").is_file() or (repo / "summary").is_file()
        assert (repo / "summary.sig").is_file()
        print("OSTree self-test passed cleanly.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Publish Flatpak OSTree commits to Cloudflare R2")
    parser.add_argument("--self-test", action="store_true", help="Run local GPG+OSTree self-test")
    parser.add_argument("--state-dir", type=Path, help="Local OSTree state repository directory")
    parser.add_argument("--built-repo", type=Path, action="append", default=[], help="Built single-app OSTree repo(s) to import")
    parser.add_argument("--gpg-key", action="append", default=[], help="GPG key fingerprint (repeatable for dual-key rotation; defaults to comma-separated OSTREE_GPG_KEY_ID)")
    parser.add_argument("--gpg-homedir", default=os.environ.get("GNUPGHOME"), help="GPG homedir")
    parser.add_argument("--title", default="flat", help="Repository title")
    parser.add_argument("--prune-depth", type=int, default=4, help="Number of historical commits to keep per ref")
    parser.add_argument("--r2-uri", default=os.environ.get("R2_OSTREE_URI", ""), help="s3://<bucket>/repo")
    parser.add_argument("--r2-endpoint", default=os.environ.get("R2_ENDPOINT_URL", ""), help="Cloudflare R2 S3 endpoint URL")
    parser.add_argument("--clean", action="store_true", help="Also prune deleted objects on R2 after cutover")
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()

    gpg_keys = [k.strip() for k in args.gpg_key if k.strip()]
    if not gpg_keys:
        env_keys = os.environ.get("OSTREE_GPG_KEY_ID", "")
        gpg_keys = [k.strip() for k in env_keys.split(",") if k.strip()]

    if not args.state_dir or not gpg_keys:
        parser.error("--state-dir and at least one --gpg-key (or OSTREE_GPG_KEY_ID) are required")

    if args.r2_uri and args.r2_endpoint:
        sync_from_r2(args.state_dir, args.r2_uri, args.r2_endpoint)

    init_repo(args.state_dir)

    if args.built_repo:
        count = pull_built_repos(args.state_dir, args.built_repo, gpg_keys, args.gpg_homedir)
        print(f"Imported {count} ref(s) into {args.state_dir}")

    update_repo_metadata(args.state_dir, gpg_keys, args.gpg_homedir, args.prune_depth, args.title)

    if args.r2_uri and args.r2_endpoint:
        upload_atomic_to_r2(args.state_dir, args.r2_uri, args.r2_endpoint)
        if args.clean:
            clean_r2(args.state_dir, args.r2_uri, args.r2_endpoint)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
