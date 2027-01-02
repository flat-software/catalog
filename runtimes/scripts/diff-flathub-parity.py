#!/usr/bin/env python3
"""Compare Flatport source-built runtime OSTree artifacts against live Flathub refs.

Downloads `ostree-runtime-*.tar` artifacts from one or more GitHub Actions runs
one at a time, pulls matching refs from Flathub (`https://dl.flathub.org/repo/`)
into a throwaway OSTree repo, and emits a Markdown parity report covering:
  - Ref inventory (our exported refs vs Flathub's live refs)
  - Flatpak `/metadata` INI diffs
  - File inventory & byte-for-byte OSTree checksum match percentage
  - Shared-library (`.so*`), `/files/bin/*`, Vulkan/GL ICD, and pkg-config diffs
  - Upstream manifest commit/version comparison when `/files/manifest.json` exists
"""

from __future__ import annotations

import argparse
import configparser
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
import zipfile
from pathlib import Path

FLATHUB_FLATPAKREPO_URL = "https://flathub.org/repo/flathub.flatpakrepo"
GITHUB_API_VERSION = "2022-11-28"


def run(
    cmd: list[str], *, check: bool = True, env: dict[str, str] | None = None
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(cmd, check=check, text=True, capture_output=True, env=env)


def gh_api_json(url: str, token: str) -> dict:
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": GITHUB_API_VERSION,
        "User-Agent": "flatport-runtime-parity/1.0",
    }
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


class _DropAuthOnRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        new_req = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new_req is not None:
            new_req.remove_header("Authorization")
            new_req.remove_header("authorization")
        return new_req


def download_artifact_zip(url: str, dst: Path, token: str) -> None:
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": GITHUB_API_VERSION,
        "User-Agent": "flatport-runtime-parity/1.0",
    }
    opener = urllib.request.build_opener(_DropAuthOnRedirect())
    req = urllib.request.Request(url, headers=headers)
    with opener.open(req, timeout=600) as resp, dst.open("wb") as fh:
        shutil.copyfileobj(resp, fh, length=1024 * 1024)


def list_run_runtime_artifacts(github_repo: str, run_id: str, token: str) -> list[dict]:
    out: list[dict] = []
    page = 1
    while True:
        data = gh_api_json(
            f"https://api.github.com/repos/{github_repo}/actions/runs/{run_id}/artifacts?per_page=100&page={page}",
            token,
        )
        batch = data.get("artifacts") or []
        if not batch:
            break
        for art in batch:
            name = str(art.get("name") or "")
            if not art.get("expired") and name.startswith("ostree-runtime-"):
                out.append(art)
        if len(batch) < 100:
            break
        page += 1
    out.sort(key=lambda a: str(a.get("name") or ""))
    return out


def unpack_artifact_repo(zip_path: Path, dst_dir: Path) -> Path:
    with zipfile.ZipFile(zip_path, "r") as zf:
        tars = [m for m in zf.namelist() if m.endswith(".tar")]
        if not tars:
            raise RuntimeError(f"No .tar member found in {zip_path.name}")
        with zf.open(tars[0]) as raw_tar, tarfile.open(fileobj=raw_tar, mode="r|*") as tf:
            tf.extractall(dst_dir)
    repo_dir = dst_dir / "repo"
    if (repo_dir / "config").is_file():
        return repo_dir
    for cfg in dst_dir.rglob("config"):
        if (cfg.parent / "objects").is_dir():
            return cfg.parent
    raise RuntimeError(f"Could not locate OSTree repo inside {zip_path.name}")


def ostree_refs(repo: Path) -> list[str]:
    res = run(["ostree", f"--repo={repo}", "refs"])
    return sorted(line.strip() for line in res.stdout.splitlines() if line.strip())


def ostree_cat_text(repo: Path, ref: str, path: str) -> str | None:
    res = run(["ostree", f"--repo={repo}", "cat", ref, path], check=False)
    if res.returncode != 0:
        return None
    return res.stdout


def parse_ini(text: str | None) -> dict[str, dict[str, str]]:
    if not text:
        return {}
    cp = configparser.RawConfigParser(interpolation=None, strict=False)
    cp.optionxform = str  # preserve exact key case
    cp.read_string(text)
    return {sec: dict(cp.items(sec)) for sec in cp.sections()}


