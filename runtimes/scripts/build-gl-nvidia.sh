#!/usr/bin/env bash
# Build and export Flatpak extra-data NVIDIA GL extensions
# (org.freedesktop.Platform.GL.nvidia-* and GL32.nvidia-* on x86_64, branch 1.4)
# from the pinned upstream metadata repository in runtimes/pins.json.
#
# ZERO proprietary NVIDIA binary redistribution:
# Each exported ref contains only verified extra-data metadata (download URL,
# SHA-256, and byte size from pinned data/nvidia-<ver>-<arch>.data) plus a
# statically linked apply_extra extractor built from pinned upstream
# nvidia-extractor/nvidia-extract.c (NoRuntime=true). End-user Flatpak clients
# fetch the verified .run installer directly from download.nvidia.com and
# extract it locally at install time.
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
    versions = list(tmpl.get("production") or []) + list(tmpl.get("new_feature") or [])
else:
    versions = [v.strip() for v in re.split(r"[\s,]+", spec) if v.strip()]

seen = set()
for v in versions:
    if not re.fullmatch(r"[0-9]+(?:\.[0-9]+)+", v):
        raise SystemExit(f"Invalid NVIDIA driver version: {v!r}")
    if v not in seen:
        seen.add(v)
        print(v)
PY
}

UPSTREAM_REPO="$(read_pin_field extra_data_extensions gl_nvidia upstream_metadata_repo)"
UPSTREAM_COMMIT="$(read_pin_field extra_data_extensions gl_nvidia upstream_metadata_commit)"
SDK_BRANCH="$(read_pin_field extra_data_extensions gl_nvidia flatpak_branch)"

mapfile -t DRIVER_VERSIONS < <(resolve_versions)
if [[ "${#DRIVER_VERSIONS[@]}" -eq 0 ]]; then
  echo "ERROR: No NVIDIA driver versions resolved from --versions '${VERSIONS_SPEC}'." >&2
  exit 1
fi

echo "==> Flatport Extra-Data Extension Build: gl-nvidia"
echo "    Arch:            ${ARCH}"
echo "    Upstream repo:   ${UPSTREAM_REPO}"
echo "    Pinned commit:   ${UPSTREAM_COMMIT}"
echo "    Flatpak branch:  ${SDK_BRANCH}"
echo "    SDK runtime:     org.freedesktop.Sdk//${RUNTIME_VERSION}"
echo "    Versions (${#DRIVER_VERSIONS[@]}):    ${DRIVER_VERSIONS[*]}"
echo "    Output repo:     ${OUT_REPO}"

SRC_DIR="${WORKDIR}/gl-nvidia-metadata"
STAGE_REPO="${WORKDIR}/stage-repo"
FB_STATE_DIR="${WORKDIR}/fb-state"
BUILD_ROOT="${WORKDIR}/build"
HELPER_DIR="${WORKDIR}/helpers"

cleanup() {
  if [[ "${KEEP_BUILDDIR}" -eq 0 ]]; then
    rm -rf "${STAGE_REPO}" "${BUILD_ROOT}" "${HELPER_DIR}"
  fi
}
trap cleanup EXIT

# 1. Check out pinned upstream metadata repo (for verified data/*.data and nvidia-extractor/nvidia-extract.c).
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
echo "==> Verified gl-nvidia metadata checkout at ${ACTUAL_COMMIT}"

# 2. Write static apply_extra launcher that invokes pinned nvidia-extract and removes the downloaded .run archive.
mkdir -p "${HELPER_DIR}" "${FB_STATE_DIR}" "${BUILD_ROOT}"
cat >"${HELPER_DIR}/apply_extra.c" <<'EOF'
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
  pid_t pid = fork();
  if (pid < 0) {
    fprintf(stderr, "apply_extra: fork failed: %s\n", strerror(errno));
    return 1;
  }
  if (pid == 0) {
    char *argv[] = {"/app/bin/nvidia-extract", NVIDIA_BASENAME, NULL};
    execv(argv[0], argv);
    fprintf(stderr, "apply_extra: execv(%s) failed: %s\n", argv[0], strerror(errno));
    _exit(127);
  }
  int status = 0;
  if (waitpid(pid, &status, 0) < 0) {
    fprintf(stderr, "apply_extra: waitpid failed: %s\n", strerror(errno));
    return 1;
  }
  unlink(NVIDIA_BASENAME);
  if (WIFEXITED(status)) {
    return WEXITSTATUS(status);
  }
  return 1;
}
EOF

