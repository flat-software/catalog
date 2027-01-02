#!/usr/bin/env python3
"""Fetch per-app build provenance, audit reports, and package sizes from dl.flatport.org.

Reads `flatport-commit-map.json`, fetches each commit's `audit.json` in parallel,
deduplicates multiple commits per (app_id, arch) by choosing the latest `checked_at`,
extracts exact `installed_size` and `download_size` (in bytes, including `extra-data`
payloads) from the OSTree repo `summary` (`xa.cache`) with per-commit `.commit`
GVariant fallback, and writes a deterministic snapshot to `website/src/data/provenance.json`.
"""

from __future__ import annotations

import argparse
import configparser
import gzip
import http.client
import json
import ssl
import struct
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zlib
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_REPO_BASE_URL = "https://dl.flatport.org/repo"
DEFAULT_COMMIT_MAP_URL = f"{DEFAULT_REPO_BASE_URL}/flatport-commit-map.json"
DEFAULT_PROVENANCE_BASE_URL = "https://dl.flatport.org/provenance/commits"
DEFAULT_OUT = ROOT / "website" / "src" / "data" / "provenance.json"
ATTESTATIONS_URL = "https://github.com/flatport/catalog/attestations"
USER_AGENT = "flatport-catalog-sync/1.0"
ARCH_ORDER = ("x86_64", "aarch64")
_THREAD_LOCAL = threading.local()
_SSL_CONTEXT = ssl.create_default_context()

# Pure-Python GVariant decoder for OSTree summary and commit objects.
# Spec: https://docs.gtk.org/glib/gvariant-format-strings.html
_GV_FIXED_BASIC: dict[str, tuple[int, int, str]] = {
    "b": (1, 1, "?"),
    "y": (1, 1, "B"),
    "n": (2, 2, "<h"),
    "q": (2, 2, "<H"),
    "i": (4, 4, "<i"),
    "u": (4, 4, "<I"),
    "h": (4, 4, "<i"),
    "x": (8, 8, "<q"),
    "t": (8, 8, "<Q"),
    "d": (8, 8, "<d"),
}
_OSTREE_SUMMARY_SIG = "(a(s(taya{sv}))a{sv})"
_OSTREE_COMMIT_SIG = "(a{sv}aya(say)sstayay)"
_OSTREE_DIRTREE_SIG = "(a(say)a(sayay))"


def _gv_round_up(value: int, align: int) -> int:
    return (value + align - 1) & ~(align - 1)


def _gv_split_type(sig: str, idx: int = 0) -> tuple[str, int]:
    ch = sig[idx]
    if ch in _GV_FIXED_BASIC or ch in ("s", "o", "g", "v"):
        return sig[idx : idx + 1], idx + 1
    if ch in ("a", "m"):
        inner, nxt = _gv_split_type(sig, idx + 1)
        return ch + inner, nxt
    if ch == "(":
        cur = idx + 1
        while sig[cur] != ")":
            _, cur = _gv_split_type(sig, cur)
        return sig[idx : cur + 1], cur + 1
    if ch == "{":
        cur = idx + 1
        _, cur = _gv_split_type(sig, cur)
        _, cur = _gv_split_type(sig, cur)
        if sig[cur] != "}":
            raise ValueError(f"Unterminated dict entry in GVariant signature {sig!r}")
        return sig[idx : cur + 1], cur + 1
    raise ValueError(f"Unsupported GVariant type character {ch!r} in {sig!r}")


def _gv_tuple_children(sig: str) -> list[str]:
    children: list[str] = []
    cur = 1
    end = len(sig) - 1
    while cur < end:
        child, cur = _gv_split_type(sig, cur)
        children.append(child)
    return children


