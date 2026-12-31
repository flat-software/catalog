#!/usr/bin/env python3
"""Metadata-only garbage collector for Flatport's Cloudflare R2 OSTree repository.

Never downloads any .filez blobs or static delta part files. Instead:
1. Lists all keys under repo/refs/, repo/objects/, repo/deltas/, repo/delta-indexes/ via S3 API.
2. Downloads ONLY .commit and .dirtree metadata for live refs (up to --prune-depth commits per ref).
3. Walks every kept commit -> dirtree -> (dirtree, dirmeta, filez) graph using GLib.Variant.
4. Deletes only unreachable objects/deltas older than --min-age-hours (default 24h) in 1,000-key batches.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from ostree_sparse import (
    R2Client,
    delta_index_rel_path,
    delta_rel_dir,
    fetch_commit_tree_from_r2,
    object_rel_path,
    parse_commit_file,
    parse_s3_uri,
    walk_local_commit_objects,
)

DELETE_BATCH_SIZE = 1000

DEFAULT_NEVER_PRUNE_REF_PREFIXES: tuple[str, ...] = (
    "runtime/org.freedesktop.Platform.GL.nvidia-",
    "runtime/org.freedesktop.Platform.GL32.nvidia-",
)


def load_never_prune_ref_prefixes(pins_path: Path | None = None) -> tuple[str, ...]:
    """Load permanent GC-protected ref prefixes from runtimes/pins.json, always keeping NVIDIA GL defaults."""
    prefixes: list[str] = list(DEFAULT_NEVER_PRUNE_REF_PREFIXES)
    candidate = pins_path or (Path(__file__).resolve().parent.parent / "runtimes" / "pins.json")
    if candidate.is_file():
        try:
            data = json.loads(candidate.read_text(encoding="utf-8"))
            configured = data.get("repo_rules", {}).get("gc_never_prune_ref_prefixes") or []
            for item in configured:
                if isinstance(item, str) and item and item not in prefixes:
                    prefixes.append(item)
        except Exception as exc:
            print(f"WARNING: Could not read gc_never_prune_ref_prefixes from {candidate}: {exc}", file=sys.stderr)
    return tuple(prefixes)


def is_never_prune_ref(ref: str, never_prune_prefixes: tuple[str, ...] = DEFAULT_NEVER_PRUNE_REF_PREFIXES) -> bool:
    """Return True if ref matches any permanent never-prune prefix (e.g. NVIDIA GL/GL32 extensions)."""
    return any(ref.startswith(prefix) for prefix in never_prune_prefixes)


def s3_env() -> dict[str, str]:
    env = os.environ.copy()
    env.setdefault("AWS_DEFAULT_REGION", "auto")
    return env


def list_r2_objects(bucket: str, prefix: str, endpoint_url: str) -> list[dict[str, object]]:
    """Paginate aws s3api list-objects-v2 and return [{Key, Size, LastModified}, ...]."""
    out: list[dict[str, object]] = []
    token: str | None = None
    env = s3_env()
    while True:
        cmd = [
            "aws", "s3api", "list-objects-v2",
            "--bucket", bucket,
            "--prefix", prefix,
            "--endpoint-url", endpoint_url,
            "--output", "json",
        ]
        if token:
            cmd.extend(["--continuation-token", token])
        res = subprocess.run(cmd, env=env, capture_output=True, text=True, check=True)
        payload = json.loads(res.stdout) if res.stdout.strip() else {}
        for item in payload.get("Contents") or []:
            out.append({
                "Key": str(item["Key"]),
                "Size": int(item.get("Size") or 0),
                "LastModified": str(item.get("LastModified") or ""),
            })
        if payload.get("IsTruncated") and payload.get("NextContinuationToken"):
            token = str(payload["NextContinuationToken"])
        else:
            break
    return out


def parse_iso_timestamp(ts: str) -> datetime | None:
    if not ts:
        return None
    norm = ts.strip()
    if norm.endswith("Z"):
        norm = norm[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(norm)
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def compute_reachable_from_local_metadata(
    meta_repo: Path,
    ref_heads: dict[str, str],
    prune_depth: int,
    appstream_depth: int = 1,
    never_prune_prefixes: tuple[str, ...] = DEFAULT_NEVER_PRUNE_REF_PREFIXES,
) -> tuple[set[str], set[str], set[str]]:
    """Walk kept commits using local .commit + .dirtree files only (no .filez needed).

    Refs matching never_prune_prefixes (e.g. NVIDIA GL/GL32 extensions) retain their entire
    parent commit chain regardless of prune_depth so older host drivers stay rollback-safe.

    Returns (reachable_object_rels, kept_head_commits, kept_all_commits).
    """
    reachable_objects: set[str] = set()
    kept_head_commits: set[str] = set(ref_heads.values())
    kept_all_commits: set[str] = set()

    for ref, head in sorted(ref_heads.items()):
        keep_full_chain = is_never_prune_ref(ref, never_prune_prefixes)
        depth_limit: int | None = None if keep_full_chain else max(
            1, appstream_depth if ref.startswith(("appstream/", "appstream2/")) else prune_depth
        )
        cur: str | None = head
        seen_chain: set[str] = set()
        steps = 0
        while cur and cur not in seen_chain:
            if depth_limit is not None and steps >= depth_limit:
                break
            commit_rel = object_rel_path(cur, "commit")
            commit_path = meta_repo / commit_rel
            if not commit_path.is_file():
                break
            seen_chain.add(cur)
            kept_all_commits.add(cur)
            objs = walk_local_commit_objects(meta_repo, cur)
            reachable_objects |= objs
            # Always keep commitmeta if present on R2 even if not downloaded locally
            reachable_objects.add(object_rel_path(cur, "commitmeta"))
            info = parse_commit_file(commit_path)
            cur = info.get("parent") if isinstance(info.get("parent"), str) else None
            steps += 1

    return reachable_objects, kept_head_commits, kept_all_commits


def compute_garbage_keys(
    all_keys: list[dict[str, object]],
    repo_prefix: str,
    reachable_objects: set[str],
    kept_head_commits: set[str],
    now: datetime,
    min_age_hours: float,
) -> tuple[list[dict[str, object]], list[dict[str, object]]]:
    """Classify R2 keys under objects/, deltas/, delta-indexes/ into (to_delete, skipped_too_young)."""
    prefix_slash = f"{repo_prefix}/" if repo_prefix else ""
    cutoff = now - timedelta(hours=min_age_hours)

    # Active delta directory prefixes (for from-empty deltas to current head commits)
    # and active delta-index paths. For incremental deltas (<from>-<to>), keep any delta
    # whose <to> suffix matches a kept head commit's base64 encoding.
    import base64
    head_b64_set = {
        base64.b64encode(bytes.fromhex(c)).decode("ascii").rstrip("=").replace("/", "_")
        for c in kept_head_commits
    }
    kept_delta_dirs = {delta_rel_dir(c) for c in kept_head_commits}
    kept_delta_indexes = {delta_index_rel_path(c) for c in kept_head_commits}

    def _is_reachable_delta_key(rel: str) -> bool:
        parts = rel.split("/")
        if len(parts) < 4 or parts[0] != "deltas":
            return True  # never touch unexpected paths
        delta_dir = f"deltas/{parts[1]}/{parts[2]}"
        if delta_dir in kept_delta_dirs:
            return True
        full_b64 = parts[1] + parts[2]
        if "-" in full_b64:
            _, to_b64 = full_b64.split("-", 1)
            if to_b64 in head_b64_set:
                return True
        return False

    to_delete: list[dict[str, object]] = []
    too_young: list[dict[str, object]] = []

    for item in all_keys:
        key = str(item["Key"])
        if prefix_slash and not key.startswith(prefix_slash):
            continue
        rel = key[len(prefix_slash):]
        is_reachable = True
        if rel.startswith("objects/"):
            is_reachable = rel in reachable_objects
        elif rel.startswith("deltas/"):
            is_reachable = _is_reachable_delta_key(rel)
        elif rel.startswith("delta-indexes/"):
            is_reachable = rel in kept_delta_indexes
        else:
            continue

        if is_reachable:
            continue

        lm = parse_iso_timestamp(str(item.get("LastModified") or ""))
        if lm is not None and lm > cutoff:
            too_young.append(item)
        else:
            to_delete.append(item)

    return to_delete, too_young


def delete_r2_keys(bucket: str, endpoint_url: str, keys: list[str]) -> int:
    env = s3_env()
    deleted = 0
    for i in range(0, len(keys), DELETE_BATCH_SIZE):
        batch = keys[i : i + DELETE_BATCH_SIZE]
        payload = {"Objects": [{"Key": k} for k in batch], "Quiet": True}
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as tf:
            json.dump(payload, tf)
            tf_path = tf.name
        try:
            subprocess.run(
                [
                    "aws", "s3api", "delete-objects",
                    "--bucket", bucket,
                    "--delete", f"file://{tf_path}",
                    "--endpoint-url", endpoint_url,
                ],
                env=env,
                check=True,
            )
            deleted += len(batch)
        finally:
            Path(tf_path).unlink(missing_ok=True)
    return deleted


def run_self_test() -> int:
    """Verify metadata-only GC identifies orphaned .filez & stale deltas without reading .filez."""
    with tempfile.TemporaryDirectory(prefix="flatport-gc-test-") as td:
        tmp = Path(td)
        repo = tmp / "repo"
        subprocess.run(["ostree", f"--repo={repo}", "init", "--mode=archive-z2"], check=True)

        # Commit v1, v2, v3 for an app; with prune_depth=2, v1's unique .filez + v1's delta must be GC'd
        revs: list[str] = []
        for idx in (1, 2, 3):
            t = tmp / f"tree-{idx}"
            (t / "files").mkdir(parents=True)
            (t / "files" / "app.bin").write_text(f"version-{idx}-payload\n", encoding="utf-8")
            (t / "metadata").write_text("[Application]\nname=org.example.GcTest\n", encoding="utf-8")
            rev = subprocess.check_output(
                ["ostree", f"--repo={repo}", "commit", "-b", "app/org.example.GcTest/x86_64/stable", str(t)],
                text=True,
            ).strip()
            revs.append(rev)
            subprocess.run(["ostree", f"--repo={repo}", "static-delta", "generate", "--empty", f"--to={rev}"], check=True)

        # Commit v1, v2, v3 for an NVIDIA GL extension ref; ALL 3 commits + objects MUST NEVER be pruned
        nvidia_ref = "runtime/org.freedesktop.Platform.GL.nvidia-620-85-02/x86_64/1.4"
        nvidia_revs: list[str] = []
        for idx in (1, 2, 3):
            t = tmp / f"nvidia-tree-{idx}"
            (t / "files").mkdir(parents=True)
            (t / "files" / "apply_extra").write_text(f"nvidia-extra-v{idx}\n", encoding="utf-8")
            (t / "metadata").write_text(
                "[Runtime]\nname=org.freedesktop.Platform.GL.nvidia-620-85-02\n",
                encoding="utf-8",
            )
            rev = subprocess.check_output(
                ["ostree", f"--repo={repo}", "commit", "-b", nvidia_ref, str(t)],
                text=True,
            ).strip()
            nvidia_revs.append(rev)
            subprocess.run(["ostree", f"--repo={repo}", "static-delta", "generate", "--empty", f"--to={rev}"], check=True)

        # Simulate R2 key inventory before deleting local .filez (proving GC never reads .filez!)
        now = datetime(2026, 12, 30, 12, 0, 0, tzinfo=timezone.utc)
        old_ts = (now - timedelta(hours=48)).strftime("%Y-%m-%dT%H:%M:%SZ")
        young_ts = (now - timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M:%SZ")

        all_items: list[dict[str, object]] = []
        for sub in ("objects", "deltas", "delta-indexes"):
            if (repo / sub).is_dir():
                for p in sorted((repo / sub).rglob("*")):
                    if p.is_file():
                        all_items.append({
                            "Key": f"repo/{p.relative_to(repo).as_posix()}",
                            "Size": p.stat().st_size,
                            "LastModified": old_ts,
                        })
        # Add one brand-new orphan object that must be spared by the 24h grace period
        young_orphan = "repo/objects/00/" + ("f" * 62) + ".filez"
        all_items.append({"Key": young_orphan, "Size": 1234, "LastModified": young_ts})

        # Delete ALL local .filez files to prove reachability walk needs zero .filez blobs!
        for p in list((repo / "objects").rglob("*.filez")):
            p.unlink()

        never_prune_prefixes = load_never_prune_ref_prefixes()
        ref_heads = {
            "app/org.example.GcTest/x86_64/stable": revs[-1],
            nvidia_ref: nvidia_revs[-1],
        }
        reachable, kept_heads, kept_commits = compute_reachable_from_local_metadata(
            repo,
            ref_heads,
            prune_depth=2,
            never_prune_prefixes=never_prune_prefixes,
        )
        assert kept_heads == {revs[2], nvidia_revs[2]}
        assert kept_commits == {revs[2], revs[1], nvidia_revs[2], nvidia_revs[1], nvidia_revs[0]}, (
            f"Expected app v3+v2 and ALL 3 nvidia commits kept, got {kept_commits}"
        )
        assert object_rel_path(revs[0], "commit") not in reachable, "v1 app commit should be unreachable"
        for idx, nv_rev in enumerate(nvidia_revs, start=1):
            assert object_rel_path(nv_rev, "commit") in reachable, f"NVIDIA commit v{idx} must never be pruned"

        to_delete, too_young = compute_garbage_keys(
            all_items, "repo", reachable, kept_heads, now=now, min_age_hours=24.0
        )
        del_keys = {str(x["Key"]) for x in to_delete}
        young_keys = {str(x["Key"]) for x in too_young}
        assert f"repo/{object_rel_path(revs[0], 'commit')}" in del_keys
        assert f"repo/{delta_rel_dir(revs[0])}/superblock" in del_keys
        assert f"repo/{delta_rel_dir(revs[1])}/superblock" in del_keys
        assert f"repo/{delta_rel_dir(revs[2])}/superblock" not in del_keys
        assert f"repo/{object_rel_path(revs[2], 'commit')}" not in del_keys
        assert f"repo/{object_rel_path(revs[1], 'commit')}" not in del_keys
        for idx, nv_rev in enumerate(nvidia_revs, start=1):
            assert f"repo/{object_rel_path(nv_rev, 'commit')}" not in del_keys, (
                f"NVIDIA commit v{idx} must never be flagged for deletion"
            )
        assert f"repo/{delta_rel_dir(nvidia_revs[2])}/superblock" not in del_keys
        assert young_orphan in young_keys and young_orphan not in del_keys
        print(f"Metadata-only R2 GC self-test passed cleanly ({len(del_keys)} garbage keys, {len(young_keys)} spared by grace window).")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Metadata-only garbage collection for Flatport R2 OSTree repo")
    parser.add_argument("--self-test", action="store_true", help="Run local metadata-only GC self-test")
    parser.add_argument("--r2-uri", default=os.environ.get("R2_OSTREE_URI", ""), help="s3://<bucket>/repo")
    parser.add_argument("--r2-endpoint", default=os.environ.get("R2_ENDPOINT_URL", ""), help="Cloudflare R2 endpoint URL")
    parser.add_argument("--prune-depth", type=int, default=2, help="Number of historical commits to retain per app/runtime ref")
    parser.add_argument("--min-age-hours", type=float, default=24.0, help="Grace period: never delete objects younger than this many hours")
    parser.add_argument("--max-delete-ratio", type=float, default=0.5, help="Safety brake: refuse to delete more than this fraction of objects unless --force")
    parser.add_argument("--dry-run", action="store_true", help="Report garbage keys without deleting anything")
    parser.add_argument("--force", action="store_true", help="Bypass --max-delete-ratio safety brake")
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()

    if not args.r2_uri or not args.r2_endpoint:
        parser.error("--r2-uri (or R2_OSTREE_URI) and --r2-endpoint (or R2_ENDPOINT_URL) are required")

    bucket, prefix = parse_s3_uri(args.r2_uri)
    r2 = R2Client(args.r2_uri, args.r2_endpoint)

    with tempfile.TemporaryDirectory(prefix="flatport-r2-gc-") as td:
        meta_repo = Path(td)
        refs_prefix = f"{prefix}/refs/heads/" if prefix else "refs/heads/"
        ref_items = list_r2_objects(bucket, refs_prefix, args.r2_endpoint)
        if not ref_items:
            raise RuntimeError(f"No refs found under s3://{bucket}/{refs_prefix}; aborting GC.")

        prefix_slash = f"{prefix}/" if prefix else ""
        ref_rels = [str(it["Key"])[len(prefix_slash):] for it in ref_items]
        r2.download_many(ref_rels, meta_repo, allow_404=False, max_workers=32)

        ref_heads: dict[str, str] = {}
        for rel in ref_rels:
            if not rel.startswith("refs/heads/"):
                continue
            ref_name = rel[len("refs/heads/"):]
            rev = (meta_repo / rel).read_text(encoding="utf-8").strip().lower()
            if len(rev) == 64:
                ref_heads[ref_name] = rev

        print(f"Loaded {len(ref_heads)} live refs from R2.", flush=True)

        never_prune_prefixes = load_never_prune_ref_prefixes()

        # Follow parent commit chains up to prune_depth (downloading ONLY .commit files first).
        # Never-prune refs (e.g. NVIDIA GL/GL32 extensions) retain their entire parent commit chain.
        commits_to_walk: set[str] = set()
        protected_refs = 0
        for ref, head in sorted(ref_heads.items()):
            keep_full_chain = is_never_prune_ref(ref, never_prune_prefixes)
            if keep_full_chain:
                protected_refs += 1
            depth_limit: int | None = None if keep_full_chain else (
                1 if ref.startswith(("appstream/", "appstream2/")) else max(1, args.prune_depth)
            )
            cur: str | None = head
            seen_chain: set[str] = set()
            steps = 0
            while cur and cur not in seen_chain:
                if depth_limit is not None and steps >= depth_limit:
                    break
                seen_chain.add(cur)
                c_rel = object_rel_path(cur, "commit")
                if not (meta_repo / c_rel).is_file():
                    ok = r2.get_object(c_rel, meta_repo / c_rel, allow_404=True)
                    if not ok:
                        break
                commits_to_walk.add(cur)
                info = parse_commit_file(meta_repo / c_rel)
                cur = info.get("parent") if isinstance(info.get("parent"), str) else None
                steps += 1

        if protected_refs:
            print(
                f"Protected {protected_refs} never-prune ref(s) matching {list(never_prune_prefixes)} (full commit history retained).",
                flush=True,
            )

        print(f"Fetching .dirtree metadata for {len(commits_to_walk)} kept commit(s) (0 .filez downloads)...", flush=True)
        fetch_commit_tree_from_r2(r2, meta_repo, sorted(commits_to_walk), include_filez=False, include_dirmeta=False, max_workers=32)

        reachable_objects, kept_heads, kept_commits = compute_reachable_from_local_metadata(
            meta_repo,
            ref_heads,
            prune_depth=args.prune_depth,
            never_prune_prefixes=never_prune_prefixes,
        )
        if not reachable_objects:
            raise RuntimeError("Computed empty reachable object set; refusing to delete anything.")

        print(
            f"Reachability walk complete: {len(kept_commits)} kept commits, {len(reachable_objects)} reachable object paths.",
            flush=True,
        )

        all_inventory: list[dict[str, object]] = []
        for sub in ("objects/", "deltas/", "delta-indexes/"):
            sub_prefix = f"{prefix}/{sub}" if prefix else sub
            all_inventory.extend(list_r2_objects(bucket, sub_prefix, args.r2_endpoint))

        now = datetime.now(timezone.utc)
        to_delete, too_young = compute_garbage_keys(
            all_inventory,
            prefix,
            reachable_objects,
            kept_heads,
            now=now,
            min_age_hours=args.min_age_hours,
        )

        total_bytes = sum(int(it.get("Size") or 0) for it in to_delete)
        ratio = (len(to_delete) / len(all_inventory)) if all_inventory else 0.0
        print(
            f"Inventory: {len(all_inventory)} total keys | "
            f"{len(to_delete)} garbage keys ({total_bytes / (1024 * 1024):.1f} MiB, {ratio:.1%}) | "
            f"{len(too_young)} spared by {args.min_age_hours}h grace window.",
            flush=True,
        )

        if not to_delete:
            print("Repository is already clean; nothing to delete.")
            return 0

        if ratio > args.max_delete_ratio and not args.force:
            raise RuntimeError(
                f"Safety brake triggered: GC wants to delete {ratio:.1%} of inventory (> {args.max_delete_ratio:.0%}). "
                f"Re-run with --dry-run to inspect or --force to proceed."
            )

        if args.dry_run:
            print("Dry run enabled; sample keys that would be deleted:")
            for item in to_delete[:25]:
                print(f"  {item['Key']} ({item['Size']} bytes, {item['LastModified']})")
            return 0

        deleted = delete_r2_keys(bucket, args.r2_endpoint, [str(it["Key"]) for it in to_delete])
        print(f"Deleted {deleted} unreachable object/delta keys ({total_bytes / (1024 * 1024):.1f} MiB reclaimed).", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
