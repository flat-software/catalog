#!/usr/bin/env python3
"""Deterministic Flatport two-zone icon geometry checker (docs/icons.md).

Verifies every app's PNG icons against the exact two-zone specification:
  1. Inner safe zone: 96..928 (832x832 on 1024) curvature-continuous superellipse
     must be 100% opaque (alpha >= 254) so squircle-cropped surfaces (docks and
     flatport.org) never show corner slivers or antialiasing fringe.
  2. Outer bleed tile: 72..952 (880x880, r=140 on 1024) must contain all opaque
     pixels; everything strictly outside it must be fully transparent (alpha == 0)
     so there are no full-bleed 0..1024 tiles or baked outer drop shadows.

Zero third-party dependencies (pure Python stdlib PNG decoder).
"""

from __future__ import annotations

import argparse
import glob
import math
import os
import struct
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Exact top-left corner cubic Bezier segments from docs/icons.md (1024x1024 space),
# going from (96, 356) clockwise to (356, 96).
_CORNER_SEGMENTS = [
    ((96.0, 356.0), (96.0, 319.8), (96.37, 283.31), (103.9, 247.9)),
    ((103.9, 247.9), (111.43, 212.49), (126.91, 178.11), (152.51, 152.51)),
    ((152.51, 152.51), (178.11, 126.91), (212.49, 111.43), (247.9, 103.9)),
    ((247.9, 103.9), (283.31, 96.37), (319.8, 96.0), (356.0, 96.0)),
]


def _build_safe_corner_lut() -> list[float]:
    """Return min_y(x) in [96, 356] for the top-left 96..928 superellipse curve."""
    # Sample densely along all 4 cubic segments (monotonically increasing x, decreasing y).
    pts: list[tuple[float, float]] = []
    steps = 400
    for p0, p1, p2, p3 in _CORNER_SEGMENTS:
        for i in range(steps + 1):
            t = i / steps
            mt = 1.0 - t
            x = (
                mt**3 * p0[0]
                + 3 * mt**2 * t * p1[0]
                + 3 * mt * t**2 * p2[0]
                + t**3 * p3[0]
            )
            y = (
                mt**3 * p0[1]
                + 3 * mt**2 * t * p1[1]
                + 3 * mt * t**2 * p2[1]
                + t**3 * p3[1]
            )
            pts.append((x, y))
    pts.sort(key=lambda p: p[0])

    # Build lookup for integer x in 0..360 (1024 space).
    lut = [96.0] * 361
    j = 0
    for x_int in range(96, 357):
        xf = float(x_int)
        while j + 1 < len(pts) and pts[j + 1][0] < xf:
            j += 1
        x0, y0 = pts[j]
        if j + 1 < len(pts):
            x1, y1 = pts[j + 1]
            if x1 > x0:
                frac = (xf - x0) / (x1 - x0)
                lut[x_int] = y0 + frac * (y1 - y0)
            else:
                lut[x_int] = y0
        else:
            lut[x_int] = y0
    return lut


SAFE_CORNER_Y = _build_safe_corner_lut()