def _gv_type_info(sig: str) -> tuple[int, int | None]:
    """Return (alignment, fixed_size_or_None) for a GVariant type signature."""
    ch = sig[0]
    if ch in _GV_FIXED_BASIC:
        align, size, _ = _GV_FIXED_BASIC[ch]
        return align, size
    if ch in ("s", "o", "g"):
        return 1, None
    if ch == "v":
        return 8, None
    if ch in ("a", "m"):
        align, _ = _gv_type_info(sig[1:])
        return align, None
    if ch in ("(", "{"):
        children = _gv_tuple_children(sig)
        if not children:
            return 1, 1
        align = 1
        fixed = True
        pos = 0
        for child in children:
            ca, cs = _gv_type_info(child)
            if ca > align:
                align = ca
            if cs is None:
                fixed = False
            elif fixed:
                pos = _gv_round_up(pos, ca) + cs
        if fixed:
            return align, _gv_round_up(pos, align)
        return align, None
    raise ValueError(f"Unsupported GVariant signature {sig!r}")


def _gv_offset_size(length: int) -> int:
    if length <= 0xFF:
        return 1
    if length <= 0xFFFF:
        return 2
    if length <= 0xFFFFFFFF:
        return 4
    return 8


def _gv_read_offset(buf: memoryview, pos: int, osz: int) -> int:
    return int.from_bytes(buf[pos : pos + osz], "little")


def decode_gvariant(sig: str, raw: bytes | memoryview) -> object:
    """Decode a little-endian GVariant binary buffer according to `sig`."""
    buf = raw if isinstance(raw, memoryview) else memoryview(raw)
    ch = sig[0]
    if ch in _GV_FIXED_BASIC:
        _, size, fmt = _GV_FIXED_BASIC[ch]
        if len(buf) < size:
            raise ValueError(f"Truncated GVariant {sig!r}: need {size} bytes, got {len(buf)}")
        return struct.unpack(fmt, buf[:size])[0]
    if ch in ("s", "o", "g"):
        data = bytes(buf[:-1] if len(buf) > 0 and buf[-1] == 0 else buf)
        return data.decode("utf-8", errors="replace")
    if ch == "v":
        raw_bytes = bytes(buf)
        sep = raw_bytes.rfind(b"\x00")
        if sep < 0:
            raise ValueError("Invalid GVariant variant: missing NUL separator")
        inner_sig = raw_bytes[sep + 1 :].decode("ascii")
        return decode_gvariant(inner_sig, buf[:sep])
    if ch == "m":
        if len(buf) == 0:
            return None
        inner = sig[1:]
        _, fs = _gv_type_info(inner)
        return decode_gvariant(inner, buf if fs is not None else buf[:-1])
    if ch == "a":
        inner = sig[1:]
        if inner == "y":
            return bytes(buf)
        ia, ifs = _gv_type_info(inner)
        if len(buf) == 0:
            return {} if inner.startswith("{") else []
        items: list[object] = []
        if ifs is not None:
            if ifs > 0:
                count = len(buf) // ifs
                for i in range(count):
                    items.append(decode_gvariant(inner, buf[i * ifs : (i + 1) * ifs]))
        else:
            osz = _gv_offset_size(len(buf))
            if len(buf) < osz:
                raise ValueError("Truncated variable-width GVariant array")
            last_end = _gv_read_offset(buf, len(buf) - osz, osz)
            if last_end > len(buf) or (len(buf) - last_end) % osz != 0:
                raise ValueError(f"Corrupt GVariant array frame table (last_end={last_end}, len={len(buf)})")
            count = (len(buf) - last_end) // osz
            pos = 0
            for i in range(count):
                end = _gv_read_offset(buf, last_end + i * osz, osz)
                start = _gv_round_up(pos, ia)
                items.append(decode_gvariant(inner, buf[start:end]))
                pos = end
        if inner.startswith("{"):
            return dict(items)  # type: ignore[arg-type]
        return items
    if ch in ("(", "{"):
        children = _gv_tuple_children(sig)
        if not children:
            return ()
        n_children = len(children)
        child_infos = [_gv_type_info(child) for child in children]
        osz = _gv_offset_size(len(buf))
        var_non_last = sum(1 for i in range(n_children - 1) if child_infos[i][1] is None)
        end_of_data = len(buf) - var_non_last * osz
        offset_cursor = len(buf)
        pos = 0
        out: list[object] = []
        for i, (child, (ca, cs)) in enumerate(zip(children, child_infos)):
            pos = _gv_round_up(pos, ca)
            if cs is not None:
                out.append(decode_gvariant(child, buf[pos : pos + cs]))
                pos += cs
            else:
                if i == n_children - 1:
                    end = end_of_data
                else:
                    offset_cursor -= osz
                    end = _gv_read_offset(buf, offset_cursor, osz)
                out.append(decode_gvariant(child, buf[pos:end]))
                pos = end
        return tuple(out)
    raise ValueError(f"Unsupported GVariant signature {sig!r}")


