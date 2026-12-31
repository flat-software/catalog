#!/usr/bin/env bash
# Build and export directly hosted Flatpak NVIDIA GL extensions
# (org.freedesktop.Platform.GL.nvidia-* and GL32.nvidia-* on x86_64, branch 1.4)
# from the pinned upstream flathub/org.freedesktop.Platform.GL.nvidia repository
# recorded in runtimes/pins.json.
#
# Redistributes unmodified NVIDIA Linux userspace libraries under Section 2.1.2
# ("Linux/FreeBSD Exception") of the NVIDIA Software License Agreement, matching
# upstream Flathub's direct-hosted packaging (no client-side extra-data fetch).
#
# Intended to run inside ghcr.io/flathub-infra/flatpak-github-actions:freedesktop-26.08.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

PINS_FILE="${REPO_ROOT}/runtimes/pins.json"
ARCH=""
VERSIONS_SPEC="baseline"
WORKDIR=""
OUT_REPO=""
RUNTIME_VERSION="26.08"
KEEP_BUILDDIR=0

usage() {
  cat <<'EOF'
Usage: build-gl-nvidia.sh [options]

Options:
  --arch <x86_64|aarch64>   Target Flatpak architecture (default: host arch)
  --versions <spec>         Driver versions to build (default: baseline):
                              baseline   - baseline_versions from pins.json (620.85.02)
                              production - driver_versions_template.production
                              all        - all production + new_feature versions in pins.json
                              v1,v2,...  - explicit comma-separated driver versions
  --pins <path>             Path to runtimes/pins.json
  --workdir <path>          Working directory for git checkout and flatpak-builder state
  --out-repo <path>         Destination archive-z2 OSTree repo (default: <workdir>/repo)
  --runtime-version <ver>   Freedesktop Sdk/Platform branch installed in container (default: 26.08)
  --keep-builddir           Preserve temporary staging directories after export
  -h, --help                Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --arch)
      ARCH="${2:?missing value for --arch}"
      shift 2
      ;;
    --versions)
      VERSIONS_SPEC="${2:?missing value for --versions}"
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
    --runtime-version)
      RUNTIME_VERSION="${2:?missing value for --runtime-version}"
      shift 2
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

for cmd in git flatpak-builder flatpak ostree python3 sed awk; do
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
  WORKDIR="$(mktemp -d "${TMPDIR:-/tmp}/flatport-gl-nvidia-XXXXXX")"
fi
mkdir -p "${WORKDIR}"
WORKDIR="$(cd "${WORKDIR}" && pwd)"

if [[ -z "${OUT_REPO}" ]]; then
  OUT_REPO="${WORKDIR}/repo"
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

resolve_versions() {
  python3 - "${PINS_FILE}" "${VERSIONS_SPEC}" <<'PY'
import json, re, sys

with open(sys.argv[1], encoding="utf-8") as fh:
    pins = json.load(fh)

spec = sys.argv[2].strip()
cfg = pins["extra_data_extensions"]["gl_nvidia"]
tmpl = cfg["driver_versions_template"]

if spec in ("", "baseline"):
    versions = list(cfg.get("baseline_versions") or ["620.85.02"])
elif spec == "production":
    versions = list(tmpl.get("production") or [])
elif spec == "all":
    seen = set()
    versions = []
    for bucket in ("production", "new_feature"):
        for v in tmpl.get(bucket) or []:
            if v not in seen:
                seen.add(v)
                versions.append(v)
else:
    versions = [v.strip() for v in spec.split(",") if v.strip()]

if not versions:
    raise SystemExit("ERROR: Resolved empty NVIDIA driver version list.")

for v in versions:
    if not re.fullmatch(r"[0-9]+(?:\.[0-9]+)+", v):
        raise SystemExit(f"ERROR: Invalid NVIDIA driver version '{v}'")
    print(v)
PY
}

UPSTREAM_REPO="$(read_pin_field extra_data_extensions gl_nvidia upstream_metadata_repo)"
UPSTREAM_BRANCH="$(read_pin_field extra_data_extensions gl_nvidia upstream_metadata_branch)"
UPSTREAM_COMMIT="$(read_pin_field extra_data_extensions gl_nvidia upstream_metadata_commit)"
FLATPAK_BRANCH="$(read_pin_field extra_data_extensions gl_nvidia flatpak_branch)"

mapfile -t VERSIONS < <(resolve_versions)

echo "==> Flatport Runtime Build: gl-nvidia (direct-hosted)"
echo "    Arch:             ${ARCH}"
echo "    Upstream repo:    ${UPSTREAM_REPO}"
echo "    Branch:           ${UPSTREAM_BRANCH}"
echo "    Commit:           ${UPSTREAM_COMMIT}"
echo "    Flatpak branch:   ${FLATPAK_BRANCH}"
echo "    SDK branch:       ${RUNTIME_VERSION}"
echo "    Driver versions:  ${VERSIONS[*]}"
echo "    Output repo:      ${OUT_REPO}"

SRC_DIR="${WORKDIR}/gl-nvidia-src"
FB_STATE_DIR="${WORKDIR}/fb-state"
BUILD_DIR="${WORKDIR}/builddir"

cleanup() {
  if [[ "${KEEP_BUILDDIR}" -eq 0 ]]; then
    rm -rf "${BUILD_DIR}" "${FB_STATE_DIR}"
  fi
}
trap cleanup EXIT

# 1. Check out pinned upstream org.freedesktop.Platform.GL.nvidia repository.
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
echo "==> Verified gl-nvidia repo checkout at ${ACTUAL_COMMIT}"

