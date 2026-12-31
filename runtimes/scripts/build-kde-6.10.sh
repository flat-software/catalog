#!/usr/bin/env bash
# Build and export org.kde.Platform//6.10 (and optional org.kde.Sdk//6.10) from
# the pinned flatpak-kde-runtime revision in runtimes/pins.json into an
# archive-z2 OSTree repository ready for verification or tools/publish-ostree.py.
#
# Intended to run inside ghcr.io/flathub-infra/flatpak-github-actions:freedesktop-25.08.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

PINS_FILE="${REPO_ROOT}/runtimes/pins.json"
ARCH=""
WORKDIR=""
OUT_REPO=""
CACHE_DIR=""
DEPS_REMOTE="flathub"
INCLUDE_SDK=1
KEEP_BUILDDIR=0

usage() {
  cat <<'EOF'
Usage: build-kde-6.10.sh [options]

Options:
  --arch <x86_64|aarch64>   Target Flatpak architecture (default: host arch)
  --pins <path>             Path to runtimes/pins.json
  --workdir <path>          Working directory for git checkout and flatpak-builder staging
  --out-repo <path>         Destination archive-z2 OSTree repo (default: <workdir>/repo)
  --cache-dir <path>        flatpak-builder state/cache directory (default: <workdir>/fb-cache)
  --deps-remote <name>      Flatpak remote for build-time 25.08 SDK sub-extensions (default: flathub)
  --include-sdk             Export org.kde.Sdk//6.10 ref in addition to Platform/Locale (default)
  --no-sdk                  Export org.kde.Platform//6.10 and Locale refs only
  --keep-builddir           Preserve temporary staging repo and builddir after export
  -h, --help                Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --arch)
      ARCH="${2:?missing value for --arch}"
      shift 2
      ;;
    --pins)
      PINS_FILE="${2:?missing value for --pins}"
      shift 2
      ;;
    --workdir)
      WORKDIR="${2:?missing value for --workdir}"
      shift 2
      ;;
    --out-repo)
      OUT_REPO="${2:?missing value for --out-repo}"
      shift 2
      ;;
    --cache-dir)
      CACHE_DIR="${2:?missing value for --cache-dir}"
      shift 2
      ;;
    --deps-remote)
      DEPS_REMOTE="${2:?missing value for --deps-remote}"
      shift 2
      ;;
    --include-sdk)
      INCLUDE_SDK=1
      shift
      ;;
    --no-sdk)
      INCLUDE_SDK=0
      shift
      ;;
    --keep-builddir)
      KEEP_BUILDDIR=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "ERROR: Unknown argument: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [[ -z "${ARCH}" ]]; then
  ARCH="$(uname -m)"
fi

case "${ARCH}" in
  x86_64|aarch64)
    ;;
  *)
    echo "ERROR: Unsupported architecture '${ARCH}'. Expected x86_64 or aarch64." >&2
    exit 1
    ;;
esac

for cmd in git flatpak-builder flatpak ostree python3; do
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    echo "ERROR: Required command not found in PATH: ${cmd}" >&2
    exit 1
  fi
done

if [[ ! -f "${PINS_FILE}" ]]; then
  echo "ERROR: Pins file not found: ${PINS_FILE}" >&2
  exit 1
fi

if [[ -z "${WORKDIR}" ]]; then
  WORKDIR="$(mktemp -d "${TMPDIR:-/tmp}/flatport-kde-6.10-XXXXXX")"
fi
mkdir -p "${WORKDIR}"
WORKDIR="$(cd "${WORKDIR}" && pwd)"

if [[ -z "${OUT_REPO}" ]]; then
  OUT_REPO="${WORKDIR}/repo"
fi
if [[ -z "${CACHE_DIR}" ]]; then
  CACHE_DIR="${WORKDIR}/fb-cache"
fi

read_pin_field() {
  python3 - "${PINS_FILE}" "$@" <<'PY'
import json, sys

with open(sys.argv[1], encoding="utf-8") as fh:
    data = json.load(fh)

cur = data
for part in sys.argv[2:]:
    cur = cur[part]

if isinstance(cur, list):
    for item in cur:
        print(item)
else:
    print(cur)
PY
}

UPSTREAM_REPO="$(read_pin_field runtimes kde-6.10 repo)"
UPSTREAM_BRANCH="$(read_pin_field runtimes kde-6.10 branch)"
UPSTREAM_COMMIT="$(read_pin_field runtimes kde-6.10 commit)"
MANIFEST_TEMPLATE="$(read_pin_field runtimes kde-6.10 manifest_template)"
BASE_FDSDK_BRANCH="$(read_pin_field runtimes kde-6.10 base_freedesktop_branch)"