def _ostree_be64(value: object) -> int | None:
    """Convert an OSTree/Flatpak big-endian uint64 stored in a GVariant `t` to host int."""
    if not isinstance(value, int) or isinstance(value, bool) or value < 0:
        return None
    try:
        return int.from_bytes(value.to_bytes(8, "little"), "big")
    except OverflowError:
        return None


def _extra_data_unaccounted_installed_bytes(metadata_ini: str) -> int:
    """Sum extra-data payload bytes not already counted in `xa.installed-size`.

    Flatpak's `xa.cache` adds each extra-data source's `size` into `download_size`,
    and only adds `installed-size` into `installed_size`. When `installed-size` is
    omitted (0), `xa.cache`'s `installed_size` only reflects the tiny OSTree wrapper,
    so we add the downloaded payload `size` as a realistic lower-bound disk footprint.
    """
    if "[Extra Data]" not in metadata_ini:
        return 0
    parser = configparser.RawConfigParser(strict=False)
    try:
        parser.read_string(metadata_ini)
    except configparser.Error:
        return 0
    if not parser.has_section("Extra Data"):
        return 0
    sec = parser["Extra Data"]
    extra_bytes = 0
    for key, raw_val in sec.items():
        if key == "size" or (key.startswith("size") and key[4:].isdigit()):
            suffix = key[4:]
            try:
                dl_size = int(raw_val.strip())
            except ValueError:
                continue
            raw_inst = sec.get(f"installed-size{suffix}", "0")
            try:
                inst_size = int(raw_inst.strip())
            except ValueError:
                inst_size = 0
            if inst_size <= 0 and dl_size > 0:
                extra_bytes += dl_size
    return extra_bytes


