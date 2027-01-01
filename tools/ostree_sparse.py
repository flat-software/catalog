#!/usr/bin/env python3
"""Shared OSTree GVariant metadata & Cloudflare R2 SigV4 helpers for sparse publish & GC.

Zero external Python packages beyond stdlib + PyGObject GLib (bundled in Flatpak builder images).
"""

from __future__ import annotations

import base64
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
import hashlib
import hmac
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

try:
    import gi
    gi.require_version("GLib", "2.0")
    from gi.repository import GLib
except Exception:  # pragma: no cover - fallback only outside Flatpak container
    GLib = None

# OSTree GVariant schemas (libostree ostree-core.h):
# Commit:  (a{sv}aya(say)sstayay)
#   0: metadata a{sv}
#   1: parent ay (32 bytes or empty)
#   2: related a(say)
#   3: subject s
#   4: body s
#   5: timestamp t (big-endian uint64)
#   6: root contents (.dirtree) ay (32 bytes)
#   7: root metadata (.dirmeta) ay (32 bytes)
# Dirtree: (a(say)a(sayay))
#   0: files a(filename, filez_csum)
#   1: dirs  a(dirname, dirtree_csum, dirmeta_csum)
# Summary: (a(s(taya{sv}))a{sv})
COMMIT_VARIANT_TYPE = "(a{sv}aya(say)sstayay)"
DIRTREE_VARIANT_TYPE = "(a(say)a(sayay))"
SUMMARY_VARIANT_TYPE = "(a(s(taya{sv}))a{sv})"

EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
SIGV4_PUT_MAX_BYTES = 64 * 1024 * 1024  # Delegate huge files (>64 MiB) to aws s3 cp multipart


def _require_glib():
    if GLib is None:
        raise RuntimeError("PyGObject GLib (gi.repository.GLib) is required for sparse OSTree parsing")
    return GLib


def object_rel_path(checksum: str, obj_type: str) -> str:
    return f"objects/{checksum[:2]}/{checksum[2:]}.{obj_type}"


def delta_rel_dir(delta_key: str) -> str:
    """Convert an OSTree summary static-delta key (<to> or <from>-<to> hex) to deltas/xx/rest."""
    def _enc(hex_hash: str) -> str:
        return base64.b64encode(bytes.fromhex(hex_hash)).decode("ascii").rstrip("=").replace("/", "_")

    if "-" in delta_key:
        from_h, to_h = delta_key.split("-", 1)
        encoded = f"{_enc(from_h)}-{_enc(to_h)}"
    else:
        encoded = _enc(delta_key)
    return f"deltas/{encoded[:2]}/{encoded[2:]}"


def delta_index_rel_path(to_commit_hex: str) -> str:
    encoded = base64.b64encode(bytes.fromhex(to_commit_hex)).decode("ascii").rstrip("=").replace("/", "_")
    return f"delta-indexes/{encoded[:2]}/{encoded[2:]}.index"


def parse_commit_bytes(raw: bytes) -> dict[str, object]:
    """Parse an OSTree .commit object into parent, root dirtree/dirmeta checksums, and metadata."""
    glib = _require_glib()
    v = glib.Variant.new_from_bytes(glib.VariantType.new(COMMIT_VARIANT_TYPE), glib.Bytes.new(raw), False)
    meta_v = v.get_child_value(0)
    parent_bytes = bytes(v.get_child_value(1).unpack())
    root_contents = bytes(v.get_child_value(6).unpack()).hex()
    root_metadata = bytes(v.get_child_value(7).unpack()).hex()

    extra_data_raw = ""
    meta_dict = meta_v.unpack()
    if "xa.extra-data" in meta_dict:
        # Stable string representation for content-tree fingerprinting
        for i in range(meta_v.n_children()):
            entry = meta_v.get_child_value(i)
            if entry.get_child_value(0).get_string() == "xa.extra-data":
                extra_data_raw = entry.get_child_value(1).get_variant().print_(True)
                break

    return {
        "parent": parent_bytes.hex() if len(parent_bytes) == 32 else None,
        "root_dirtree": root_contents,
        "root_dirmeta": root_metadata,
        "extra_data": extra_data_raw,
        "metadata": meta_dict,
    }


def parse_commit_file(commit_path: Path) -> dict[str, object]:
    return parse_commit_bytes(commit_path.read_bytes())


