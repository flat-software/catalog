#!/usr/bin/env python3
"""Resize oversized Flatport catalog screenshots down to the Retina max cap.

Any screenshot exceeding MAX_WIDTH (2560px) or MAX_HEIGHT (1800px) is scaled down
proportionally with Lanczos filtering while preserving aspect ratio.
"""

from __future__ import annotations

import argparse
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APPS_DIR = ROOT / "apps"

MAX_WIDTH = 2560
MAX_HEIGHT = 1800


def image_dimensions(path: Path) -> tuple[int, int] | None:
    data = path.read_bytes()
    if len(data) >= 24 and data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    if len(data) >= 10 and data[:2] == b"\xff\xd8":
        i = 2
        while i < len(data) - 9:
            if data[i] != 0xFF:
                break
            marker = data[i + 1]
            length = struct.unpack(">H", data[i + 2 : i + 4])[0]
            if marker in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack(">HH", data[i + 5 : i + 9])
                return (w, h)
            i += 2 + length
    if len(data) >= 30 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        chunk = data[12:16]
        if chunk == b"VP8X" and len(data) >= 30:
            w = 1 + int.from_bytes(data[24:27], "little")
            h = 1 + int.from_bytes(data[27:30], "little")
            return (w, h)
        if chunk == b"VP8 " and len(data) >= 30:
            w = struct.unpack("<H", data[26:28])[0] & 0x3FFF
            h = struct.unpack("<H", data[28:30])[0] & 0x3FFF
            return (w, h)
        if chunk == b"VP8L" and len(data) >= 25:
            bits = struct.unpack("<I", data[21:25])[0]
            w = (bits & 0x3FFF) + 1
            h = ((bits >> 14) & 0x3FFF) + 1
            return (w, h)
    return None


def compute_target_size(w: int, h: int, max_w: int, max_h: int) -> tuple[int, int]:
    scale = min(max_w / w, max_h / h, 1.0)
    if scale >= 1.0:
        return (w, h)
    new_w = max(1, int(round(w * scale)))
    new_h = max(1, int(round(h * scale)))
    # Clamp strictly inside bounds even after rounding
    if new_w > max_w:
        new_w = max_w
    if new_h > max_h:
        new_h = max_h
    return (new_w, new_h)


def resize_image(src: Path, dst: Path, new_w: int, new_h: int) -> None:
    ext = dst.suffix.lower()
    # Prefer Pillow -> ffmpeg (Lanczos) -> sips (macOS)
    try:
        from PIL import Image  # type: ignore

        with Image.open(src) as im:
            resized = im.resize((new_w, new_h), Image.Resampling.LANCZOS)
            save_kwargs = {}
            if ext == ".png":
                save_kwargs = {"optimize": True}
            elif ext in (".jpg", ".jpeg"):
                if resized.mode in ("RGBA", "P"):
                    resized = resized.convert("RGB")
                save_kwargs = {"quality": 90, "optimize": True}
            elif ext == ".webp":
                save_kwargs = {"quality": 90, "method": 6}
            resized.save(dst, **save_kwargs)
            return
    except ImportError:
        pass

    if shutil.which("ffmpeg"):
        cmd = [
            "ffmpeg",
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(src),
            "-vf",
            f"scale={new_w}:{new_h}:flags=lanczos",
            "-frames:v",
            "1",
        ]
        if ext in (".jpg", ".jpeg"):
            cmd += ["-q:v", "4"]
        elif ext == ".png":
            cmd += ["-pred", "mixed", "-compression_level", "9"]
        cmd.append(str(dst))
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"ffmpeg failed on {src}: {res.stderr.strip()}")
        return

    if shutil.which("sips") and ext in (".png", ".jpg", ".jpeg"):
        fmt = "png" if ext == ".png" else "jpeg"
        cmd = [
            "sips",
            "-z",
            str(new_h),
            str(new_w),
            "-s",
            "format",
            fmt,
            str(src),
            "--out",
            str(dst),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"sips failed on {src}: {res.stderr.strip()}")
        return

    raise RuntimeError("No image resizer available (install Pillow, ffmpeg, or run on macOS with sips).")


def collect_paths(args: argparse.Namespace) -> list[Path]:
    if args.paths:
        out: list[Path] = []
        for raw in args.paths:
            p = Path(raw)
            if p.is_dir():
                out.extend(sorted(f for f in p.rglob("*") if f.is_file() and f.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}))
            elif p.is_file():
                out.append(p)
        return out

    apps = [APPS_DIR / a for a in args.app] if args.app else sorted(p for p in APPS_DIR.iterdir() if p.is_dir() and not p.name.startswith("."))
    out = []
    for app_dir in apps:
        shot_dir = app_dir / "screenshots"
        if not shot_dir.is_dir():
            continue
        for f in sorted(shot_dir.iterdir()):
            if f.is_file() and f.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
                out.append(f)
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="Resize oversized Flatport screenshots down to Retina max cap.")
    parser.add_argument("paths", nargs="*", help="Optional files or directories to process (default: apps/*/screenshots/)")
    parser.add_argument("--app", action="append", help="Specific app ID(s) to process")
    parser.add_argument("--max-width", type=int, default=MAX_WIDTH, help=f"Maximum width in px (default: {MAX_WIDTH})")
    parser.add_argument("--max-height", type=int, default=MAX_HEIGHT, help=f"Maximum height in px (default: {MAX_HEIGHT})")
    parser.add_argument("--check", action="store_true", help="Report oversized screenshots without modifying files (exit 1 if any found)")
    args = parser.parse_args()

    files = collect_paths(args)
    oversized = 0
    saved_bytes = 0

    for path in files:
        dims = image_dimensions(path)
        if not dims:
            print(f"SKIP (unreadable dims): {path}")
            continue
        w, h = dims
        if w <= args.max_width and h <= args.max_height:
            continue

        oversized += 1
        new_w, new_h = compute_target_size(w, h, args.max_width, args.max_height)
        old_size = path.stat().st_size

        if args.check:
            print(f"OVERSIZED {path}: {w}x{h} ({old_size // 1024} KB) -> would resize to {new_w}x{new_h}")
            continue

        with tempfile.TemporaryDirectory() as td:
            tmp_out = Path(td) / path.name
            resize_image(path, tmp_out, new_w, new_h)
            new_dims = image_dimensions(tmp_out)
            if not new_dims or new_dims[0] > args.max_width or new_dims[1] > args.max_height:
                raise RuntimeError(f"Resized image {path} still out of bounds: {new_dims}")
            new_size = tmp_out.stat().st_size
            shutil.move(str(tmp_out), str(path))
            saved_bytes += old_size - new_size
            print(f"RESIZED {path}: {w}x{h} ({old_size // 1024} KB) -> {new_dims[0]}x{new_dims[1]} ({new_size // 1024} KB)")

    if args.check:
        if oversized:
            print(f"\nFound {oversized} screenshot(s) exceeding {args.max_width}x{args.max_height}. Run `python3 tools/resize-screenshots.py`.", file=sys.stderr)
            return 1
        print(f"All {len(files)} screenshots are within {args.max_width}x{args.max_height}.")
        return 0

    if oversized == 0:
        print(f"All {len(files)} screenshots are already within {args.max_width}x{args.max_height}.")
    else:
        delta_mb = saved_bytes / (1024 * 1024)
        print(f"\nResized {oversized} screenshot(s); net size change: {-delta_mb:+.2f} MB.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
