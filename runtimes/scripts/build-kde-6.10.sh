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
DEBUG_OUT_REPO=""
CACHE_DIR=""
DEPS_REMOTE="flathub"
INCLUDE_SDK=1
KEEP_BUILDDIR=0
STOP_AT=""
IMPORT_CACHE_TAR=""
EXPORT_CACHE_TAR=""

usage() {
  cat <<'EOF'
Usage: build-kde-6.10.sh [options]

Options:
  --arch <x86_64|aarch64>     Target Flatpak architecture (default: host arch)
  --pins <path>               Path to runtimes/pins.json
  --workdir <path>            Working directory for git checkout and flatpak-builder staging
  --out-repo <path>           Destination archive-z2 OSTree repo (default: <workdir>/repo)
  --debug-out-repo <path>     Optional separate OSTree repo for .Debug refs (keeps CI artifacts <10 GB)
  --cache-dir <path>          flatpak-builder state/cache directory (default: <workdir>/fb-cache)
  --deps-remote <name>        Flatpak remote for build-time 25.08 SDK sub-extensions (default: flathub)
  --include-sdk               Export org.kde.Sdk, Locale, Docs, and Debug refs in addition to Platform/Locale (default)
  --no-sdk                    Export org.kde.Platform//6.10 and Locale refs only
  --keep-builddir             Preserve temporary staging repo and builddir after export
  --stop-at <module>          Stop flatpak-builder before building <module> (skips repo export; for multi-stage CI)
  --import-cache-tar <path>   Pre-populate <cache-dir> (cache/ + checksums/) from a prior-stage tar/tar.zst (or <path>.part-* chunks)
  --export-cache-tar <path>   Archive <cache-dir> (cache/ + checksums/) to <path> (.tar.zst or .tar) after build
  -h, --help                  Show this help message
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
    --debug-out-repo)
      DEBUG_OUT_REPO="${2:?missing value for --debug-out-repo}"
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
    --stop-at)
      STOP_AT="${2:?missing value for --stop-at}"
      shift 2
      ;;
    --import-cache-tar)
      IMPORT_CACHE_TAR="${2:?missing value for --import-cache-tar}"
      shift 2
      ;;
    --export-cache-tar)
      EXPORT_CACHE_TAR="${2:?missing value for --export-cache-tar}"
      shift 2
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
echo "    Cache dir:        ${CACHE_DIR}"
if [[ -n "${STOP_AT}" ]]; then
  echo "    Stop at module:   ${STOP_AT} (staged build mode; skipping OSTree export)"
else
  echo "    Output repo:      ${OUT_REPO}"
  if [[ -n "${DEBUG_OUT_REPO}" ]]; then
    echo "    Debug out repo:   ${DEBUG_OUT_REPO}"
  fi
fi
if [[ -n "${IMPORT_CACHE_TAR}" ]]; then
  echo "    Import cache tar: ${IMPORT_CACHE_TAR}"
fi
if [[ -n "${EXPORT_CACHE_TAR}" ]]; then
  echo "    Export cache tar: ${EXPORT_CACHE_TAR}"
fi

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

# Keep upstream org.kde.Sdk.json.in build-options untouched (no-debuginfo: false, strip: false):
# flatpak-builder's builder_post_process_debuginfo() calls flatpak_break_hardlink() before eu-strip,
# which works cleanly under rofiles-fuse (unlike strip: true, whose builder_post_process_strip()
# runs GNU strip in-place and fails with EROFS on hardlinked binaries such as usr/bin/qtpaths)
# and produces org.kde.Sdk.Debug//6.10 for full Flathub parity.
if [[ -n "${STOP_AT}" ]]; then
  python3 - "${GENERATED_MANIFEST}" "${STOP_AT}" <<'PY'
import json, sys
from pathlib import Path

p = Path(sys.argv[1])
stop_at = sys.argv[2]
data = json.loads(p.read_text(encoding="utf-8"))

def collect_names(mods):
    names = set()
    for m in mods:
        if isinstance(m, dict):
            if "name" in m:
                names.add(m["name"])
            if "modules" in m:
                names.update(collect_names(m["modules"]))
    return names

