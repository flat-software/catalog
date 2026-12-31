#!/usr/bin/env bash
# Build and export the freedesktop 25.08 runtime extension set required by
# org.kde.Platform//6.10 from the pinned freedesktop-sdk revision in
# runtimes/pins.json into an archive-z2 OSTree repository.
#
# Intended to run inside the pinned freedesktop-sdk BuildStream container image
# (see runtimes/pins.json -> runtimes["freedesktop-25.08-extensions"].container_image).

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

PINS_FILE="${REPO_ROOT}/runtimes/pins.json"
ARCH=""
WORKDIR=""
OUT_REPO=""
CACHE_DIR=""
KEEP_CHECKOUT=0

usage() {
  cat <<'EOF'
Usage: build-freedesktop-25.08-extensions.sh [options]

Options:
  --arch <x86_64|aarch64>   Target Flatpak architecture (default: host arch)
  --pins <path>             Path to runtimes/pins.json
  --workdir <path>          Working directory for git checkout and bst staging
  --out-repo <path>         Destination archive-z2 OSTree repo (default: <workdir>/repo)
  --cache-dir <path>        BuildStream local cache root (default: <workdir>/bst-cache)
  --keep-checkout           Preserve temporary bst checkout directory after export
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
    --keep-checkout)
      KEEP_CHECKOUT=1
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

for cmd in git bst ostree flatpak python3; do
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
  WORKDIR="$(mktemp -d "${TMPDIR:-/tmp}/flatport-fdsdk-25.08-ext-XXXXXX")"
fi
mkdir -p "${WORKDIR}"
WORKDIR="$(cd "${WORKDIR}" && pwd)"

if [[ -z "${OUT_REPO}" ]]; then
  OUT_REPO="${WORKDIR}/repo"
fi
if [[ -z "${CACHE_DIR}" ]]; then
  CACHE_DIR="${WORKDIR}/bst-cache"
fi

# Read pinned metadata from runtimes/pins.json without requiring jq.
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

UPSTREAM_REPO="$(read_pin_field runtimes freedesktop-25.08-extensions repo)"
UPSTREAM_BRANCH="$(read_pin_field runtimes freedesktop-25.08-extensions branch)"
UPSTREAM_COMMIT="$(read_pin_field runtimes freedesktop-25.08-extensions commit)"
BST_ELEMENT="$(read_pin_field runtimes freedesktop-25.08-extensions bst_element)"
ARTIFACT_CACHE="$(read_pin_field runtimes freedesktop-25.08-extensions cas_cache artifact_cache)"
SOURCE_CACHE="$(read_pin_field runtimes freedesktop-25.08-extensions cas_cache source_cache)"

echo "==> Flatport Runtime Build: freedesktop-25.08-extensions"
echo "    Arch:           ${ARCH}"
echo "    Upstream repo:  ${UPSTREAM_REPO}"
echo "    Branch:         ${UPSTREAM_BRANCH}"
echo "    Commit:         ${UPSTREAM_COMMIT}"
echo "    BST element:    ${BST_ELEMENT}"
echo "    CAS cache:      ${ARTIFACT_CACHE}"
echo "    Output repo:    ${OUT_REPO}"

SRC_DIR="${WORKDIR}/freedesktop-sdk-25.08"
BST_CONF="${WORKDIR}/buildstream.conf"
CHECKOUT_NATIVE="${WORKDIR}/checkout-${ARCH}"

cleanup() {
  if [[ "${KEEP_CHECKOUT}" -eq 0 ]]; then
    rm -rf "${CHECKOUT_NATIVE}"
  fi
}
trap cleanup EXIT

# 1. Check out freedesktop-sdk release/25.08 at the exact pinned commit.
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
echo "==> Verified freedesktop-sdk 25.08 checkout at ${ACTUAL_COMMIT}"

# 2. Configure BuildStream to pull from upstream public CAS (read-only) with local cache.
mkdir -p "${CACHE_DIR}" "${WORKDIR}/logs"
export XDG_CACHE_HOME="${CACHE_DIR}"