def diff_ini(ours: dict[str, dict[str, str]], theirs: dict[str, dict[str, str]]) -> list[str]:
    diffs: list[str] = []
    all_secs = sorted(set(ours) | set(theirs))
    for sec in all_secs:
        o_sec = ours.get(sec)
        t_sec = theirs.get(sec)
        if o_sec is None:
            diffs.append(f"  - missing section `[{sec}]` (present in Flathub)")
            continue
        if t_sec is None:
            diffs.append(f"  + extra section `[{sec}]` (only in Flatport)")
            continue
        for k in sorted(set(o_sec) | set(t_sec)):
            ov = o_sec.get(k)
            tv = t_sec.get(k)
            if ov == tv:
                continue
            if ov is None:
                diffs.append(f"  - `[{sec}] {k}={tv}` (missing in Flatport)")
            elif tv is None:
                diffs.append(f"  + `[{sec}] {k}={ov}` (only in Flatport)")
            else:
                diffs.append(f"  ~ `[{sec}] {k}`: Flatport=`{ov}` vs Flathub=`{tv}`")
    return diffs


# ostree ls -R -C output format:
# -00644 0 0 1234 <64-hex-checksum> /files/foo/bar
# l00777 0 0 0 <64-hex-checksum> /files/foo/link -> target
# d00755 0 0 0 <64-hex-checksum> /files/foo
OSTREE_LS_RE = re.compile(r"^([dl\-][0-7]{5})\s+\d+\s+\d+\s+(\d+)\s+([0-9a-f]{64})\s+(.+)$")


def ostree_inventory(repo: Path, ref: str) -> dict[str, tuple[str, str]]:
    """Return {path: (kind, checksum_or_target)} for regular files and symlinks."""
    res = run(["ostree", f"--repo={repo}", "ls", "-R", "-C", ref])
    inv: dict[str, tuple[str, str]] = {}
    for line in res.stdout.splitlines():
        m = OSTREE_LS_RE.match(line)
        if not m:
            continue
        mode, _size, csum, rest = m.groups()
        kind = mode[0]
        if kind == "d":
            continue
        if kind == "l" and " -> " in rest:
            path, target = rest.split(" -> ", 1)
            inv[path] = ("l", target)
        else:
            inv[rest] = (kind, csum)
    return inv


def is_important_abi_path(path: str) -> str | None:
    if re.search(r"/lib(?:32|64)?/(?:[^/]+/)?[^/]+\.so(?:\.[0-9]+)*$", path):
        return "shared_lib"
    if path.startswith("/files/bin/") and path.count("/") == 3:
        return "binary"
    if "/vulkan/icd.d/" in path or "/glvnd/egl_vendor.d/" in path or "/OpenCL/vendors/" in path:
        return "icd"
    if "/pkgconfig/" in path and path.endswith(".pc"):
        return "pkgconfig"
    return None


def extract_manifest_summary(repo: Path, ref: str) -> str | None:
    for candidate in ("/files/manifest.json", "/files/manifest-base-1.json"):
        txt = ostree_cat_text(repo, ref, candidate)
        if not txt:
            continue
        try:
            data = json.loads(txt)
        except json.JSONDecodeError:
            continue
        mods = data.get("modules") or []
        branch = data.get("branch") or data.get("runtime-version") or ""
        return f"{len(mods)} modules" + (f" (branch {branch})" if branch else "")
    return None


def flatpak_env(user_dir: Path) -> dict[str, str]:
    env = os.environ.copy()
    env["FLATPAK_USER_DIR"] = str(user_dir)
    return env


def init_flathub_user_dir(user_dir: Path) -> Path:
    if user_dir.exists():
        shutil.rmtree(user_dir)
    user_dir.mkdir(parents=True, exist_ok=True)
    run(
        [
            "flatpak",
            "--user",
            "remote-add",
            "--if-not-exists",
            "flathub",
            FLATHUB_FLATPAKREPO_URL,
        ],
        env=flatpak_env(user_dir),
    )
    return user_dir / "repo"