def parse_ostree_summary_sizes(
    summary_bytes: bytes,
) -> tuple[
    dict[str, tuple[int | None, int | None]],
    dict[tuple[str, str], tuple[int | None, int | None]],
    dict[str, list[str]],
]:
    """Extract (installed_size, download_size) maps and live published app arches from OSTree `summary`.

    Returns:
      - by_commit: commit_hash -> (installed_size, download_size)
      - by_app_arch: (app_id, arch) -> (installed_size, download_size) for `app/<id>/<arch>/stable`
      - published_apps: app_id -> sorted list of published arches for `app/<id>/<arch>/stable`
    """
    decoded = decode_gvariant(_OSTREE_SUMMARY_SIG, summary_bytes)
    if not isinstance(decoded, tuple) or len(decoded) != 2:
        raise ValueError("Unexpected OSTree summary GVariant shape")
    refs, meta = decoded
    if not isinstance(refs, list) or not isinstance(meta, dict):
        raise ValueError("Missing refs or metadata in OSTree summary")

    ref_to_commit: dict[str, str] = {}
    published_sets: dict[str, set[str]] = {}
    for entry in refs:
        if not isinstance(entry, tuple) or len(entry) != 2:
            continue
        ref_name, ref_val = entry
        if isinstance(ref_name, str) and isinstance(ref_val, tuple) and len(ref_val) >= 2:
            csum = ref_val[1]
            if isinstance(csum, (bytes, bytearray)) and len(csum) == 32:
                ref_to_commit[ref_name] = bytes(csum).hex()
            parts = ref_name.split("/")
            if len(parts) == 4 and parts[0] == "app" and parts[3] == "stable":
                published_sets.setdefault(parts[1], set()).add(parts[2])

    published_apps: dict[str, list[str]] = {}
    for app_id in sorted(published_sets):
        arch_set = published_sets[app_id]
        ordered = [a for a in ARCH_ORDER if a in arch_set]
        ordered.extend(sorted(a for a in arch_set if a not in ARCH_ORDER))
        published_apps[app_id] = ordered

    xa_cache = meta.get("xa.cache")
    if not isinstance(xa_cache, dict):
        raise ValueError("Missing 'xa.cache' metadata in OSTree summary")

    by_commit: dict[str, tuple[int | None, int | None]] = {}
    by_app_arch: dict[tuple[str, str], tuple[int | None, int | None]] = {}

    for ref_name, cache_val in xa_cache.items():
        if not isinstance(ref_name, str) or not ref_name.startswith("app/"):
            continue
        if not isinstance(cache_val, tuple) or len(cache_val) < 2:
            continue
        inst = _ostree_be64(cache_val[0])
        dl = _ostree_be64(cache_val[1])
        meta_ini = cache_val[2] if len(cache_val) > 2 and isinstance(cache_val[2], str) else ""
        if inst is not None:
            inst += _extra_data_unaccounted_installed_bytes(meta_ini)
        sizes = (
            inst if inst is not None and inst > 0 else None,
            dl if dl is not None and dl > 0 else None,
        )
        commit_hash = ref_to_commit.get(ref_name)
        if commit_hash:
            by_commit[commit_hash] = sizes
        parts = ref_name.split("/")
        if len(parts) == 4 and parts[0] == "app" and parts[3] == "stable":
            by_app_arch[(parts[1], parts[2])] = sizes

    return by_commit, by_app_arch, published_apps


def parse_ostree_commit_sizes(commit_bytes: bytes) -> tuple[int | None, int | None]:
    """Extract (installed_size, download_size) directly from an OSTree `.commit` GVariant."""
    decoded = decode_gvariant(_OSTREE_COMMIT_SIG, commit_bytes)
    if not isinstance(decoded, tuple) or not decoded or not isinstance(decoded[0], dict):
        raise ValueError("Unexpected OSTree commit GVariant shape")
    meta = decoded[0]

    inst = _ostree_be64(meta.get("xa.installed-size"))
    dl = _ostree_be64(meta.get("xa.download-size"))

    extra_sources = meta.get("xa.extra-data-sources")
    if isinstance(extra_sources, list):
        for source in extra_sources:
            if not isinstance(source, tuple) or len(source) < 3:
                continue
            ed_dl = _ostree_be64(source[1]) or 0
            ed_inst = _ostree_be64(source[2]) or 0
            if dl is not None and ed_dl > 0:
                dl += ed_dl
            if inst is not None:
                inst += ed_inst if ed_inst > 0 else ed_dl

    return (
        inst if inst is not None and inst > 0 else None,
        dl if dl is not None and dl > 0 else None,
    )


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