cat >"${BST_CONF}" <<EOF
cachedir: ${CACHE_DIR}/buildstream
logdir: ${WORKDIR}/logs

scheduler:
  fetchers: 4
  builders: 2
  pushers: 0
  network-retries: 4

artifacts:
  servers:
    - url: ${ARTIFACT_CACHE}
      push: false
      connection-config:
        keepalive-time: 60
        retry-limit: 4
        retry-delay: 500
        request-timeout: 300

source-caches:
  servers:
    - url: ${SOURCE_CACHE}
      push: false
      connection-config:
        keepalive-time: 60
        retry-limit: 4
        retry-delay: 500
        request-timeout: 300
EOF

# 3. Build and check out native architecture Flatpak repo (NO --hardlinks on bare-user-only).
echo "==> Building ${BST_ELEMENT} (bootstrap_build_arch=${ARCH}, target_arch=${ARCH})"
bst --config "${BST_CONF}" \
  --directory "${SRC_DIR}" \
  -o bootstrap_build_arch "${ARCH}" \
  -o target_arch "${ARCH}" \
  build "${BST_ELEMENT}"

rm -rf "${CHECKOUT_NATIVE}"
echo "==> Checking out ${BST_ELEMENT} -> ${CHECKOUT_NATIVE}"
bst --config "${BST_CONF}" \
  --directory "${SRC_DIR}" \
  -o bootstrap_build_arch "${ARCH}" \
  -o target_arch "${ARCH}" \
  artifact checkout "${BST_ELEMENT}" --directory "${CHECKOUT_NATIVE}"

# 4. Export ONLY the allowlisted 25.08 extension refs into an archive-z2 OSTree repo.
rm -rf "${OUT_REPO}"
mkdir -p "${OUT_REPO}"
ostree --repo="${OUT_REPO}" init --mode=archive-z2

SUBJECT="Flatport freedesktop-sdk 25.08 extensions (${ACTUAL_COMMIT})"

mapfile -t EXTENSION_REFS < <(read_pin_field runtimes freedesktop-25.08-extensions target_refs "${ARCH}" extensions)
echo "==> Exporting native ${ARCH} 25.08 extension refs into ${OUT_REPO}"

for ref in "${EXTENSION_REFS[@]}"; do
  [[ -z "${ref}" ]] && continue
  if ! ostree --repo="${CHECKOUT_NATIVE}" rev-parse "${ref}" >/dev/null 2>&1; then
    echo "ERROR: Expected ref '${ref}' was not produced in ${CHECKOUT_NATIVE}" >&2
    echo "Available refs in ${CHECKOUT_NATIVE}:" >&2
    ostree --repo="${CHECKOUT_NATIVE}" refs >&2 || true
    exit 1
  fi
  echo "  + Importing ${ref}"
  flatpak build-commit-from \
    --no-update-summary \
    --disable-fsync \
    --src-repo="${CHECKOUT_NATIVE}" \
    --src-ref="${ref}" \
    --subject="${SUBJECT}" \
    "${OUT_REPO}" "${ref}"
done

# 5. Drop unreferenced intermediate commits pulled by build-commit-from, then verify integrity and refs.
echo "==> Pruning unreferenced intermediate objects in ${OUT_REPO}"
ostree --repo="${OUT_REPO}" prune --refs-only --depth=0

echo "==> Verifying exported OSTree repository (${OUT_REPO})"
if ! ostree --repo="${OUT_REPO}" fsck; then
  echo "ERROR: ostree fsck failed on ${OUT_REPO}; checking source checkout integrity..." >&2
  ostree --repo="${CHECKOUT_NATIVE}" fsck >&2 || true
  exit 1
fi

MISSING=0
for ref in "${EXTENSION_REFS[@]}"; do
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

echo "==> Successfully exported and verified ${#EXTENSION_REFS[@]} OSTree ref(s) in ${OUT_REPO}"