def list_flathub_remote_refs(user_dir: Path, arches: tuple[str, ...] = ("x86_64", "aarch64")) -> set[str]:
    refs: set[str] = set()
    env = flatpak_env(user_dir)
    for arch in arches:
        res = run(
            [
                "flatpak",
                "--user",
                "remote-ls",
                "--runtime",
                "--all",
                f"--arch={arch}",
                "--columns=ref",
                "flathub",
            ],
            env=env,
        )
        for line in res.stdout.splitlines():
            line = line.strip()
            if not line:
                continue
            if not line.startswith("runtime/"):
                line = f"runtime/{line}"
            refs.add(line)
    return refs


def pull_flathub_ref(user_dir: Path, ref: str) -> bool:
    parts = ref.split("/")
    arch = parts[2] if len(parts) >= 4 else "x86_64"
    res = run(
        [
            "flatpak",
            "--user",
            "install",
            "-y",
            "--noninteractive",
            "--no-deps",
            "--no-related",
            "--no-deploy",
            f"--arch={arch}",
            "flathub",
            ref,
        ],
        check=False,
        env=flatpak_env(user_dir),
    )
    if res.returncode != 0:
        print(f"  WARN: failed to pull flathub:{ref}: {res.stderr.strip()[:280]}", file=sys.stderr)
        return False
    return True


def resolve_ostree_ref(repo: Path, ref: str) -> str | None:
    refs = set(ostree_refs(repo))
    for cand in (f"flathub:{ref}", ref):
        if cand in refs:
            return cand
    for r in refs:
        if r.endswith(f":{ref}") or r.endswith(f"/{ref}"):
            return r
    return None


def compare_ref(
    our_repo: Path,
    fh_user_dir: Path,
    fh_repo: Path,
    ref: str,
    flathub_refs: set[str],
) -> dict:
    result: dict = {
        "ref": ref,
        "in_flathub": ref in flathub_refs,
        "is_locale_or_debug": (
            ".Locale/" in ref
            or ".Debug/" in ref
            or ".Debug." in ref
            or ".Sources/" in ref
        ),
        "metadata_diffs": [],
        "total_ours": 0,
        "total_flathub": 0,
        "exact_match": 0,
        "same_path_diff_hash": 0,
        "only_ours": 0,
        "only_flathub": 0,
        "important_missing_in_flatport": {},
        "important_only_in_flatport": {},
        "so_exact_match": 0,
        "so_total_common": 0,
        "pull_ok": False,
        "our_manifest": None,
        "fh_manifest": None,
    }
    if not result["in_flathub"]:
        return result

    if not pull_flathub_ref(fh_user_dir, ref):
        return result
    fh_ref = resolve_ostree_ref(fh_repo, ref)
    if not fh_ref:
        print(f"  WARN: pulled {ref} but ref not found in {fh_repo}", file=sys.stderr)
        return result
    result["pull_ok"] = True

    if result["is_locale_or_debug"]:
        o_meta = parse_ini(ostree_cat_text(our_repo, ref, "/metadata"))
        f_meta = parse_ini(ostree_cat_text(fh_repo, fh_ref, "/metadata"))
        result["metadata_diffs"] = diff_ini(o_meta, f_meta)
        return result

    o_meta = parse_ini(ostree_cat_text(our_repo, ref, "/metadata"))
    f_meta = parse_ini(ostree_cat_text(fh_repo, fh_ref, "/metadata"))
    result["metadata_diffs"] = diff_ini(o_meta, f_meta)
    result["our_manifest"] = extract_manifest_summary(our_repo, ref)
    result["fh_manifest"] = extract_manifest_summary(fh_repo, fh_ref)

    o_inv = ostree_inventory(our_repo, ref)
    f_inv = ostree_inventory(fh_repo, fh_ref)
    o_paths = set(o_inv)
    f_paths = set(f_inv)
    common = o_paths & f_paths
    only_o = sorted(o_paths - f_paths)
    only_f = sorted(f_paths - o_paths)

    exact = 0
    diff_hash = 0
    so_common = 0
    so_exact = 0
    for p in common:
        same = o_inv[p] == f_inv[p]
        if same:
            exact += 1
        else:
            diff_hash += 1
        if is_important_abi_path(p) == "shared_lib":
            so_common += 1
            if same:
                so_exact += 1

    imp_missing: dict[str, list[str]] = {}
    for p in only_f:
        cat = is_important_abi_path(p)
        if cat:
            imp_missing.setdefault(cat, []).append(p)

    imp_extra: dict[str, list[str]] = {}
    for p in only_o:
        cat = is_important_abi_path(p)
        if cat:
            imp_extra.setdefault(cat, []).append(p)

    result.update(
        {
            "total_ours": len(o_paths),
            "total_flathub": len(f_paths),
            "exact_match": exact,
            "same_path_diff_hash": diff_hash,
            "only_ours": len(only_o),
            "only_flathub": len(only_f),
            "important_missing_in_flatport": imp_missing,
            "important_only_in_flatport": imp_extra,
            "so_exact_match": so_exact,
            "so_total_common": so_common,
        }
    )
    return result