# 3. Initialize destination archive-z2 OSTree repo.
rm -rf "${OUT_REPO}"
mkdir -p "${OUT_REPO}"
ostree --repo="${OUT_REPO}" init --mode=archive-z2

generate_extra_data_manifest() {
  local manifest_path="$1"
  local ver="$2"
  local ver_dashed="$3"
  local flatpak_arch="$4"
  local target_arch="$5"
  local extra_data="$6"
  local nvidia_basename="$7"

  python3 - "${manifest_path}" "${ver}" "${ver_dashed}" "${flatpak_arch}" "${target_arch}" \
    "${SDK_BRANCH}" "${RUNTIME_VERSION}" "${extra_data}" "${nvidia_basename}" \
    "${SRC_DIR}/nvidia-extractor" "${HELPER_DIR}/apply_extra.c" <<'PY'
import json
import sys

(
    manifest_path,
    ver,
    ver_dashed,
    flatpak_arch,
    target_arch,
    sdk_branch,
    runtime_version,
    extra_data,
    nvidia_basename,
    extractor_dir,
    apply_extra_c,
) = sys.argv[1:]

prefix = f"/usr/lib/{flatpak_arch}-linux-gnu/GL/nvidia-{ver_dashed}"

manifest = {
    "id": f"org.freedesktop.Platform.GL.nvidia-{ver_dashed}",
    "branch": sdk_branch,
    "runtime": "org.freedesktop.Platform",
    "build-extension": True,
    "sdk": "org.freedesktop.Sdk",
    "runtime-version": runtime_version,
    "separate-locales": False,
    "cleanup": [],
    "build-options": {
        "prefix": prefix,
        "cflags": f"-O2 -I{prefix}/include",
        "cxxflags": "-O2",
        "ldflags": f"-L{prefix}/lib",
    },
    "finish-args": [
        f"--extra-data={extra_data}",
        "--metadata=Extra Data=NoRuntime",
    ],
    "modules": [
        {
            "name": "zlib",
            "config-opts": ["--static"],
            "sources": [
                {
                    "type": "archive",
                    "url": "https://github.com/madler/zlib/releases/download/v1.3.1/zlib-1.3.1.tar.xz",
                    "sha256": "38ef96b8dfe510d42707d9c781877914792541133e1870841463bfa73f883e32",
                }
            ],
        },
        {
            "name": "lzma",
            "config-opts": [
                "--disable-encoders",
                "--enable-decoders=lzma1,lzma2",
                "--disable-microlzma",
                "--disable-lzip-decoder",
                "--disable-xz",
                "--disable-xzdec",
                "--disable-lzmadec",
                "--disable-lzmainfo",
                "--disable-lzma-links",
                "--disable-scripts",
                "--disable-doc",
                "--disable-dependency-tracking",
                "--disable-shared",
            ],
            "sources": [
                {
                    "type": "archive",
                    "url": "https://github.com/tukaani-project/xz/releases/download/v5.6.3/xz-5.6.3.tar.xz",
                    "sha256": "db0590629b6f0fa36e74aea5f9731dc6f8df068ce7b7bafa45301832a5eebc3a",
                }
            ],
        },
        {
            "name": "libzstd",
            "buildsystem": "simple",
            "subdir": "lib",
            "build-commands": [
                "make -j ${FLATPAK_BUILDER_N_JOBS} PREFIX=${FLATPAK_DEST} install-static install-includes install-pc"
            ],
            "sources": [
                {
                    "type": "archive",
                    "url": "https://github.com/facebook/zstd/releases/download/v1.5.6/zstd-1.5.6.tar.gz",
                    "sha256": "8c29e06cf42aacc1eafc4077ae2ec6c6fcb96a626157e0593d5e82a34fd403c1",
                }
            ],
        },
        {
            "name": "libarchive",
            "config-opts": [
                "--disable-dependency-tracking",
                "--disable-shared",
                "--enable-static",
                "--disable-xattr",
                "--disable-acl",
                "--without-bz2lib",
                "--without-iconv",
                "--without-lz4",
                "--without-lzo2",
                "--without-nettle",
                "--without-openssl",
                "--without-xml2",
                "--without-expat",
                "--disable-bsdcat",
                "--disable-bsdcpio",
                "--disable-bsdtar",
                "--disable-bsdunzip",
                "--without-libb2",
                "--without-cng",
                "--without-mbedtls",
            ],
            "sources": [
                {
                    "type": "archive",
                    "url": "https://github.com/libarchive/libarchive/releases/download/v3.7.7/libarchive-3.7.7.tar.xz",
                    "sha256": "879acd83c3399c7caaee73fe5f7418e06087ab2aaf40af3e99b9e29beb29faee",
                }
            ],
        },
        {
            "name": "ldconfig",
            "buildsystem": "simple",
            "build-commands": [
                "LDCONFIG_BIN=\"$(command -v ldconfig || echo /sbin/ldconfig)\" && install -Dvm755 -t ${FLATPAK_DEST}/bin/ \"${LDCONFIG_BIN}\""
            ],
        },
        {
            "name": "nvidia-apply-extra",
            "buildsystem": "simple",
            "build-commands": [
                f"gcc -o nvidia-extract -Wall -static -DNVIDIA_VERSION='\"{ver}\"' -DARCH='\"{target_arch}\"' nvidia-extract.c ${{CFLAGS}} ${{LDFLAGS}} -larchive -lz -llzma -lzstd",
                f"gcc -o apply_extra -Wall -static -DNVIDIA_BASENAME='\"{nvidia_basename}\"' apply_extra.c ${{CFLAGS}} ${{LDFLAGS}}",
                "install -Dvm755 -s nvidia-extract ${FLATPAK_DEST}/bin/nvidia-extract",
                "install -Dvm755 -s apply_extra ${FLATPAK_DEST}/bin/apply_extra",
                "rm -rf ${FLATPAK_DEST}/lib ${FLATPAK_DEST}/include ${FLATPAK_DEST}/share",
                "ln -s extra/lib ${FLATPAK_DEST}/lib",
                "ln -s extra/glvnd ${FLATPAK_DEST}/glvnd",
                "ln -s extra/vulkan ${FLATPAK_DEST}/vulkan",
                "ln -s extra/vulkansc ${FLATPAK_DEST}/vulkansc",
                "ln -s extra/OpenCL ${FLATPAK_DEST}/OpenCL",
                "ln -s extra/egl ${FLATPAK_DEST}/egl",
                "mkdir -p ${FLATPAK_DEST}/share && ln -s ../extra/share/nvidia ${FLATPAK_DEST}/share/nvidia",
            ],
            "sources": [
                {
                    "type": "dir",
                    "path": extractor_dir,
                },
                {
                    "type": "file",
                    "path": apply_extra_c,
                    "dest-filename": "apply_extra.c",
                },
            ],
        },
    ],
}

with open(manifest_path, "w", encoding="utf-8") as fh:
    json.dump(manifest, fh, indent=2)
    fh.write("\n")
PY
}