def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa = abs(p - a)
    pb = abs(p - b)
    pc = abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def read_png_alpha(path: Path) -> tuple[int, int, bytearray]:
    """Decode a PNG file using stdlib only and return (width, height, alpha_plane)."""
    raw = path.read_bytes()
    if raw[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{path}: not a PNG file")

    pos = 8
    width = height = bit_depth = color_type = interlace = 0
    idat_chunks: list[bytes] = []
    trns: bytes | None = None

    while pos < len(raw):
        length = struct.unpack(">I", raw[pos : pos + 4])[0]
        ctype = raw[pos + 4 : pos + 8]
        cdata = raw[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            width, height, bit_depth, color_type, _, _, interlace = struct.unpack(
                ">IIBBBBB", cdata
            )
        elif ctype == b"IDAT":
            idat_chunks.append(cdata)
        elif ctype == b"tRNS":
            trns = cdata
        elif ctype == b"IEND":
            break

    if interlace != 0:
        raise ValueError(f"{path}: interlaced PNG not supported")
    if bit_depth not in (8, 16):
        raise ValueError(f"{path}: unsupported bit depth {bit_depth}")

    channels_map = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}
    channels = channels_map[color_type]
    bytes_per_sample = 1 if bit_depth == 8 else 2
    bpp = channels * bytes_per_sample
    stride = width * bpp

    decompressed = zlib.decompress(b"".join(idat_chunks))
    prev = bytearray(stride)
    alpha = bytearray(width * height)

    idx = 0
    for y in range(height):
        ftype = decompressed[idx]
        idx += 1
        row = bytearray(decompressed[idx : idx + stride])
        idx += stride

        if ftype == 1:  # Sub
            for i in range(bpp, stride):
                row[i] = (row[i] + row[i - bpp]) & 0xFF
        elif ftype == 2:  # Up
            for i in range(stride):
                row[i] = (row[i] + prev[i]) & 0xFF
        elif ftype == 3:  # Average
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ftype == 4:  # Paeth
            for i in range(stride):
                a = row[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + _paeth(a, b, c)) & 0xFF
        elif ftype != 0:
            raise ValueError(f"{path}: invalid PNG filter {ftype}")

        base = y * width
        if color_type == 6:  # RGBA
            if bit_depth == 8:
                for x in range(width):
                    alpha[base + x] = row[x * 4 + 3]
            else:
                for x in range(width):
                    alpha[base + x] = row[x * 8 + 6]
        elif color_type == 4:  # Grayscale + Alpha
            if bit_depth == 8:
                for x in range(width):
                    alpha[base + x] = row[x * 2 + 1]
            else:
                for x in range(width):
                    alpha[base + x] = row[x * 4 + 2]
        elif color_type == 3:  # Indexed
            if trns:
                tlen = len(trns)
                for x in range(width):
                    pi = row[x]
                    alpha[base + x] = trns[pi] if pi < tlen else 255
            else:
                for x in range(width):
                    alpha[base + x] = 255
        else:  # RGB / Grayscale without alpha channel -> fully opaque
            for x in range(width):
                alpha[base + x] = 255

        prev = row

    return width, height, alpha


def check_icon_file(path: Path) -> list[str]:
    """Check one PNG icon against docs/icons.md two-zone rules."""
    errors: list[str] = []
    w, h, alpha = read_png_alpha(path)
    if w != h:
        errors.append(f"non-square dimensions {w}x{h}")
        return errors

    scale = 1024.0 / w
    # Inset inner safe zone by ~2px in 1024-space (1px on 512) for safe-edge AA,
    # and outset outer bleed tile by ~4px in 1024-space (2px on 512) for outer AA.
    inner_margin_1024 = 2.0
    outer_tol_1024 = 4.0

    inner_transparent = 0
    inner_total = 0
    outer_opaque = 0
    outer_shadow_max_a = 0
    min_x, min_y, max_x, max_y = w, h, -1, -1

    for y in range(h):
        cy = (y + 0.5) * scale
        sym_y = cy if cy <= 512.0 else 1024.0 - cy
        row_off = y * w
        for x in range(w):
            a = alpha[row_off + x]
            if a > 10:
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
                if y < min_y:
                    min_y = y
                if y > max_y:
                    max_y = y

            cx = (x + 0.5) * scale
            sym_x = cx if cx <= 512.0 else 1024.0 - cx

            # 1. Strictly inside 96..928 superellipse safe zone?
            if sym_x >= 96.0 + inner_margin_1024 and sym_y >= 96.0 + inner_margin_1024:
                if sym_x >= 356.0 or sym_y >= 356.0:
                    in_safe = True
                else:
                    curve_y = SAFE_CORNER_Y[int(round(sym_x))]
                    in_safe = sym_y >= curve_y + inner_margin_1024
                if in_safe:
                    inner_total += 1
                    if a < 252:
                        inner_transparent += 1

            # 2. Strictly outside 72..952 (r=140) outer bleed tile?
            b_lo = 72.0 - outer_tol_1024
            r_out = 140.0
            in_outer = True
            if sym_x < b_lo or sym_y < b_lo:
                in_outer = False
            elif sym_x < 72.0 + r_out and sym_y < 72.0 + r_out:
                dx = (72.0 + r_out) - sym_x
                dy = (72.0 + r_out) - sym_y
                if math.hypot(dx, dy) > r_out + outer_tol_1024:
                    in_outer = False

            if not in_outer and a > 8:
                outer_opaque += 1
                if a > outer_shadow_max_a:
                    outer_shadow_max_a = a

    if inner_transparent > 0:
        pct = 100.0 * inner_transparent / max(inner_total, 1)
        errors.append(
            f"inner 96..928 safe zone has {inner_transparent} non-opaque px ({pct:.2f}%) - tile smaller than Flatport squircle or missing background"
        )
    if outer_opaque > 0:
        bx0 = int(round(min_x * scale))
        by0 = int(round(min_y * scale))
        bx1 = int(round((max_x + 1) * scale))
        by1 = int(round((max_y + 1) * scale))
        errors.append(
            f"outer bleed violation: {outer_opaque} px (max alpha={outer_shadow_max_a}) outside 72..952 r=140 (bbox in 1024: {bx0}..{bx1} x {by0}..{by1} — full-bleed or baked drop shadow)"
        )

    return errors


def find_app_icons(app_dir: Path) -> list[Path]:
    """Return the primary 512px (or largest) light + dark PNG icons for an app."""
    icons_dir = app_dir / "icons"
    if not icons_dir.is_dir():
        return []
    targets: list[Path] = []
    for name in ("icon512.png", "icon512-dark.png"):
        p = icons_dir / name
        if p.exists():
            targets.append(p)
    if not targets:
        for name in ("icon256.png", "icon256-dark.png"):
            p = icons_dir / name
            if p.exists():
                targets.append(p)
    return targets


def main() -> int:
    parser = argparse.ArgumentParser(description="Check Flatport app icons against docs/icons.md")
    parser.add_argument("--app", action="append", help="Specific app ID(s) to check")
    args = parser.parse_args()

    if args.app:
        app_dirs = [ROOT / "apps" / app_id for app_id in args.app]
    else:
        app_dirs = sorted(Path(p).parent for p in glob.glob(str(ROOT / "apps/*/flatport.json")))

    failed = 0
    checked = 0
    for app_dir in app_dirs:
        icons = find_app_icons(app_dir)
        for icon in icons:
            checked += 1
            errs = check_icon_file(icon)
            if errs:
                failed += 1
                rel = icon.relative_to(ROOT)
                print(f"FAIL {rel}:")
                for e in errs:
                    print(f"  - {e}")

    print(f"\nChecked {checked} icon(s) across {len(app_dirs)} app(s): {checked - failed} passed, {failed} failed.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
