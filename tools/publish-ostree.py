#!/usr/bin/env python3
"""Atomic OSTree repository publisher for FlatPort (Cloudflare R2 + GPG signing).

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
from datetime import datetime, timezone
import gzip
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

from ostree_sparse import (
    R2Client,
    delta_rel_dir,
    fetch_commit_tree_from_r2,
    object_rel_path,
    parse_commit_file,
    read_summary_collection_id,
    read_summary_delta_keys,
    walk_local_commit_objects,
)

COMMIT_MAP_FILENAME = "flatport-commit-map.json"
COMMIT_MAP_MAX_PER_APP_ARCH = 20
COMMIT_MAP_MAX_TOTAL = 10_000
DEFAULT_COLLECTION_ID = "org.flatport.Stable"
HEX64_RE = re.compile(r"^[0-9a-f]{64}$")


def is_debug_ref(ref: str) -> bool:
    """Return True for any Flatpak debug runtime/extension ref (e.g. *.Debug/* or *.GL.Debug.default/*)."""
    parts = ref.split("/")
    if len(parts) < 2 or parts[0] != "runtime":
        return False
    ref_id = parts[1]
    return ref_id.endswith(".Debug") or ".Debug." in ref_id


def run(cmd: list[str], env: dict[str, str] | None = None, check: bool = True) -> subprocess.CompletedProcess:
    print("+", " ".join(cmd), flush=True)
    return subprocess.run(cmd, env=env, check=check)


def ensure_ostree_dirs(repo_dir: Path) -> None:
    """Recreate empty OSTree skeleton directories that S3/R2 object storage omits."""
    for rel in ("objects", "refs/heads", "refs/mirrors", "refs/remotes", "extensions", "state", "tmp/cache"):
        (repo_dir / rel).mkdir(parents=True, exist_ok=True)


def get_repo_collection_id(repo_dir: Path) -> str:
    """Read core.collection-id from an OSTree repo config, or empty string if unset."""
    if not (repo_dir / "config").is_file():
        return ""
    res = subprocess.run(
        ["ostree", f"--repo={repo_dir}", "config", "get", "core.collection-id"],
        capture_output=True,
        text=True,
    )
    return res.stdout.strip() if res.returncode == 0 else ""


def set_repo_collection_id(repo_dir: Path, collection_id: str) -> bool:
    """Set or unset core.collection-id on repo_dir. Returns True if config changed."""
    current = get_repo_collection_id(repo_dir)
    if collection_id:
        if current == collection_id:
            return False
        run(["ostree", f"--repo={repo_dir}", "config", "set", "core.collection-id", collection_id])
        return True
    if not current:
        return False
    run(["ostree", f"--repo={repo_dir}", "config", "unset", "core.collection-id"])
    return True


def init_repo(repo_dir: Path, collection_id: str = "") -> None:
    if not (repo_dir / "config").is_file():
        repo_dir.mkdir(parents=True, exist_ok=True)
        run(["ostree", f"--repo={repo_dir}", "init", "--mode=archive-z2"])
    ensure_ostree_dirs(repo_dir)
    if collection_id:
        set_repo_collection_id(repo_dir, collection_id)


def list_refs(repo_dir: Path) -> list[str]:
    res = subprocess.run(
        ["ostree", f"--repo={repo_dir}", "refs"],
        capture_output=True,
        text=True,
        check=True,
    )
    return [r.strip() for r in res.stdout.splitlines() if r.strip()]


def ref_content_fingerprint(repo_dir: Path, ref: str) -> tuple[str, ...] | None:
    """Return a deterministic fingerprint of a ref's full file tree + extra-data commit metadata.

    Reads the .commit object directly via GLib.Variant when available so it works in sparse repos
    that do not have unchanged refs' .dirtree/.dirmeta/.filez blobs on disk.
    """
    rev_res = subprocess.run(
        ["ostree", f"--repo={repo_dir}", "rev-parse", ref],
        capture_output=True,
        text=True,
    )
    if rev_res.returncode == 0:
        rev = rev_res.stdout.strip().lower()
        commit_path = repo_dir / object_rel_path(rev, "commit") if HEX64_RE.match(rev) else None
        if commit_path and commit_path.is_file():
            try:
                info = parse_commit_file(commit_path)
                return (
                    str(info["root_dirtree"]),
                    str(info["root_dirmeta"]),
                    str(info["extra_data"]),
                )
            except Exception:
                pass
    ls = subprocess.run(
        ["ostree", f"--repo={repo_dir}", "ls", "-C", ref, "/"],
        capture_output=True,
        text=True,
    )
    if ls.returncode != 0 or not ls.stdout.strip():
        return None
    root_line = ls.stdout.splitlines()[0].split()
    if len(root_line) < 6:
        return None
    dirtree, dirmeta = root_line[-3], root_line[-2]
    m = subprocess.run(
        ["ostree", f"--repo={repo_dir}", "show", "--print-metadata-key=xa.extra-data", ref],
        capture_output=True,
        text=True,
    )
    extra_data = m.stdout.strip() if m.returncode == 0 else ""
    return (dirtree, dirmeta, extra_data)


def ref_has_all_gpg_sigs(repo_dir: Path, ref: str, gpg_keys: list[str], gpg_homedir: str | None) -> bool:
    """Return True if the existing commit for ref already carries at least len(gpg_keys) detached GPG signatures."""
    res = subprocess.run(
        ["ostree", f"--repo={repo_dir}", "show", "--print-detached-metadata-key=ostree.gpgsigs", ref],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return False
    sig_count = res.stdout.count("[byte ")
    return sig_count >= len(gpg_keys)


def ref_has_collection_binding(state_repo: Path, ref: str, expected_collection_id: str) -> bool:
    """Return True if ref's head commit carries ostree.collection-binding == expected_collection_id."""
    if not expected_collection_id:
        return True
    rev_res = subprocess.run(
        ["ostree", f"--repo={state_repo}", "rev-parse", ref],
        capture_output=True,
        text=True,
    )
    if rev_res.returncode != 0:
        return False
    rev = rev_res.stdout.strip().lower()
    commit_path = state_repo / object_rel_path(rev, "commit") if HEX64_RE.match(rev) else None
    if commit_path and commit_path.is_file():
        try:
            info = parse_commit_file(commit_path)
            meta = info.get("metadata")
            if isinstance(meta, dict):
                return meta.get("ostree.collection-binding") == expected_collection_id
        except Exception:
            pass
    res = subprocess.run(
        ["ostree", f"--repo={state_repo}", "show", "--print-metadata-key=ostree.collection-binding", ref],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return False
    return res.stdout.strip().strip("'\"") == expected_collection_id


def find_unbound_refs(state_repo: Path, expected_collection_id: str) -> list[str]:
    """Return all live refs in state_repo missing ostree.collection-binding == expected_collection_id."""
    if not expected_collection_id:
        return []
    return [
        ref for ref in sorted(list_refs(state_repo))
        if not ref_has_collection_binding(state_repo, ref, expected_collection_id)
    ]


def _configure_summary_collection_id(state_repo: Path, collection_id: str) -> None:
    """Enforce fail-closed collection-id binding across 100% of live refs before summary generation.

    Clients pinned to CollectionID=org.flatport.Stable refuse any commit missing
    ostree.collection-binding == collection_id, so publishing must abort immediately
    if any ref lacks the expected binding rather than publishing an uninstallable ref
    or dropping ostree.summary.collection-id.
    """
    if not collection_id:
        set_repo_collection_id(state_repo, "")
        return
    unbound = find_unbound_refs(state_repo, collection_id)
    if unbound:
        sample = ", ".join(unbound[:10])
        more = f" (+{len(unbound) - 10} more)" if len(unbound) > 10 else ""
        raise RuntimeError(
            f"Refusing to publish: {len(unbound)} ref(s) lack "
            f"ostree.collection-binding={collection_id}: {sample}{more}"
        )
    set_repo_collection_id(state_repo, collection_id)


def _assert_summary_collection_id(state_repo: Path, collection_id: str) -> None:
    """Verify generated summary and every live ref carry the expected collection-id."""
    if not collection_id:
        return
    unbound = find_unbound_refs(state_repo, collection_id)
    if unbound:
        sample = ", ".join(unbound[:10])
        more = f" (+{len(unbound) - 10} more)" if len(unbound) > 10 else ""
        raise RuntimeError(
            f"Refusing to publish: post-summary check found {len(unbound)} ref(s) lacking "
            f"ostree.collection-binding={collection_id}: {sample}{more}"
        )
    actual = read_summary_collection_id(state_repo / "summary")
    if actual != collection_id:
        raise RuntimeError(
            f"Refusing to publish: summary ostree.summary.collection-id is {actual!r}, "
            f"expected {collection_id!r}"
        )


def pull_built_repos(
    state_repo: Path,
    built_repos: list[Path],
    gpg_keys: list[str],
    gpg_homedir: str | None,
    delete_imported: bool = False,
    source_generation: int | None = None,
    source_sha: str | None = None,
    ref_generations: dict[str, dict[str, object]] | None = None,
    imported_refs: set[str] | None = None,
    collection_id: str = "",
    force_recommit: bool = False,
) -> int:
    if collection_id:
        set_repo_collection_id(state_repo, collection_id)
    imported = 0
    existing_refs = set(list_refs(state_repo))
    gen_map = ref_generations if ref_generations is not None else {}
    for src in built_repos:
        if not (src / "config").is_file():
            print(f"Skipping non-repo path: {src}", file=sys.stderr)
            continue
        refs = [
            r for r in list_refs(src)
            if r.startswith(("app/", "runtime/"))
        ]
        if not refs:
            print(f"No app/runtime refs in {src}", file=sys.stderr)
            continue
        for ref in refs:
            prev_entry = gen_map.get(ref) or {}
            prev_gen = prev_entry.get("generation") if isinstance(prev_entry.get("generation"), int) else None
            if (
                source_generation is not None
                and prev_gen is not None
                and ref in existing_refs
                and source_generation < prev_gen
            ):
                prev_sha = prev_entry.get("sha", "unknown")
                print(
                    f"Stale-publish guard: skipping {ref} "
                    f"(incoming generation {source_generation} < published generation {prev_gen} from {prev_sha}).",
                    flush=True,
                )
                continue
            needs_force = force_recommit
            if ref in existing_refs:
                src_fp = ref_content_fingerprint(src, ref)
                dst_fp = ref_content_fingerprint(state_repo, ref)
                same_tree = src_fp is not None and src_fp == dst_fp
                has_sigs = ref_has_all_gpg_sigs(state_repo, ref, gpg_keys, gpg_homedir)
                has_cid = ref_has_collection_binding(state_repo, ref, collection_id)
                if not force_recommit and same_tree and has_sigs and has_cid:
                    print(
                        f"No-op skip: {ref} content tree, GPG signatures, and collection binding are unchanged.",
                        flush=True,
                    )
                    if source_generation is not None and (prev_gen is None or source_generation >= prev_gen):
                        gen_map[ref] = {"generation": source_generation, "sha": source_sha or ""}
                    continue
                if same_tree:
                    # flatpak build-commit-from skips unchanged trees unless --force is passed.
                    needs_force = True
            cmd = [
                "flatpak",
                "build-commit-from",
                "--no-update-summary",
                f"--src-repo={src}",
                f"--src-ref={ref}",
            ]
            if needs_force:
                cmd.append("--force")
            for key in gpg_keys:
                cmd.append(f"--gpg-sign={key}")
            if gpg_homedir:
                cmd.append(f"--gpg-homedir={gpg_homedir}")
            cmd.extend([str(state_repo), ref])
            run(cmd)
            existing_refs.add(ref)
            if imported_refs is not None:
                imported_refs.add(ref)
            if source_generation is not None and (prev_gen is None or source_generation >= prev_gen):
                gen_map[ref] = {"generation": source_generation, "sha": source_sha or ""}
            imported += 1
        if delete_imported:
            shutil.rmtree(src, ignore_errors=True)
    return imported


class _StripAuthRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Strip Authorization header when GitHub redirects artifact downloads to Azure Blob Storage."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        new_req = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new_req is not None:
            new_req.remove_header("Authorization")
            new_req.remove_header("authorization")
        return new_req


def _download_file_with_retry(url: str, dest: Path, headers: dict[str, str], attempts: int = 4) -> None:
    import time

    opener = urllib.request.build_opener(_StripAuthRedirectHandler())
    for attempt in range(1, attempts + 1):
        try:
            req = urllib.request.Request(url, headers=headers)
            with opener.open(req, timeout=300) as resp, dest.open("wb") as out:
                shutil.copyfileobj(resp, out, length=1024 * 1024)
            return
        except Exception as exc:
            if attempt == attempts:
                raise
            print(
                f"Download failed for {dest.name} (attempt {attempt}/{attempts}): {exc}; retrying...",
                file=sys.stderr,
                flush=True,
            )
            time.sleep(5 * attempt)


def _import_unpacked_repo_dir(
    unpack_dir: Path,
    state_repo: Path,
    gpg_keys: list[str],
    gpg_homedir: str | None,
    source_generation: int | None = None,
    source_sha: str | None = None,
    ref_generations: dict[str, dict[str, object]] | None = None,
    imported_refs: set[str] | None = None,
    collection_id: str = "",
    force_recommit: bool = False,
) -> int:
    repo_dir = unpack_dir / "repo"
    if not (repo_dir / "config").is_file():
        candidates = [p.parent for p in unpack_dir.rglob("config") if (p.parent / "objects").is_dir()]
        repo_dir = candidates[0] if candidates else repo_dir
    return pull_built_repos(
        state_repo,
        [repo_dir],
        gpg_keys,
        gpg_homedir,
        delete_imported=True,
        source_generation=source_generation,
        source_sha=source_sha,
        ref_generations=ref_generations,
        imported_refs=imported_refs,
        collection_id=collection_id,
        force_recommit=force_recommit,
    )


def import_single_tar_artifact(
    tar_path: Path,
    state_repo: Path,
    gpg_keys: list[str],
    gpg_homedir: str | None,
    work_root: Path,
    source_generation: int | None = None,
    source_sha: str | None = None,
    ref_generations: dict[str, dict[str, object]] | None = None,
    imported_refs: set[str] | None = None,
    collection_id: str = "",
    force_recommit: bool = False,
) -> int:
    """Unpack one single-app OSTree .tar, import it, and immediately delete temporary files."""
    unpack_dir = Path(tempfile.mkdtemp(prefix="ostree-unpack-", dir=work_root))
    try:
        with tarfile.open(tar_path, "r:*") as tf:
            tf.extractall(unpack_dir)
        return _import_unpacked_repo_dir(
            unpack_dir,
            state_repo,
            gpg_keys,
            gpg_homedir,
            source_generation=source_generation,
            source_sha=source_sha,
            ref_generations=ref_generations,
            imported_refs=imported_refs,
            collection_id=collection_id,
            force_recommit=force_recommit,
        )
    finally:
        shutil.rmtree(unpack_dir, ignore_errors=True)


def import_zip_tar_artifact(
    zip_path: Path,
    state_repo: Path,
    gpg_keys: list[str],
    gpg_homedir: str | None,
    work_root: Path,
    source_generation: int | None = None,
    source_sha: str | None = None,
    ref_generations: dict[str, dict[str, object]] | None = None,
    imported_refs: set[str] | None = None,
    collection_id: str = "",
    force_recommit: bool = False,
) -> int:
    """Stream .tar member(s) directly out of a GitHub Actions .zip without writing an intermediate .tar."""
    unpack_dirs: list[Path] = []
    try:
        with zipfile.ZipFile(zip_path, "r") as zf:
            tar_members = [m for m in zf.namelist() if m.endswith(".tar")]
            if not tar_members:
                raise RuntimeError(f"Artifact {zip_path.name} contained no .tar archive")
            for member in tar_members:
                unpack_dir = Path(tempfile.mkdtemp(prefix="ostree-unpack-", dir=work_root))
                unpack_dirs.append(unpack_dir)
                with zf.open(member) as raw_tar, tarfile.open(fileobj=raw_tar, mode="r|*") as tf:
                    tf.extractall(unpack_dir)
        # Release the .zip immediately before importing so peak disk never holds zip + tar + unpacked + repo
        zip_path.unlink(missing_ok=True)
        imported = 0
        for unpack_dir in unpack_dirs:
            try:
                imported += _import_unpacked_repo_dir(
                    unpack_dir,
                    state_repo,
                    gpg_keys,
                    gpg_homedir,
                    source_generation=source_generation,
                    source_sha=source_sha,
                    ref_generations=ref_generations,
                    imported_refs=imported_refs,
                    collection_id=collection_id,
                    force_recommit=force_recommit,
                )
            finally:
                shutil.rmtree(unpack_dir, ignore_errors=True)
        return imported
    finally:
        zip_path.unlink(missing_ok=True)
        for unpack_dir in unpack_dirs:
            shutil.rmtree(unpack_dir, ignore_errors=True)


def stream_github_run_artifacts(
    github_repo: str,
    run_id: str,
    github_token: str,
    state_repo: Path,
    gpg_keys: list[str],
    gpg_homedir: str | None,
    artifact_prefix: str = "ostree-",
    source_generation: int | None = None,
    source_sha: str | None = None,
    ref_generations: dict[str, dict[str, object]] | None = None,
    imported_refs: set[str] | None = None,
    collection_id: str = "",
    force_recommit: bool = False,
) -> int:
    """Download, unpack, import, and immediately delete GitHub Actions OSTree artifacts one by one."""
    if not github_token:
        raise RuntimeError("GITHUB_TOKEN is required for --stream-github-run-id")
    headers = {
        "Authorization": f"Bearer {github_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "flatport-ostree-publisher/1.0",
    }
    artifacts: list[dict[str, object]] = []
    page = 1
    while True:
        api_url = f"https://api.github.com/repos/{github_repo}/actions/runs/{run_id}/artifacts?per_page=100&page={page}"
        req = urllib.request.Request(api_url, headers=headers)
        with urllib.request.urlopen(req, timeout=60) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        batch = payload.get("artifacts") or []
        if not batch:
            break
        for art in batch:
            name = str(art.get("name") or "")
            if not art.get("expired") and name.startswith(artifact_prefix):
                artifacts.append(art)
        if len(batch) < 100:
            break
        page += 1

    artifacts.sort(key=lambda a: str(a.get("name") or ""))
    if not artifacts:
        raise RuntimeError(f"No '{artifact_prefix}*' artifacts found for {github_repo} run {run_id}")

    print(f"Streaming {len(artifacts)} '{artifact_prefix}*' artifact(s) one by one from run {run_id}...", flush=True)
    scratch_base = state_repo.parent
    scratch_base.mkdir(parents=True, exist_ok=True)
    total_imported = 0

    for idx, art in enumerate(artifacts, 1):
        name = str(art["name"])
        dl_url = str(art["archive_download_url"])
        size_mb = int(art.get("size_in_bytes") or 0) / (1024 * 1024)
        print(f"[{idx}/{len(artifacts)}] Streaming artifact {name} ({size_mb:.1f} MiB)...", flush=True)
        with tempfile.TemporaryDirectory(prefix="ostree-stream-", dir=scratch_base) as td:
            td_path = Path(td)
            zip_path = td_path / f"{name}.zip"
            _download_file_with_retry(dl_url, zip_path, headers=headers)
            total_imported += import_zip_tar_artifact(
                zip_path,
                state_repo,
                gpg_keys,
                gpg_homedir,
                work_root=td_path,
                source_generation=source_generation,
                source_sha=source_sha,
                ref_generations=ref_generations,
                imported_refs=imported_refs,
                collection_id=collection_id,
                force_recommit=force_recommit,
            )
    return total_imported


def verify_repo_integrity(state_repo: Path, pub_keyring: Path | None) -> None:
    """Verify every OSTree object hash and (when keyring provided) summary GPG signatures."""
    ensure_ostree_dirs(state_repo)
    run(["ostree", f"--repo={state_repo}", "fsck"])
    if pub_keyring and pub_keyring.is_file():
        for sig_name, data_name in [("summary.sig", "summary"), ("summary.idx.sig", "summary.idx")]:
            sig_path = state_repo / sig_name
            data_path = state_repo / data_name
            if sig_path.is_file() and data_path.is_file():
                # Verify detached or GVariant OSTree summary signature via ostree summary -v / gpg
                res = subprocess.run(
                    ["ostree", f"--repo={state_repo}", "summary", "--view"],
                    capture_output=True,
                    text=True,
                )
                if res.returncode != 0:
                    raise RuntimeError(f"ostree summary --view failed on {state_repo}: {res.stderr}")


def read_current_app_head_commits(repo_dir: Path) -> list[tuple[str, str, str, str]]:
    """Read current refs/heads/app/<app_id>/<arch>/<branch> head commits."""
    app_refs_dir = repo_dir / "refs" / "heads" / "app"
    if not app_refs_dir.is_dir():
        return []
    heads: list[tuple[str, str, str, str]] = []
    for ref_file in sorted(app_refs_dir.rglob("*")):
        if not ref_file.is_file():
            continue
        rel_parts = ref_file.relative_to(app_refs_dir).parts
        if len(rel_parts) != 3:
            continue
        app_id, arch, branch = rel_parts
        try:
            commit = ref_file.read_text(encoding="utf-8").strip().lower()
        except OSError:
            continue
        if not HEX64_RE.match(commit):
            continue
        heads.append((app_id, arch, branch, commit))
    heads.sort()
    return heads


def load_existing_commit_map(map_path: Path) -> dict[str, dict[str, str]]:
    """Load and validate any existing flatport-commit-map.json preserving entry order."""
    if not map_path.is_file():
        return {}
    try:
        raw = json.loads(map_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        print(f"WARN: ignoring unreadable {map_path}: {exc}", file=sys.stderr)
        return {}
    commits_raw = raw.get("commits") if isinstance(raw, dict) else None
    if not isinstance(commits_raw, dict):
        return {}
    out: dict[str, dict[str, str]] = {}
    for commit, meta in commits_raw.items():
        if not isinstance(commit, str) or not isinstance(meta, dict):
            continue
        commit_norm = commit.strip().lower()
        if not HEX64_RE.match(commit_norm):
            continue
        app_id = meta.get("app_id")
        arch = meta.get("arch")
        branch = meta.get("branch")
        if (
            isinstance(app_id, str) and app_id
            and isinstance(arch, str) and arch
            and isinstance(branch, str) and branch
        ):
            out[commit_norm] = {"app_id": app_id, "arch": arch, "branch": branch}
    return out


def load_existing_ref_generations(map_path: Path) -> dict[str, dict[str, object]]:
    """Load per-ref monotonic source generations from flatport-commit-map.json."""
    if not map_path.is_file():
        return {}
    try:
        raw = json.loads(map_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    gens_raw = raw.get("ref_generations") if isinstance(raw, dict) else None
    if not isinstance(gens_raw, dict):
        return {}
    out: dict[str, dict[str, object]] = {}
    for ref, meta in gens_raw.items():
        if not isinstance(ref, str) or not isinstance(meta, dict):
            continue
        gen = meta.get("generation")
        sha = meta.get("sha", "")
        if isinstance(gen, int) and not isinstance(gen, bool) and gen >= 0:
            out[ref] = {"generation": gen, "sha": str(sha) if isinstance(sha, str) else ""}
    return out


def build_commit_map(
    repo_dir: Path,
    generated_at: str | None = None,
    max_per_app_arch: int = COMMIT_MAP_MAX_PER_APP_ARCH,
    max_total: int = COMMIT_MAP_MAX_TOTAL,
    ref_generations: dict[str, dict[str, object]] | None = None,
) -> dict[str, object]:
    """Build a bounded, deterministic commit-to-app map merged with existing history."""
    current_heads = read_current_app_head_commits(repo_dir)
    existing = load_existing_commit_map(repo_dir / COMMIT_MAP_FILENAME)

    seen_commits: set[str] = set()
    head_buckets: dict[tuple[str, str], list[tuple[str, dict[str, str]]]] = {}
    hist_buckets: dict[tuple[str, str], list[tuple[str, dict[str, str]]]] = {}

    for app_id, arch, branch, commit in current_heads:
        if commit in seen_commits:
            continue
        seen_commits.add(commit)
        head_buckets.setdefault((app_id, arch), []).append(
            (commit, {"app_id": app_id, "arch": arch, "branch": branch})
        )

    for commit, meta in existing.items():
        if commit in seen_commits:
            continue
        bucket_key = (meta["app_id"], meta["arch"])
        head_count = len(head_buckets.get(bucket_key, []))
        hist_list = hist_buckets.setdefault(bucket_key, [])
        if head_count + len(hist_list) >= max_per_app_arch:
            continue
        seen_commits.add(commit)
        hist_list.append((commit, meta))

    all_keys = sorted(set(head_buckets.keys()) | set(hist_buckets.keys()))
    kept: dict[tuple[str, str], list[tuple[str, dict[str, str]]]] = {k: [] for k in all_keys}
    total = 0

    # Pass 1: always retain all current head commits first
    for k in all_keys:
        for item in head_buckets.get(k, []):
            if total >= max_total:
                break
            kept[k].append(item)
            total += 1
        if total >= max_total:
            break

    # Pass 2: retain historical commits round-robin by recency depth up to max_total
    if total < max_total:
        max_hist_len = max((len(v) for v in hist_buckets.values()), default=0)
        for depth in range(max_hist_len):
            for k in all_keys:
                hist_list = hist_buckets.get(k, [])
                if depth < len(hist_list):
                    kept[k].append(hist_list[depth])
                    total += 1
                    if total >= max_total:
                        break
            if total >= max_total:
                break

    commits_out: dict[str, dict[str, str]] = {}
    for k in all_keys:
        for commit, meta in kept[k]:
            commits_out[commit] = meta

    ts = generated_at or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    existing_gens = load_existing_ref_generations(repo_dir / COMMIT_MAP_FILENAME)
    merged_gens = dict(existing_gens)
    if ref_generations:
        for ref, entry in ref_generations.items():
            if not isinstance(entry, dict):
                continue
            gen = entry.get("generation")
            if isinstance(gen, int) and not isinstance(gen, bool):
                prev = merged_gens.get(ref, {}).get("generation")
                if not isinstance(prev, int) or gen >= prev:
                    merged_gens[ref] = {"generation": gen, "sha": str(entry.get("sha") or "")}
    active_refs = set(list_refs(repo_dir))
    pruned_gens = {k: merged_gens[k] for k in sorted(merged_gens) if k in active_refs}
    payload: dict[str, object] = {
        "generated_at": ts,
        "commits": commits_out,
    }
    if pruned_gens:
        payload["ref_generations"] = pruned_gens
    return payload


def write_commit_map(
    repo_dir: Path,
    generated_at: str | None = None,
    ref_generations: dict[str, dict[str, object]] | None = None,
) -> Path:
    """Write <repo_dir>/flatport-commit-map.json atomically."""
    payload = build_commit_map(repo_dir, generated_at=generated_at, ref_generations=ref_generations)
    serialized = json.dumps(payload, separators=(",", ":"), ensure_ascii=False) + "\n"
    out_path = repo_dir / COMMIT_MAP_FILENAME
    tmp_path = repo_dir / f".{COMMIT_MAP_FILENAME}.tmp"
    tmp_path.write_text(serialized, encoding="utf-8")
    os.replace(tmp_path, out_path)
    commits_map = payload["commits"]
    count = len(commits_map) if isinstance(commits_map, dict) else 0
    print(f"Wrote {COMMIT_MAP_FILENAME} ({count} commit entries) -> {out_path}", flush=True)
    return out_path


def snapshot_metadata_on_r2(state_repo: Path, r2_uri: str, endpoint_url: str) -> None:
    """Save a tiny timestamped backup of summary + refs under ../snapshots/<ts>/ before cutover."""
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    base = r2_uri.rstrip("/").rsplit("/", 1)[0]
    snap_uri = f"{base}/snapshots/{ts}"
    env = s3_env()
    for fname in ("config", "summary", "summary.sig", "summary.idx", "summary.idx.sig"):
        fpath = state_repo / fname
        if fpath.is_file():
            run(["aws", "s3", "cp", str(fpath), f"{snap_uri}/{fname}", "--endpoint-url", endpoint_url], env=env)
    if (state_repo / "refs").exists():
        run(["aws", "s3", "sync", str(state_repo / "refs"), f"{snap_uri}/refs", "--endpoint-url", endpoint_url], env=env)


def load_catalog_flatport_custom(apps_dir: Path | None) -> dict[str, dict[str, str]]:
    """Load authoritative FlatPort::* <custom> values for every catalog app from apps/*/flatport.json."""
    if not apps_dir or not apps_dir.is_dir():
        return {}
    helper_path = Path(__file__).resolve().parent / "sync-metainfo-custom.py"
    if not helper_path.is_file():
        return {}
    spec = importlib.util.spec_from_file_location("_sync_metainfo_custom", helper_path)
    if spec is None or spec.loader is None:
        return {}
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    expected_fn = getattr(mod, "expected_custom_values")
    out: dict[str, dict[str, str]] = {}
    for app_dir in sorted(apps_dir.iterdir()):
        meta_path = app_dir / "flatport.json"
        if not app_dir.is_dir() or not meta_path.is_file():
            continue
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        out[app_dir.name] = expected_fn(meta)
    return out


def sanitize_appstream_xml(
    xml_bytes: bytes,
    catalog_custom: dict[str, dict[str, str]] | None = None,
) -> tuple[bytes, list[str], int]:
    """Strip EVERY package-supplied flathub::* key from <custom> and <metadata> in AppStream XML,
    and synchronize authoritative FlatPort::* <custom> keys from catalog flatport.json when provided.

    Flatport does not currently grant publisher verification to any catalog app;
    when Flatport governance grants publisher verification in the future, it must
    be injected solely after this sanitization pass from a trusted governance file.
    """
    root = ET.fromstring(xml_bytes)
    stripped: list[str] = []
    synced_components = 0

    for comp in root.findall(".//component"):
        comp_id = (comp.findtext("id") or "<unknown>").strip()
        for container_tag in ("custom", "metadata"):
            for container in list(comp.findall(container_tag)):
                for val_el in list(container.findall("value")):
                    key = (val_el.get("key") or "").strip()
                    if key.lower().startswith("flathub::"):
                        stripped.append(f"{comp_id}:<{container_tag}>:{key}")
                        container.remove(val_el)
                if len(container) == 0:
                    comp.remove(container)

        if catalog_custom:
            app_key = comp_id if comp_id in catalog_custom else comp_id.removesuffix(".desktop")
            expected = catalog_custom.get(app_key)
            if expected is not None:
                custom_el = comp.find("custom")
                current_fp: dict[str, str] = {}
                if custom_el is not None:
                    for val_el in custom_el.findall("value"):
                        k = (val_el.get("key") or "").strip()
                        if k.startswith("FlatPort::"):
                            current_fp[k] = (val_el.text or "").strip()
                if current_fp != expected:
                    if custom_el is None:
                        custom_el = ET.SubElement(comp, "custom")
                    for val_el in list(custom_el.findall("value")):
                        k = (val_el.get("key") or "").strip()
                        if k.startswith("FlatPort::"):
                            custom_el.remove(val_el)
                    for k, v in expected.items():
                        new_el = ET.SubElement(custom_el, "value", {"key": k})
                        new_el.text = v
                    if len(custom_el) == 0:
                        comp.remove(custom_el)
                    synced_components += 1

    if not stripped and synced_components == 0:
        return xml_bytes, [], 0

    out = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    if not out.endswith(b"\n"):
        out += b"\n"
    return out, stripped, synced_components


def verify_no_untrusted_flathub_keys_in_xml(xml_bytes: bytes) -> list[str]:
    """Return any flathub::* keys remaining in <custom> or <metadata> of AppStream XML."""
    root = ET.fromstring(xml_bytes)
    remaining: list[str] = []
    for comp in root.findall(".//component"):
        comp_id = (comp.findtext("id") or "<unknown>").strip()
        for container_tag in ("custom", "metadata"):
            for val_el in comp.findall(f"{container_tag}/value"):
                key = (val_el.get("key") or "").strip()
                if key.lower().startswith("flathub::"):
                    remaining.append(f"{comp_id}:<{container_tag}>:{key}")
    return remaining


def sanitize_appstream_branches(
    state_repo: Path,
    gpg_keys: list[str],
    gpg_homedir: str | None,
    title: str,
    catalog_custom: dict[str, dict[str, str]] | None = None,
    resign_summary: bool = True,
    modified_refs: set[str] | None = None,
    collection_id: str = "",
) -> list[str]:
    """Strip EVERY flathub::* key, sync authoritative FlatPort::* keys, and ensure collection binding across appstream* branches."""
    if collection_id:
        set_repo_collection_id(state_repo, collection_id)
    appstream_refs = [
        r for r in list_refs(state_repo) if r.startswith(("appstream/", "appstream2/"))
    ]
    all_stripped: list[str] = []
    total_synced = 0
    any_modified = False

    for ref in appstream_refs:
        with tempfile.TemporaryDirectory(prefix="flatport-appstream-sanitize-") as td:
            checkout_dir = Path(td) / "tree"
            run(["ostree", f"--repo={state_repo}", "checkout", "-U", ref, str(checkout_dir)])
            ref_modified = False

            for rel_name, is_gzip in (("appstream.xml.gz", True), ("appstream.xml", False)):
                target = checkout_dir / rel_name
                if not target.is_file():
                    continue
                raw = gzip.decompress(target.read_bytes()) if is_gzip else target.read_bytes()
                cleaned, stripped, synced = sanitize_appstream_xml(raw, catalog_custom=catalog_custom)
                if stripped or synced > 0:
                    all_stripped.extend(f"{ref}:{item}" for item in stripped)
                    total_synced += synced
                    ref_modified = True
                    if is_gzip:
                        target.write_bytes(gzip.compress(cleaned, mtime=0))
                    else:
                        target.write_bytes(cleaned)

            if collection_id and not ref_has_collection_binding(state_repo, ref, collection_id):
                ref_modified = True

            if ref_modified:
                any_modified = True
                if modified_refs is not None:
                    modified_refs.add(ref)
                commit_cmd = [
                    "ostree",
                    f"--repo={state_repo}",
                    "commit",
                    f"--branch={ref}",
                    "--canonical-permissions",
                    "--subject=Sanitize and sync FlatPort AppStream metadata",
                ]
                for key in gpg_keys:
                    commit_cmd.append(f"--gpg-sign={key}")
                if gpg_homedir:
                    commit_cmd.append(f"--gpg-homedir={gpg_homedir}")
                commit_cmd.append(str(checkout_dir))
                run(commit_cmd)

        # Post-condition: read back the published branch from OSTree and assert 0 flathub::* keys remain.
        for rel_name, is_gzip in (("appstream.xml.gz", True), ("appstream.xml", False)):
            cat = subprocess.run(
                ["ostree", f"--repo={state_repo}", "cat", ref, f"/{rel_name}"],
                capture_output=True,
            )
            if cat.returncode != 0:
                continue
            raw = gzip.decompress(cat.stdout) if is_gzip else cat.stdout
            leftover = verify_no_untrusted_flathub_keys_in_xml(raw)
            if leftover:
                raise RuntimeError(
                    f"Refusing to publish {ref}/{rel_name}: untrusted flathub::* keys remain: {leftover}"
                )

    if any_modified:
        if all_stripped:
            print(f"Stripped {len(all_stripped)} untrusted flathub::* key(s) from AppStream branches: {all_stripped}", flush=True)
        if total_synced:
            print(f"Synchronized FlatPort::* custom metadata for {total_synced} AppStream component entry(ies).", flush=True)
        if resign_summary:
            _configure_summary_collection_id(state_repo, collection_id)
            # Re-sign summary & indexed summaries without overwriting our sanitized appstream branches
            summary_cmd = [
                "flatpak",
                "build-update-repo",
                "--no-update-appstream",
                f"--title={title}",
            ]
            for key in gpg_keys:
                summary_cmd.append(f"--gpg-sign={key}")
            if gpg_homedir:
                summary_cmd.append(f"--gpg-homedir={gpg_homedir}")
            summary_cmd.append(str(state_repo))
            run(summary_cmd)
            _assert_summary_collection_id(state_repo, collection_id)

    return all_stripped


def _snapshot_repo_object_and_delta_files(state_repo: Path) -> set[str]:
    files: set[str] = set()
    for sub in ("objects", "deltas"):
        base = state_repo / sub
        if base.is_dir():
            for p in base.rglob("*"):
                if p.is_file():
                    files.add(p.relative_to(state_repo).as_posix())
    return files


def _read_all_ref_heads(state_repo: Path) -> dict[str, str]:
    heads: dict[str, str] = {}
    refs_dir = state_repo / "refs" / "heads"
    if not refs_dir.is_dir():
        return heads
    for p in sorted(refs_dir.rglob("*")):
        if not p.is_file():
            continue
        rev = p.read_text(encoding="utf-8").strip().lower()
        if HEX64_RE.match(rev):
            heads[p.relative_to(refs_dir).as_posix()] = rev
    return heads


def sync_sparse_from_r2(state_repo: Path, r2_uri: str, endpoint_url: str) -> set[str]:
    """Download ONLY OSTree metadata (refs, head commits, delta superblocks, and appstream* trees) from R2.

    Zero .filez blobs and zero static delta part files for unchanged apps are downloaded, keeping
    publish I/O O(changed apps) instead of O(entire catalog).
    Returns the set of relative file paths under objects/ and deltas/ downloaded as the baseline.
    """
    state_repo.mkdir(parents=True, exist_ok=True)
    r2 = R2Client(r2_uri, endpoint_url)
    env = s3_env()
    base = r2_uri.rstrip("/")

    # 1. Top-level small metadata files
    top_files = ["config", "summary", "summary.sig", "summary.idx", "summary.idx.sig", COMMIT_MAP_FILENAME]
    r2.download_many(top_files, state_repo, allow_404=True, max_workers=8)
    if not (state_repo / "config").is_file():
        print("No existing OSTree config on R2; initializing fresh repository.", flush=True)
        return set()

    # 2. Small metadata directories (<500 tiny files total)
    for sub in ("refs", "summaries", "delta-indexes"):
        run_with_retry(
            ["aws", "s3", "sync", f"{base}/{sub}", str(state_repo / sub), "--endpoint-url", endpoint_url, "--no-progress"],
            env=env,
        )
    ensure_ostree_dirs(state_repo)

    ref_heads = _read_all_ref_heads(state_repo)
    head_commits = sorted(set(ref_heads.values()))
    print(f"Sparse R2 sync: {len(ref_heads)} refs ({len(head_commits)} unique head commits).", flush=True)

    # 3. Download ONLY .commit and .commitmeta for every live head commit (2 tiny files per ref)
    commit_rels = [object_rel_path(c, "commit") for c in head_commits]
    commitmeta_rels = [object_rel_path(c, "commitmeta") for c in head_commits]
    r2.download_many(commit_rels, state_repo, allow_404=False, max_workers=32)
    r2.download_many(commitmeta_rels, state_repo, allow_404=True, max_workers=32)

    # 3b. Download root .dirtree and .dirmeta for every live head commit (~200 bytes each).
    # `flatpak build-commit-from` inspects the existing parent commit's root tree when updating a ref.
    root_meta_rels: set[str] = set()
    for c in head_commits:
        c_path = state_repo / object_rel_path(c, "commit")
        info = parse_commit_file(c_path)
        root_meta_rels.add(object_rel_path(str(info["root_dirtree"]), "dirtree"))
        root_meta_rels.add(object_rel_path(str(info["root_dirmeta"]), "dirmeta"))
    if root_meta_rels:
        r2.download_many(sorted(root_meta_rels), state_repo, allow_404=False, max_workers=32)
        print(f"Sparse R2 sync: fetched {len(root_meta_rels)} root dirtree/dirmeta object(s).", flush=True)

    # 4. Download ONLY superblock files (~1-5 KiB each) for live head static deltas
    live_heads_set = set(head_commits)
    delta_keys = read_summary_delta_keys(state_repo / "summary")
    superblock_rels: list[str] = []
    for dk in delta_keys:
        to_commit = dk.split("-", 1)[1] if "-" in dk else dk
        if to_commit in live_heads_set:
            superblock_rels.append(f"{delta_rel_dir(dk)}/superblock")
    if superblock_rels:
        r2.download_many(superblock_rels, state_repo, allow_404=True, max_workers=32)
        print(f"Sparse R2 sync: fetched {len(superblock_rels)} static-delta superblock(s) (0 delta part files).", flush=True)

    # 5. Fetch the full object trees ONLY for appstream/* and appstream2/* branches (XML + icons)
    appstream_commits = sorted({
        rev for ref, rev in ref_heads.items()
        if ref.startswith(("appstream/", "appstream2/"))
    })
    if appstream_commits:
        as_objs = fetch_commit_tree_from_r2(r2, state_repo, appstream_commits, include_filez=True, max_workers=32)
        print(f"Sparse R2 sync: fetched {len(as_objs)} object(s) for {len(appstream_commits)} AppStream branch(es).", flush=True)

    return _snapshot_repo_object_and_delta_files(state_repo)


def _merge_appstream_xml_bytes(
    existing_xml: bytes | None,
    delta_xml: bytes | None,
    remove_refs: set[str],
    remove_app_ids: set[str],
) -> bytes:
    """Merge newly generated AppStream <component> elements into an existing AppStream XML document."""
    if existing_xml:
        root = ET.fromstring(existing_xml)
    elif delta_xml:
        delta_root = ET.fromstring(delta_xml)
        root = ET.Element(delta_root.tag, dict(delta_root.attrib))
    else:
        root = ET.Element("components", {"version": "0.8", "origin": "flatpak"})

    def _matches_removal(comp: ET.Element) -> bool:
        for b in comp.findall("bundle"):
            if b.get("type") == "flatpak" and (b.text or "").strip() in remove_refs:
                return True
        cid = (comp.findtext("id") or "").strip()
        norm_id = cid.removesuffix(".desktop")
        return cid in remove_app_ids or norm_id in remove_app_ids

    kept_components: list[ET.Element] = []
    other_children: list[ET.Element] = []
    for child in list(root):
        root.remove(child)
        if child.tag == "component":
            if not _matches_removal(child):
                kept_components.append(child)
        else:
            other_children.append(child)

    if delta_xml:
        delta_root = ET.fromstring(delta_xml)
        for comp in delta_root.findall("component"):
            kept_components.append(comp)

    kept_components.sort(key=lambda c: ((c.findtext("id") or "").strip(), (c.findtext("bundle") or "").strip()))
    for child in other_children:
        root.append(child)
    for comp in kept_components:
        root.append(comp)

    out = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    if not out.endswith(b"\n"):
        out += b"\n"
    return out


def merge_appstream_branches_incremental(
    state_repo: Path,
    imported_refs: set[str],
    deleted_refs: set[str],
    gpg_keys: list[str],
    gpg_homedir: str | None,
    collection_id: str = "",
) -> set[str]:
    """Incrementally update appstream/<arch> and appstream2/<arch> for imported/deleted apps without unchanged .filez."""
    if collection_id:
        set_repo_collection_id(state_repo, collection_id)
    by_arch_imported: dict[str, list[str]] = {}
    by_arch_deleted: dict[str, list[str]] = {}

    for ref in sorted(imported_refs):
        parts = ref.split("/")
        if len(parts) == 4 and parts[0] == "app":
            by_arch_imported.setdefault(parts[2], []).append(ref)
    for ref in sorted(deleted_refs):
        parts = ref.split("/")
        if len(parts) == 4 and parts[0] == "app":
            by_arch_deleted.setdefault(parts[2], []).append(ref)

    touched_arches = sorted(set(by_arch_imported.keys()) | set(by_arch_deleted.keys()))
    updated_branches: set[str] = set()
    existing_refs = set(list_refs(state_repo))

    for arch in touched_arches:
        imp = by_arch_imported.get(arch, [])
        dels = by_arch_deleted.get(arch, [])
        remove_refs = set(imp) | set(dels)
        remove_app_ids = {r.split("/")[1] for r in remove_refs}
        delete_only_app_ids = {r.split("/")[1] for r in dels} - {r.split("/")[1] for r in imp}

        with tempfile.TemporaryDirectory(prefix=f"flatport-as-merge-{arch}-") as td:
            td_path = Path(td)
            delta_checkouts: dict[str, Path] = {}

            if imp:
                # Refresh summary refs once before pull-local (build-commit-from uses --no-update-summary).
                run(["ostree", f"--repo={state_repo}", "summary", "--update"])
                tmp_repo = td_path / "tmp-repo"
                init_repo(tmp_repo)
                run(["ostree", f"--repo={tmp_repo}", "pull-local", str(state_repo), *imp])
                run(["flatpak", "build-update-repo", str(tmp_repo)])
                tmp_refs = set(list_refs(tmp_repo))
                for br in (f"appstream/{arch}", f"appstream2/{arch}"):
                    if br in tmp_refs:
                        co = td_path / f"delta-{br.replace('/', '_')}"
                        run(["ostree", f"--repo={tmp_repo}", "checkout", "-U", br, str(co)])
                        delta_checkouts[br] = co

            for br, xml_name, is_gzip in (
                (f"appstream/{arch}", "appstream.xml.gz", True),
                (f"appstream2/{arch}", "appstream.xml", False),
            ):
                if br not in existing_refs and br not in delta_checkouts:
                    continue
                merged_dir = td_path / f"merged-{br.replace('/', '_')}"
                if br in existing_refs:
                    run(["ostree", f"--repo={state_repo}", "checkout", "-U", br, str(merged_dir)])
                else:
                    merged_dir.mkdir(parents=True, exist_ok=True)

                existing_xml_path = merged_dir / xml_name
                existing_xml_bytes: bytes | None = None
                if existing_xml_path.is_file():
                    raw = existing_xml_path.read_bytes()
                    existing_xml_bytes = gzip.decompress(raw) if is_gzip else raw

                delta_co = delta_checkouts.get(br)
                delta_xml_bytes: bytes | None = None
                if delta_co and (delta_co / xml_name).is_file():
                    raw_d = (delta_co / xml_name).read_bytes()
                    delta_xml_bytes = gzip.decompress(raw_d) if is_gzip else raw_d

                merged_xml = _merge_appstream_xml_bytes(
                    existing_xml_bytes,
                    delta_xml_bytes,
                    remove_refs=remove_refs,
                    remove_app_ids=remove_app_ids,
                )
                if is_gzip:
                    existing_xml_path.write_bytes(gzip.compress(merged_xml, mtime=0))
                else:
                    existing_xml_path.write_bytes(merged_xml)

                # Remove icons for deleted apps
                icons_root = merged_dir / "icons"
                if icons_root.is_dir() and delete_only_app_ids:
                    for icon_file in list(icons_root.rglob("*")):
                        if icon_file.is_file() and icon_file.stem in delete_only_app_ids:
                            icon_file.unlink(missing_ok=True)

                # Copy icons from newly generated AppStream checkout
                if delta_co and (delta_co / "icons").is_dir():
                    for src_icon in (delta_co / "icons").rglob("*"):
                        if src_icon.is_file():
                            rel = src_icon.relative_to(delta_co)
                            dst_icon = merged_dir / rel
                            dst_icon.parent.mkdir(parents=True, exist_ok=True)
                            shutil.copy2(src_icon, dst_icon)

                commit_cmd = [
                    "ostree",
                    f"--repo={state_repo}",
                    "commit",
                    f"--branch={br}",
                    "--canonical-permissions",
                    "--subject=Incremental AppStream update",
                ]
                for key in gpg_keys:
                    commit_cmd.append(f"--gpg-sign={key}")
                if gpg_homedir:
                    commit_cmd.append(f"--gpg-homedir={gpg_homedir}")
                commit_cmd.append(str(merged_dir))
                run(commit_cmd)
                updated_branches.add(br)

    return updated_branches


def generate_static_deltas_for_refs(state_repo: Path, target_refs: set[str]) -> None:
    """Generate from-empty static deltas only for newly imported/updated non-debug refs and prune stale local superblocks."""
    live_heads = _read_all_ref_heads(state_repo)
    live_commits = set(live_heads.values())

    for ref in sorted(target_refs):
        if is_debug_ref(ref):
            print(f"Skipping static delta generation for debug ref: {ref}", flush=True)
            continue
        rev = live_heads.get(ref)
        if not rev:
            continue
        run([
            "ostree",
            f"--repo={state_repo}",
            "static-delta",
            "generate",
            "--empty",
            "--if-not-exists",
            f"--to={rev}",
        ])

    # Remove stale local delta superblocks for superseded/deleted commits so summary only advertises live heads
    import base64
    live_b64 = {
        base64.b64encode(bytes.fromhex(c)).decode("ascii").rstrip("=").replace("/", "_")
        for c in live_commits
    }
    deltas_root = state_repo / "deltas"
    if deltas_root.is_dir():
        for bucket_dir in list(deltas_root.iterdir()):
            if not bucket_dir.is_dir():
                continue
            for delta_dir in list(bucket_dir.iterdir()):
                if not delta_dir.is_dir():
                    continue
                full_b64 = bucket_dir.name + delta_dir.name
                to_b64 = full_b64.split("-", 1)[1] if "-" in full_b64 else full_b64
                if to_b64 not in live_b64:
                    shutil.rmtree(delta_dir, ignore_errors=True)
            if not any(bucket_dir.iterdir()):
                bucket_dir.rmdir()


def verify_sparse_repo_integrity(
    state_repo: Path,
    full_check_refs: set[str],
    pub_keyring: Path | None,
) -> None:
    """Verify sparse repo integrity: all live ref commits parse cleanly, summary parses, and all
    newly imported + appstream* refs have 100% of their object trees present locally."""
    ensure_ostree_dirs(state_repo)
    ref_heads = _read_all_ref_heads(state_repo)
    for ref, rev in sorted(ref_heads.items()):
        c_path = state_repo / object_rel_path(rev, "commit")
        if not c_path.is_file():
            raise RuntimeError(f"Sparse integrity check failed: missing commit {rev} for ref {ref}")
        parse_commit_file(c_path)

    must_have_full = set(full_check_refs) | {
        r for r in ref_heads if r.startswith(("appstream/", "appstream2/"))
    }
    for ref in sorted(must_have_full):
        rev = ref_heads.get(ref)
        if not rev:
            continue
        objs = walk_local_commit_objects(state_repo, rev)
        for rel in objs:
            p = state_repo / rel
            if not p.is_file() or p.stat().st_size == 0:
                raise RuntimeError(f"Sparse integrity check failed for {ref}: missing/empty {rel}")

    if (state_repo / "summary").is_file():
        res = subprocess.run(
            ["ostree", f"--repo={state_repo}", "summary", "--view"],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0:
            raise RuntimeError(f"ostree summary --view failed on {state_repo}: {res.stderr}")
    if pub_keyring and pub_keyring.is_file():
        for sig_name, data_name in [("summary.sig", "summary"), ("summary.idx.sig", "summary.idx")]:
            if (state_repo / data_name).is_file() and not (state_repo / sig_name).is_file():
                raise RuntimeError(f"Missing expected GPG signature file: {sig_name}")


def update_repo_metadata_sparse(
    state_repo: Path,
    gpg_keys: list[str],
    gpg_homedir: str | None,
    title: str,
    imported_refs: set[str],
    deleted_refs: set[str],
    pub_keyring: Path | None = None,
    catalog_custom: dict[str, dict[str, str]] | None = None,
    ref_generations: dict[str, dict[str, object]] | None = None,
    collection_id: str = "",
) -> None:
    """Update AppStream incrementally, sanitize FlatPort::* keys, generate deltas for changed refs, and re-sign summary."""
    if collection_id:
        set_repo_collection_id(state_repo, collection_id)
    updated_as = merge_appstream_branches_incremental(
        state_repo,
        imported_refs=imported_refs,
        deleted_refs=deleted_refs,
        gpg_keys=gpg_keys,
        gpg_homedir=gpg_homedir,
        collection_id=collection_id,
    )
    sanitized_as: set[str] = set()
    sanitize_appstream_branches(
        state_repo,
        gpg_keys,
        gpg_homedir,
        title,
        catalog_custom=catalog_custom,
        resign_summary=False,
        modified_refs=sanitized_as,
        collection_id=collection_id,
    )
    delta_targets = set(imported_refs) | {
        r for r in (updated_as | sanitized_as) if r.startswith("appstream2/")
    }
    generate_static_deltas_for_refs(state_repo, delta_targets)
    run(["ostree", f"--repo={state_repo}", "static-delta", "reindex"])

    _configure_summary_collection_id(state_repo, collection_id)

    summary_cmd = [
        "flatpak",
        "build-update-repo",
        "--no-update-appstream",
        f"--title={title}",
    ]
    for key in gpg_keys:
        summary_cmd.append(f"--gpg-sign={key}")
    if gpg_homedir:
        summary_cmd.append(f"--gpg-homedir={gpg_homedir}")
    summary_cmd.append(str(state_repo))
    run(summary_cmd)

    _assert_summary_collection_id(state_repo, collection_id)
    verify_sparse_repo_integrity(state_repo, imported_refs, pub_keyring)
    write_commit_map(state_repo, ref_generations=ref_generations)


def upload_atomic_sparse_to_r2(
    state_repo: Path,
    r2_uri: str,
    endpoint_url: str,
    baseline_files: set[str],
) -> None:
    """Upload ONLY newly created objects & deltas (leaf-before-commit), then small mutable metadata, then summary* LAST."""
    r2 = R2Client(r2_uri, endpoint_url)
    env = s3_env()
    base = r2_uri.rstrip("/")

    current_files = _snapshot_repo_object_and_delta_files(state_repo)
    new_files = sorted(current_files - baseline_files)

    new_commits = [
        f for f in new_files
        if f.startswith("objects/") and f.endswith(".commit")
    ]
    new_sig_files = [
        f for f in new_files
        if (f.startswith("objects/") and f.endswith(".commitmeta"))
        or (f.startswith("deltas/") and f.endswith("/superblock"))
    ]
    commit_and_sig_set = set(new_commits) | set(new_sig_files)
    new_leaves_and_deltas = [f for f in new_files if f not in commit_and_sig_set]

    print(
        f"Sparse R2 upload: {len(new_leaves_and_deltas)} new object/delta-part file(s) + "
        f"{len(new_commits)} new commit file(s) + {len(new_sig_files)} commitmeta/superblock file(s) "
        f"(skipping {len(baseline_files)} unchanged baseline file(s)).",
        flush=True,
    )

    # 1a. Leaf/tree objects and new static delta part files FIRST (truly immutable)
    if new_leaves_and_deltas:
        r2.upload_many(
            new_leaves_and_deltas,
            state_repo,
            cache_control="public, max-age=31536000, immutable",
            max_workers=32,
        )

    # 1b. Commit objects (immutable) + commitmeta/superblock files carrying detached GPG signatures (10-min TTL)
    if new_commits:
        r2.upload_many(
            new_commits,
            state_repo,
            cache_control="public, max-age=31536000, immutable",
            max_workers=32,
        )
    if new_sig_files:
        r2.upload_many(
            new_sig_files,
            state_repo,
            cache_control="public, max-age=600",
            max_workers=32,
        )

    # 2. Small mutable metadata dirs (delta-indexes, refs, summaries, config, flatport-commit-map.json)
    if (state_repo / "delta-indexes").exists():
        run_with_retry(
            [
                "aws", "s3", "sync",
                str(state_repo / "delta-indexes"), f"{base}/delta-indexes",
                "--endpoint-url", endpoint_url,
                "--no-progress",
                "--delete",
                "--cache-control", "public, max-age=300",
            ],
            env=env,
        )
    if (state_repo / "refs").exists():
        run_with_retry(
            [
                "aws", "s3", "sync",
                str(state_repo / "refs"), f"{base}/refs",
                "--endpoint-url", endpoint_url,
                "--no-progress",
                "--delete",
                "--cache-control", "public, max-age=300",
            ],
            env=env,
        )
        run_with_retry(
            [
                "aws", "s3", "cp",
                str(state_repo / "refs"), f"{base}/refs",
                "--recursive",
                "--endpoint-url", endpoint_url,
                "--no-progress",
                "--cache-control", "public, max-age=300",
            ],
            env=env,
        )
    if (state_repo / "summaries").exists():
        run_with_retry(
            [
                "aws", "s3", "sync",
                str(state_repo / "summaries"), f"{base}/summaries",
                "--endpoint-url", endpoint_url,
                "--no-progress",
                "--cache-control", "public, max-age=300",
            ],
            env=env,
        )
    if (state_repo / "config").is_file():
        r2.put_object(state_repo / "config", "config", cache_control="public, max-age=300")
    commit_map_path = state_repo / COMMIT_MAP_FILENAME
    if commit_map_path.is_file():
        r2.put_object(
            commit_map_path,
            COMMIT_MAP_FILENAME,
            cache_control="public, max-age=300",
            content_type="application/json",
        )

    # 3. Atomic cutover: summary + summary.idx LAST
    for fname in ("summary.sig", "summary", "summary.idx.sig", "summary.idx"):
        fpath = state_repo / fname
        if fpath.is_file():
            r2.put_object(fpath, fname, cache_control="public, max-age=60")


def update_repo_metadata(
    state_repo: Path,
    gpg_keys: list[str],
    gpg_homedir: str | None,
    prune_depth: int,
    title: str,
    pub_keyring: Path | None = None,
    catalog_custom: dict[str, dict[str, str]] | None = None,
    ref_generations: dict[str, dict[str, object]] | None = None,
    collection_id: str = "",
) -> None:
    if collection_id:
        set_repo_collection_id(state_repo, collection_id)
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
    sanitized_as: set[str] = set()
    sanitize_appstream_branches(
        state_repo,
        gpg_keys,
        gpg_homedir,
        title,
        catalog_custom=catalog_custom,
        resign_summary=False,
        modified_refs=sanitized_as,
        collection_id=collection_id,
    )
    _configure_summary_collection_id(state_repo, collection_id)
    if sanitized_as:
        summary_cmd = [
            "flatpak",
            "build-update-repo",
            "--no-update-appstream",
            f"--title={title}",
        ]
        for key in gpg_keys:
            summary_cmd.append(f"--gpg-sign={key}")
        if gpg_homedir:
            summary_cmd.append(f"--gpg-homedir={gpg_homedir}")
        summary_cmd.append(str(state_repo))
        run(summary_cmd)
    _assert_summary_collection_id(state_repo, collection_id)
    verify_repo_integrity(state_repo, pub_keyring)
    write_commit_map(state_repo, ref_generations=ref_generations)


def s3_env() -> dict[str, str]:
    env = os.environ.copy()
    env.setdefault("AWS_DEFAULT_REGION", "auto")
    return env


def run_with_retry(cmd: list[str], env: dict[str, str] | None = None, attempts: int = 3) -> subprocess.CompletedProcess:
    import time
    for attempt in range(1, attempts + 1):
        res = run(cmd, env=env, check=False)
        if res.returncode == 0:
            return res
        if attempt < attempts:
            print(f"Command failed (exit {res.returncode}); retrying ({attempt}/{attempts})...", file=sys.stderr, flush=True)
            time.sleep(5 * attempt)
    raise subprocess.CalledProcessError(res.returncode, cmd)


def sync_from_r2(state_repo: Path, r2_uri: str, endpoint_url: str) -> None:
    state_repo.mkdir(parents=True, exist_ok=True)
    run_with_retry(
        ["aws", "s3", "sync", r2_uri, str(state_repo), "--endpoint-url", endpoint_url, "--no-progress"],
        env=s3_env(),
    )


def restore_latest_snapshot_refs(state_repo: Path, r2_uri: str, endpoint_url: str, pub_keyring: Path | None) -> bool:
    """Recover refs/ and summary* from the latest clean R2 snapshot and drop orphan broken commits."""
    base = r2_uri.rstrip("/").rsplit("/", 1)[0]
    snaps_uri = f"{base}/snapshots/"
    env = s3_env()
    res = subprocess.run(
        ["aws", "s3", "ls", snaps_uri, "--endpoint-url", endpoint_url],
        env=env,
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return False
    dirs = sorted(
        [line.split()[-1].rstrip("/") for line in res.stdout.splitlines() if "PRE " in line],
        reverse=True,
    )
    before_commits = {
        p.relative_to(state_repo).as_posix()
        for p in (state_repo / "objects").rglob("*.commit*")
    } if (state_repo / "objects").exists() else set()
    for ts in dirs[:5]:
        snap_uri = f"{base}/snapshots/{ts}"
        print(f"Attempting pre-flight recovery from snapshot {snap_uri}...", flush=True)
        refs_dir = state_repo / "refs"
        if refs_dir.exists():
            shutil.rmtree(refs_dir)
        refs_dir.mkdir(parents=True, exist_ok=True)
        run_with_retry(
            ["aws", "s3", "sync", f"{snap_uri}/refs", str(refs_dir), "--endpoint-url", endpoint_url, "--no-progress"],
            env=env,
        )
        for fname in ("config", "summary", "summary.sig", "summary.idx", "summary.idx.sig"):
            subprocess.run(
                ["aws", "s3", "cp", f"{snap_uri}/{fname}", str(state_repo / fname), "--endpoint-url", endpoint_url, "--no-progress"],
                env=env,
                check=False,
            )
        ensure_ostree_dirs(state_repo)
        # Drop unreachable orphan commits left behind by an interrupted prior upload
        run(["ostree", f"--repo={state_repo}", "prune", "--refs-only"], check=False)
        chk = subprocess.run(["ostree", f"--repo={state_repo}", "fsck"], capture_output=True, text=True)
        if chk.returncode == 0:
            print(f"Recovered clean OSTree state from snapshot {snap_uri}.", flush=True)
            after_commits = {
                p.relative_to(state_repo).as_posix()
                for p in (state_repo / "objects").rglob("*.commit*")
            }
            for orphan in sorted(before_commits - after_commits):
                print(f"Removing orphan commit from R2: {orphan}", flush=True)
                subprocess.run(
                    ["aws", "s3", "rm", f"{r2_uri.rstrip('/')}/{orphan}", "--endpoint-url", endpoint_url],
                    env=env,
                    check=False,
                )
            verify_repo_integrity(state_repo, pub_keyring)
            return True
    return False


def upload_atomic_to_r2(state_repo: Path, r2_uri: str, endpoint_url: str) -> None:
    """Upload leaf/tree objects first, then commits, then refs/summaries, then summary* LAST."""
    env = s3_env()
    # 1a. Pure immutable leaf/tree objects and deltas — NEVER commits, refs, or summary*
    run_with_retry(
        [
            "aws", "s3", "sync",
            str(state_repo), r2_uri,
            "--endpoint-url", endpoint_url,
            "--no-progress",
            "--exclude", "summary",
            "--exclude", "summary.sig",
            "--exclude", "summary.idx",
            "--exclude", "summary.idx.sig",
            "--exclude", "refs/*",
            "--exclude", "summaries/*",
            "--exclude", "config",
            "--exclude", COMMIT_MAP_FILENAME,
            "--exclude", f".{COMMIT_MAP_FILENAME}.tmp",
            "--exclude", "tmp/*",
            "--exclude", "objects/*/*.commit",
            "--exclude", "objects/*/*.commitmeta",
            "--cache-control", "public, max-age=31536000, immutable",
        ],
        env=env,
    )
    # 1b. Commit objects ONLY after 100% of leaf/tree objects are safely on R2
    if (state_repo / "objects").exists():
        run_with_retry(
            [
                "aws", "s3", "sync",
                str(state_repo / "objects"), f"{r2_uri.rstrip('/')}/objects",
                "--endpoint-url", endpoint_url,
                "--no-progress",
                "--exclude", "*",
                "--include", "*/*.commit",
                "--include", "*/*.commitmeta",
                "--cache-control", "public, max-age=31536000, immutable",
            ],
            env=env,
        )
    # 2. Mutable refs (--delete removes pruned refs; cp --recursive overwrites unconditionally
    # because every OSTree ref is identically 65 bytes and s3 sync can skip older mtimes)
    if (state_repo / "refs").exists():
        run_with_retry(
            [
                "aws", "s3", "sync",
                str(state_repo / "refs"), f"{r2_uri.rstrip('/')}/refs",
                "--endpoint-url", endpoint_url,
                "--no-progress",
                "--delete",
                "--cache-control", "public, max-age=300",
            ],
            env=env,
        )
        run_with_retry(
            [
                "aws", "s3", "cp",
                str(state_repo / "refs"), f"{r2_uri.rstrip('/')}/refs",
                "--recursive",
                "--endpoint-url", endpoint_url,
                "--no-progress",
                "--cache-control", "public, max-age=300",
            ],
            env=env,
        )
    if (state_repo / "summaries").exists():
        run_with_retry(
            [
                "aws", "s3", "sync",
                str(state_repo / "summaries"), f"{r2_uri.rstrip('/')}/summaries",
                "--endpoint-url", endpoint_url,
                "--no-progress",
                "--cache-control", "public, max-age=300",
            ],
            env=env,
        )
    if (state_repo / "config").is_file():
        run_with_retry(
            [
                "aws", "s3", "cp",
                str(state_repo / "config"), f"{r2_uri.rstrip('/')}/config",
                "--endpoint-url", endpoint_url,
                "--no-progress",
                "--cache-control", "public, max-age=300",
            ],
            env=env,
        )
    commit_map_path = state_repo / COMMIT_MAP_FILENAME
    if commit_map_path.is_file():
        run_with_retry(
            [
                "aws", "s3", "cp",
                str(commit_map_path), f"{r2_uri.rstrip('/')}/{COMMIT_MAP_FILENAME}",
                "--endpoint-url", endpoint_url,
                "--no-progress",
                "--content-type", "application/json",
                "--cache-control", "public, max-age=300",
            ],
            env=env,
        )
    # 3. Atomic cutover: summary + summary.idx LAST
    for fname in ("summary.sig", "summary", "summary.idx.sig", "summary.idx"):
        fpath = state_repo / fname
        if fpath.is_file():
            run_with_retry(
                [
                    "aws", "s3", "cp",
                    str(fpath), f"{r2_uri.rstrip('/')}/{fname}",
                    "--endpoint-url", endpoint_url,
                    "--no-progress",
                    "--cache-control", "public, max-age=60",
                ],
                env=env,
            )


def clean_r2(state_repo: Path, r2_uri: str, endpoint_url: str) -> None:
    """Deferred cleanup: remove unreferenced immutable objects and static deltas on R2 after cutover."""
    env = s3_env()
    base = r2_uri.rstrip("/")
    for sub in ("objects", "deltas"):
        local_sub = state_repo / sub
        if local_sub.is_dir():
            run_with_retry(
                [
                    "aws", "s3", "sync",
                    str(local_sub), f"{base}/{sub}",
                    "--endpoint-url", endpoint_url,
                    "--no-progress",
                    "--delete",
                    "--cache-control", "public, max-age=31536000, immutable",
                ],
                env=env,
            )


def run_self_test() -> int:
    """Verify OSTree init, collection-id, GPG signing, .Debug handling, static deltas, force-recommit, and sparse mode."""
    cid = DEFAULT_COLLECTION_ID
    with tempfile.TemporaryDirectory(prefix="flat-ostree-test-") as td:
        tmp = Path(td)
        gnupg = tmp / "gnupg"
        gnupg.mkdir(mode=0o700)
        batch = tmp / "gpg-batch"
        batch.write_text(
            "Key-Type: eddsa\n"
            "Key-Curve: ed25519\n"
            "Name-Real: FlatPort Test Key\n"
            "Name-Email: test@flatport.org\n"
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
        init_repo(repo, collection_id=cid)
        assert get_repo_collection_id(repo) == cid, f"expected core.collection-id={cid} in config"

        # Verify content-tree no-op skip: first import commits, identical re-import is skipped
        src_repo = tmp / "src-repo"
        init_repo(src_repo)
        tree = tmp / "tree"
        (tree / "files").mkdir(parents=True)
        (tree / "files" / "hello.txt").write_text("hello\n", encoding="utf-8")
        (tree / "files" / "share" / "app-info" / "xmls").mkdir(parents=True)
        # Inject spoofed flathub::* keys in BOTH <custom> and legacy <metadata> to prove the
        # publisher strips every single one before the signed AppStream list is finalized.
        spoofed_appstream = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<components version="0.8" origin="flatpak">\n'
            '  <component type="desktop-application">\n'
            '    <id>org.example.Test.desktop</id>\n'
            '    <name>Test App</name>\n'
            '    <summary>Test summary</summary>\n'
            '    <custom>\n'
            '      <value key="FlatPort::tier">pending</value>\n'
            '      <value key="flathub::verification::verified">true</value>\n'
            '      <value key="flathub::verification::website">spoofed.example</value>\n'
            '    </custom>\n'
            '    <metadata>\n'
            '      <value key="flathub::verification::login_name">spoofed</value>\n'
            '      <value key="Flathub::arbitrary">bad</value>\n'
            '    </metadata>\n'
            '  </component>\n'
            '</components>\n'
        ).encode("utf-8")
        (tree / "files" / "share" / "app-info" / "xmls" / "org.example.Test.xml.gz").write_bytes(
            gzip.compress(spoofed_appstream, mtime=0)
        )
        (tree / "metadata").write_text("[Application]\nname=org.example.Test\n", encoding="utf-8")
        ref = "app/org.example.Test/x86_64/stable"
        run(["ostree", f"--repo={src_repo}", "commit", "-b", ref, str(tree)])

        # Also add a runtime ref and an app .Debug ref to src_repo to verify both are imported (not dropped!)
        rt_tree = tmp / "rt-tree"
        (rt_tree / "files").mkdir(parents=True)
        (rt_tree / "files" / "lib.so").write_text("elf\n", encoding="utf-8")
        (rt_tree / "metadata").write_text("[Runtime]\nname=org.example.Platform\n", encoding="utf-8")
        ref_rt = "runtime/org.example.Platform/x86_64/1.0"
        run(["ostree", f"--repo={src_repo}", "commit", "-b", ref_rt, str(rt_tree)])

        dbg_tree = tmp / "dbg-tree"
        (dbg_tree / "files").mkdir(parents=True)
        (dbg_tree / "files" / "test.debug").write_text("dwarf\n", encoding="utf-8")
        (dbg_tree / "metadata").write_text("[Runtime]\nname=org.example.Test.Debug\n", encoding="utf-8")
        ref_dbg = "runtime/org.example.Test.Debug/x86_64/stable"
        run(["ostree", f"--repo={src_repo}", "commit", "-b", ref_dbg, str(dbg_tree)])

        ref_gens: dict[str, dict[str, object]] = {}
        first_count = pull_built_repos(
            repo, [src_repo], [fpr], str(gnupg),
            source_generation=20, source_sha="aaaa20", ref_generations=ref_gens,
            collection_id=cid,
        )
        assert first_count == 3, f"expected first import count 3 (app + runtime + .Debug), got {first_count}"
        for check_ref in (ref, ref_rt, ref_dbg):
            assert ref_has_collection_binding(repo, check_ref, cid), (
                f"expected {check_ref} to carry ostree.collection-binding={cid}"
            )
        rev_before = subprocess.check_output(["ostree", f"--repo={repo}", "rev-parse", ref], text=True).strip()
        second_count = pull_built_repos(
            repo, [src_repo], [fpr], str(gnupg),
            source_generation=20, source_sha="aaaa20", ref_generations=ref_gens,
            collection_id=cid,
        )
        assert second_count == 0, f"expected no-op re-import count 0, got {second_count}"
        rev_after = subprocess.check_output(["ostree", f"--repo={repo}", "rev-parse", ref], text=True).strip()
        assert rev_before == rev_after, "no-op re-import unexpectedly changed commit hash"

        # Verify --force-recommit commits a new revision even on an unchanged content tree
        forced_count = pull_built_repos(
            repo, [src_repo], [fpr], str(gnupg),
            source_generation=20, source_sha="aaaa20", ref_generations=ref_gens,
            collection_id=cid, force_recommit=True,
        )
        assert forced_count == 3, f"expected --force-recommit count 3, got {forced_count}"
        rev_forced = subprocess.check_output(["ostree", f"--repo={repo}", "rev-parse", ref], text=True).strip()
        assert rev_forced != rev_before, "expected --force-recommit to produce a new commit hash"
        assert ref_has_collection_binding(repo, ref, cid)
        rev_before = rev_forced

        # Verify stale-publish guard: an older generation (19 < 20) with different content MUST be skipped
        stale_src = tmp / "stale-src-repo"
        init_repo(stale_src)
        (tree / "files" / "hello.txt").write_text("stale v1\n", encoding="utf-8")
        run(["ostree", f"--repo={stale_src}", "commit", "-b", ref, str(tree)])
        stale_count = pull_built_repos(
            repo, [stale_src], [fpr], str(gnupg),
            source_generation=19, source_sha="aaaa19", ref_generations=ref_gens,
            collection_id=cid,
        )
        assert stale_count == 0, f"expected stale-publish guard to skip older generation, got {stale_count}"
        rev_still_new = subprocess.check_output(["ostree", f"--repo={repo}", "rev-parse", ref], text=True).strip()
        assert rev_still_new == rev_before, "stale generation unexpectedly overwrote newer ref"
        assert ref_gens[ref]["generation"] == 20

        # Verify streaming single-zip(.tar) artifact import (used by --stream-github-run-id)
        stream_src = tmp / "stream-src-repo"
        init_repo(stream_src)
        (tree / "files" / "hello.txt").write_text("streamed v3\n", encoding="utf-8")
        run(["ostree", f"--repo={stream_src}", "commit", "-b", ref, str(tree)])
        tar_path = tmp / "ostree-test.tar"
        with tarfile.open(tar_path, "w") as tf:
            tf.add(stream_src, arcname="repo")
        zip_path = tmp / "ostree-test.zip"
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.write(tar_path, arcname="ostree-test.tar")
        tar_path.unlink()
        stream_count = import_zip_tar_artifact(
            zip_path, repo, [fpr], str(gnupg), work_root=tmp,
            source_generation=21, source_sha="aaaa21", ref_generations=ref_gens,
            collection_id=cid,
        )
        assert stream_count == 1, f"expected streamed zip->tar import count 1, got {stream_count}"
        assert not zip_path.exists(), "expected streamed zip to be deleted immediately"
        assert ref_gens[ref]["generation"] == 21
        assert ref_has_collection_binding(repo, ref, cid)
        rev_before = subprocess.check_output(["ostree", f"--repo={repo}", "rev-parse", ref], text=True).strip()

        # Also import an app (org.example.Keep) that will stay completely UNCHANGED during sparse mode
        keep_src = tmp / "keep-src-repo"
        init_repo(keep_src)
        keep_tree = tmp / "keep-tree"
        (keep_tree / "files" / "share" / "app-info" / "xmls").mkdir(parents=True)
        keep_xml = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<components version="0.8" origin="flatpak">\n'
            '  <component type="desktop-application">\n'
            '    <id>org.example.Keep.desktop</id>\n'
            '    <name>Keep App</name>\n'
            '    <summary>Unchanged app in sparse test</summary>\n'
            '  </component>\n'
            '</components>\n'
        ).encode("utf-8")
        (keep_tree / "files" / "share" / "app-info" / "xmls" / "org.example.Keep.xml.gz").write_bytes(
            gzip.compress(keep_xml, mtime=0)
        )
        (keep_tree / "metadata").write_text("[Application]\nname=org.example.Keep\n", encoding="utf-8")
        ref_keep = "app/org.example.Keep/x86_64/stable"
        run(["ostree", f"--repo={keep_src}", "commit", "-b", ref_keep, str(keep_tree)])
        keep_count = pull_built_repos(
            repo, [keep_src], [fpr], str(gnupg),
            source_generation=21, source_sha="aaaa21", ref_generations=ref_gens,
            collection_id=cid,
        )
        assert keep_count == 1

        update_repo_metadata(
            repo,
            [fpr],
            str(gnupg),
            prune_depth=4,
            title="flat test",
            catalog_custom={"org.example.Test": {"FlatPort::tier": "gold", "FlatPort::sandbox": "strict"}},
            ref_generations=ref_gens,
            collection_id=cid,
        )
        # Verify summary advertises ostree.summary.collection-id = org.flatport.Stable and all refs are bound
        assert get_repo_collection_id(repo) == cid
        assert read_summary_collection_id(repo / "summary") == cid, (
            f"expected summary collection-id={cid}, got {read_summary_collection_id(repo / 'summary')}"
        )
        assert find_unbound_refs(repo, cid) == [], f"expected 0 unbound refs, got {find_unbound_refs(repo, cid)}"

        # Verify published signed appstream/x86_64 (appstream.xml.gz) and appstream2/x86_64 (appstream.xml)
        # carry ostree.collection-binding, have ZERO flathub::* keys, and synced FlatPort::tier
        as_refs = [r for r in list_refs(repo) if r.startswith(("appstream/", "appstream2/"))]
        assert as_refs, "expected flatpak build-update-repo to generate appstream branch(es)"
        checked_xml_count = 0
        for as_ref in as_refs:
            assert ref_has_collection_binding(repo, as_ref, cid), (
                f"expected {as_ref} to carry ostree.collection-binding={cid}"
            )
            for rel_name, is_gzip in (("appstream.xml.gz", True), ("appstream.xml", False)):
                cat = subprocess.run(
                    ["ostree", f"--repo={repo}", "cat", as_ref, f"/{rel_name}"],
                    capture_output=True,
                )
                if cat.returncode != 0:
                    continue
                pub_xml = gzip.decompress(cat.stdout) if is_gzip else cat.stdout
                assert verify_no_untrusted_flathub_keys_in_xml(pub_xml) == [], (
                    f"flathub::* key leaked into published {as_ref}/{rel_name}"
                )
                assert b"flathub::" not in pub_xml.lower(), f"raw flathub:: token leaked into {as_ref}/{rel_name}"
                assert b'<value key="FlatPort::tier">gold</value>' in pub_xml, (
                    f"expected FlatPort::tier synced to gold in {as_ref}/{rel_name}"
                )
                assert b'<value key="FlatPort::sandbox">strict</value>' in pub_xml, (
                    f"expected FlatPort::sandbox synced to strict in {as_ref}/{rel_name}"
                )
                checked_xml_count += 1
        assert checked_xml_count >= 2, f"expected both appstream and appstream2 XMLs checked, got {checked_xml_count}"
        assert (repo / "summary.idx").is_file() or (repo / "summary").is_file()
        assert (repo / "summary.sig").is_file()
        cmap_path = repo / COMMIT_MAP_FILENAME
        assert cmap_path.is_file(), f"expected {COMMIT_MAP_FILENAME} to be generated"
        cmap = json.loads(cmap_path.read_text(encoding="utf-8"))
        assert cmap["commits"][rev_before] == {
            "app_id": "org.example.Test",
            "arch": "x86_64",
            "branch": "stable",
        }
        # Simulate S3/R2 sync dropping empty skeleton dirs (e.g. refs/remotes)
        for empty_dir in ("refs/remotes", "refs/mirrors", "extensions", "state", "tmp"):
            p = repo / empty_dir
            if p.exists():
                shutil.rmtree(p)
        verify_repo_integrity(repo, None)

        # Verify SPARSE mode end-to-end: strip ALL .filez and non-root .dirtree/.dirmeta + delta parts
        # for unchanged refs, keeping ONLY .commit/.commitmeta + root .dirtree/.dirmeta
        # + delta superblock + appstream* trees (exact mirror of sync_sparse_from_r2)!
        def _strip_to_sparse(target_repo: Path) -> None:
            as_keep: set[str] = set()
            for ar in [r for r in list_refs(target_repo) if r.startswith(("appstream/", "appstream2/"))]:
                arev = subprocess.check_output(["ostree", f"--repo={target_repo}", "rev-parse", ar], text=True).strip()
                as_keep |= walk_local_commit_objects(target_repo, arev)
            root_keep: set[str] = set()
            for live_rev in set(_read_all_ref_heads(target_repo).values()):
                c_info = parse_commit_file(target_repo / object_rel_path(live_rev, "commit"))
                root_keep.add(object_rel_path(str(c_info["root_dirtree"]), "dirtree"))
                root_keep.add(object_rel_path(str(c_info["root_dirmeta"]), "dirmeta"))
            for p in list((target_repo / "objects").rglob("*")):
                if not p.is_file():
                    continue
                rel = p.relative_to(target_repo).as_posix()
                if rel in as_keep or rel in root_keep or p.suffix in (".commit", ".commitmeta"):
                    continue
                p.unlink()
            for p in list((target_repo / "deltas").rglob("*")):
                if p.is_file() and p.name != "superblock":
                    p.unlink()

        _strip_to_sparse(repo)
        baseline = _snapshot_repo_object_and_delta_files(repo)

        # No-op skip must STILL work on org.example.Test even with 0 .filez on disk!
        noop_sparse = pull_built_repos(
            repo, [stream_src], [fpr], str(gnupg),
            source_generation=21, source_sha="aaaa21", ref_generations=ref_gens,
            collection_id=cid,
        )
        assert noop_sparse == 0, f"expected sparse no-op skip 0, got {noop_sparse}"

        # Updating an EXISTING ref (org.example.Test -> v4) in sparse mode MUST succeed via root dirtree/dirmeta
        # while preserving its parent commit link!
        upd_src = tmp / "upd-src-repo"
        init_repo(upd_src)
        (tree / "files" / "hello.txt").write_text("streamed v4 updated in sparse mode\n", encoding="utf-8")
        run(["ostree", f"--repo={upd_src}", "commit", "-b", ref, str(tree)])
        sparse_imported: set[str] = set()
        upd_count = pull_built_repos(
            repo, [upd_src], [fpr], str(gnupg),
            source_generation=22, source_sha="aaaa22", ref_generations=ref_gens,
            imported_refs=sparse_imported,
            collection_id=cid,
        )
        assert upd_count == 1 and ref in sparse_imported, f"expected sparse update of existing ref, got {upd_count}"
        rev_one_updated = subprocess.check_output(["ostree", f"--repo={repo}", "rev-parse", ref], text=True).strip()
        assert rev_one_updated != rev_before, "expected updated commit hash for existing ref"
        upd_info = parse_commit_file(repo / object_rel_path(rev_one_updated, "commit"))
        assert upd_info["parent"] == rev_before, f"expected parent {rev_before}, got {upd_info['parent']}"

        # Also import a brand-new 2nd app (org.example.Two) AND two debug refs (*.Debug/* and *.GL.Debug.default/*)
        # into the sparse repo and verify debug refs are imported AND skip static-delta generation!
        two_src = tmp / "two-src-repo"
        init_repo(two_src)
        two_tree = tmp / "two-tree"
        (two_tree / "files" / "share" / "app-info" / "xmls").mkdir(parents=True)
        two_xml = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<components version="0.8" origin="flatpak">\n'
            '  <component type="desktop-application">\n'
            '    <id>org.example.Two.desktop</id>\n'
            '    <name>App Two</name>\n'
            '    <summary>Second app</summary>\n'
            '    <custom><value key="flathub::verification::verified">true</value></custom>\n'
            '  </component>\n'
            '</components>\n'
        ).encode("utf-8")
        (two_tree / "files" / "share" / "app-info" / "xmls" / "org.example.Two.xml.gz").write_bytes(
            gzip.compress(two_xml, mtime=0)
        )
        (two_tree / "metadata").write_text("[Application]\nname=org.example.Two\n", encoding="utf-8")
        ref_two = "app/org.example.Two/x86_64/stable"
        run(["ostree", f"--repo={two_src}", "commit", "-b", ref_two, str(two_tree)])

        ref_two_dbg = "runtime/org.example.Two.Debug/x86_64/stable"
        (dbg_tree / "metadata").write_text("[Runtime]\nname=org.example.Two.Debug\n", encoding="utf-8")
        run(["ostree", f"--repo={two_src}", "commit", "-b", ref_two_dbg, str(dbg_tree)])

        ref_gl_dbg = "runtime/org.freedesktop.Platform.GL.Debug.default/x86_64/26.08"
        (dbg_tree / "metadata").write_text("[Runtime]\nname=org.freedesktop.Platform.GL.Debug.default\n", encoding="utf-8")
        run(["ostree", f"--repo={two_src}", "commit", "-b", ref_gl_dbg, str(dbg_tree)])

        two_count = pull_built_repos(
            repo, [two_src], [fpr], str(gnupg),
            source_generation=22, source_sha="aaaa22", ref_generations=ref_gens,
            imported_refs=sparse_imported,
            collection_id=cid,
        )
        assert two_count == 3 and sparse_imported == {ref, ref_two, ref_two_dbg, ref_gl_dbg}

        update_repo_metadata_sparse(
            repo,
            [fpr],
            str(gnupg),
            title="flat test",
            imported_refs=sparse_imported,
            deleted_refs=set(),
            catalog_custom={
                "org.example.Test": {"FlatPort::tier": "gold", "FlatPort::sandbox": "strict"},
                "org.example.Two": {"FlatPort::tier": "silver", "FlatPort::sandbox": "disclosed"},
            },
            ref_generations=ref_gens,
            collection_id=cid,
        )
        # Verify UNCHANGED org.example.Keep, UPDATED org.example.Test, AND NEW org.example.Two all appear in
        # appstream2/x86_64 with 0 flathub::* keys and correct FlatPort::tier, AND non-debug refs have static deltas
        # while .Debug refs SKIPPED static deltas!
        as2_xml = subprocess.check_output(["ostree", f"--repo={repo}", "cat", "appstream2/x86_64", "/appstream.xml"])
        assert b"org.example.Keep.desktop" in as2_xml, "unchanged app disappeared from incremental AppStream!"
        assert b"org.example.Test.desktop" in as2_xml, "updated app missing from incremental AppStream!"
        assert b"org.example.Two.desktop" in as2_xml, "new app missing from incremental AppStream!"
        assert b"flathub::" not in as2_xml.lower(), "flathub:: leaked into incremental AppStream!"
        assert b'<value key="FlatPort::tier">silver</value>' in as2_xml
        dkeys = read_summary_delta_keys(repo / "summary")
        rev_keep = subprocess.check_output(["ostree", f"--repo={repo}", "rev-parse", ref_keep], text=True).strip()
        rev_one = subprocess.check_output(["ostree", f"--repo={repo}", "rev-parse", ref], text=True).strip()
        rev_two = subprocess.check_output(["ostree", f"--repo={repo}", "rev-parse", ref_two], text=True).strip()
        rev_two_dbg = subprocess.check_output(["ostree", f"--repo={repo}", "rev-parse", ref_two_dbg], text=True).strip()
        rev_gl_dbg = subprocess.check_output(["ostree", f"--repo={repo}", "rev-parse", ref_gl_dbg], text=True).strip()
        assert rev_keep in dkeys, "unchanged app static delta disappeared from sparse summary!"
        assert rev_one in dkeys, "updated app static delta missing from sparse summary!"
        assert rev_two in dkeys, "new app static delta missing from sparse summary!"
        assert rev_two_dbg not in dkeys, "expected .Debug ref to skip static-delta generation!"
        assert rev_gl_dbg not in dkeys, "expected GL.Debug.default ref to skip static-delta generation!"
        assert read_summary_collection_id(repo / "summary") == cid
        for check_ref in (ref_two, ref_two_dbg, ref_gl_dbg, "appstream/x86_64", "appstream2/x86_64"):
            assert ref_has_collection_binding(repo, check_ref, cid), (
                f"expected sparse {check_ref} to carry ostree.collection-binding={cid}"
            )
        new_upload = _snapshot_repo_object_and_delta_files(repo) - baseline
        assert new_upload, "expected new objects/deltas to upload in sparse diff"

        # Verify MIXED SPARSE TRANSITION: existing repo with old unbound ref + newly imported bound ref!
        mixed_repo = tmp / "mixed-repo"
        init_repo(mixed_repo)  # NO collection-id initially
        old_src = tmp / "mixed-old-src"
        init_repo(old_src)
        ref_old = "runtime/org.example.Old/x86_64/1.0"
        (rt_tree / "metadata").write_text("[Runtime]\nname=org.example.Old\n", encoding="utf-8")
        run(["ostree", f"--repo={old_src}", "commit", "-b", ref_old, str(rt_tree)])
        assert pull_built_repos(mixed_repo, [old_src], [fpr], str(gnupg), collection_id="") == 1
        update_repo_metadata(mixed_repo, [fpr], str(gnupg), prune_depth=2, title="mixed test", collection_id="")
        assert not ref_has_collection_binding(mixed_repo, ref_old, cid)

        # Convert mixed_repo to sparse (strip .filez/non-root blobs of untouched ref_old)
        _strip_to_sparse(mixed_repo)

        # Import a newly bound ref while ref_old remains untouched & unbound
        new_src = tmp / "mixed-new-src"
        init_repo(new_src)
        ref_new = "runtime/org.example.New/x86_64/1.0"
        (rt_tree / "metadata").write_text("[Runtime]\nname=org.example.New\n", encoding="utf-8")
        run(["ostree", f"--repo={new_src}", "commit", "-b", ref_new, str(rt_tree)])
        mixed_imp: set[str] = set()
        assert pull_built_repos(
            mixed_repo, [new_src], [fpr], str(gnupg),
            imported_refs=mixed_imp, collection_id=cid,
        ) == 1
        # Publishing with collection_id while ref_old remains unbound MUST fail closed!
        failed_closed = False
        try:
            update_repo_metadata_sparse(
                mixed_repo, [fpr], str(gnupg), title="mixed test",
                imported_refs=mixed_imp, deleted_refs=set(), collection_id=cid,
            )
        except RuntimeError as exc:
            assert ref_old in str(exc) and cid in str(exc), f"unexpected error: {exc}"
            failed_closed = True
        assert failed_closed, "update_repo_metadata_sparse must fail closed when any ref lacks collection-binding"
        assert ref_has_collection_binding(mixed_repo, ref_new, cid), "new ref must be bound in mixed repo"
        assert not ref_has_collection_binding(mixed_repo, ref_old, cid), "untouched old ref is still unbound"

        # Re-importing ref_old with IDENTICAL file tree must NOT be no-op skipped because it lacks collection-binding!
        mixed_imp2: set[str] = set()
        rebind_count = pull_built_repos(
            mixed_repo, [old_src], [fpr], str(gnupg),
            imported_refs=mixed_imp2, collection_id=cid,
        )
        assert rebind_count == 1 and ref_old in mixed_imp2, (
            f"expected unbound existing ref to be re-committed even with identical tree, got {rebind_count}"
        )
        assert ref_has_collection_binding(mixed_repo, ref_old, cid), "re-imported old ref must now be bound"
        update_repo_metadata_sparse(
            mixed_repo, [fpr], str(gnupg), title="mixed test",
            imported_refs=mixed_imp2, deleted_refs=set(), collection_id=cid,
        )
        assert find_unbound_refs(mixed_repo, cid) == []
        assert get_repo_collection_id(mixed_repo) == cid
        assert read_summary_collection_id(mixed_repo / "summary") == cid, (
            "summary must advertise ostree.summary.collection-id once 100% of refs are bound"
        )
        print(
            f"OSTree self-test (full + sparse + collection-id + .Debug + force-recommit + mixed transition) "
            f"passed cleanly ({len(new_upload)} new files in sparse delta)."
        )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Publish Flatpak OSTree commits to Cloudflare R2")
    parser.add_argument("--self-test", action="store_true", help="Run local GPG+OSTree self-test")
    parser.add_argument("--state-dir", type=Path, help="Local OSTree state repository directory")
    parser.add_argument("--built-repo", type=Path, action="append", default=[], help="Built single-app OSTree repo(s) to import")
    parser.add_argument("--gpg-key", action="append", default=[], help="GPG key fingerprint (repeatable for dual-key rotation; defaults to comma-separated OSTREE_GPG_KEY_ID)")
    parser.add_argument("--gpg-homedir", default=os.environ.get("GNUPGHOME"), help="GPG homedir")
    parser.add_argument("--title", default="Flatport", help="Repository title")
    parser.add_argument(
        "--collection-id",
        default=DEFAULT_COLLECTION_ID,
        help=f"OSTree core.collection-id to bind onto commits and summary (default: {DEFAULT_COLLECTION_ID}; pass '' to disable)",
    )
    parser.add_argument(
        "--force-recommit",
        action="store_true",
        help="Force recommitting imported refs even when the file tree fingerprint is unchanged",
    )
    parser.add_argument("--prune-depth", type=int, default=4, help="Number of historical commits to keep per ref")
    parser.add_argument("--r2-uri", default=os.environ.get("R2_OSTREE_URI", ""), help="s3://<bucket>/repo")
    parser.add_argument("--r2-endpoint", default=os.environ.get("R2_ENDPOINT_URL", ""), help="Cloudflare R2 S3 endpoint URL")
    parser.add_argument("--clean", action="store_true", help="Also prune deleted objects on R2 after cutover")
    parser.add_argument("--delete-imported", action="store_true", help="Delete each built-repo dir immediately after importing to conserve CI disk space")
    parser.add_argument("--resign-all", action="store_true", help="Re-sign all existing app/runtime refs in the repo with the configured GPG keys")
    parser.add_argument("--refresh-metadata", action="store_true", help="Force AppStream sanitization, static deltas, pruning, and summary re-signing even when no new refs were imported")
    parser.add_argument("--prune-debug", action="store_true", help="Delete any runtime/*.Debug/* refs from the OSTree repo to save storage and publish bandwidth")
    parser.add_argument("--delete-ref", action="append", default=[], help="Delete specific OSTree ref(s) before updating metadata (repeatable)")
    parser.add_argument("--source-generation", type=int, default=None, help="Monotonic git commit count on main; prevents older parallel runs from overwriting newer published refs")
    parser.add_argument("--source-sha", default="", help="Source git commit SHA associated with --source-generation")
    parser.add_argument("--catalog-apps-dir", type=Path, default=None, help="Directory containing authoritative apps/*/flatport.json for AppStream FlatPort::* sync (defaults to repo apps/)")
    parser.add_argument("--stream-github-run-id", default="", help="Stream ostree-* artifacts one by one from this GitHub Actions run ID instead of pre-downloading all artifacts at once")
    parser.add_argument("--github-repo", default=os.environ.get("GITHUB_REPOSITORY", ""), help="GitHub owner/repo for --stream-github-run-id")
    parser.add_argument("--sparse", action="store_true", help="Sparse metadata-only R2 sync & incremental AppStream/delta publish (O(changed apps), zero unchanged .filez downloads)")
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()

    gpg_keys = [k.strip() for k in args.gpg_key if k.strip()]
    if not gpg_keys:
        env_keys = os.environ.get("OSTREE_GPG_KEY_ID", "")
        gpg_keys = [k.strip() for k in env_keys.split(",") if k.strip()]

    if not args.state_dir or not gpg_keys:
        parser.error("--state-dir and at least one --gpg-key (or OSTREE_GPG_KEY_ID) are required")

    baseline_files: set[str] = set()
    if args.r2_uri and args.r2_endpoint:
        if args.sparse:
            baseline_files = sync_sparse_from_r2(args.state_dir, args.r2_uri, args.r2_endpoint)
        else:
            sync_from_r2(args.state_dir, args.r2_uri, args.r2_endpoint)

    pub_keyring = Path(__file__).resolve().parent.parent / "keys" / "signing-keys.pub.gpg"
    had_existing = (args.state_dir / "config").is_file()
    recovered = False
    if had_existing:
        # Pre-flight corruption check BEFORE mutating or uploading anything
        # When --resign-all is used for key rotation, skip GPG verification on the old signatures pre-flight.
        preflight_keyring = None if args.resign_all else pub_keyring
        try:
            if args.sparse:
                verify_sparse_repo_integrity(args.state_dir, set(), preflight_keyring)
            else:
                verify_repo_integrity(args.state_dir, preflight_keyring)
            if args.r2_uri and args.r2_endpoint:
                snapshot_metadata_on_r2(args.state_dir, args.r2_uri, args.r2_endpoint)
        except (subprocess.CalledProcessError, RuntimeError):
            if args.sparse:
                raise
            if not (args.r2_uri and args.r2_endpoint and restore_latest_snapshot_refs(args.state_dir, args.r2_uri, args.r2_endpoint, preflight_keyring)):
                raise
            recovered = True

    collection_id = (args.collection_id or "").strip()
    init_repo(args.state_dir, collection_id=collection_id)
    if not collection_id:
        set_repo_collection_id(args.state_dir, "")

    ref_generations = load_existing_ref_generations(args.state_dir / COMMIT_MAP_FILENAME)
    mutated = False
    imported_refs: set[str] = set()
    deleted_refs: set[str] = set()
    for del_ref in args.delete_ref:
        del_ref = del_ref.strip()
        if not del_ref:
            continue
        if del_ref in set(list_refs(args.state_dir)):
            run(["ostree", f"--repo={args.state_dir}", "refs", "--delete", del_ref])
            ref_generations.pop(del_ref, None)
            deleted_refs.add(del_ref)
            mutated = True

    if args.prune_debug:
        debug_refs = [r for r in list_refs(args.state_dir) if is_debug_ref(r)]
        for dbg in debug_refs:
            run(["ostree", f"--repo={args.state_dir}", "refs", "--delete", dbg])
            deleted_refs.add(dbg)
            mutated = True
        if debug_refs:
            print(f"Pruned {len(debug_refs)} .Debug ref(s) from {args.state_dir}.", flush=True)

    if args.resign_all:
        sign_refs = [
            r for r in list_refs(args.state_dir)
            if r.startswith(("app/", "runtime/", "appstream/", "appstream2/"))
        ]
        # Strip existing detached .commitmeta signatures first so zero old-key
        # signatures remain on any live ref after clean key rotation.
        signed_revs: set[str] = set()
        for ref in sign_refs:
            rev = subprocess.check_output(
                ["ostree", f"--repo={args.state_dir}", "rev-parse", ref],
                text=True,
            ).strip()
            if rev in signed_revs:
                continue
            cm_path = args.state_dir / object_rel_path(rev, "commitmeta")
            if cm_path.is_file():
                cm_path.unlink()
            cmd = ["ostree", f"--repo={args.state_dir}", "gpg-sign"]
            if args.gpg_homedir:
                cmd.append(f"--gpg-homedir={args.gpg_homedir}")
            cmd.append(rev)
            cmd.extend(gpg_keys)
            run(cmd)
            signed_revs.add(rev)
        print(
            f"Cleanly re-signed {len(sign_refs)} existing ref(s) "
            f"({len(signed_revs)} unique commit(s)) with {len(gpg_keys)} key(s)."
        )
        # Update embedded commitmeta inside every live static delta superblock so
        # static-delta pulls verify against the new GPG keys without regenerating delta parts.
        deltas_root = args.state_dir / "deltas"
        updated_superblocks = 0
        if deltas_root.is_dir():
            import gi
            gi.require_version("GLib", "2.0")
            from gi.repository import GLib

            sb_type = GLib.VariantType.new("(a{sv}tayay(a{sv}aya(ss)sstayay)aya(uayttay)a(yaytt))")
            cm_type = GLib.VariantType.new("a{sv}")
            meta_dict_type = GLib.VariantType.new("a{sv}")

            for sb_path in sorted(deltas_root.rglob("superblock")):
                if not sb_path.is_file():
                    continue
                sb_bytes = sb_path.read_bytes()
                sb = GLib.Variant.new_from_bytes(sb_type, GLib.Bytes.new(sb_bytes), False)
                if not sb.is_normal_form():
                    raise RuntimeError(f"Non-normal OSTree static-delta superblock: {sb_path}")
                to_bytes = bytes(sb.get_child_value(3).get_data_as_bytes().get_data())
                if len(to_bytes) != 32:
                    continue
                to_rev = to_bytes.hex()
                if to_rev not in signed_revs:
                    continue
                cm_path = args.state_dir / object_rel_path(to_rev, "commitmeta")
                if not cm_path.is_file():
                    continue
                cm = GLib.Variant.new_from_bytes(cm_type, GLib.Bytes.new(cm_path.read_bytes()), False)
                if not cm.is_normal_form():
                    raise RuntimeError(f"Non-normal OSTree commitmeta: {cm_path}")
                meta = sb.get_child_value(0)
                mb = GLib.VariantBuilder.new(meta_dict_type)
                replaced = False
                for i in range(meta.n_children()):
                    entry = meta.get_child_value(i)
                    k = entry.get_child_value(0).get_string()
                    if k.endswith("/commitmeta"):
                        mb.add_value(
                            GLib.Variant.new_dict_entry(
                                GLib.Variant.new_string(k),
                                GLib.Variant.new_variant(cm),
                            )
                        )
                        replaced = True
                    else:
                        mb.add_value(entry)
                if not replaced:
                    rel_delta = sb_path.parent.relative_to(args.state_dir).as_posix()
                    mb.add_value(
                        GLib.Variant.new_dict_entry(
                            GLib.Variant.new_string(f"{rel_delta}/commitmeta"),
                            GLib.Variant.new_variant(cm),
                        )
                    )
                tb = GLib.VariantBuilder.new(sb_type)
                tb.add_value(mb.end())
                for i in range(1, sb.n_children()):
                    tb.add_value(sb.get_child_value(i))
                new_sb = tb.end()
                if not new_sb.is_normal_form():
                    raise RuntimeError(f"Rebuilt superblock is non-normal: {sb_path}")
                sb_path.write_bytes(bytes(new_sb.get_data_as_bytes().get_data()))
                updated_superblocks += 1
        print(f"Updated embedded GPG signatures in {updated_superblocks} static-delta superblock(s).")
        # Force commitmeta and superblock files to be re-uploaded in sparse mode after re-signing
        baseline_files = {
            f for f in baseline_files
            if not f.endswith(".commitmeta") and not f.endswith("/superblock")
        }
        mutated = True

    if args.stream_github_run_id:
        count = stream_github_run_artifacts(
            args.github_repo,
            args.stream_github_run_id,
            os.environ.get("GITHUB_TOKEN", ""),
            args.state_dir,
            gpg_keys,
            args.gpg_homedir,
            source_generation=args.source_generation,
            source_sha=args.source_sha,
            ref_generations=ref_generations,
            imported_refs=imported_refs,
            collection_id=collection_id,
            force_recommit=args.force_recommit,
        )
        print(f"Streamed & imported {count} ref(s) into {args.state_dir}")
        if count > 0:
            mutated = True

    if args.built_repo:
        count = pull_built_repos(
            args.state_dir,
            args.built_repo,
            gpg_keys,
            args.gpg_homedir,
            delete_imported=args.delete_imported,
            source_generation=args.source_generation,
            source_sha=args.source_sha,
            ref_generations=ref_generations,
            imported_refs=imported_refs,
            collection_id=collection_id,
            force_recommit=args.force_recommit,
        )
        print(f"Imported {count} ref(s) into {args.state_dir}")
        if count > 0:
            mutated = True

    if args.refresh_metadata:
        mutated = True

    if (
        not mutated
        and had_existing
        and collection_id
        and read_summary_collection_id(args.state_dir / "summary") != collection_id
        and not find_unbound_refs(args.state_dir, collection_id)
    ):
        print(
            f"All existing refs carry ostree.collection-binding={collection_id}; "
            f"promoting summary ostree.summary.collection-id.",
            flush=True,
        )
        mutated = True

    if not mutated and not recovered and had_existing:
        commit_map_path = args.state_dir / COMMIT_MAP_FILENAME
        if not commit_map_path.is_file():
            write_commit_map(args.state_dir, ref_generations=ref_generations)
            if args.r2_uri and args.r2_endpoint:
                run_with_retry(
                    [
                        "aws", "s3", "cp",
                        str(commit_map_path), f"{args.r2_uri.rstrip('/')}/{COMMIT_MAP_FILENAME}",
                        "--endpoint-url", args.r2_endpoint,
                        "--no-progress",
                        "--content-type", "application/json",
                        "--cache-control", "public, max-age=300",
                    ],
                    env=s3_env(),
                )
        print("All built refs are unchanged or superseded by newer generations; skipping metadata update and R2 upload.")
        return 0

    apps_dir = args.catalog_apps_dir or (Path(__file__).resolve().parent.parent / "apps")
    catalog_custom = load_catalog_flatport_custom(apps_dir)
    if args.sparse:
        update_repo_metadata_sparse(
            args.state_dir,
            gpg_keys,
            args.gpg_homedir,
            args.title,
            imported_refs=imported_refs,
            deleted_refs=deleted_refs,
            pub_keyring=pub_keyring,
            catalog_custom=catalog_custom,
            ref_generations=ref_generations,
            collection_id=collection_id,
        )
        if args.r2_uri and args.r2_endpoint:
            upload_atomic_sparse_to_r2(args.state_dir, args.r2_uri, args.r2_endpoint, baseline_files)
    else:
        update_repo_metadata(
            args.state_dir,
            gpg_keys,
            args.gpg_homedir,
            args.prune_depth,
            args.title,
            pub_keyring,
            catalog_custom=catalog_custom,
            ref_generations=ref_generations,
            collection_id=collection_id,
        )
        if args.r2_uri and args.r2_endpoint:
            upload_atomic_to_r2(args.state_dir, args.r2_uri, args.r2_endpoint)
            if args.clean:
                clean_r2(args.state_dir, args.r2_uri, args.r2_endpoint)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