all_names = collect_names(data.get("modules", []))
if stop_at not in all_names:
    raise SystemExit(
        f"ERROR: --stop-at module '{stop_at}' was not found in {p} ({len(all_names)} modules)."
    )
PY
fi

# 4. Prepare cache dir (optionally importing a prior-stage cache archive or split chunks).
rm -rf "${STAGE_REPO}" "${BUILDDIR}"
mkdir -p "${CACHE_DIR}"

if [[ -n "${IMPORT_CACHE_TAR}" ]]; then
  IMPORT_PARTS=()
  if [[ -f "${IMPORT_CACHE_TAR}" ]]; then
    IMPORT_PARTS=("${IMPORT_CACHE_TAR}")
  else
    shopt -s nullglob
    IMPORT_PARTS=("${IMPORT_CACHE_TAR}".part-*)
    shopt -u nullglob
  fi
  if [[ "${#IMPORT_PARTS[@]}" -eq 0 ]]; then
    echo "ERROR: --import-cache-tar file (or .part-* chunks) not found: ${IMPORT_CACHE_TAR}" >&2
    exit 1
  fi
  echo "==> Importing flatpak-builder cache from ${#IMPORT_PARTS[@]} archive file(s) matching ${IMPORT_CACHE_TAR} into ${CACHE_DIR}"
  rm -rf "${CACHE_DIR}/cache" "${CACHE_DIR}/checksums"
  case "${IMPORT_CACHE_TAR}" in
    *.tar.zst|*.zst)
      cat "${IMPORT_PARTS[@]}" | tar -I "zstd -d" -C "${CACHE_DIR}" -xf -
      ;;
    *.tar.gz|*.tgz)
      cat "${IMPORT_PARTS[@]}" | tar -C "${CACHE_DIR}" -xzf -
      ;;
    *)
      cat "${IMPORT_PARTS[@]}" | tar -C "${CACHE_DIR}" -xf -
      ;;
  esac
  if [[ ! -f "${CACHE_DIR}/cache/config" ]]; then
    echo "ERROR: Imported cache archive did not contain cache/config in ${CACHE_DIR}" >&2
    exit 1
  fi
  mapfile -t IMPORTED_REF_LIST < <(ostree --repo="${CACHE_DIR}/cache" refs | sort)
  IMPORTED_REF_COUNT="${#IMPORTED_REF_LIST[@]}"
  echo "==> Imported ${IMPORTED_REF_COUNT} cached flatpak-builder stage ref(s)"
  if [[ "${IMPORTED_REF_COUNT}" -gt 0 ]]; then
    for ref in "${IMPORTED_REF_LIST[@]:0:5}"; do
      echo "    ${ref}"
    done
    if [[ "${IMPORTED_REF_COUNT}" -gt 8 ]]; then
      echo "    ..."
      for ref in "${IMPORTED_REF_LIST[@]: -3}"; do
        echo "    ${ref}"
      done
    elif [[ "${IMPORTED_REF_COUNT}" -gt 5 ]]; then
      for ref in "${IMPORTED_REF_LIST[@]:5}"; do
        echo "    ${ref}"
      done
    fi
  fi
fi

# Always pass --disable-rofiles-fuse, matching upstream flatpak-kde-runtime/.gitlab-ci.yml:
# org.kde.Sdk.json.in runs /usr/libexec/freedesktop-post.sh in cleanup-commands, which
# chmods /etc/pki/ca-trust/extracted/*/README (hardlinked from org.freedesktop.Sdk//25.08)
# and fails with EROFS under rofiles-fuse. Per-module stage-commit time (~98-114s) is also
# identical with or without rofiles-fuse on this ~90k-file tree.
ROFILES_FLAG=(--disable-rofiles-fuse)
echo "==> Using --disable-rofiles-fuse (matches upstream KDE CI; required for cleanup-commands)"

SUBJECT="Flatport KDE 6.10 runtime (${ACTUAL_COMMIT})"