rm -rf "${OUT_REPO}" "${FB_STATE_DIR}" "${BUILD_DIR}"
mkdir -p "${OUT_REPO}" "${FB_STATE_DIR}"
ostree --repo="${OUT_REPO}" init --mode=archive-z2

EXT_PREFIX="org.freedesktop.Platform.GL.nvidia"
EXPECTED_REFS=()

# 2. Build each requested driver version directly from upstream's pinned template.
# On x86_64, build i386 FIRST (so GL32.nvidia-* is committed from it before x86_64 overwrites GL.nvidia-*).
for VER in "${VERSIONS[@]}"; do
  VER_DASHED="${VER//./-}"
  SUBJECT="Flatport NVIDIA GL ${VER} (${ACTUAL_COMMIT})"

  if [[ "${ARCH}" == "x86_64" ]]; then
    TARGET_ARCHES=("i386" "x86_64")
  else
    TARGET_ARCHES=("${ARCH}")
  fi

  for TARGET_ARCH in "${TARGET_ARCHES[@]}"; do
    DATA_FILE="${SRC_DIR}/data/nvidia-${VER}-${TARGET_ARCH}.data"
    if [[ ! -f "${DATA_FILE}" ]]; then
      echo "ERROR: Missing pinned driver metadata file: ${DATA_FILE}" >&2
      exit 1
    fi

    RAW_DATA="$(cat "${DATA_FILE}")"
    NVIDIA_SHA256="$(awk -F ':' '{print $2}' <<<"${RAW_DATA}")"
    NVIDIA_URL="$(awk -F '::' '{print $2}' <<<"${RAW_DATA}")"

    if [[ -z "${NVIDIA_SHA256}" || -z "${NVIDIA_URL}" ]]; then
      echo "ERROR: Failed to parse SHA-256 or URL from ${DATA_FILE}: ${RAW_DATA}" >&2
      exit 1
    fi

    MANIFEST="${SRC_DIR}/${EXT_PREFIX}-${VER_DASHED}.json"
    sed \
      -e "s/@@SDK_BRANCH@@/${FLATPAK_BRANCH}/g" \
      -e "s/@@SDK_RUNTIME_VERSION@@/${RUNTIME_VERSION}/g" \
      -e "s/@@ARCH@@/${TARGET_ARCH}/g" \
      -e "s/@@NVIDIA_VERSION@@/${VER_DASHED}/g" \
      -e "s=@@NVIDIA_URL@@=${NVIDIA_URL}=g" \
      -e "s/@@NVIDIA_SHA256@@/${NVIDIA_SHA256}/g" \
      "${SRC_DIR}/${EXT_PREFIX}.json.in" > "${MANIFEST}"

    echo "==> Building ${TARGET_ARCH} NVIDIA GL ${VER} (host arch ${ARCH})"
    flatpak-builder \
      --force-clean \
      --sandbox \
      --delete-build-dirs \
      --disable-rofiles-fuse \
      --state-dir="${FB_STATE_DIR}" \
      --arch="${ARCH}" \
      --repo="${OUT_REPO}" \
      --subject="${SUBJECT}" \
      "${BUILD_DIR}" "${MANIFEST}"

    if [[ "${TARGET_ARCH}" == "i386" ]]; then
      GL32_REF="runtime/org.freedesktop.Platform.GL32.nvidia-${VER_DASHED}/${ARCH}/${FLATPAK_BRANCH}"
      echo "==> Exporting 32-bit compat ref ${GL32_REF}"
      flatpak build-commit-from \
        --no-update-summary \
        --disable-fsync \
        --src-ref="runtime/${EXT_PREFIX}-${VER_DASHED}/${ARCH}/${FLATPAK_BRANCH}" \
        --subject="${SUBJECT}" \
        "${OUT_REPO}" "${GL32_REF}"
      EXPECTED_REFS+=("${GL32_REF}")
    else
      EXPECTED_REFS+=("runtime/${EXT_PREFIX}-${VER_DASHED}/${ARCH}/${FLATPAK_BRANCH}")
    fi

    rm -f "${MANIFEST}"
  done
done

# 3. Drop any unreferenced intermediate commits/Debug refs, then verify integrity and exact refs.
for ref in $(ostree --repo="${OUT_REPO}" refs); do
  if [[ "${ref}" == *".Debug/"* ]]; then
    ostree --repo="${OUT_REPO}" refs --delete "${ref}"
  fi
done

echo "==> Pruning unreferenced intermediate objects in ${OUT_REPO}"
ostree --repo="${OUT_REPO}" prune --refs-only --depth=0

echo "==> Verifying exported OSTree repository (${OUT_REPO})"
ostree --repo="${OUT_REPO}" fsck

MISSING=0
for ref in "${EXPECTED_REFS[@]}"; do
  if rev="$(ostree --repo="${OUT_REPO}" rev-parse "${ref}" 2>/dev/null)"; then
    printf '  [OK] %-62s %s\n' "${ref}" "${rev}"
  else
    printf '  [MISSING] %s\n' "${ref}" >&2
    MISSING=1
  fi
done

if [[ "${MISSING}" -ne 0 ]]; then
  echo "ERROR: One or more required NVIDIA GL OSTree refs are missing from ${OUT_REPO}." >&2
  exit 1
fi

echo "==> Successfully exported and verified ${#EXPECTED_REFS[@]} direct-hosted NVIDIA GL ref(s) in ${OUT_REPO}"
