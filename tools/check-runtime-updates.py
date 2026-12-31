#!/usr/bin/env python3
"""Check upstream repositories for Flatport source-built runtime and extension updates.

Reads runtimes/pins.json and queries the authoritative upstream repositories for all
five active runtime/extension targets:
  - freedesktop-26.08            (GitLab: freedesktop-sdk/freedesktop-sdk release/26.08)
  - freedesktop-25.08-extensions (GitLab: freedesktop-sdk/freedesktop-sdk release/25.08)
  - gnome-51                     (GitLab GNOME: GNOME/gnome-build-meta gnome-51)
  - kde-6.10                     (KDE Invent: packaging/flatpak-kde-runtime qt6.10)
  - gl-nvidia                    (GitHub: flathub/org.freedesktop.Platform.GL.nvidia master)

Uses Python 3 standard library only (zero external pip dependencies).
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_PINS = ROOT / "runtimes" / "pins.json"
USER_AGENT = "flatport-runtime-update-checker/1.0"

ALL_TARGETS = (
    "freedesktop-26.08",
    "freedesktop-25.08-extensions",
    "gnome-51",
    "kde-6.10",
    "gl-nvidia",
)

BST2_IMAGE_RE = re.compile(
    r"(registry\.gitlab\.com/freedesktop-sdk/infrastructure/freedesktop-sdk-docker-images/bst2:([A-Za-z0-9._-]+))"
)
DOCKER_REGISTRY_RE = re.compile(r'^\s*DOCKER_REGISTRY\s*:\s*["\']?([^"\'\s#]+)["\']?', re.MULTILINE)
DOCKER_IMAGE_ID_RE = re.compile(r'^\s*DOCKER_IMAGE_ID\s*:\s*["\']?([A-Za-z0-9._-]+)["\']?', re.MULTILINE)
BST2_VAR_REF_RE = re.compile(r'bst2:\$?\{?DOCKER_IMAGE_ID\}?')
KDE_RUNTIME_VERSION_RE = re.compile(r'"runtime-version"\s*:\s*"([^"]+)"')
SHELL_VAR_RE = re.compile(r'^([A-Z0-9_]+)="([^"]*)"', re.MULTILINE)
NVIDIA_VERSION_RE = re.compile(r"^[0-9]+(?:\.[0-9]+)+$")


class UpstreamCheckError(RuntimeError):
    """Raised when an upstream API request or response parsing fails."""


def resolve_github_token() -> str | None:
    """Resolve a GitHub token from GITHUB_TOKEN, GH_TOKEN, or `gh auth token`."""
    for env_key in ("GITHUB_TOKEN", "GH_TOKEN"):
        token = (os.environ.get(env_key) or "").strip()
        if token:
            return token

    if shutil.which("gh"):
        try:
            res = subprocess.run(
                ["gh", "auth", "token"],
                capture_output=True,
                text=True,
                timeout=5,
                check=False,
            )
            if res.returncode == 0:
                token = res.stdout.strip()
                if token:
                    return token
        except (OSError, subprocess.SubprocessError):
            pass

    return None


def http_request(
    url: str,
    *,
    headers: dict[str, str] | None = None,
    method: str = "GET",
    timeout: int = 20,
    retries: int = 2,
) -> tuple[int, bytes]:
    req_headers = {"User-Agent": USER_AGENT}
    if headers:
        req_headers.update(headers)

    last_err: Exception | None = None
    for attempt in range(retries + 1):
        req = urllib.request.Request(url, headers=req_headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                body = b"" if method == "HEAD" else resp.read()
                return resp.status, body
        except urllib.error.HTTPError as exc:
            last_err = exc
            if exc.code in (429, 500, 502, 503, 504) and attempt < retries:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise UpstreamCheckError(f"Network error fetching {url}: {exc}") from exc

    raise UpstreamCheckError(f"Failed fetching {url}: {last_err}")


def fetch_json(url: str, *, headers: dict[str, str] | None = None, timeout: int = 20) -> Any:
    hdrs = {"Accept": "application/json"}
    if headers:
        hdrs.update(headers)
    try:
        _, raw = http_request(url, headers=hdrs, timeout=timeout)
    except urllib.error.HTTPError as exc:
        detail = ""
        try:
            detail = exc.read().decode("utf-8", errors="replace").strip()[:200]
        except Exception:
            pass
        raise UpstreamCheckError(f"HTTP {exc.code} for {url}: {detail or exc.reason}") from exc
    try:
        return json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise UpstreamCheckError(f"Invalid JSON from {url}: {exc}") from exc


def fetch_text(
    url: str,
    *,
    headers: dict[str, str] | None = None,
    timeout: int = 20,
    allow_404: bool = False,
) -> str | None:
    try:
        _, raw = http_request(url, headers=headers, timeout=timeout)
        return raw.decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        if allow_404 and exc.code == 404:
            return None
        raise UpstreamCheckError(f"HTTP {exc.code} for {url}: {exc.reason}") from exc


def url_exists(url: str, *, headers: dict[str, str] | None = None, timeout: int = 15) -> bool:
    try:
        status, _ = http_request(url, headers=headers, method="HEAD", timeout=timeout, retries=1)
        return 200 <= status < 300
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            return False
        raise UpstreamCheckError(f"HTTP {exc.code} checking {url}: {exc.reason}") from exc


def parse_gitlab_project(repo_url: str) -> tuple[str, str, str]:
    """Return (base_origin, project_path, web_url) for a GitLab/KDE Invent repository URL."""
    parsed = urllib.parse.urlparse(repo_url.strip())
    origin = f"{parsed.scheme}://{parsed.netloc}"
    path = parsed.path.strip("/")
    if path.endswith(".git"):
        path = path[:-4]
    web_url = f"{origin}/{path}"
    return origin, path, web_url


def parse_github_project(repo_url: str) -> tuple[str, str, str]:
    """Return (owner, repo, web_url) for a GitHub repository URL."""
    parsed = urllib.parse.urlparse(repo_url.strip())
    path = parsed.path.strip("/")
    if path.endswith(".git"):
        path = path[:-4]
    parts = path.split("/")
    if len(parts) < 2:
        raise UpstreamCheckError(f"Unsupported GitHub repo URL: {repo_url}")
    owner, repo = parts[0], parts[1]
    return owner, repo, f"https://github.com/{owner}/{repo}"


def extract_bst2_container_image(ci_texts: list[str]) -> str | None:
    """Extract the pinned freedesktop-sdk bst2 container image from GitLab CI YAML text(s)."""
    combined = "\n".join(t for t in ci_texts if t)
    if not combined:
        return None

    direct = BST2_IMAGE_RE.search(combined)
    if direct:
        return direct.group(1)

    image_id_match = DOCKER_IMAGE_ID_RE.search(combined)
    if image_id_match:
        image_id = image_id_match.group(1).strip()
        reg_match = DOCKER_REGISTRY_RE.search(combined)
        registry = (
            reg_match.group(1).strip().rstrip("/")
            if reg_match
            else "registry.gitlab.com/freedesktop-sdk/infrastructure/freedesktop-sdk-docker-images"
        )
        if "freedesktop-sdk-docker-images" in registry or BST2_VAR_REF_RE.search(combined):
            return f"{registry}/bst2:{image_id}"

    return None


def version_key(ver: str) -> tuple[int, ...]:
    return tuple(int(part) for part in ver.split("."))


def version_major(ver: str) -> int:
    return int(ver.split(".", 1)[0])


def parse_nvidia_versions_sh(content: str) -> dict[str, list[str]]:
    """Parse driver version lists from upstream versions.sh."""
    variables: dict[str, list[str]] = {}
    for match in SHELL_VAR_RE.finditer(content):
        name, raw_val = match.group(1), match.group(2)
        versions = [tok for tok in raw_val.split() if NVIDIA_VERSION_RE.match(tok)]
        variables[name] = versions
    return variables


def latest_by_major(versions: list[str]) -> dict[int, str]:
    best: dict[int, str] = {}
    for ver in versions:
        major = version_major(ver)
        prev = best.get(major)
        if prev is None or version_key(ver) > version_key(prev):
            best[major] = ver
    return best


def compute_nvidia_driver_updates(
    pinned_versions: list[str],
    upstream_versions: list[str],
) -> tuple[list[str], list[dict[str, str]]]:
    """Compare a pinned NVIDIA driver bucket against upstream versions.sh.

    Returns (updated_list, detected_new_entries) where each entry describes either:
      - a newer point release on a tracked major branch, or
      - a brand-new major branch newer than the highest currently pinned major.
    """
    upstream_best = latest_by_major(upstream_versions)
    pinned_by_major: dict[int, str] = {}
    for ver in pinned_versions:
        major = version_major(ver)
        if major not in pinned_by_major or version_key(ver) > version_key(pinned_by_major[major]):
            pinned_by_major[major] = ver

    max_pinned_major = max(pinned_by_major) if pinned_by_major else 0
    detected: list[dict[str, str]] = []
    merged_by_major = dict(pinned_by_major)

    for major, up_ver in sorted(upstream_best.items(), reverse=True):
        if major > max_pinned_major:
            detected.append({"version": up_ver, "previous": "", "kind": "new-series"})
            merged_by_major[major] = up_ver
        elif major in pinned_by_major and version_key(up_ver) > version_key(pinned_by_major[major]):
            detected.append(
                {
                    "version": up_ver,
                    "previous": pinned_by_major[major],
                    "kind": "point-update",
                }
            )
            merged_by_major[major] = up_ver

    updated_list = [merged_by_major[m] for m in sorted(merged_by_major, reverse=True)]
    return updated_list, detected


def check_gitlab_bst_target(
    target: str,
    entry: dict[str, Any],
    ci_files: tuple[str, ...],
    timeout: int,
) -> dict[str, Any]:
    origin, project_path, web_url = parse_gitlab_project(entry["repo"])
    encoded_project = urllib.parse.quote(project_path, safe="")
    branch = entry["branch"]
    encoded_branch = urllib.parse.quote(branch, safe="")

    branch_url = f"{origin}/api/v4/projects/{encoded_project}/repository/branches/{encoded_branch}"
    branch_data = fetch_json(branch_url, timeout=timeout)
    commit_obj = branch_data.get("commit") or {}
    upstream_commit = (commit_obj.get("id") or "").strip()
    if not upstream_commit:
        raise UpstreamCheckError(f"{target}: missing commit.id in response from {branch_url}")

    commit_date = (commit_obj.get("committed_date") or "").strip()
    commit_title = (commit_obj.get("title") or "").strip()
    current_commit = (entry.get("commit") or "").strip()
    commit_changed = upstream_commit != current_commit

    ci_texts: list[str] = []
    for idx, ci_file in enumerate(ci_files):
        encoded_file = urllib.parse.quote(ci_file, safe="")
        raw_url = (
            f"{origin}/api/v4/projects/{encoded_project}/repository/files/"
            f"{encoded_file}/raw?ref={urllib.parse.quote(upstream_commit, safe='')}"
        )
        txt = fetch_text(raw_url, timeout=timeout, allow_404=(idx > 0))
        if txt:
            ci_texts.append(txt)

    current_image = (entry.get("container_image") or "").strip()
    upstream_image = extract_bst2_container_image(ci_texts)
    warnings: list[str] = []
    if not upstream_image:
        warnings.append(
            f"Could not parse pinned bst2 container image from {', '.join(ci_files)} at {upstream_commit[:12]}."
        )
        container_changed = False
    else:
        container_changed = upstream_image != current_image

    changes: list[str] = []
    if commit_changed:
        changes.append(f"commit: {current_commit[:12]} -> {upstream_commit[:12]}")
    if container_changed and upstream_image:
        old_tag = current_image.rsplit(":", 1)[-1][:12]
        new_tag = upstream_image.rsplit(":", 1)[-1][:12]
        changes.append(f"container_image: bst2:{old_tag} -> bst2:{new_tag}")

    update_available = commit_changed or container_changed
    return {
        "target": target,
        "status": "update-available" if update_available else "up-to-date",
        "repo": entry["repo"],
        "web_url": web_url,
        "branch": branch,
        "current_commit": current_commit,
        "upstream_commit": upstream_commit,
        "commit_changed": commit_changed,
        "commit_date": commit_date,
        "commit_title": commit_title,
        "commit_url": f"{web_url}/-/commit/{upstream_commit}",
        "compare_url": f"{web_url}/-/compare/{current_commit}...{upstream_commit}" if commit_changed else "",
        "current_container_image": current_image,
        "upstream_container_image": upstream_image or current_image,
        "container_image_changed": container_changed,
        "changes": changes,
        "warnings": warnings,
        "dry_run_command": (
            f"gh workflow run build-runtimes.yml -f runtime={target} -f arches=both -f publish=false"
        ),
    }


def check_kde_target(target: str, entry: dict[str, Any], timeout: int) -> dict[str, Any]:
    origin, project_path, web_url = parse_gitlab_project(entry["repo"])
    encoded_project = urllib.parse.quote(project_path, safe="")
    branch = entry["branch"]
    encoded_branch = urllib.parse.quote(branch, safe="")

    branch_url = f"{origin}/api/v4/projects/{encoded_project}/repository/branches/{encoded_branch}"
    branch_data = fetch_json(branch_url, timeout=timeout)
    commit_obj = branch_data.get("commit") or {}
    upstream_commit = (commit_obj.get("id") or "").strip()
    if not upstream_commit:
        raise UpstreamCheckError(f"{target}: missing commit.id in response from {branch_url}")

    commit_date = (commit_obj.get("committed_date") or "").strip()
    commit_title = (commit_obj.get("title") or "").strip()
    current_commit = (entry.get("commit") or "").strip()
    commit_changed = upstream_commit != current_commit

    manifest_name = entry.get("manifest_template") or "org.kde.Sdk.json.in"
    encoded_file = urllib.parse.quote(manifest_name, safe="")
    raw_url = (
        f"{origin}/api/v4/projects/{encoded_project}/repository/files/"
        f"{encoded_file}/raw?ref={urllib.parse.quote(upstream_commit, safe='')}"
    )
    manifest_text = fetch_text(raw_url, timeout=timeout) or ""
    rv_match = KDE_RUNTIME_VERSION_RE.search(manifest_text)
    current_rv = (entry.get("base_freedesktop_branch") or "").strip()
    upstream_rv = rv_match.group(1).strip() if rv_match else ""

    warnings: list[str] = []
    if not upstream_rv:
        warnings.append(f"Could not parse runtime-version from {manifest_name} at {upstream_commit[:12]}.")
        rv_changed = False
    else:
        rv_changed = bool(current_rv and upstream_rv != current_rv)
        if rv_changed:
            warnings.append(
                f"Upstream {manifest_name} changed runtime-version from {current_rv} to {upstream_rv}; "
                "review base_freedesktop_branch, container_image, and Freedesktop extension set manually."
            )

    changes: list[str] = []
    if commit_changed:
        changes.append(f"commit: {current_commit[:12]} -> {upstream_commit[:12]}")
    if rv_changed:
        changes.append(f"runtime-version: {current_rv} -> {upstream_rv} (manual review required)")

    update_available = commit_changed or rv_changed
    return {
        "target": target,
        "status": "update-available" if update_available else "up-to-date",
        "repo": entry["repo"],
        "web_url": web_url,
        "branch": branch,
        "current_commit": current_commit,
        "upstream_commit": upstream_commit,
        "commit_changed": commit_changed,
        "commit_date": commit_date,
        "commit_title": commit_title,
        "commit_url": f"{web_url}/-/commit/{upstream_commit}",
        "compare_url": f"{web_url}/-/compare/{current_commit}...{upstream_commit}" if commit_changed else "",
        "current_runtime_version": current_rv,
        "upstream_runtime_version": upstream_rv or current_rv,
        "runtime_version_changed": rv_changed,
        "changes": changes,
        "warnings": warnings,
        "dry_run_command": (
            f"gh workflow run build-runtimes.yml -f runtime={target} -f arches=both -f publish=false"
        ),
    }


def check_gl_nvidia_target(
    target: str,
    entry: dict[str, Any],
    github_token: str | None,
    timeout: int,
) -> dict[str, Any]:
    owner, repo, web_url = parse_github_project(entry["upstream_metadata_repo"])
    branch = entry.get("upstream_metadata_branch") or "master"
    gh_headers: dict[str, str] = {"Accept": "application/vnd.github+json"}
    if github_token:
        gh_headers["Authorization"] = f"Bearer {github_token}"

    commit_api_url = (
        f"https://api.github.com/repos/{owner}/{repo}/commits/{urllib.parse.quote(branch, safe='')}"
    )
    commit_data = fetch_json(commit_api_url, headers=gh_headers, timeout=timeout)
    upstream_commit = (commit_data.get("sha") or "").strip()
    if not upstream_commit:
        raise UpstreamCheckError(f"{target}: missing sha in response from {commit_api_url}")

    commit_meta = commit_data.get("commit") or {}
    commit_date = (
        (commit_meta.get("committer") or {}).get("date")
        or (commit_meta.get("author") or {}).get("date")
        or ""
    ).strip()
    commit_title = ((commit_meta.get("message") or "").splitlines() or [""])[0].strip()

    current_commit = (entry.get("upstream_metadata_commit") or "").strip()
    commit_changed = upstream_commit != current_commit

    # Fetch versions.sh at the latest commit (raw.githubusercontent.com avoids REST rate limits).
    raw_base = f"https://raw.githubusercontent.com/{owner}/{repo}/{upstream_commit}"
    versions_text = fetch_text(f"{raw_base}/versions.sh", timeout=timeout, allow_404=True)
    if versions_text is None:
        contents = fetch_json(
            f"https://api.github.com/repos/{owner}/{repo}/contents/versions.sh?ref={upstream_commit}",
            headers=gh_headers,
            timeout=timeout,
        )
        versions_text = base64.b64decode(contents["content"]).decode("utf-8", errors="replace")

    parsed_vars = parse_nvidia_versions_sh(versions_text)
    upstream_prod = parsed_vars.get("PRODUCTION_VERSIONS", [])
    upstream_nf = parsed_vars.get("NEW_FEATURE_VERSIONS", [])

    warnings: list[str] = []
    if not upstream_prod:
        warnings.append("Could not parse PRODUCTION_VERSIONS from upstream versions.sh.")
    if not upstream_nf:
        warnings.append("Could not parse NEW_FEATURE_VERSIONS from upstream versions.sh.")

    tmpl = entry.get("driver_versions_template") or {}
    pinned_prod = list(tmpl.get("production") or [])
    pinned_nf = list(tmpl.get("new_feature") or [])

    _, raw_new_prod = compute_nvidia_driver_updates(pinned_prod, upstream_prod)
    _, raw_new_nf = compute_nvidia_driver_updates(pinned_nf, upstream_nf)

    configured_arches = list(entry.get("arches") or ["x86_64", "aarch64"])
    required_data_arches: list[str] = []
    if "x86_64" in configured_arches:
        required_data_arches.extend(["x86_64", "i386"])
    if "aarch64" in configured_arches:
        required_data_arches.append("aarch64")

    # Verify data/nvidia-<ver>-<arch>.data exists at upstream_commit for every newly detected driver.
    verified_arches_by_ver: dict[str, list[str]] = {}
    unverified_versions: list[dict[str, Any]] = []
    verified_new_prod: list[dict[str, str]] = []
    verified_new_nf: list[dict[str, str]] = []

    def verify_candidates(
        candidates: list[dict[str, str]],
        bucket: str,
    ) -> list[dict[str, str]]:
        accepted: list[dict[str, str]] = []
        for item in candidates:
            ver = item["version"]
            found_arches: list[str] = []
            for arch in required_data_arches:
                data_url = f"{raw_base}/data/nvidia-{ver}-{arch}.data"
                if url_exists(data_url, timeout=timeout):
                    found_arches.append(arch)
            verified_arches_by_ver[ver] = found_arches
            missing = [a for a in required_data_arches if a not in found_arches]
            if missing:
                unverified_versions.append(
                    {
                        "bucket": bucket,
                        "version": ver,
                        "found_arches": found_arches,
                        "missing_arches": missing,
                    }
                )
                warnings.append(
                    f"Skipping {bucket} driver {ver}: missing upstream data/ files for {', '.join(missing)}."
                )
            else:
                accepted.append(item)
        return accepted

    verified_new_prod = verify_candidates(raw_new_prod, "production")
    verified_new_nf = verify_candidates(raw_new_nf, "new_feature")

    # Recompute applied lists using only verified versions.
    def merge_verified(pinned: list[str], accepted: list[dict[str, str]]) -> list[str]:
        by_major = {version_major(v): v for v in pinned}
        for item in accepted:
            ver = item["version"]
            by_major[version_major(ver)] = ver
        return [by_major[m] for m in sorted(by_major, reverse=True)]

    updated_prod = merge_verified(pinned_prod, verified_new_prod)
    updated_nf = merge_verified(pinned_nf, verified_new_nf)

    current_baseline = list(entry.get("baseline_versions") or [])
    recommended_baseline = list(current_baseline)
    if updated_prod:
        newest_prod = updated_prod[0]
        if not current_baseline or version_key(newest_prod) > version_key(current_baseline[0]):
            recommended_baseline = [newest_prod]
    baseline_changed = recommended_baseline != current_baseline

    changes: list[str] = []
    if commit_changed:
        changes.append(f"commit: {current_commit[:12]} -> {upstream_commit[:12]}")
    if verified_new_prod:
        prod_desc = ", ".join(
            f"{x['previous']}->{x['version']}" if x["previous"] else f"+{x['version']}"
            for x in verified_new_prod
        )
        changes.append(f"production drivers: {prod_desc}")
    if verified_new_nf:
        nf_desc = ", ".join(
            f"{x['previous']}->{x['version']}" if x["previous"] else f"+{x['version']}"
            for x in verified_new_nf
        )
        changes.append(f"new_feature drivers: {nf_desc}")
    if baseline_changed:
        old_b = current_baseline[0] if current_baseline else "none"
        changes.append(f"baseline: {old_b} -> {recommended_baseline[0]}")

    update_available = bool(
        commit_changed or verified_new_prod or verified_new_nf or baseline_changed
    )
    nvidia_spec = "all" if (verified_new_prod or verified_new_nf) else "baseline"
    return {
        "target": target,
        "status": "update-available" if update_available else "up-to-date",
        "repo": entry["upstream_metadata_repo"],
        "web_url": web_url,
        "branch": branch,
        "current_commit": current_commit,
        "upstream_commit": upstream_commit,
        "commit_changed": commit_changed,
        "commit_date": commit_date,
        "commit_title": commit_title,
        "commit_url": f"{web_url}/commit/{upstream_commit}",
        "compare_url": f"{web_url}/compare/{current_commit}...{upstream_commit}" if commit_changed else "",
        "current_baseline_versions": current_baseline,
        "recommended_baseline_versions": recommended_baseline,
        "baseline_changed": baseline_changed,
        "new_production_versions": verified_new_prod,
        "new_feature_versions": verified_new_nf,
        "updated_production_versions": updated_prod,
        "updated_new_feature_versions": updated_nf,
        "verified_arches_by_version": verified_arches_by_ver,
        "unverified_versions": unverified_versions,
        "changes": changes,
        "warnings": warnings,
        "dry_run_command": (
            f"gh workflow run build-runtimes.yml -f runtime={target} "
            f"-f arches=both -f nvidia_versions={nvidia_spec} -f publish=false"
        ),
    }


def check_target(
    target: str,
    pins: dict[str, Any],
    github_token: str | None,
    timeout: int,
) -> dict[str, Any]:
    if target in ("freedesktop-26.08", "freedesktop-25.08-extensions"):
        entry = (pins.get("runtimes") or {}).get(target)
        if not entry:
            raise UpstreamCheckError(f"Missing runtimes.{target} in pins.json")
        return check_gitlab_bst_target(target, entry, (".gitlab-ci.yml",), timeout)

    if target == "gnome-51":
        entry = (pins.get("runtimes") or {}).get(target)
        if not entry:
            raise UpstreamCheckError(f"Missing runtimes.{target} in pins.json")
        return check_gitlab_bst_target(
            target,
            entry,
            (".gitlab-ci.yml", ".gitlab-ci/arch.yml"),
            timeout,
        )

    if target == "kde-6.10":
        entry = (pins.get("runtimes") or {}).get(target)
        if not entry:
            raise UpstreamCheckError(f"Missing runtimes.{target} in pins.json")
        return check_kde_target(target, entry, timeout)

    if target == "gl-nvidia":
        entry = (pins.get("extra_data_extensions") or {}).get("gl_nvidia")
        if not entry:
            raise UpstreamCheckError("Missing extra_data_extensions.gl_nvidia in pins.json")
        return check_gl_nvidia_target(target, entry, github_token, timeout)

    raise UpstreamCheckError(f"Unsupported runtime target: {target}")


def apply_updates_to_pins(pins: dict[str, Any], results: list[dict[str, Any]]) -> bool:
    """Apply verified upstream updates to the in-memory pins dictionary.

    Returns True if any field in pins was modified.
    """
    modified = False
    for res in results:
        target = res["target"]
        if res["status"] != "update-available":
            continue

        if target in ("freedesktop-26.08", "freedesktop-25.08-extensions", "gnome-51"):
            entry = pins["runtimes"][target]
            if res["commit_changed"]:
                entry["commit"] = res["upstream_commit"]
                modified = True
            if res.get("container_image_changed") and res.get("upstream_container_image"):
                entry["container_image"] = res["upstream_container_image"]
                modified = True

        elif target == "kde-6.10":
            entry = pins["runtimes"][target]
            if res["commit_changed"]:
                entry["commit"] = res["upstream_commit"]
                modified = True

        elif target == "gl-nvidia":
            entry = pins["extra_data_extensions"]["gl_nvidia"]
            if res["commit_changed"]:
                entry["upstream_metadata_commit"] = res["upstream_commit"]
                modified = True
            tmpl = entry.setdefault("driver_versions_template", {})
            if res.get("new_production_versions"):
                tmpl["production"] = res["updated_production_versions"]
                modified = True
            if res.get("new_feature_versions"):
                tmpl["new_feature"] = res["updated_new_feature_versions"]
                modified = True
            if res.get("baseline_changed") and res.get("recommended_baseline_versions"):
                new_baseline = res["recommended_baseline_versions"]
                entry["baseline_versions"] = new_baseline
                ref_patterns = entry.get("ref_patterns") or {}
                if ref_patterns:
                    rebuilt_refs: dict[str, list[str]] = {}
                    for arch, patterns in ref_patterns.items():
                        refs_for_arch: list[str] = []
                        for ver in new_baseline:
                            ver_dashed = ver.replace(".", "-")
                            for pat in patterns:
                                refs_for_arch.append(pat.replace("{version_dashed}", ver_dashed))
                        rebuilt_refs[arch] = refs_for_arch
                    entry["baseline_target_refs"] = rebuilt_refs
                modified = True

    return modified


def short_date(iso_ts: str) -> str:
    if not iso_ts:
        return "-"
    return iso_ts[:10]


def format_table(results: list[dict[str, Any]]) -> str:
    headers = ("Target", "Branch", "Current", "Upstream", "Status", "Details")
    rows: list[tuple[str, ...]] = []
    for res in results:
        details = "; ".join(res["changes"]) if res["changes"] else "up to date"
        if res.get("warnings"):
            details = f"{details} [WARN: {len(res['warnings'])}]"
        rows.append(
            (
                res["target"],
                res["branch"],
                res["current_commit"][:12],
                res["upstream_commit"][:12],
                res["status"],
                details,
            )
        )

    widths = [
        max(len(headers[i]), *(len(r[i]) for r in rows)) if rows else len(headers[i])
        for i in range(len(headers))
    ]

    def fmt_row(cols: tuple[str, ...]) -> str:
        return "  ".join(cols[i].ljust(widths[i]) for i in range(len(cols))).rstrip()

    lines = [
        fmt_row(headers),
        "  ".join("-" * w for w in widths),
    ]
    lines.extend(fmt_row(r) for r in rows)

    changed = [r for r in results if r["status"] == "update-available"]
    if changed:
        lines.append("")
        lines.append("Update details:")
        for res in changed:
            title = res.get("commit_title") or "(no commit title)"
            lines.append(
                f"  - {res['target']} ({res['branch']}): "
                f"{res['current_commit'][:12]} -> {res['upstream_commit'][:12]} "
                f"({short_date(res['commit_date'])}) {title}"
            )
            if res.get("container_image_changed"):
                lines.append(
                    f"      container_image: {res['current_container_image']} -> {res['upstream_container_image']}"
                )
            if res.get("runtime_version_changed"):
                lines.append(
                    f"      runtime-version: {res['current_runtime_version']} -> {res['upstream_runtime_version']}"
                )
            if res.get("new_production_versions"):
                vers = ", ".join(
                    f"{x['previous']} -> {x['version']}" if x["previous"] else x["version"]
                    for x in res["new_production_versions"]
                )
                lines.append(f"      new production NVIDIA drivers: {vers}")
            if res.get("new_feature_versions"):
                vers = ", ".join(
                    f"{x['previous']} -> {x['version']}" if x["previous"] else x["version"]
                    for x in res["new_feature_versions"]
                )
                lines.append(f"      new feature NVIDIA drivers: {vers}")
            if res.get("baseline_changed"):
                old_b = (res.get("current_baseline_versions") or ["none"])[0]
                new_b = (res.get("recommended_baseline_versions") or ["none"])[0]
                lines.append(f"      baseline NVIDIA driver: {old_b} -> {new_b}")

    all_warnings = [(r["target"], w) for r in results for w in r.get("warnings") or []]
    if all_warnings:
        lines.append("")
        lines.append("Warnings:")
        for target, msg in all_warnings:
            lines.append(f"  - [{target}] {msg}")

    lines.append("")
    if changed:
        lines.append(f"{len(changed)} of {len(results)} runtime target(s) have upstream updates available.")
    else:
        lines.append(f"All {len(results)} runtime target(s) are up to date.")
    return "\n".join(lines)


def escape_md(text: str) -> str:
    return text.replace("|", "\\|").replace("\n", " ").strip()


def format_markdown(results: list[dict[str, Any]], checked_at: str) -> str:
    changed = [r for r in results if r["status"] == "update-available"]
    unchanged = [r for r in results if r["status"] != "update-available"]

    lines: list[str] = ["## Pinned Runtime Source Updates", ""]
    if not changed:
        lines.append(f"All **{len(results)}** pinned runtime targets are up to date (checked `{checked_at}`).")
        lines.append("")
        lines.append("| Target | Branch | Pinned Commit | Latest Upstream Date |")
        lines.append("| --- | --- | --- | --- |")
        for res in results:
            c_link = f"[`{res['upstream_commit'][:12]}`]({res['commit_url']})"
            lines.append(
                f"| `{res['target']}` | `{res['branch']}` | {c_link} | `{short_date(res['commit_date'])}` |"
            )
        return "\n".join(lines) + "\n"

    lines.append(
        f"Automated upstream check (`{checked_at}`) detected updates for **{len(changed)}** of "
        f"**{len(results)}** pinned runtime targets in `runtimes/pins.json`."
    )
    lines.append("")
    lines.append("| Target | Branch | Pinned → Upstream | Date | Upstream Commit |")
    lines.append("| --- | --- | --- | --- | --- |")

    for res in changed:
        old_short = res["current_commit"][:12]
        new_short = res["upstream_commit"][:12]
        if res["commit_changed"]:
            commit_cell = f"`{old_short}` → [`{new_short}`]({res['commit_url']})"
            if res.get("compare_url"):
                commit_cell += f" ([diff]({res['compare_url']}))"
        else:
            commit_cell = f"[`{new_short}`]({res['commit_url']})"

        summary_bits = [escape_md(res.get("commit_title") or "")]
        if res.get("container_image_changed"):
            new_tag = res["upstream_container_image"].rsplit(":", 1)[-1][:12]
            summary_bits.append(f"**bst2 image updated** (`{new_tag}`)")
        if res.get("runtime_version_changed"):
            summary_bits.append(
                f"**runtime-version changed** (`{res['current_runtime_version']}` → `{res['upstream_runtime_version']}`)"
            )
        if res.get("new_production_versions"):
            vers = ", ".join(f"`{x['version']}`" for x in res["new_production_versions"])
            summary_bits.append(f"new production drivers: {vers}")
        if res.get("new_feature_versions"):
            vers = ", ".join(f"`{x['version']}`" for x in res["new_feature_versions"])
            summary_bits.append(f"new-feature drivers: {vers}")

        summary_str = "; ".join(b for b in summary_bits if b)
        lines.append(
            f"| `{res['target']}` | `{res['branch']}` | {commit_cell} | "
            f"`{short_date(res['commit_date'])}` | {summary_str} |"
        )

    # Extra detail sections for container image changes, KDE runtime-version, NVIDIA drivers, or warnings.
    detail_notes: list[str] = []
    for res in changed:
        if res.get("container_image_changed"):
            detail_notes.append(
                f"- **`{res['target']}` container image**: "
                f"`{res['current_container_image']}` → `{res['upstream_container_image']}`"
            )
        if res.get("runtime_version_changed"):
            detail_notes.append(
                f"- **`{res['target']}` `runtime-version` change (manual review required)**: "
                f"`{res['current_runtime_version']}` → `{res['upstream_runtime_version']}`"
            )
        if res.get("new_production_versions") or res.get("new_feature_versions") or res.get("baseline_changed"):
            nv_parts: list[str] = []
            if res.get("new_production_versions"):
                nv_parts.append(
                    "production: "
                    + ", ".join(
                        f"`{x['previous']}` → `{x['version']}`" if x["previous"] else f"`{x['version']}` (new series)"
                        for x in res["new_production_versions"]
                    )
                )
            if res.get("new_feature_versions"):
                nv_parts.append(
                    "new_feature: "
                    + ", ".join(
                        f"`{x['previous']}` → `{x['version']}`" if x["previous"] else f"`{x['version']}` (new series)"
                        for x in res["new_feature_versions"]
                    )
                )
            if res.get("baseline_changed"):
                old_b = (res.get("current_baseline_versions") or ["none"])[0]
                new_b = (res.get("recommended_baseline_versions") or ["none"])[0]
                nv_parts.append(f"baseline: `{old_b}` → `{new_b}`")
            detail_notes.append(f"- **`gl-nvidia` driver updates**: " + "; ".join(nv_parts))

    all_warnings = [(r["target"], w) for r in results for w in r.get("warnings") or []]
    for target, warn in all_warnings:
        detail_notes.append(f"- **Warning (`{target}`)**: {warn}")

    if detail_notes:
        lines.extend(["", "### Notable Changes & Warnings", ""])
        lines.extend(detail_notes)

    lines.extend(["", "### Dry-Run Verification Commands", ""])
    lines.append(
        "Run dry-run builds (`publish=false`) for each updated target before merging or publishing:"
    )
    lines.append("")
    lines.append("```bash")
    for res in changed:
        lines.append(res["dry_run_command"])
    lines.append("```")

    if unchanged:
        lines.extend(["", "### Up-to-Date Targets", ""])
        for res in unchanged:
            lines.append(
                f"- `{res['target']}` (`{res['branch']}` @ [`{res['upstream_commit'][:12]}`]({res['commit_url']}))"
            )

    lines.extend(
        [
            "",
            "> **Note:** This automated PR only updates `runtimes/pins.json`. It never auto-merges "
            "and never publishes runtime refs to `dl.flatport.org/repo/`.",
            "",
        ]
    )
    return "\n".join(lines)


def parse_target_list(raw: str | None) -> list[str]:
    if not raw or raw.strip().lower() == "all":
        return list(ALL_TARGETS)
    selected: list[str] = []
    for item in raw.split(","):
        name = item.strip()
        if not name:
            continue
        if name not in ALL_TARGETS:
            raise SystemExit(
                f"ERROR: Unknown target '{name}'. Valid targets: {', '.join(ALL_TARGETS)} (or 'all')."
            )
        if name not in selected:
            selected.append(name)
    if not selected:
        raise SystemExit("ERROR: --only produced an empty target list.")
    return selected


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Check upstream repositories for Flatport runtime and extension updates."
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Check upstream targets and print a human-readable summary table (default mode).",
    )
    parser.add_argument(
        "--exit-code",
        action="store_true",
        help="Exit with code 2 when one or more targets have upstream updates available.",
    )
    parser.add_argument(
        "--json",
        dest="output_json",
        action="store_true",
        help="Emit machine-readable JSON summary to stdout.",
    )
    parser.add_argument(
        "--markdown",
        metavar="PATH",
        help="Write a Markdown PR summary report to PATH.",
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Update runtimes/pins.json in place with verified upstream updates.",
    )
    parser.add_argument(
        "--only",
        metavar="TARGETS",
        help=f"Comma-separated subset of targets to check/apply ({', '.join(ALL_TARGETS)}, or 'all').",
    )
    parser.add_argument(
        "--pins",
        type=Path,
        default=DEFAULT_PINS,
        help=f"Path to pins.json (default: {DEFAULT_PINS}).",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=20,
        help="Per-request HTTP timeout in seconds (default: 20).",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    pins_path: Path = args.pins.resolve()
    if not pins_path.is_file():
        print(f"ERROR: Pins file not found: {pins_path}", file=sys.stderr)
        return 1

    try:
        pins = json.loads(pins_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"ERROR: Failed to read {pins_path}: {exc}", file=sys.stderr)
        return 1

    targets = parse_target_list(args.only)
    github_token = resolve_github_token() if "gl-nvidia" in targets else None

    results_by_target: dict[str, dict[str, Any]] = {}
    errors: list[tuple[str, str]] = []

    with ThreadPoolExecutor(max_workers=min(len(targets), 5)) as pool:
        future_map = {
            pool.submit(check_target, t, pins, github_token, args.timeout): t
            for t in targets
        }
        for fut in as_completed(future_map):
            target = future_map[fut]
            try:
                results_by_target[target] = fut.result()
            except Exception as exc:
                errors.append((target, str(exc)))

    if errors:
        for target, msg in sorted(errors):
            print(f"ERROR [{target}]: {msg}", file=sys.stderr)
        return 1

    ordered_results = [results_by_target[t] for t in targets]
    checked_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    changed_targets = [r["target"] for r in ordered_results if r["status"] == "update-available"]

    applied = False
    if args.apply and changed_targets:
        applied = apply_updates_to_pins(pins, ordered_results)
        if applied:
            pins_path.write_text(
                json.dumps(pins, indent=2, ensure_ascii=False) + "\n",
                encoding="utf-8",
            )

    if args.markdown:
        md_path = Path(args.markdown)
        md_path.parent.mkdir(parents=True, exist_ok=True)
        md_path.write_text(format_markdown(ordered_results, checked_at), encoding="utf-8")

    if args.output_json:
        try:
            rel_pins = str(pins_path.relative_to(ROOT))
        except ValueError:
            rel_pins = str(pins_path)
        payload = {
            "checked_at": checked_at,
            "pins_path": rel_pins,
            "applied": applied,
            "updates_available": bool(changed_targets),
            "changed_targets": changed_targets,
            "targets": ordered_results,
        }
        print(json.dumps(payload, indent=2, ensure_ascii=False))
    else:
        print(format_table(ordered_results))
        if applied:
            print(f"\nApplied updates to {pins_path}.")

    if args.exit_code and changed_targets:
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