FB_EXTRA_ARGS=()
if [[ -n "${STOP_AT}" ]]; then
  FB_EXTRA_ARGS+=(--stop-at="${STOP_AT}")
  echo "==> Running staged flatpak-builder for org.kde.Sdk//6.10 (${ARCH}, --stop-at=${STOP_AT})"
else
  mkdir -p "${STAGE_REPO}"
  ostree --repo="${STAGE_REPO}" init --mode=archive-z2
  FB_EXTRA_ARGS+=(--repo="${STAGE_REPO}" --subject="${SUBJECT}")
  echo "==> Running flatpak-builder for org.kde.Sdk//6.10 (${ARCH})"
fi

flatpak-builder \
  --user \
  --install-deps-from="${DEPS_REMOTE}" \
  --arch="${ARCH}" \
  "${ROFILES_FLAG[@]}" \
  --force-clean \
  --ccache \
  --delete-build-dirs \
  --state-dir="${CACHE_DIR}" \
  "${FB_EXTRA_ARGS[@]}" \
  "${BUILDDIR}" \
  "${GENERATED_MANIFEST}"

if [[ -n "${EXPORT_CACHE_TAR}" ]]; then
  if [[ ! -f "${CACHE_DIR}/cache/config" ]]; then
    echo "ERROR: Expected flatpak-builder cache OSTree repo at ${CACHE_DIR}/cache" >&2
    exit 1
  fi
  mapfile -t CACHE_REF_LIST < <(ostree --repo="${CACHE_DIR}/cache" refs | sort)
  CACHE_REF_COUNT="${#CACHE_REF_LIST[@]}"
  if [[ "${CACHE_REF_COUNT}" -eq 0 ]]; then
    echo "ERROR: No stage refs were committed to ${CACHE_DIR}/cache; refusing to export empty cache" >&2
    exit 1
  fi
  echo "==> Exporting ${CACHE_REF_COUNT} cached stage ref(s) from ${CACHE_DIR} to ${EXPORT_CACHE_TAR}"
  du -sh "${CACHE_DIR}/cache" "${CACHE_DIR}/checksums" 2>/dev/null || true
  mkdir -p "$(dirname "${EXPORT_CACHE_TAR}")"
  EXPORT_MEMBERS=(cache)
  if [[ -d "${CACHE_DIR}/checksums" ]]; then
    EXPORT_MEMBERS+=(checksums)
  fi
  case "${EXPORT_CACHE_TAR}" in
    *.tar.zst|*.zst)
      tar -I "zstd -T0 -3" -C "${CACHE_DIR}" -cf "${EXPORT_CACHE_TAR}" "${EXPORT_MEMBERS[@]}"
      ;;
    *.tar.gz|*.tgz)
      tar -C "${CACHE_DIR}" -czf "${EXPORT_CACHE_TAR}" "${EXPORT_MEMBERS[@]}"
      ;;
    *)
      tar -C "${CACHE_DIR}" -cf "${EXPORT_CACHE_TAR}" "${EXPORT_MEMBERS[@]}"
      ;;
  esac
  ls -lh "${EXPORT_CACHE_TAR}"
fi

if [[ -n "${STOP_AT}" ]]; then
  echo "==> Staged build complete (stopped before module '${STOP_AT}'); skipping final OSTree repo export."
  exit 0
fi

# 5. Export ONLY the allowlisted runtime (and optional SDK) refs into OUT_REPO (and optional DEBUG_OUT_REPO).
rm -rf "${OUT_REPO}"
mkdir -p "${OUT_REPO}"
ostree --repo="${OUT_REPO}" init --mode=archive-z2

if [[ -n "${DEBUG_OUT_REPO}" ]]; then
  rm -rf "${DEBUG_OUT_REPO}"
fi

is_debug_ref() {
  local ref="$1"
  [[ "${ref}" == runtime/*.Debug/* || "${ref}" == runtime/*.Debug.*/* ]]
}

EXPECTED_MAIN_REFS=()
EXPECTED_DEBUG_REFS=()