echo "==> Flatport Runtime Build: kde-6.10"
echo "    Arch:             ${ARCH}"
echo "    Upstream repo:    ${UPSTREAM_REPO}"
echo "    Branch:           ${UPSTREAM_BRANCH}"
echo "    Commit:           ${UPSTREAM_COMMIT}"
echo "    Base freedesktop: ${BASE_FDSDK_BRANCH}"
echo "    Include SDK:      ${INCLUDE_SDK}"
echo "    Build deps remote:${DEPS_REMOTE}"
echo "    Output repo:      ${OUT_REPO}"

SRC_DIR="${WORKDIR}/flatpak-kde-runtime"
STAGE_REPO="${WORKDIR}/stage-repo"
BUILDDIR="${WORKDIR}/sdk-build"
GENERATED_MANIFEST="${SRC_DIR}/org.kde.Sdk.json"

cleanup() {
  if [[ "${KEEP_BUILDDIR}" -eq 0 ]]; then
    rm -rf "${STAGE_REPO}" "${BUILDDIR}"
  fi
}
trap cleanup EXIT

# 1. Check out flatpak-kde-runtime at the exact pinned commit.
if [[ -d "${SRC_DIR}/.git" ]]; then
  CURRENT_HEAD="$(git -C "${SRC_DIR}" rev-parse HEAD 2>/dev/null || true)"
  if [[ "${CURRENT_HEAD}" != "${UPSTREAM_COMMIT}" ]]; then
    git -C "${SRC_DIR}" fetch --depth=1 origin "${UPSTREAM_COMMIT}"
    git -C "${SRC_DIR}" checkout --detach --force "${UPSTREAM_COMMIT}"
  fi
else
  rm -rf "${SRC_DIR}"
  mkdir -p "${SRC_DIR}"
  git -C "${SRC_DIR}" init -q
  git -C "${SRC_DIR}" remote add origin "${UPSTREAM_REPO}"
  git -C "${SRC_DIR}" fetch --depth=1 origin "${UPSTREAM_COMMIT}"
  git -C "${SRC_DIR}" checkout --detach --force FETCH_HEAD
fi

ACTUAL_COMMIT="$(git -C "${SRC_DIR}" rev-parse HEAD)"
if [[ "${ACTUAL_COMMIT}" != "${UPSTREAM_COMMIT}" ]]; then
  echo "ERROR: Checked out commit ${ACTUAL_COMMIT} does not match pinned ${UPSTREAM_COMMIT}." >&2
  exit 1
fi
echo "==> Verified flatpak-kde-runtime checkout at ${ACTUAL_COMMIT}"

# 2. Ensure build-time dependency remote is registered if needed for 25.08 SDK extensions
#    (org.freedesktop.Sdk.{Debug,Locale,Docs}//25.08 and org.freedesktop.Platform.Locale//25.08).
if [[ "${DEPS_REMOTE}" == "flathub" ]]; then
  flatpak --user remote-add --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
fi

# 3. Render org.kde.Sdk.json from org.kde.Sdk.json.in matching upstream KDE Makefile rules.
echo "==> Rendering ${GENERATED_MANIFEST} from ${MANIFEST_TEMPLATE} for ${ARCH}"
if [[ "${ARCH}" == "x86_64" ]]; then
  python3 "${SRC_DIR}/append-to-json.py" inherit-sdk-extensions \
    org.freedesktop.Sdk.Compat.i386 \
    org.freedesktop.Sdk.Compat.i386.Debug \
    < "${SRC_DIR}/${MANIFEST_TEMPLATE}" \
    | sed "s,@@SDK_ARCH@@,${ARCH},g" > "${GENERATED_MANIFEST}"
else
  sed "s,@@SDK_ARCH@@,${ARCH},g" "${SRC_DIR}/${MANIFEST_TEMPLATE}" > "${GENERATED_MANIFEST}"
fi

# We never export .Debug refs; disable per-module DWARF debuginfo extraction/compression
# (while keeping binaries stripped) to cut build/link I/O overhead substantially.
python3 - "${GENERATED_MANIFEST}" <<'PY'
import json, sys
from pathlib import Path
p = Path(sys.argv[1])
data = json.loads(p.read_text(encoding="utf-8"))
opts = data.setdefault("build-options", {})
opts["no-debuginfo"] = True
opts["strip"] = True
p.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
PY

# 4. Build org.kde.Platform//6.10 and org.kde.Sdk//6.10 into a staging archive-z2 repo.
rm -rf "${STAGE_REPO}" "${BUILDDIR}"
mkdir -p "${STAGE_REPO}" "${CACHE_DIR}"
ostree --repo="${STAGE_REPO}" init --mode=archive-z2

SUBJECT="Flatport KDE 6.10 runtime (${ACTUAL_COMMIT})"