def parse_dirtree_bytes(raw: bytes) -> tuple[list[str], list[tuple[str, str]]]:
    """Parse an OSTree .dirtree object -> (filez_checksums, [(sub_dirtree_csum, sub_dirmeta_csum), ...])."""
    glib = _require_glib()
    v = glib.Variant.new_from_bytes(glib.VariantType.new(DIRTREE_VARIANT_TYPE), glib.Bytes.new(raw), False)
    files_v = v.get_child_value(0)
    dirs_v = v.get_child_value(1)

    filez: list[str] = []
    for i in range(files_v.n_children()):
        entry = files_v.get_child_value(i)
        filez.append(bytes(entry.get_child_value(1).unpack()).hex())

    subdirs: list[tuple[str, str]] = []
    for i in range(dirs_v.n_children()):
        entry = dirs_v.get_child_value(i)
        dt_csum = bytes(entry.get_child_value(1).unpack()).hex()
        dm_csum = bytes(entry.get_child_value(2).unpack()).hex()
        subdirs.append((dt_csum, dm_csum))

    return filez, subdirs


def parse_dirtree_file(dirtree_path: Path) -> tuple[list[str], list[tuple[str, str]]]:
    return parse_dirtree_bytes(dirtree_path.read_bytes())


def read_summary_delta_keys(summary_path: Path) -> list[str]:
    """Read all static delta keys advertised in an OSTree summary file."""
    if not summary_path.is_file():
        return []
    glib = _require_glib()
    v = glib.Variant.new_from_bytes(
        glib.VariantType.new(SUMMARY_VARIANT_TYPE),
        glib.Bytes.new(summary_path.read_bytes()),
        False,
    )
    ext = v.get_child_value(1).unpack()
    deltas = ext.get("ostree.static-deltas")
    if not isinstance(deltas, dict):
        return []
    return sorted(str(k) for k in deltas.keys())


def read_summary_collection_id(summary_path: Path) -> str | None:
    """Read ostree.summary.collection-id from an OSTree summary file, if present."""
    if not summary_path.is_file():
        return None
    glib = _require_glib()
    v = glib.Variant.new_from_bytes(
        glib.VariantType.new(SUMMARY_VARIANT_TYPE),
        glib.Bytes.new(summary_path.read_bytes()),
        False,
    )
    ext = v.get_child_value(1).unpack()
    val = ext.get("ostree.summary.collection-id")
    return str(val) if isinstance(val, str) and val else None


def walk_local_commit_objects(repo_dir: Path, commit_hex: str) -> set[str]:
    """Walk a locally present commit and return all referenced relative object paths."""
    commit_rel = object_rel_path(commit_hex, "commit")
    commit_path = repo_dir / commit_rel
    if not commit_path.is_file():
        raise FileNotFoundError(f"Missing commit object: {commit_rel}")

    objs: set[str] = {commit_rel}
    cm_rel = object_rel_path(commit_hex, "commitmeta")
    if (repo_dir / cm_rel).is_file():
        objs.add(cm_rel)

    info = parse_commit_file(commit_path)
    root_dt = str(info["root_dirtree"])
    root_dm = str(info["root_dirmeta"])
    objs.add(object_rel_path(root_dm, "dirmeta"))

    queue = [root_dt]
    seen_dt: set[str] = set()
    while queue:
        dt = queue.pop()
        if dt in seen_dt:
            continue
        seen_dt.add(dt)
        dt_rel = object_rel_path(dt, "dirtree")
        dt_path = repo_dir / dt_rel
        if not dt_path.is_file():
            raise FileNotFoundError(f"Missing dirtree object: {dt_rel}")
        objs.add(dt_rel)
        filez, subdirs = parse_dirtree_file(dt_path)
        for f_csum in filez:
            objs.add(object_rel_path(f_csum, "filez"))
        for sub_dt, sub_dm in subdirs:
            objs.add(object_rel_path(sub_dm, "dirmeta"))
            if sub_dt not in seen_dt:
                queue.append(sub_dt)

    return objs


def parse_s3_uri(r2_uri: str) -> tuple[str, str]:
    """Parse s3://<bucket>/<prefix> -> (bucket, prefix_without_slashes)."""
    if not r2_uri.startswith("s3://"):
        raise ValueError(f"Expected s3:// URI, got: {r2_uri}")
    rest = r2_uri[len("s3://"):].strip("/")
    if "/" in rest:
        bucket, prefix = rest.split("/", 1)
    else:
        bucket, prefix = rest, ""
    return bucket, prefix.strip("/")