import_ref_list() {
  local src_repo="$1"
  shift
  local ref dst_repo
  for ref in "$@"; do
    [[ -z "${ref}" ]] && continue
    if ! ostree --repo="${src_repo}" rev-parse "${ref}" >/dev/null 2>&1; then
      echo "ERROR: Expected ref '${ref}' was not produced in ${src_repo}" >&2
      echo "Available refs in ${src_repo}:" >&2
      ostree --repo="${src_repo}" refs >&2 || true
      exit 1
    fi
    dst_repo="${OUT_REPO}"
    if [[ -n "${DEBUG_OUT_REPO}" ]] && is_debug_ref "${ref}"; then
      if [[ ! -f "${DEBUG_OUT_REPO}/config" ]]; then
        mkdir -p "${DEBUG_OUT_REPO}"
        ostree --repo="${DEBUG_OUT_REPO}" init --mode=archive-z2
      fi
      dst_repo="${DEBUG_OUT_REPO}"
      EXPECTED_DEBUG_REFS+=("${ref}")
    else
      EXPECTED_MAIN_REFS+=("${ref}")
    fi
    echo "  + Importing ${ref} -> ${dst_repo}"
    flatpak build-commit-from \
      --no-update-summary \
      --disable-fsync \
      --src-repo="${src_repo}" \
      --src-ref="${ref}" \
      --subject="${SUBJECT}" \
      "${dst_repo}" "${ref}"
  done
}

mapfile -t NATIVE_RUNTIME_REFS < <(read_pin_field runtimes kde-6.10 target_refs "${ARCH}" runtime)
echo "==> Exporting native ${ARCH} KDE 6.10 runtime refs"
import_ref_list "${STAGE_REPO}" "${NATIVE_RUNTIME_REFS[@]}"

if [[ "${INCLUDE_SDK}" -eq 1 ]]; then
  mapfile -t NATIVE_SDK_REFS < <(read_pin_field runtimes kde-6.10 target_refs "${ARCH}" sdk)
  echo "==> Exporting native ${ARCH} KDE 6.10 SDK refs"
  import_ref_list "${STAGE_REPO}" "${NATIVE_SDK_REFS[@]}"
fi

# 6. Drop unreferenced intermediate commits pulled by build-commit-from, then verify integrity and refs.
verify_exported_repo() {
  local repo_dir="$1"
  shift
  local expected=("$@")
  echo "==> Pruning unreferenced intermediate objects in ${repo_dir}"
  ostree --repo="${repo_dir}" prune --refs-only --depth=0

  echo "==> Verifying exported OSTree repository (${repo_dir})"
  if ! ostree --repo="${repo_dir}" fsck; then
    echo "ERROR: ostree fsck failed on ${repo_dir}; checking stage repo integrity..." >&2
    ostree --repo="${STAGE_REPO}" fsck >&2 || true
    exit 1
  fi

  local missing=0 ref rev
  for ref in "${expected[@]}"; do
    [[ -z "${ref}" ]] && continue
    if rev="$(ostree --repo="${repo_dir}" rev-parse "${ref}" 2>/dev/null)"; then
      printf '  [OK] %-62s %s\n' "${ref}" "${rev}"
    else
      printf '  [MISSING] %s\n' "${ref}" >&2
      missing=1
    fi
  done

  if [[ "${missing}" -ne 0 ]]; then
    echo "ERROR: One or more required OSTree refs are missing from ${repo_dir}." >&2
    exit 1
  fi
}

verify_exported_repo "${OUT_REPO}" "${EXPECTED_MAIN_REFS[@]}"
if [[ "${#EXPECTED_DEBUG_REFS[@]}" -gt 0 ]]; then
  verify_exported_repo "${DEBUG_OUT_REPO}" "${EXPECTED_DEBUG_REFS[@]}"
fi

TOTAL_EXPORTED=$(( ${#EXPECTED_MAIN_REFS[@]} + ${#EXPECTED_DEBUG_REFS[@]} ))
echo "==> Successfully exported and verified ${TOTAL_EXPORTED} OSTree ref(s) (${#EXPECTED_MAIN_REFS[@]} main, ${#EXPECTED_DEBUG_REFS[@]} debug)"
