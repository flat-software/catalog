#!/usr/bin/env python3
"""Patch index.html <title> inside an Electron app.asar archive."""

import hashlib
import json
import re
import struct
import sys
from pathlib import Path


def shift_offsets(node: dict, after_offset: int, delta: int) -> None:
    for entry in node.get("files", {}).values():
        if "files" in entry:
            shift_offsets(entry, after_offset, delta)
        elif "offset" in entry:
            offset = int(entry["offset"])
            if offset > after_offset:
                entry["offset"] = str(offset + delta)


def update_integrity(entry: dict, data: bytes) -> None:
    integrity = entry.get("integrity")
    if not integrity:
        return
    algo = integrity.get("algorithm", "SHA256").lower()
    block_size = integrity.get("blockSize", 4 * 1024 * 1024)
    integrity["hash"] = hashlib.new(algo, data).hexdigest()
    integrity["blocks"] = [
        hashlib.new(algo, data[i : i + block_size]).hexdigest()
        for i in range(0, max(len(data), 1), block_size)
    ]


def patch_asar(asar_path: Path, title: str) -> None:
    raw = asar_path.read_bytes()
    s0, s1, _s2, json_len = struct.unpack_from("<IIII", raw, 0)
    if s0 != 4:
        raise ValueError(f"Unexpected ASAR header pickle size: {s0}")

    header = json.loads(raw[16 : 16 + json_len].decode("utf-8"))
    data_start = 8 + s1
    body = raw[data_start:]

    entry = header["files"]["index.html"]
    old_offset = int(entry["offset"])
    old_size = entry["size"]
    old_content = body[old_offset : old_offset + old_size]

    new_content, count = re.subn(
        rb"<title>.*?</title>",
        f"<title>{title}</title>".encode("utf-8"),
        old_content,
        count=1,
    )
    if count != 1:
        raise RuntimeError("Could not find <title> tag in index.html")

    delta = len(new_content) - old_size
    entry["size"] = len(new_content)
    update_integrity(entry, new_content)
    if delta:
        shift_offsets(header, old_offset, delta)

    new_header_bytes = json.dumps(header, separators=(",", ":")).encode("utf-8")
    pad_len = (-len(new_header_bytes)) % 4
    aligned_len = len(new_header_bytes) + pad_len
    new_prefix = struct.pack(
        "<IIII",
        4,
        aligned_len + 8,
        aligned_len + 4,
        len(new_header_bytes),
    )

    new_body = body[:old_offset] + new_content + body[old_offset + old_size :]
    asar_path.write_bytes(new_prefix + new_header_bytes + (b"\x00" * pad_len) + new_body)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(f"Usage: {sys.argv[0]} <path/to/app.asar> <title>")
    patch_asar(Path(sys.argv[1]), sys.argv[2])