def render_markdown(run_reports: list[dict]) -> str:
    lines: list[str] = []
    lines.append("# Flatport vs Flathub Runtime Parity Diff")
    lines.append("")
    lines.append(
        "Compares our source-built runtime OSTree artifacts against live Flathub refs "
        "for ref coverage, Flatpak `/metadata` parity, file inventory, byte-for-byte "
        "content hash overlap, and shared-library / ICD / binary parity."
    )
    lines.append("")

    for rr in run_reports:
        lines.append(f"## Run `{rr['run_id']}` — `{rr['artifact']}`")
        lines.append("")
        lines.append(
            "| Ref | Flathub Match | `/metadata` | Files (Ours / Flathub) | Exact Byte-Match | Same Path Diff Hash | Missing `.so`/ICD/Bin |"
        )
        lines.append("| --- | :---: | :---: | ---: | ---: | ---: | ---: |")
        for c in rr["comparisons"]:
            ref_short = c["ref"].removeprefix("runtime/")
            if not c["in_flathub"]:
                lines.append(f"| `{ref_short}` | not on Flathub | — | — | — | — | — |")
                continue
            if not c["pull_ok"]:
                lines.append(f"| `{ref_short}` | pull failed | — | — | — | — | — |")
                continue
            meta_status = "identical" if not c["metadata_diffs"] else f"{len(c['metadata_diffs'])} diff(s)"
            if c["is_locale_or_debug"]:
                lines.append(f"| `{ref_short}` | yes | {meta_status} | *(locale/debug)* | — | — | — |")
                continue
            denom = max(1, c["exact_match"] + c["same_path_diff_hash"])
            pct = 100.0 * c["exact_match"] / denom
            miss_imp = sum(len(v) for v in c["important_missing_in_flatport"].values())
            lines.append(
                f"| `{ref_short}` | yes | {meta_status} | "
                f"{c['total_ours']:,} / {c['total_flathub']:,} | "
                f"{c['exact_match']:,} ({pct:.1f}%) | "
                f"{c['same_path_diff_hash']:,} | "
                f"{miss_imp} |"
            )
        lines.append("")

        # Detailed findings per ref (only when there are metadata diffs, NVIDIA .so stats, or missing important files)
        for c in rr["comparisons"]:
            ref_short = c["ref"].removeprefix("runtime/")
            notes: list[str] = []
            if "nvidia" in ref_short and c["so_total_common"] > 0:
                spct = 100.0 * c["so_exact_match"] / c["so_total_common"]
                notes.append(
                    f"- **NVIDIA `.so` byte-for-byte match:** "
                    f"`{c['so_exact_match']}/{c['so_total_common']}` ({spct:.1f}%)"
                )
            if c["our_manifest"] or c["fh_manifest"]:
                notes.append(
                    f"- Manifests: Flatport={c['our_manifest'] or 'n/a'} | Flathub={c['fh_manifest'] or 'n/a'}"
                )
            if c["metadata_diffs"]:
                notes.append("- `/metadata` diffs:")
                for d in c["metadata_diffs"][:30]:
                    notes.append(f"  {d}")
                if len(c["metadata_diffs"]) > 30:
                    notes.append(f"  - *(+{len(c['metadata_diffs']) - 30} more)*")
            for cat, paths in sorted(c["important_missing_in_flatport"].items()):
                sample = ", ".join(f"`{p}`" for p in paths[:12])
                more = f" *(+{len(paths) - 12} more)*" if len(paths) > 12 else ""
                notes.append(f"- Missing in Flatport ({cat}, {len(paths)}): {sample}{more}")
            for cat, paths in sorted(c["important_only_in_flatport"].items()):
                sample = ", ".join(f"`{p}`" for p in paths[:12])
                more = f" *(+{len(paths) - 12} more)*" if len(paths) > 12 else ""
                notes.append(f"- Only in Flatport ({cat}, {len(paths)}): {sample}{more}")

            if notes:
                lines.append(f"<details><summary><code>{ref_short}</code> details</summary>")
                lines.append("")
                lines.extend(notes)
                lines.append("")
                lines.append("</details>")
                lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run-ids", required=True, help="Comma-separated GitHub Actions run IDs")
    parser.add_argument("--github-repo", default="flatport/catalog")
    parser.add_argument("--workdir", default="/tmp/flatport-parity")
    parser.add_argument("--out-md", required=True)
    parser.add_argument("--out-json", default="")
    args = parser.parse_args()

    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if not token:
        print("ERROR: GITHUB_TOKEN environment variable is required", file=sys.stderr)
        return 1

    work_root = Path(args.workdir)
    work_root.mkdir(parents=True, exist_ok=True)
    fh_user_dir = work_root / "flathub-user"
    fh_repo = init_flathub_user_dir(fh_user_dir)
    print("Fetching Flathub remote runtime ref list (x86_64 + aarch64)...", flush=True)
    flathub_refs = list_flathub_remote_refs(fh_user_dir)
    print(f"Flathub advertises {len(flathub_refs)} runtime refs across x86_64 + aarch64.", flush=True)

    run_ids = [r.strip() for r in args.run_ids.split(",") if r.strip()]
    run_reports: list[dict] = []

    for run_id in run_ids:
        arts = list_run_runtime_artifacts(args.github_repo, run_id, token)
        if not arts:
            print(f"WARN: No ostree-runtime-* artifacts found in run {run_id}", file=sys.stderr)
            continue
        for art in arts:
            art_name = str(art["name"])
            dl_url = str(art["archive_download_url"])
            size_mb = int(art.get("size_in_bytes") or 0) / (1024 * 1024)
            print(f"\n=== Run {run_id}: {art_name} ({size_mb:.1f} MiB) ===", flush=True)

            with tempfile.TemporaryDirectory(prefix="parity-art-", dir=work_root) as td:
                td_path = Path(td)
                zip_path = td_path / f"{art_name}.zip"
                download_artifact_zip(dl_url, zip_path, token)
                unpack_dir = td_path / "unpacked"
                unpack_dir.mkdir()
                our_repo = unpack_artifact_repo(zip_path, unpack_dir)
                zip_path.unlink(missing_ok=True)

                refs = [r for r in ostree_refs(our_repo) if r.startswith("runtime/")]
                print(f"  Exported {len(refs)} runtime ref(s): {', '.join(refs)}", flush=True)

                # Fresh per-artifact Flathub user dir keeps disk usage bounded
                fh_repo = init_flathub_user_dir(fh_user_dir)
                comparisons: list[dict] = []
                for ref in refs:
                    print(f"  Comparing {ref} ...", flush=True)
                    comparisons.append(compare_ref(our_repo, fh_user_dir, fh_repo, ref, flathub_refs))

                run_reports.append(
                    {
                        "run_id": run_id,
                        "artifact": art_name,
                        "comparisons": comparisons,
                    }
                )
            # Free Flathub pulled objects after each artifact
            shutil.rmtree(fh_user_dir, ignore_errors=True)

    md = render_markdown(run_reports)
    out_md = Path(args.out_md)
    out_md.parent.mkdir(parents=True, exist_ok=True)
    out_md.write_text(md, encoding="utf-8")
    if args.out_json:
        out_json = Path(args.out_json)
        out_json.parent.mkdir(parents=True, exist_ok=True)
        out_json.write_text(json.dumps(run_reports, indent=2) + "\n", encoding="utf-8")
    print(f"\nWrote parity report to {out_md}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