# Prefer rofiles-fuse whenever FUSE works in this container: without it, flatpak-builder
# walks and re-hashes the entire growing /usr tree (~90k files) after every single module
# (~2.7 min x ~110 modules = ~5 hours of pure overhead).
ROFILES_FLAG=()
FUSE_PROBE_SRC="${WORKDIR}/.fuse-probe-src"
FUSE_PROBE_MNT="${WORKDIR}/.fuse-probe-mnt"
rm -rf "${FUSE_PROBE_SRC}" "${FUSE_PROBE_MNT}"
mkdir -p "${FUSE_PROBE_SRC}" "${FUSE_PROBE_MNT}"
if command -v rofiles-fuse >/dev/null 2>&1 && rofiles-fuse "${FUSE_PROBE_SRC}" "${FUSE_PROBE_MNT}" 2>/dev/null; then
  fusermount3 -u "${FUSE_PROBE_MNT}" 2>/dev/null || fusermount -u "${FUSE_PROBE_MNT}" 2>/dev/null || umount "${FUSE_PROBE_MNT}" 2>/dev/null || true
  echo "==> rofiles-fuse enabled (fast O(changed files) stage commits)"
else
  echo "==> WARNING: rofiles-fuse unavailable; falling back to --disable-rofiles-fuse"
  ROFILES_FLAG=(--disable-rofiles-fuse)
fi
rm -rf "${FUSE_PROBE_SRC}" "${FUSE_PROBE_MNT}"

echo "==> Running flatpak-builder for org.kde.Sdk//6.10 (${ARCH})"
flatpak-builder \
  --user \
  --install-deps-from="${DEPS_REMOTE}" \
  --arch="${ARCH}" \
  "${ROFILES_FLAG[@]}" \
  --force-clean \
  --ccache \
  --delete-build-dirs \
  --state-dir="${CACHE_DIR}" \
  --repo="${STAGE_REPO}" \
  --subject="${SUBJECT}" \
  "${BUILDDIR}" \
  "${GENERATED_MANIFEST}"

# 5. Export ONLY the allowlisted runtime (and optional SDK) refs into OUT_REPO.
rm -rf "${OUT_REPO}"
mkdir -p "${OUT_REPO}"
ostree --repo="${OUT_REPO}" init --mode=archive-z2

import_ref_list() {
  local src_repo="$1"
  shift
  local ref
  for ref in "$@"; do
    [[ -z "${ref}" ]] && continue
    if ! ostree --repo="${src_repo}" rev-parse "${ref}" >/dev/null 2>&1; then
      echo "ERROR: Expected ref '${ref}' was not produced in ${src_repo}" >&2
      echo "Available refs in ${src_repo}:" >&2
      ostree --repo="${src_repo}" refs >&2 || true
      exit 1
    fi
    echo "  + Importing ${ref}"
    flatpak build-commit-from \
      --no-update-summary \
      --disable-fsync \
      --src-repo="${src_repo}" \
      --src-ref="${ref}" \
      --subject="${SUBJECT}" \
      "${OUT_REPO}" "${ref}"
  done
}

mapfile -t NATIVE_RUNTIME_REFS < <(read_pin_field runtimes kde-6.10 target_refs "${ARCH}" runtime)
echo "==> Exporting native ${ARCH} KDE 6.10 runtime refs into ${OUT_REPO}"
import_ref_list "${STAGE_REPO}" "${NATIVE_RUNTIME_REFS[@]}"

EXPECTED_REFS=("${NATIVE_RUNTIME_REFS[@]}")

if [[ "${INCLUDE_SDK}" -eq 1 ]]; then
  mapfile -t NATIVE_SDK_REFS < <(read_pin_field runtimes kde-6.10 target_refs "${ARCH}" sdk)
  echo "==> Exporting native ${ARCH} KDE 6.10 SDK refs into ${OUT_REPO}"
  import_ref_list "${STAGE_REPO}" "${NATIVE_SDK_REFS[@]}"
  EXPECTED_REFS+=("${NATIVE_SDK_REFS[@]}")
fi

# 6. Drop unreferenced intermediate commits pulled by build-commit-from, then verify integrity and refs.
echo "==> Pruning unreferenced intermediate objects in ${OUT_REPO}"
ostree --repo="${OUT_REPO}" prune --refs-only --depth=0

echo "==> Verifying exported OSTree repository (${OUT_REPO})"
if ! ostree --repo="${OUT_REPO}" fsck; then
  echo "ERROR: ostree fsck failed on ${OUT_REPO}; checking stage repo integrity..." >&2
  ostree --repo="${STAGE_REPO}" fsck >&2 || true
  exit 1
fi

MISSING=0
for ref in "${EXPECTED_REFS[@]}"; do
  [[ -z "${ref}" ]] && continue
  if rev="$(ostree --repo="${OUT_REPO}" rev-parse "${ref}" 2>/dev/null)"; then
    printf '  [OK] %-62s %s\n' "${ref}" "${rev}"
  else
    printf '  [MISSING] %s\n' "${ref}" >&2
    MISSING=1
  fi
done

if [[ "${MISSING}" -ne 0 ]]; then
  echo "ERROR: One or more required OSTree refs are missing from ${OUT_REPO}." >&2
  exit 1
fi

echo "==> Successfully exported and verified ${#EXPECTED_REFS[@]} OSTree ref(s) in ${OUT_REPO}"