EXPECTED_REFS=()

for VER in "${DRIVER_VERSIONS[@]}"; do
  VER_DASHED="${VER//./-}"

  if [[ "${ARCH}" == "x86_64" ]]; then
    TARGET_ARCHES=("i386" "x86_64")
  else
    TARGET_ARCHES=("${ARCH}")
  fi

  for TARGET_ARCH in "${TARGET_ARCHES[@]}"; do
    DATA_FILE="${SRC_DIR}/data/nvidia-${VER}-${TARGET_ARCH}.data"
    if [[ ! -f "${DATA_FILE}" ]]; then
      echo "ERROR: Missing upstream data file: ${DATA_FILE}" >&2
      exit 1
    fi

    EXTRA_DATA="$(tr -d '\r\n' < "${DATA_FILE}")"
    IFS=':' read -r _ED_NAME NVIDIA_SHA256 NVIDIA_SIZE _ED_INSTALLED _ED_REST <<<"${EXTRA_DATA}"
    NVIDIA_URL="${EXTRA_DATA#*::}"
    NVIDIA_BASENAME="$(basename "${NVIDIA_URL}")"

    if [[ ! "${NVIDIA_SHA256}" =~ ^[0-9a-fA-F]{64}$ ]] || [[ ! "${NVIDIA_SIZE}" =~ ^[0-9]+$ ]] || [[ "${NVIDIA_URL}" != https://* ]]; then
      echo "ERROR: Malformed extra-data entry in ${DATA_FILE}: ${EXTRA_DATA}" >&2
      exit 1
    fi

    if [[ "${TARGET_ARCH}" == "i386" ]]; then
      DEST_REF="runtime/org.freedesktop.Platform.GL32.nvidia-${VER_DASHED}/${ARCH}/${SDK_BRANCH}"
    else
      DEST_REF="runtime/org.freedesktop.Platform.GL.nvidia-${VER_DASHED}/${ARCH}/${SDK_BRANCH}"
    fi
    SRC_REF="runtime/org.freedesktop.Platform.GL.nvidia-${VER_DASHED}/${ARCH}/${SDK_BRANCH}"

    echo "==> Building extra-data extension ${DEST_REF} (target=${TARGET_ARCH}, size=${NVIDIA_SIZE} bytes)"

    MANIFEST_PATH="${BUILD_ROOT}/org.freedesktop.Platform.GL.nvidia-${VER_DASHED}-${TARGET_ARCH}.json"
    BUILDDIR="${BUILD_ROOT}/builddir-${VER_DASHED}-${TARGET_ARCH}"
    rm -rf "${STAGE_REPO}" "${BUILDDIR}"
    mkdir -p "${STAGE_REPO}"
    ostree --repo="${STAGE_REPO}" init --mode=archive-z2

    generate_extra_data_manifest \
      "${MANIFEST_PATH}" \
      "${VER}" \
      "${VER_DASHED}" \
      "${ARCH}" \
      "${TARGET_ARCH}" \
      "${EXTRA_DATA}" \
      "${NVIDIA_BASENAME}"

    SUBJECT="Flatport NVIDIA ${VER} (${TARGET_ARCH}) extra-data (${ACTUAL_COMMIT})"

    flatpak-builder \
      --user \
      --disable-rofiles-fuse \
      --force-clean \
      --ccache \
      --sandbox \
      --delete-build-dirs \
      --arch="${ARCH}" \
      --state-dir="${FB_STATE_DIR}" \
      --repo="${STAGE_REPO}" \
      --subject="${SUBJECT}" \
      "${BUILDDIR}" \
      "${MANIFEST_PATH}"

    echo "  + Exporting ${SRC_REF} -> ${DEST_REF}"
    flatpak build-commit-from \
      --no-update-summary \
      --disable-fsync \
      --src-repo="${STAGE_REPO}" \
      --src-ref="${SRC_REF}" \
      --subject="${SUBJECT}" \
      "${OUT_REPO}" "${DEST_REF}"

    EXPECTED_REFS+=("${DEST_REF}")
    rm -rf "${STAGE_REPO}" "${BUILDDIR}" "${MANIFEST_PATH}"
  done
done

# 4. Prune any unreferenced intermediate objects and verify OSTree integrity + extra-data metadata.
echo "==> Pruning unreferenced intermediate objects in ${OUT_REPO}"
ostree --repo="${OUT_REPO}" prune --refs-only --depth=0

echo "==> Verifying exported OSTree repository (${OUT_REPO})"
ostree --repo="${OUT_REPO}" fsck

MISSING=0
for ref in "${EXPECTED_REFS[@]}"; do
  if rev="$(ostree --repo="${OUT_REPO}" rev-parse "${ref}" 2>/dev/null)"; then
    if ! ostree --repo="${OUT_REPO}" show --print-metadata-key=xa.extra-data "${ref}" >/dev/null 2>&1; then
      echo "ERROR: Ref '${ref}' is missing xa.extra-data metadata!" >&2
      MISSING=1
      continue
    fi
    printf '  [OK] %-62s %s (extra-data)\n' "${ref}" "${rev}"
  else
    printf '  [MISSING] %s\n' "${ref}" >&2
    MISSING=1
  fi
done

if [[ "${MISSING}" -ne 0 ]]; then
  echo "ERROR: One or more NVIDIA extra-data OSTree refs failed verification." >&2
  exit 1
fi

echo "==> Successfully exported and verified ${#EXPECTED_REFS[@]} NVIDIA extra-data OSTree ref(s) in ${OUT_REPO}"