def _fetch_bytes_once(
    url: str,
    timeout: float,
    accept: str = "*/*",
) -> tuple[bytes | None, int | None, str | None, bool]:
    """Return (raw_bytes, status_code, error_message, retryable)."""
    headers = {
        "Accept": accept,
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
                return body, status, None, False
            else:
                retryable = status in (429, 500, 502, 503, 504)
                return None, status, f"HTTP {status} fetching {url}", retryable
        except (http.client.HTTPException, OSError, TimeoutError) as exc:
            _reset_keepalive_conn(parsed.hostname, parsed.port)
            return None, None, f"Failed to fetch {url}: {exc}", True

    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read(), getattr(resp, "status", 200), None, False
    except urllib.error.HTTPError as exc:
        retryable = exc.code in (429, 500, 502, 503, 504)
        return None, exc.code, f"HTTP {exc.code} fetching {url}", retryable
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        return None, None, f"Failed to fetch {url}: {exc}", True


def fetch_bytes(
    url: str,
    timeout: float = 15.0,
    retries: int = 2,
    accept: str = "*/*",
) -> tuple[bytes | None, int | None, str | None]:
    last_status: int | None = None
    last_err: str | None = None
    for attempt in range(retries + 1):
        data, status, err, retryable = _fetch_bytes_once(url, timeout=timeout, accept=accept)
        if err is None:
            return data, status, None
        last_status, last_err = status, err
        if not retryable or attempt >= retries:
            break
        time.sleep(0.5 * (attempt + 1))
    return None, last_status, last_err


def fetch_json(
    url: str,
    timeout: float = 15.0,
    retries: int = 2,
) -> tuple[object | None, int | None, str | None]:
    raw, status, err = fetch_bytes(url, timeout=timeout, retries=retries, accept="application/json")
    if err is not None or raw is None:
        return None, status, err
    try:
        return json.loads(raw.decode("utf-8")), status, None
    except ValueError as exc:
        return None, status, f"Invalid JSON from {url}: {exc}"


def fetch_commit_sizes(
    commit_hash: str,
    repo_base_url: str,
    timeout: float,
) -> tuple[tuple[int | None, int | None], str | None]:
    commit_url = f"{repo_base_url.rstrip('/')}/objects/{commit_hash[:2]}/{commit_hash[2:]}.commit"
    raw, _, err = fetch_bytes(commit_url, timeout=timeout)
    if err is not None or raw is None:
        return (None, None), err or f"Empty commit object from {commit_url}"
    try:
        return parse_ostree_commit_sizes(raw), None
    except ValueError as exc:
        return (None, None), f"Failed to decode commit {commit_hash[:12]}: {exc}"


def _decode_ostree_filez(raw: bytes, filename: str) -> bytes:
    """Extract file content bytes from an OSTree archive-z2 `.filez` object."""
    if len(raw) < 8:
        raise ValueError(f"Truncated OSTree .filez object ({len(raw)} bytes)")
    hdr_size = int.from_bytes(raw[:4], "big")
    pos = 8 + hdr_size
    if pos >= len(raw):
        raise ValueError(f"Invalid OSTree .filez header length ({hdr_size} >= {len(raw)})")
    compressed = raw[pos:]
    # OSTree archive-z2 stores raw deflate stream (wbits=-15); fall back to zlib header (15) if needed.
    try:
        payload = zlib.decompress(compressed, -15)
    except zlib.error:
        payload = zlib.decompress(compressed)
    if filename.endswith(".gz"):
        payload = gzip.decompress(payload)
    return payload


def fetch_live_appstream_versions(
    repo_base_url: str,
    timeout: float,
    known_app_ids: set[str] | None = None,
) -> tuple[dict[str, dict[str, str]], str | None]:
    """Read authoritative published app versions directly from live OSTree `appstream2/{arch}`."""
    base = repo_base_url.rstrip("/")
    versions: dict[str, dict[str, str]] = {}
    total_components = 0

    for arch in ARCH_ORDER:
        ref_url = f"{base}/refs/heads/appstream2/{arch}"
        ref_raw, status, err = fetch_bytes(ref_url, timeout=timeout)
        if err is not None or ref_raw is None:
            return {}, f"Failed to fetch appstream2/{arch} ref (status={status}): {err}"
        commit_hex = ref_raw.decode("utf-8", errors="replace").strip()
        if len(commit_hex) != 64:
            return {}, f"Invalid commit hash for appstream2/{arch}: {commit_hex!r}"

        commit_raw, _, err = fetch_bytes(f"{base}/objects/{commit_hex[:2]}/{commit_hex[2:]}.commit", timeout=timeout)
        if err is not None or commit_raw is None:
            return {}, f"Failed to fetch appstream2/{arch} commit {commit_hex[:12]}: {err}"
        try:
            commit_obj = decode_gvariant(_OSTREE_COMMIT_SIG, commit_raw)
            if not isinstance(commit_obj, tuple) or len(commit_obj) < 7 or not isinstance(commit_obj[6], bytes):
                raise ValueError("unexpected commit tuple shape")
            root_tree_hex = commit_obj[6].hex()
        except ValueError as exc:
            return {}, f"Failed to decode appstream2/{arch} commit {commit_hex[:12]}: {exc}"

        dirtree_raw, _, err = fetch_bytes(
            f"{base}/objects/{root_tree_hex[:2]}/{root_tree_hex[2:]}.dirtree",
            timeout=timeout,
        )
        if err is not None or dirtree_raw is None:
            return {}, f"Failed to fetch appstream2/{arch} dirtree {root_tree_hex[:12]}: {err}"
        try:
            dirtree = decode_gvariant(_OSTREE_DIRTREE_SIG, dirtree_raw)
            if not isinstance(dirtree, tuple) or len(dirtree) < 1 or not isinstance(dirtree[0], list):
                raise ValueError("unexpected dirtree tuple shape")
            files = dirtree[0]
        except ValueError as exc:
            return {}, f"Failed to decode appstream2/{arch} dirtree {root_tree_hex[:12]}: {exc}"

        appstream_entry: tuple[str, str] | None = None
        for entry in files:
            if not isinstance(entry, tuple) or len(entry) < 2:
                continue
            fname, fhash = entry[0], entry[1]
            if fname in ("appstream.xml", "appstream.xml.gz") and isinstance(fhash, bytes):
                appstream_entry = (fname, fhash.hex())
                if fname == "appstream.xml":
                    break
        if appstream_entry is None:
            return {}, f"appstream2/{arch} commit {commit_hex[:12]} has no appstream.xml(.gz)"

        fname, file_hex = appstream_entry
        filez_raw, _, err = fetch_bytes(f"{base}/objects/{file_hex[:2]}/{file_hex[2:]}.filez", timeout=timeout)
        if err is not None or filez_raw is None:
            return {}, f"Failed to fetch appstream2/{arch} {fname} ({file_hex[:12]}): {err}"
        try:
            xml_bytes = _decode_ostree_filez(filez_raw, fname)
            root = ET.fromstring(xml_bytes)
        except (ValueError, zlib.error, OSError, ET.ParseError) as exc:
            return {}, f"Failed to parse appstream2/{arch} {fname}: {exc}"

        arch_components = 0
        for comp in root.findall("component"):
            cid = (comp.findtext("id") or "").strip()
            if not cid:
                continue
            if known_app_ids is not None:
                if cid not in known_app_ids and cid.endswith(".desktop") and cid[:-8] in known_app_ids:
                    cid = cid[:-8]
            elif cid.endswith(".desktop.desktop"):
                cid = cid[:-8]
            arch_components += 1
            rel = comp.find("./releases/release")
            ver = (rel.attrib.get("version") or "").strip() if rel is not None else ""
            if ver:
                versions.setdefault(cid, {})[arch] = ver
        if arch_components == 0:
            return {}, f"appstream2/{arch} contains 0 AppStream components"
        total_components += arch_components

    if total_components == 0:
        return {}, "Live OSTree appstream2 contains 0 components"

    ordered_versions: dict[str, dict[str, str]] = {}
    for app_id in sorted(versions):
        arch_map = versions[app_id]
        ordered_arches = [a for a in ARCH_ORDER if a in arch_map]
        ordered_arches.extend(sorted(a for a in arch_map if a not in ARCH_ORDER))
        ordered_versions[app_id] = {a: arch_map[a] for a in ordered_arches}
    return ordered_versions, None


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
        "installed_size": None,
        "download_size": None,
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
        "--repo-base-url",
        default=DEFAULT_REPO_BASE_URL,
        help=f"Base URL for OSTree repo summary and commit objects (default: {DEFAULT_REPO_BASE_URL})",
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

    summary_by_commit: dict[str, tuple[int | None, int | None]] = {}
    summary_by_app_arch: dict[tuple[str, str], tuple[int | None, int | None]] = {}
    published_apps: dict[str, list[str]] = {}
    summary_url = f"{args.repo_base_url.rstrip('/')}/summary"
    summary_bytes, _, summary_err = fetch_bytes(summary_url, timeout=args.timeout)
    if summary_err is not None or summary_bytes is None:
        print(
            f"ERROR: {summary_err or f'Empty summary from {summary_url}'}; aborting without overwriting output.",
            file=sys.stderr,
        )
        return 1
    try:
        summary_by_commit, summary_by_app_arch, published_apps = parse_ostree_summary_sizes(summary_bytes)
    except ValueError as exc:
        print(
            f"ERROR: Failed to decode OSTree summary ({exc}); aborting without overwriting output.",
            file=sys.stderr,
        )
        return 1
    if not published_apps:
        print(
            f"ERROR: OSTree summary at {summary_url} contains 0 published app refs; aborting.",
            file=sys.stderr,
        )
        return 1

    apps_out: dict[str, dict[str, dict]] = {}
    total_arch_reports = 0
    sized_reports = 0
    fallback_targets: list[tuple[str, str, dict]] = []

    for app_id in sorted(per_app):
        arch_map = per_app[app_id]
        ordered_arches = [a for a in ARCH_ORDER if a in arch_map]
        ordered_arches.extend(sorted(a for a in arch_map if a not in ARCH_ORDER))
        apps_out[app_id] = {}
        for arch in ordered_arches:
            report = arch_map[arch]
            commit_hash = report["ostree_commit"]
            if commit_hash in summary_by_commit:
                inst_sz, dl_sz = summary_by_commit[commit_hash]
                report["installed_size"] = inst_sz
                report["download_size"] = dl_sz
                if inst_sz is not None or dl_sz is not None:
                    sized_reports += 1
            else:
                fallback_targets.append((app_id, arch, report))
            apps_out[app_id][arch] = report
            total_arch_reports += 1

    if fallback_targets:
        max_workers = max(1, args.workers)
        with ThreadPoolExecutor(max_workers=max_workers) as pool:
            future_map = {
                pool.submit(
                    fetch_commit_sizes,
                    report["ostree_commit"],
                    args.repo_base_url,
                    args.timeout,
                ): (app_id, arch, report)
                for app_id, arch, report in fallback_targets
            }
            for fut in as_completed(future_map):
                app_id, arch, report = future_map[fut]
                (inst_sz, dl_sz), size_err = fut.result()
                if size_err is not None:
                    print(f"WARN {app_id}/{arch}: {size_err}", file=sys.stderr)
                    if (app_id, arch) in summary_by_app_arch:
                        inst_sz, dl_sz = summary_by_app_arch[(app_id, arch)]
                report["installed_size"] = inst_sz
                report["download_size"] = dl_sz
                if inst_sz is not None or dl_sz is not None:
                    sized_reports += 1

    published_versions, appstream_err = fetch_live_appstream_versions(
        args.repo_base_url,
        timeout=args.timeout,
        known_app_ids=set(published_apps),
    )
    if appstream_err is not None or not published_versions:
        print(
            f"ERROR: {appstream_err or 'Empty published_versions from live appstream2'}; aborting without overwriting output.",
            file=sys.stderr,
        )
        return 1

    payload = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "published_apps": published_apps,
        "published_versions": published_versions,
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
            f"Wrote provenance for {len(apps_out)} app(s) ({len(published_apps)} live in OSTree repo, "
            f"{total_arch_reports} per-arch report(s), {sized_reports}/{total_arch_reports} sized; "
            f"{succeeded_commits}/{len(commit_items)} commit(s) fetched, {skipped_commits} skipped) -> {out_path}",
            file=sys.stderr,
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