class R2Client:
    """Minimal stdlib AWS SigV4 HTTP client for Cloudflare R2 direct key GET/PUT."""

    def __init__(
        self,
        r2_uri: str,
        endpoint_url: str,
        access_key: str | None = None,
        secret_key: str | None = None,
        region: str = "auto",
    ) -> None:
        self.r2_uri = r2_uri.rstrip("/")
        self.bucket, self.prefix = parse_s3_uri(r2_uri)
        self.endpoint_url = endpoint_url.rstrip("/")
        parsed = urllib.parse.urlparse(self.endpoint_url)
        self.scheme = parsed.scheme or "https"
        self.host = parsed.netloc
        self.access_key = access_key if access_key is not None else os.environ.get("AWS_ACCESS_KEY_ID", "")
        self.secret_key = secret_key if secret_key is not None else os.environ.get("AWS_SECRET_ACCESS_KEY", "")
        self.region = region

    def _full_key(self, rel_path: str) -> str:
        clean = rel_path.lstrip("/")
        return f"{self.prefix}/{clean}" if self.prefix else clean

    def _sign_headers(
        self,
        method: str,
        rel_path: str,
        payload_hash: str,
        extra_headers: dict[str, str] | None = None,
    ) -> tuple[str, dict[str, str]]:
        full_key = self._full_key(rel_path)
        canonical_uri = urllib.parse.quote(f"/{self.bucket}/{full_key}", safe="/-_.~")
        now = datetime.now(timezone.utc)
        amz_date = now.strftime("%Y%m%dT%H%M%SZ")
        date_stamp = now.strftime("%Y%m%d")

        headers: dict[str, str] = {
            "host": self.host,
            "x-amz-content-sha256": payload_hash,
            "x-amz-date": amz_date,
        }
        if extra_headers:
            for k, v in extra_headers.items():
                headers[k.lower()] = v

        sorted_keys = sorted(headers.keys())
        canonical_headers = "".join(f"{k}:{headers[k].strip()}\n" for k in sorted_keys)
        signed_headers = ";".join(sorted_keys)
        canonical_request = "\n".join([
            method,
            canonical_uri,
            "",
            canonical_headers,
            signed_headers,
            payload_hash,
        ])
        credential_scope = f"{date_stamp}/{self.region}/s3/aws4_request"
        string_to_sign = "\n".join([
            "AWS4-HMAC-SHA256",
            amz_date,
            credential_scope,
            hashlib.sha256(canonical_request.encode("utf-8")).hexdigest(),
        ])

        def _hmac(key: bytes, msg: str) -> bytes:
            return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()

        k_date = _hmac(f"AWS4{self.secret_key}".encode("utf-8"), date_stamp)
        k_region = _hmac(k_date, self.region)
        k_service = _hmac(k_region, "s3")
        k_signing = _hmac(k_service, "aws4_request")
        signature = hmac.new(k_signing, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()

        req_headers = {k: v for k, v in headers.items() if k != "host"}
        req_headers["Authorization"] = (
            f"AWS4-HMAC-SHA256 Credential={self.access_key}/{credential_scope}, "
            f"SignedHeaders={signed_headers}, Signature={signature}"
        )
        url = f"{self.scheme}://{self.host}{canonical_uri}"
        return url, req_headers

    def get_object(self, rel_path: str, dest_path: Path, allow_404: bool = False, attempts: int = 4) -> bool:
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        for attempt in range(1, attempts + 1):
            url, req_headers = self._sign_headers("GET", rel_path, EMPTY_SHA256)
            req = urllib.request.Request(url, headers=req_headers, method="GET")
            try:
                with urllib.request.urlopen(req, timeout=120) as resp:
                    tmp = dest_path.with_name(f".{dest_path.name}.tmp.{os.getpid()}")
                    try:
                        with tmp.open("wb") as out:
                            shutil.copyfileobj(resp, out, length=512 * 1024)
                        os.replace(tmp, dest_path)
                    finally:
                        tmp.unlink(missing_ok=True)
                return True
            except urllib.error.HTTPError as exc:
                if exc.code == 404 and allow_404:
                    return False
                if attempt == attempts:
                    raise RuntimeError(f"R2 GET {rel_path} failed (HTTP {exc.code}): {exc.reason}") from exc
                time.sleep(min(2 * attempt, 10))
            except Exception as exc:
                if attempt == attempts:
                    raise RuntimeError(f"R2 GET {rel_path} failed: {exc}") from exc
                time.sleep(min(2 * attempt, 10))
        return False

    def put_object(
        self,
        src_path: Path,
        rel_path: str,
        cache_control: str = "public, max-age=31536000, immutable",
        content_type: str | None = None,
        attempts: int = 4,
    ) -> None:
        size = src_path.stat().st_size
        if size > SIGV4_PUT_MAX_BYTES:
            env = os.environ.copy()
            env.setdefault("AWS_DEFAULT_REGION", self.region)
            cmd = [
                "aws", "s3", "cp",
                str(src_path),
                f"{self.r2_uri}/{rel_path.lstrip('/')}",
                "--endpoint-url", self.endpoint_url,
                "--no-progress",
                "--cache-control", cache_control,
            ]
            if content_type:
                cmd.extend(["--content-type", content_type])
            for attempt in range(1, attempts + 1):
                res = subprocess.run(cmd, env=env)
                if res.returncode == 0:
                    return
                if attempt == attempts:
                    raise subprocess.CalledProcessError(res.returncode, cmd)
                time.sleep(5 * attempt)
            return

        data = src_path.read_bytes()
        payload_hash = hashlib.sha256(data).hexdigest()
        extra: dict[str, str] = {"cache-control": cache_control}
        if content_type:
            extra["content-type"] = content_type

        for attempt in range(1, attempts + 1):
            url, req_headers = self._sign_headers("PUT", rel_path, payload_hash, extra_headers=extra)
            req_headers["content-length"] = str(len(data))
            req = urllib.request.Request(url, data=data, headers=req_headers, method="PUT")
            try:
                with urllib.request.urlopen(req, timeout=180) as resp:
                    resp.read()
                return
            except Exception as exc:
                if attempt == attempts:
                    raise RuntimeError(f"R2 PUT {rel_path} failed: {exc}") from exc
                time.sleep(min(2 * attempt, 10))

    def download_many(
        self,
        rel_paths: list[str],
        dest_root: Path,
        allow_404: bool = False,
        max_workers: int = 32,
        skip_existing: bool = True,
    ) -> set[str]:
        unique = sorted({p.lstrip("/") for p in rel_paths if p})
        todo = [p for p in unique if not (skip_existing and (dest_root / p).is_file())]
        downloaded: set[str] = {p for p in unique if p not in set(todo)}
        if not todo:
            return downloaded

        def _worker(rel: str) -> tuple[str, bool]:
            ok = self.get_object(rel, dest_root / rel, allow_404=allow_404)
            return rel, ok

        with ThreadPoolExecutor(max_workers=min(max_workers, len(todo))) as pool:
            futs = [pool.submit(_worker, rel) for rel in todo]
            for fut in as_completed(futs):
                rel, ok = fut.result()
                if ok:
                    downloaded.add(rel)
        return downloaded

    def upload_many(
        self,
        rel_paths: list[str],
        src_root: Path,
        cache_control: str = "public, max-age=31536000, immutable",
        content_type: str | None = None,
        max_workers: int = 32,
    ) -> int:
        unique = sorted({p.lstrip("/") for p in rel_paths if (src_root / p.lstrip("/")).is_file()})
        if not unique:
            return 0

        def _worker(rel: str) -> None:
            self.put_object(src_root / rel, rel, cache_control=cache_control, content_type=content_type)

        with ThreadPoolExecutor(max_workers=min(max_workers, len(unique))) as pool:
            futs = [pool.submit(_worker, rel) for rel in unique]
            for fut in as_completed(futs):
                fut.result()
        return len(unique)


def fetch_commit_tree_from_r2(
    r2: R2Client,
    state_repo: Path,
    commit_hexes: list[str],
    include_filez: bool = True,
    include_dirmeta: bool = True,
    max_workers: int = 32,
) -> set[str]:
    """Download all metadata (and optionally .dirmeta / .filez) objects reachable from commit_hexes directly from R2."""
    downloaded: set[str] = set()
    commit_rels = [object_rel_path(c, "commit") for c in commit_hexes]
    downloaded |= r2.download_many(commit_rels, state_repo, allow_404=False, max_workers=max_workers)

    dirmeta_needed: set[str] = set()
    filez_needed: set[str] = set()
    pending_dt: set[str] = set()
    seen_dt: set[str] = set()

    for c in commit_hexes:
        info = parse_commit_file(state_repo / object_rel_path(c, "commit"))
        pending_dt.add(str(info["root_dirtree"]))
        if include_dirmeta:
            dirmeta_needed.add(object_rel_path(str(info["root_dirmeta"]), "dirmeta"))

    # Level-by-level BFS over .dirtree objects (batches all parallel R2 GETs per tree depth!)
    while pending_dt:
        batch = sorted(pending_dt - seen_dt)
        pending_dt.clear()
        if not batch:
            break
        seen_dt.update(batch)
        dt_rels = [object_rel_path(dt, "dirtree") for dt in batch]
        downloaded |= r2.download_many(dt_rels, state_repo, allow_404=False, max_workers=max_workers)
        for dt in batch:
            filez, subdirs = parse_dirtree_file(state_repo / object_rel_path(dt, "dirtree"))
            if include_filez:
                for f_csum in filez:
                    filez_needed.add(object_rel_path(f_csum, "filez"))
            for sub_dt, sub_dm in subdirs:
                if include_dirmeta:
                    dirmeta_needed.add(object_rel_path(sub_dm, "dirmeta"))
                if sub_dt not in seen_dt:
                    pending_dt.add(sub_dt)

    leaf_rels = sorted(dirmeta_needed | filez_needed)
    if leaf_rels:
        downloaded |= r2.download_many(leaf_rels, state_repo, allow_404=False, max_workers=max_workers)
    return downloaded
