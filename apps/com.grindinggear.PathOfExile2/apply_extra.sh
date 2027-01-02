#!/bin/bash
set -euo pipefail

# Unpack PathOfExile.exe directly from the official WiX Burn installer
# (Burn attached CAB -> MSI OLE compound file -> Core.cab -> GAMEEXE)
# using stdlib python3 + bsdtar shipped in org.freedesktop.Platform//26.08.
python3 - /app/extra/PathOfExile2Installer.exe /app/extra/PathOfExile.exe << 'PY'
import os
import shutil
import struct
import subprocess
import sys
import tempfile


def extract_largest_cab_from_msi(data: bytes) -> bytes:
    if data[:8] != b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
        raise RuntimeError("Embedded payload is not an OLE/MSI compound file")
    sector_shift = struct.unpack_from("<H", data, 30)[0]
    sector_size = 1 << sector_shift
    first_dir_sec = struct.unpack_from("<I", data, 48)[0]
    first_difat_sec = struct.unpack_from("<I", data, 68)[0]
    num_difat_sec = struct.unpack_from("<I", data, 72)[0]

    def sec_slice(sec_id: int) -> bytes:
        off = (sec_id + 1) * sector_size
        return data[off : off + sector_size]

    fat_secs = [x for x in struct.unpack_from("<109I", data, 76) if x < 0xFFFFFFFC]
    dsec = first_difat_sec
    for _ in range(num_difat_sec):
        if dsec >= 0xFFFFFFFC:
            break
        entries = struct.unpack(f"<{sector_size // 4}I", sec_slice(dsec))
        fat_secs.extend(x for x in entries[:-1] if x < 0xFFFFFFFC)
        dsec = entries[-1]

    fat = []
    for fs in fat_secs:
        fat.extend(struct.unpack(f"<{sector_size // 4}I", sec_slice(fs)))

    def read_chain(start_sec: int, size: int | None = None) -> bytes:
        out = bytearray()
        cur = start_sec
        while cur < 0xFFFFFFFC:
            out.extend(sec_slice(cur))
            cur = fat[cur]
        return bytes(out[:size] if size is not None else out)

    dir_bytes = read_chain(first_dir_sec)
    best = b""
    for off in range(0, len(dir_bytes), 128):
        entry = dir_bytes[off : off + 128]
        if len(entry) < 128:
            break
        if entry[66] != 2:
            continue
        start_sec = struct.unpack_from("<I", entry, 116)[0]
        stream_size = struct.unpack_from("<Q", entry, 120)[0]
        if sector_size == 512:
            stream_size &= 0xFFFFFFFF
        if stream_size < 1024 * 1024:
            continue
        if sec_slice(start_sec)[:8] == b"MSCF\x00\x00\x00\x00" and stream_size > len(best):
            best = read_chain(start_sec, stream_size)
    if not best:
        raise RuntimeError("No embedded Core.cab stream found in MSI")
    return best


installer_path, out_exe = sys.argv[1], sys.argv[2]
with open(installer_path, "rb") as fh:
    raw = fh.read()

pos = 0
cabs = []
while True:
    idx = raw.find(b"MSCF\x00\x00\x00\x00", pos)
    if idx == -1:
        break
    sz = int.from_bytes(raw[idx + 8 : idx + 12], "little")
    cabs.append((idx, sz))
    pos = idx + max(sz, 8)

if not cabs:
    raise RuntimeError("No attached Burn CAB container found in installer")

off, sz = cabs[-1]
with tempfile.TemporaryDirectory() as td:
    attached = os.path.join(td, "attached.cab")
    with open(attached, "wb") as fh:
        fh.write(raw[off : off + sz])
    subprocess.run(["bsdtar", "-xf", attached, "-C", td, "a0"], check=True)
    with open(os.path.join(td, "a0"), "rb") as fh:
        msi = fh.read()
    core_cab = extract_largest_cab_from_msi(msi)
    core_path = os.path.join(td, "Core.cab")
    with open(core_path, "wb") as fh:
        fh.write(core_cab)
    subprocess.run(["bsdtar", "-xf", core_path, "-C", td, "GAMEEXE"], check=True)
    shutil.move(os.path.join(td, "GAMEEXE"), out_exe)
PY

chmod 0644 /app/extra/PathOfExile.exe
rm -f /app/extra/PathOfExile2Installer.exe
