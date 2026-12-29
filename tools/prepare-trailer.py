#!/usr/bin/env python3
"""Transcode an app trailer into content-hashed adaptive fMP4 HLS + VP9 WebM fallback + WebP poster.

Produces a self-contained directory `<out>/<hash10>/` ready to upload directly to
Cloudflare R2 (`media/<app-id>/trailers/<hash10>/`):
  - `master.m3u8` + up to 5 adaptive renditions (`2160p`, `1440p`, `1080p`, `720p`, `480p`,
    capped at source height so we never upscale; H.264 High + AAC fMP4, 4s GOP/segment duration,
    EXT-X-VERSION:7, clean relative URLs)
  - `fallback.webm` (AppStream 1.0 VP9 + Opus, capped at 1920x1080)
  - `poster.webp` (crisp frame extracted at ~20% of clip duration, capped at 2560x1440)
  - `trailer-meta.json` (exact `flatport.json` `store.videos[]` entry)
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from dataclasses import dataclass
from pathlib import Path

DEFAULT_BASE_URL = "https://dl.flatport.org"
DEFAULT_DURATION = 45.0
DEFAULT_FADE_IN = 0.6
DEFAULT_FADE_OUT = 0.8
DEFAULT_H264_CRF = 23
DEFAULT_VP9_CRF = 32
SEGMENT_SECONDS = 4
WEBM_MAX_WIDTH = 1920
WEBM_MAX_HEIGHT = 1080
POSTER_MAX_WIDTH = 2560
POSTER_MAX_HEIGHT = 1440
APP_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")


@dataclass(frozen=True)
class HlsRendition:
    name: str
    max_width: int
    max_height: int
    maxrate_kbps: int
    bufsize_kbps: int
    audio_kbps: int
    h264_level: str
    avc_codec: str


# High profile (0x64), constraint flags 0x00, level hex:
# 5.2=34 (2160p60), 5.1=33 (1440p60), 4.2=2a (1080p60), 4.0=28 (720p60), 3.1=1f (480p)
RENDITION_LADDER: tuple[HlsRendition, ...] = (
    HlsRendition(
        name="2160p",
        max_width=3840,
        max_height=2160,
        maxrate_kbps=16000,
        bufsize_kbps=24000,
        audio_kbps=160,
        h264_level="5.2",
        avc_codec="avc1.640034",
    ),
    HlsRendition(
        name="1440p",
        max_width=2560,
        max_height=1440,
        maxrate_kbps=9000,
        bufsize_kbps=13500,
        audio_kbps=160,
        h264_level="5.1",
        avc_codec="avc1.640033",
    ),
    HlsRendition(
        name="1080p",
        max_width=1920,
        max_height=1080,
        maxrate_kbps=5000,
        bufsize_kbps=7500,
        audio_kbps=128,
        h264_level="4.2",
        avc_codec="avc1.64002a",
    ),
    HlsRendition(
        name="720p",
        max_width=1280,
        max_height=720,
        maxrate_kbps=2800,
        bufsize_kbps=4200,
        audio_kbps=128,
        h264_level="4.0",
        avc_codec="avc1.640028",
    ),
    HlsRendition(
        name="480p",
        max_width=854,
        max_height=480,
        maxrate_kbps=1400,
        bufsize_kbps=2100,
        audio_kbps=96,
        h264_level="3.1",
        avc_codec="avc1.64001f",
    ),
)


@dataclass
class ProbeInfo:
    width: int
    height: int
    duration: float
    fps: float
    has_audio: bool


def require_binaries() -> tuple[str, str]:
    ffmpeg = shutil.which("ffmpeg")
    ffprobe = shutil.which("ffprobe")
    if not ffmpeg or not ffprobe:
        missing = [name for name, path in (("ffmpeg", ffmpeg), ("ffprobe", ffprobe)) if not path]
        raise RuntimeError(f"Missing required tool(s) in PATH: {', '.join(missing)}")
    return ffmpeg, ffprobe


def run_cmd(cmd: list[str], *, capture: bool = False) -> subprocess.CompletedProcess[str]:
    res = subprocess.run(
        cmd,
        check=False,
        text=True,
        stdout=subprocess.PIPE if capture else None,
        stderr=subprocess.PIPE if capture else None,
    )
    if res.returncode != 0:
        detail = ""
        if capture:
            detail = f"\nSTDOUT:\n{res.stdout}\nSTDERR:\n{res.stderr}"
        raise RuntimeError(f"Command failed (exit {res.returncode}): {' '.join(cmd)}{detail}")
    return res


def parse_frame_rate(raw: str | None) -> float:
    if not raw or raw in ("0/0", "N/A"):
        return 30.0
    if "/" in raw:
        num_s, den_s = raw.split("/", 1)
        try:
            num, den = float(num_s), float(den_s)
            if den > 0 and num > 0:
                return num / den
        except ValueError:
            return 30.0
    try:
        val = float(raw)
        return val if val > 0 else 30.0
    except ValueError:
        return 30.0


def probe_video(ffprobe: str, path: Path) -> ProbeInfo:
    res = run_cmd(
        [
            ffprobe,
            "-v",
            "error",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            str(path),
        ],
        capture=True,
    )
    data = json.loads(res.stdout)
    streams = data.get("streams") or []
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    if not v_stream:
        raise RuntimeError(f"No video stream found in {path}")
    has_audio = any(s.get("codec_type") == "audio" for s in streams)

    width = int(v_stream.get("width") or 0)
    height = int(v_stream.get("height") or 0)
    if width <= 0 or height <= 0:
        raise RuntimeError(f"Invalid video dimensions ({width}x{height}) in {path}")

    # Account for rotation tags if present (90/270 deg swap dimensions)
    rotation = 0
    tags = v_stream.get("tags") or {}
    if "rotate" in tags:
        try:
            rotation = int(tags["rotate"])
        except (TypeError, ValueError):
            rotation = 0
    for sd in v_stream.get("side_data_list") or []:
        if "rotation" in sd:
            try:
                rotation = int(sd["rotation"])
            except (TypeError, ValueError):
                pass
    if abs(rotation) % 180 == 90:
        width, height = height, width

    dur_raw = (data.get("format") or {}).get("duration") or v_stream.get("duration") or "0"
    try:
        duration = float(dur_raw)
    except (TypeError, ValueError):
        duration = 0.0

    fps = parse_frame_rate(v_stream.get("avg_frame_rate") or v_stream.get("r_frame_rate"))
    return ProbeInfo(
        width=width,
        height=height,
        duration=max(0.0, duration),
        fps=fps,
        has_audio=has_audio,
    )


def select_renditions(src_width: int, src_height: int) -> list[HlsRendition]:
    """Select HLS renditions capped at source dimensions so we never upscale (handles 21:9 ultrawide 4K)."""
    chosen = [
        r for r in RENDITION_LADDER
        if r.max_height <= src_height or r.max_width <= src_width
    ]
    if not chosen:
        # Source is smaller than 480p; keep a single rendition at source height
        even_h = max(2, (src_height // 2) * 2)
        chosen = [
            HlsRendition(
                name=f"{even_h}p",
                max_width=854,
                max_height=even_h,
                maxrate_kbps=1000,
                bufsize_kbps=1500,
                audio_kbps=96,
                h264_level="3.1",
                avc_codec="avc1.64001f",
            )
        ]
    return chosen


def scale_filter(max_w: int, max_h: int) -> str:
    return (
        f"scale=w='min(iw,{max_w})':h='min(ih,{max_h})':"
        f"force_original_aspect_ratio=decrease,"
        f"scale=trunc(iw/2)*2:trunc(ih/2)*2"
    )


def download_url(url: str, dest: Path) -> Path:
    req = urllib.request.Request(url, headers={"User-Agent": "Flatport-Trailer-Prep/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp, dest.open("wb") as out:
        shutil.copyfileobj(resp, out)
    return dest


def measure_hls_rendition(
    ffprobe: str,
    rendition_dir: Path,
    rendition: HlsRendition,
    has_audio: bool,
) -> dict:
    playlist_path = rendition_dir / "playlist.m3u8"
    if not playlist_path.is_file():
        raise RuntimeError(f"Missing HLS playlist: {playlist_path}")

    playlist_text = playlist_path.read_text(encoding="utf-8")
    seg_durations: list[tuple[float, str]] = []
    pending_dur: float | None = None
    for raw_line in playlist_text.splitlines():
        line = raw_line.strip()
        if line.startswith("#EXTINF:"):
            dur_str = line[len("#EXTINF:") :].split(",", 1)[0].strip()
            try:
                pending_dur = float(dur_str)
            except ValueError:
                pending_dur = float(SEGMENT_SECONDS)
        elif line and not line.startswith("#") and pending_dur is not None:
            seg_durations.append((pending_dur, line))
            pending_dur = None

    total_bytes = 0
    total_dur = 0.0
    peak_bps = 0
    init_path = rendition_dir / "init.mp4"
    if init_path.is_file():
        total_bytes += init_path.stat().st_size

    for dur, seg_name in seg_durations:
        seg_path = rendition_dir / seg_name
        if not seg_path.is_file():
            continue
        size = seg_path.stat().st_size
        total_bytes += size
        total_dur += dur
        if dur > 0:
            peak_bps = max(peak_bps, int(math.ceil((size * 8) / dur)))

    avg_bps = int(math.ceil((total_bytes * 8) / total_dur)) if total_dur > 0 else (rendition.maxrate_kbps * 1000)
    if peak_bps <= 0:
        peak_bps = avg_bps

    # Probe exact output dimensions from init.mp4 + first segment via playlist
    probed = probe_video(ffprobe, playlist_path)
    codecs = f"{rendition.avc_codec},mp4a.40.2" if has_audio else rendition.avc_codec

    return {
        "name": rendition.name,
        "width": probed.width,
        "height": probed.height,
        "bandwidth": max(peak_bps, avg_bps),
        "average_bandwidth": avg_bps,
        "codecs": codecs,
        "uri": f"{rendition.name}/playlist.m3u8",
    }


def write_master_playlist(stage_dir: Path, variants: list[dict]) -> Path:
    lines = [
        "#EXTM3U",
        "#EXT-X-VERSION:7",
        "#EXT-X-INDEPENDENT-SEGMENTS",
    ]
    for v in variants:
        lines.append(
            f'#EXT-X-STREAM-INF:BANDWIDTH={v["bandwidth"]},'
            f'AVERAGE-BANDWIDTH={v["average_bandwidth"]},'
            f'RESOLUTION={v["width"]}x{v["height"]},'
            f'CODECS="{v["codecs"]}"'
        )
        lines.append(v["uri"])
    master_path = stage_dir / "master.m3u8"
    master_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return master_path


def build_audio_filter(
    clip_duration: float,
    fade_in_sec: float,
    fade_out_sec: float,
) -> str | None:
    filters: list[str] = []
    if fade_in_sec > 0:
        d_in = min(fade_in_sec, clip_duration * 0.4)
        filters.append(f"afade=t=in:st=0:d={d_in:.3f}")
    if fade_out_sec > 0:
        d_out = min(fade_out_sec, clip_duration * 0.4)
        st_out = max(0.0, clip_duration - d_out)
        filters.append(f"afade=t=out:st={st_out:.3f}:d={d_out:.3f}")
    return ",".join(filters) if filters else None


def encode_hls_rendition(
    ffmpeg: str,
    src_path: Path,
    rendition_dir: Path,
    rendition: HlsRendition,
    *,
    start_sec: float,
    clip_duration: float,
    crf: int,
    has_audio: bool,
    fade_in_sec: float = 0.0,
    fade_out_sec: float = 0.0,
    quiet: bool,
) -> None:
    rendition_dir.mkdir(parents=True, exist_ok=True)
    cmd = [ffmpeg, "-y", "-hide_banner", "-loglevel", "error" if quiet else "warning"]
    if start_sec > 0:
        cmd.extend(["-ss", f"{start_sec:.3f}"])
    cmd.extend(["-i", str(src_path), "-t", f"{clip_duration:.3f}"])

    cmd.extend([
        "-map", "0:v:0",
        "-vf", scale_filter(rendition.max_width, rendition.max_height),
        "-c:v", "libx264",
        "-profile:v", "high",
        "-level:v", rendition.h264_level,
        "-pix_fmt", "yuv420p",
        "-preset", "medium",
        "-crf", str(crf),
        "-maxrate", f"{rendition.maxrate_kbps}k",
        "-bufsize", f"{rendition.bufsize_kbps}k",
        "-sc_threshold", "0",
        "-force_key_frames", f"expr:gte(t,n_forced*{SEGMENT_SECONDS})",
    ])

    if has_audio:
        cmd.extend(["-map", "0:a:0"])
        af = build_audio_filter(clip_duration, fade_in_sec, fade_out_sec)
        if af:
            cmd.extend(["-af", af])
        cmd.extend([
            "-c:a", "aac",
            "-b:a", f"{rendition.audio_kbps}k",
            "-ac", "2",
            "-ar", "48000",
        ])
    else:
        cmd.append("-an")

    cmd.extend([
        "-f", "hls",
        "-hls_time", str(SEGMENT_SECONDS),
        "-hls_playlist_type", "vod",
        "-hls_segment_type", "fmp4",
        "-hls_fmp4_init_filename", "init.mp4",
        "-hls_segment_filename", str(rendition_dir / "seg_%03d.m4s"),
        "-hls_flags", "independent_segments",
        str(rendition_dir / "playlist.m3u8"),
    ])
    run_cmd(cmd)


def encode_webm_fallback(
    ffmpeg: str,
    src_path: Path,
    dest_path: Path,
    *,
    start_sec: float,
    clip_duration: float,
    vp9_crf: int,
    has_audio: bool,
    fade_in_sec: float = 0.0,
    fade_out_sec: float = 0.0,
    quiet: bool,
) -> None:
    cmd = [ffmpeg, "-y", "-hide_banner", "-loglevel", "error" if quiet else "warning"]
    if start_sec > 0:
        cmd.extend(["-ss", f"{start_sec:.3f}"])
    cmd.extend(["-i", str(src_path), "-t", f"{clip_duration:.3f}"])

    cmd.extend([
        "-map", "0:v:0",
        "-vf", scale_filter(WEBM_MAX_WIDTH, WEBM_MAX_HEIGHT),
        "-c:v", "libvpx-vp9",
        "-b:v", "0",
        "-crf", str(vp9_crf),
        "-row-mt", "1",
        "-tile-columns", "2",
        "-threads", "0",
        "-deadline", "good",
        "-cpu-used", "3",
        "-pix_fmt", "yuv420p",
    ])

    if has_audio:
        cmd.extend(["-map", "0:a:0"])
        af = build_audio_filter(clip_duration, fade_in_sec, fade_out_sec)
        if af:
            cmd.extend(["-af", af])
        cmd.extend([
            "-c:a", "libopus",
            "-b:a", "96k",
            "-ac", "2",
        ])
    else:
        cmd.append("-an")

    cmd.extend(["-f", "webm", str(dest_path)])
    run_cmd(cmd)


def ffmpeg_has_encoder(ffmpeg: str, encoder_name: str) -> bool:
    res = subprocess.run(
        [ffmpeg, "-hide_banner", "-encoders"],
        capture_output=True,
        text=True,
        check=False,
    )
    if res.returncode != 0:
        return False
    return bool(re.search(rf"\b{re.escape(encoder_name)}\b", res.stdout))


def extract_poster(
    ffmpeg: str,
    src_path: Path,
    dest_path: Path,
    *,
    poster_ts: float,
    quiet: bool,
) -> None:
    vf = scale_filter(POSTER_MAX_WIDTH, POSTER_MAX_HEIGHT)
    if ffmpeg_has_encoder(ffmpeg, "libwebp"):
        cmd = [
            ffmpeg,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error" if quiet else "warning",
            "-ss",
            f"{max(0.0, poster_ts):.3f}",
            "-i",
            str(src_path),
            "-frames:v",
            "1",
            "-update",
            "1",
            "-vf",
            vf,
            "-c:v",
            "libwebp",
            "-quality",
            "85",
            str(dest_path),
        ]
        run_cmd(cmd)
        return

    cwebp = shutil.which("cwebp")
    with tempfile.TemporaryDirectory(prefix="flatport-poster-") as tmp_str:
        tmp_png = Path(tmp_str) / "poster.png"
        run_cmd([
            ffmpeg,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error" if quiet else "warning",
            "-ss",
            f"{max(0.0, poster_ts):.3f}",
            "-i",
            str(src_path),
            "-frames:v",
            "1",
            "-update",
            "1",
            "-vf",
            vf,
            str(tmp_png),
        ])
        if cwebp:
            run_cmd([cwebp, "-quiet", "-q", "85", str(tmp_png), "-o", str(dest_path)])
            return
        try:
            from PIL import Image  # type: ignore[import-not-found]
        except ImportError as exc:
            raise RuntimeError(
                "Cannot encode poster.webp: ffmpeg lacks 'libwebp', 'cwebp' is not in PATH, and Pillow is not installed"
            ) from exc
        with Image.open(tmp_png) as img:
            img.save(dest_path, format="WEBP", quality=85)


def compute_content_hash(stage_dir: Path) -> str:
    """Compute a deterministic 10-char SHA-256 hash over all encoded media files."""
    hasher = hashlib.sha256()
    files = sorted(
        p for p in stage_dir.rglob("*") if p.is_file() and p.name != "trailer-meta.json"
    )
    for f in files:
        rel = f.relative_to(stage_dir).as_posix().encode("utf-8")
        hasher.update(rel + b"\x00")
        with f.open("rb") as fh:
            for chunk in iter(lambda: fh.read(1024 * 1024), b""):
                hasher.update(chunk)
        hasher.update(b"\x00")
    return hasher.hexdigest()[:10]


def prepare_trailer(
    *,
    input_source: str,
    app_id: str,
    out_dir: Path,
    start_sec: float = 0.0,
    duration_sec: float = DEFAULT_DURATION,
    fade_in_sec: float | None = None,
    fade_out_sec: float | None = None,
    crf: int = DEFAULT_H264_CRF,
    vp9_crf: int = DEFAULT_VP9_CRF,
    base_url: str = DEFAULT_BASE_URL,
    caption: str | None = None,
    quiet: bool = False,
) -> tuple[Path, dict]:
    if not APP_ID_RE.match(app_id):
        raise ValueError(f"Invalid app_id: {app_id!r}")
    if start_sec < 0:
        raise ValueError("--start must be >= 0")
    if duration_sec < 0:
        raise ValueError("--duration must be >= 0 (0 = full remaining duration)")

    ffmpeg, ffprobe = require_binaries()
    out_dir = out_dir.resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="flatport-trailer-src-") as tmp_str:
        tmp_dir = Path(tmp_str)
        if input_source.startswith(("http://", "https://")):
            src_path = download_url(input_source, tmp_dir / "source.bin")
        else:
            src_path = Path(input_source).expanduser().resolve()
            if not src_path.is_file():
                raise FileNotFoundError(f"Input video not found: {src_path}")

        src_info = probe_video(ffprobe, src_path)
        if src_info.duration > 0:
            remaining = src_info.duration - start_sec
            if remaining <= 0.1:
                raise ValueError(
                    f"--start ({start_sec}s) exceeds source duration ({src_info.duration:.2f}s)"
                )
            clip_duration = remaining if duration_sec == 0 else min(duration_sec, remaining)
        else:
            if duration_sec == 0:
                raise ValueError("Source duration unknown; pass an explicit --duration > 0")
            clip_duration = duration_sec

        # Auto-apply smooth audio fade-in / fade-out whenever we trim from the start or end.
        trimmed_start = start_sec > 0.05
        trimmed_end = src_info.duration > 0 and (start_sec + clip_duration) < (src_info.duration - 0.5)
        eff_fade_in = (DEFAULT_FADE_IN if trimmed_start else 0.0) if fade_in_sec is None else max(0.0, fade_in_sec)
        eff_fade_out = (DEFAULT_FADE_OUT if trimmed_end else 0.0) if fade_out_sec is None else max(0.0, fade_out_sec)
        if not quiet and (eff_fade_in > 0 or eff_fade_out > 0):
            print(f"[audio] Applying audio fade (in={eff_fade_in:.2f}s, out={eff_fade_out:.2f}s)")

        renditions = select_renditions(src_info.width, src_info.height)
        stage_dir = out_dir / f".staging-{os.getpid()}"
        if stage_dir.exists():
            shutil.rmtree(stage_dir)
        stage_dir.mkdir(parents=True, exist_ok=True)

        try:
            variants: list[dict] = []
            for rend in renditions:
                rend_dir = stage_dir / rend.name
                if not quiet:
                    print(f"[hls] Encoding {rend.name} (CRF {crf}, max {rend.maxrate_kbps}k)...")
                encode_hls_rendition(
                    ffmpeg,
                    src_path,
                    rend_dir,
                    rend,
                    start_sec=start_sec,
                    clip_duration=clip_duration,
                    crf=crf,
                    has_audio=src_info.has_audio,
                    fade_in_sec=eff_fade_in,
                    fade_out_sec=eff_fade_out,
                    quiet=quiet,
                )
                variants.append(
                    measure_hls_rendition(ffprobe, rend_dir, rend, src_info.has_audio)
                )

            write_master_playlist(stage_dir, variants)

            webm_path = stage_dir / "fallback.webm"
            if not quiet:
                print(f"[webm] Encoding VP9 fallback (CRF {vp9_crf})...")
            encode_webm_fallback(
                ffmpeg,
                src_path,
                webm_path,
                start_sec=start_sec,
                clip_duration=clip_duration,
                vp9_crf=vp9_crf,
                has_audio=src_info.has_audio,
                fade_in_sec=eff_fade_in,
                fade_out_sec=eff_fade_out,
                quiet=quiet,
            )

            poster_ts = start_sec + (clip_duration * 0.2)
            poster_path = stage_dir / "poster.webp"
            if not quiet:
                print(f"[poster] Extracting frame at {poster_ts:.2f}s -> poster.webp...")
            extract_poster(
                ffmpeg,
                src_path,
                poster_path,
                poster_ts=poster_ts,
                quiet=quiet,
            )

            webm_info = probe_video(ffprobe, webm_path)
            webm_size_bytes = webm_path.stat().st_size
            final_duration = max(1, int(round(webm_info.duration or clip_duration)))
            top_variant = variants[0]
            out_width = top_variant["width"]
            out_height = top_variant["height"]

            hash10 = compute_content_hash(stage_dir)
            final_dir = out_dir / hash10
            if final_dir.exists():
                shutil.rmtree(final_dir)
            stage_dir.rename(final_dir)
        except Exception:
            if stage_dir.exists():
                shutil.rmtree(stage_dir, ignore_errors=True)
            raise

    clean_base = base_url.rstrip("/")
    prefix_url = f"{clean_base}/media/{app_id}/trailers/{hash10}"
    meta: dict = {
        "hls_url": f"{prefix_url}/master.m3u8",
        "webm_url": f"{prefix_url}/fallback.webm",
        "poster_url": f"{prefix_url}/poster.webp",
        "width": out_width,
        "height": out_height,
        "duration": final_duration,
        "webm_size_bytes": webm_size_bytes,
    }
    if caption and caption.strip():
        meta["captions"] = {"en": caption.strip()}

    meta_path = final_dir / "trailer-meta.json"
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return final_dir, meta


def run_self_test() -> int:
    ffmpeg, ffprobe = require_binaries()
    with tempfile.TemporaryDirectory(prefix="flatport-trailer-selftest-") as tmp_str:
        tmp_dir = Path(tmp_str)
        synthetic = tmp_dir / "synthetic.mp4"
        out_dir = tmp_dir / "out"

        print("[self-test] Generating 3s synthetic 1280x720 test clip with audio...")
        run_cmd(
            [
                ffmpeg,
                "-y",
                "-hide_banner",
                "-loglevel",
                "error",
                "-f",
                "lavfi",
                "-i",
                "testsrc2=size=1280x720:rate=30:duration=3",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=440:sample_rate=48000:duration=3",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-shortest",
                str(synthetic),
            ]
        )

        final_dir, meta = prepare_trailer(
            input_source=str(synthetic),
            app_id="org.flatport.SelfTest",
            out_dir=out_dir,
            duration_sec=45,
            caption="Gameplay trailer",
            quiet=False,
        )

        # Assertions
        hash10 = final_dir.name
        assert re.fullmatch(r"[0-9a-f]{10}", hash10), f"Unexpected hash10: {hash10}"
        master_path = final_dir / "master.m3u8"
        assert master_path.is_file(), "master.m3u8 missing"
        master_text = master_path.read_text(encoding="utf-8")
        assert "#EXT-X-VERSION:7" in master_text, "master.m3u8 missing EXT-X-VERSION:7"
        assert "720p/playlist.m3u8" in master_text, "Expected 720p rendition"
        assert "480p/playlist.m3u8" in master_text, "Expected 480p rendition"
        for taller in ("2160p/playlist.m3u8", "1440p/playlist.m3u8", "1080p/playlist.m3u8"):
            assert taller not in master_text, f"Must never upscale 720p source to {taller}"

        for rend in ("720p", "480p"):
            rdir = final_dir / rend
            assert (rdir / "playlist.m3u8").is_file(), f"{rend}/playlist.m3u8 missing"
            assert (rdir / "init.mp4").is_file(), f"{rend}/init.mp4 missing"
            m4s_files = list(rdir.glob("*.m4s"))
            assert len(m4s_files) >= 1, f"{rend} missing .m4s segments"
            pl_text = (rdir / "playlist.m3u8").read_text(encoding="utf-8")
            assert "#EXT-X-VERSION:7" in pl_text, f"{rend}/playlist.m3u8 missing EXT-X-VERSION:7"
            assert 'URI="init.mp4"' in pl_text, f"{rend}/playlist.m3u8 missing relative init.mp4"

        webm_path = final_dir / "fallback.webm"
        assert webm_path.is_file() and webm_path.stat().st_size > 0, "fallback.webm missing/empty"
        webm_info = probe_video(ffprobe, webm_path)
        assert webm_info.width == 1280 and webm_info.height == 720, (
            f"Unexpected webm dims: {webm_info.width}x{webm_info.height}"
        )

        poster_path = final_dir / "poster.webp"
        assert poster_path.is_file() and poster_path.stat().st_size > 0, "poster.webp missing/empty"
        assert poster_path.read_bytes()[:4] == b"RIFF", "poster.webp is not a WebP file"

        meta_path = final_dir / "trailer-meta.json"
        assert meta_path.is_file(), "trailer-meta.json missing"
        assert meta["hls_url"] == f"https://dl.flatport.org/media/org.flatport.SelfTest/trailers/{hash10}/master.m3u8"
        assert meta["webm_url"] == f"https://dl.flatport.org/media/org.flatport.SelfTest/trailers/{hash10}/fallback.webm"
        assert meta["poster_url"] == f"https://dl.flatport.org/media/org.flatport.SelfTest/trailers/{hash10}/poster.webp"
        assert meta["width"] == 1280 and meta["height"] == 720
        assert meta["duration"] == 3
        assert meta["webm_size_bytes"] == webm_path.stat().st_size
        assert meta["captions"] == {"en": "Gameplay trailer"}

        print("[self-test] PASS! Generated trailer bundle:", hash10)
        print(json.dumps(meta, indent=2))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Transcode an app trailer into adaptive fMP4 HLS + VP9 WebM fallback + WebP poster."
    )
    parser.add_argument("--input", help="Path to local video file or direct HTTP(S) URL")
    parser.add_argument("--app", help="Flatpak App ID (e.g. com.example.App)")
    parser.add_argument("--out", help="Output root directory (creates <out>/<hash10>/)")
    parser.add_argument("--start", type=float, default=0.0, help="Start offset in seconds (default: 0)")
    parser.add_argument(
        "--duration",
        type=float,
        default=DEFAULT_DURATION,
        help=f"Max duration in seconds; 0 = full remaining video (default: {int(DEFAULT_DURATION)})",
    )
    parser.add_argument(
        "--fade-in",
        type=float,
        default=None,
        help=f"Audio fade-in duration in seconds (default: {DEFAULT_FADE_IN}s automatically when --start > 0, else 0)",
    )
    parser.add_argument(
        "--fade-out",
        type=float,
        default=None,
        help=f"Audio fade-out duration in seconds (default: {DEFAULT_FADE_OUT}s automatically when trimmed before end, else 0)",
    )
    parser.add_argument(
        "--crf",
        type=int,
        default=DEFAULT_H264_CRF,
        help=f"H.264 CRF for HLS renditions (default: {DEFAULT_H264_CRF})",
    )
    parser.add_argument(
        "--vp9-crf",
        type=int,
        default=DEFAULT_VP9_CRF,
        help=f"VP9 CRF for fallback.webm (default: {DEFAULT_VP9_CRF})",
    )
    parser.add_argument(
        "--base-url",
        default=DEFAULT_BASE_URL,
        help=f"Public CDN base URL (default: {DEFAULT_BASE_URL})",
    )
    parser.add_argument("--caption", help="Optional English caption to include in trailer-meta.json")
    parser.add_argument("--meta-out", help="Optional extra path to copy trailer-meta.json")
    parser.add_argument("--quiet", action="store_true", help="Suppress progress logs")
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Run an end-to-end self-test using a synthetic 3s clip generated by ffmpeg",
    )
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()

    missing = [flag for flag, val in (("--input", args.input), ("--app", args.app), ("--out", args.out)) if not val]
    if missing:
        parser.error(f"Required arguments missing: {', '.join(missing)} (or pass --self-test)")

    final_dir, meta = prepare_trailer(
        input_source=args.input,
        app_id=args.app,
        out_dir=Path(args.out),
        start_sec=args.start,
        duration_sec=args.duration,
        fade_in_sec=args.fade_in,
        fade_out_sec=args.fade_out,
        crf=args.crf,
        vp9_crf=args.vp9_crf,
        base_url=args.base_url,
        caption=args.caption,
        quiet=args.quiet,
    )

    if args.meta_out:
        meta_out = Path(args.meta_out)
        meta_out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(final_dir / "trailer-meta.json", meta_out)

    if not args.quiet:
        print(f"Prepared trailer in {final_dir} (hash={final_dir.name})")
        print(json.dumps(meta, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
