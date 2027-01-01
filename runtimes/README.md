# Flatport Source-Built Flatpak Runtimes

This directory defines the source-built runtime and extension pipeline for `dl.flatport.org/repo/`.

## Architecture: Zero Flathub Dependency

Flatport's goal is full self-hosting of all runtimes and extensions required by catalog applications on `https://dl.flatport.org/repo/`:

1. **Source-built runtimes & core extensions** — `org.freedesktop.Platform//26.08`, `org.gnome.Platform//51`, `org.kde.Platform//6.10`, and all open-source Freedesktop extensions (`Locale`, `GL.default`, `GL32.default`, `Compat.i386`, `VAAPI.Intel`, `VAAPI.nvidia`, `codecs-extra`, and their 32-bit `i386` equivalents, plus the `25.08` extension set for KDE `6.10`) are built from pinned upstream sources recorded in [`pins.json`](./pins.json).
2. **Direct-hosted extensions for proprietary NVIDIA drivers** — `org.freedesktop.Platform.GL.nvidia-*` and `org.freedesktop.Platform.GL32.nvidia-*` (branch `1.4`) redistribute unmodified NVIDIA Linux userspace GL/Vulkan libraries extracted in CI from SHA-256-pinned `download.nvidia.com` `.run` installers under Section 2.1.2 (Linux/FreeBSD Exception) of the NVIDIA Software License Agreement (baseline: `620-85-02`). End-user machines install the ready-to-use OSTree extension directly from `dl.flatport.org/repo/` with zero client-side `extra-data` download dependency.
3. **No `openh264` or `ffmpeg-full` required** — None of `freedesktop 26.08`, `GNOME 51`, or `KDE 6.10` declare `org.freedesktop.Platform.openh264` or `org.freedesktop.Platform.ffmpeg-full`. Freedesktop `25.08+` uses the source-built `org.freedesktop.Platform.codecs-extra` extension (`26.08-extra` and `25.08-extra`, plus `codecs_extra.i386//26.08-extra` on `x86_64`). Catalog apps that use OpenH264 (`com.etiennelescot.openscreen`, `org.telegram.desktop`) compile it directly inside their app manifests.

> **Public publish is currently held.** `.github/workflows/build-runtimes.yml` defaults to `publish: false` (build + OSTree verification + artifact upload only). Do not publish runtime refs or change `RuntimeRepo=` until every item in the [Cutover Safety Checklist](#cutover-safety-checklist) is complete.

---

## Repository Rules & Invariants

All runtime and extension refs published to `dl.flatport.org/repo/` MUST obey these invariants:

1. **Exact upstream ref names & extension points** — Every ref uses the standard `runtime/<ID>/<ARCH>/<BRANCH>` layout expected by Flatpak and upstream app manifests (`org.freedesktop.Platform`, `org.gnome.Platform`, `org.kde.Platform`, `org.freedesktop.Platform.GL.*`, `GL32.*`, `Compat.i386`, `VAAPI.*`, `codecs-extra`, etc.).
2. **No Flathub collection ID** — Flatport's OSTree repository MUST NOT set `org.flathub.Stable` as its collection ID.
3. **Dual-key GPG signing** — Every runtime commit and repository summary is signed with both Flatport GPG keys configured in `OSTREE_GPG_KEY_ID` via `tools/publish-ostree.py`.
4. **Strictly monotonic commit timestamps** — Every newly published commit for a ref MUST have a timestamp strictly newer than its predecessor (never overwrite with a frozen historical `--timestamp` when committing to the live OSTree repo).
5. **NVIDIA extension refs are never garbage-collected** — `runtime/org.freedesktop.Platform.GL.nvidia-*` and `runtime/org.freedesktop.Platform.GL32.nvidia-*` refs MUST be excluded from GC pruning so older host driver versions always remain available for rollback.

---

## Catalog Runtime & Extension Inventory (112 Apps)

Audited directly from all 112 manifests under `apps/` (`112` on `x86_64`, `98` on `aarch64`):

### Platform Runtimes

| Runtime | Total Apps | `x86_64` | `aarch64` | Upstream Source & Elements | Build System |
| --- | ---: | ---: | ---: | --- | --- |
| `org.freedesktop.Platform//26.08` | 79 | 79 | 67 | `freedesktop-sdk` (`release/26.08` @ `54059bef...`, `flatpak-images/platform.bst`) | BuildStream (`bst`) |
| `org.gnome.Platform//51` | 28 | 28 | 26 | `gnome-build-meta` (`gnome-51`, `flatpak/platform/{platform,locale}.bst`, on fdsdk `26.08.x`) | BuildStream (`bst`) |
| `org.kde.Platform//6.10` | 5 | 5 | 5 | `flatpak-kde-runtime` (`qt6.10`, on fdsdk `25.08`) | `flatpak-builder` |
| **Total** | **112** | **112** | **98** | | |

### Authoritative Runtime & Extension Refs Required Before Cutover

#### 1. Freedesktop `26.08` (from `freedesktop-sdk` `release/26.08` @ `54059bef8f1ade4a78e8a87fdcf46b1cfbc405e8`)

| Ref | Branch | Arches | BuildStream Element | Notes |
| --- | --- | --- | --- | --- |
| `org.freedesktop.Platform` | `26.08` | `x86_64`, `aarch64` | `flatpak-images/platform.bst` | Base runtime for 79 apps |
| `org.freedesktop.Platform.Locale` | `26.08` | `x86_64`, `aarch64` | `flatpak-images/platform-locale.bst` | Translations (`locale-subset`) |
| `org.freedesktop.Platform.GL.default` | `26.08` | `x86_64`, `aarch64` | `flatpak-images/mesa.bst` | Mesa OpenGL / Vulkan (`active-gl-driver`) |
| `org.freedesktop.Platform.GL.default` | `26.08-extra` | `x86_64`, `aarch64` | `flatpak-images/mesa-extra.bst` | Mesa extra video codecs (`active-gl-driver`) |
| `org.freedesktop.Platform.codecs-extra` | `26.08-extra` | `x86_64`, `aarch64` | `flatpak-images/platform-codecs-extra.bst` | FFmpeg extra codecs, GStreamer ugly/x264, libheif (Platform + `com.stremio.Stremio`) |
| `org.freedesktop.Platform.VAAPI.Intel` | `26.08` | `x86_64` | `flatpak-images/platform-vaapi-intel.bst` | Intel GPU VA-API (`have-intel-gpu` + `com.stremio.Stremio`) |
| `org.freedesktop.Platform.VAAPI.nvidia` | `26.08` | `x86_64` | `flatpak-images/platform-vaapi-nvidia.bst` | NVIDIA VA-API (`have-kernel-module-nvidia`) |
| `org.freedesktop.Platform.Compat.i386` | `26.08` | `x86_64` | `flatpak-images/platform-arch-libs.bst` (`i686` pass) | 32-bit compatibility libs (`com.valvesoftware.Steam`, Wine/Proton) |
| `org.freedesktop.Platform.GL32.default` | `26.08`, `26.08-extra` | `x86_64` | `flatpak-release-repo.bst` (`i686` pass `copy-refs`) | 32-bit Mesa GL/Vulkan (`com.valvesoftware.Steam`) |
| `org.freedesktop.Platform.VAAPI.Intel.i386` | `26.08` | `x86_64` | `flatpak-release-repo.bst` (`i686` pass `copy-refs`) | 32-bit Intel VA-API (`com.valvesoftware.Steam`) |
| `org.freedesktop.Platform.VAAPI.nvidia.i386` | `26.08` | `x86_64` | `flatpak-release-repo.bst` (`i686` pass `copy-refs`) | 32-bit NVIDIA VA-API (`com.valvesoftware.Steam`) |
| `org.freedesktop.Platform.codecs_extra.i386` | `26.08-extra` | `x86_64` | `flatpak-release-repo.bst` (`i686` pass `copy-refs`) | 32-bit extra codecs (`com.valvesoftware.Steam`) |

#### 2. NVIDIA GL Extensions (direct-hosted, branch `1.4`, never GC-pruned)

| Ref | Branch | Arches | Notes |
| --- | --- | --- | --- |
| `org.freedesktop.Platform.GL.nvidia-620-85-02` *(+ all active driver versions)* | `1.4` | `x86_64`, `aarch64` | Direct-hosted unmodified NVIDIA Linux userspace libs under NVIDIA License Section 2.1.2 (zero client-side `extra-data`); never GC-pruned for rollback safety |
| `org.freedesktop.Platform.GL32.nvidia-620-85-02` *(+ all active driver versions)* | `1.4` | `x86_64` | 32-bit direct-hosted NVIDIA GL for Steam/Proton/Wine; never GC-pruned |

#### 3. GNOME `51` & KDE `6.10` (+ Freedesktop `25.08` Extension Set)

| Ref | Branch | Arches | Source & Extension Dependency |
| --- | --- | --- | --- |
| `org.gnome.Platform` & `org.gnome.Platform.Locale` | `51` | `x86_64`, `aarch64` | `gnome-build-meta` `gnome-51` (`flatpak/platform/{platform,locale}.bst`); stands on `freedesktop 26.08.x` |
| `org.kde.Platform` & `org.kde.Platform.Locale` | `6.10` | `x86_64`, `aarch64` | `flatpak-kde-runtime` `qt6.10`; stands on **`freedesktop 25.08`** (`versions=25.08;25.08-extra;1.4`) |
| `org.freedesktop.Platform.GL.default` | `25.08`, `25.08-extra` | `x86_64`, `aarch64` | Required by `org.kde.Platform//6.10` (and also serves `org.kde.Platform//6.11` if added) |
| `org.freedesktop.Platform.codecs-extra` | `25.08-extra` | `x86_64`, `aarch64` | Required by `org.kde.Platform//6.10` (and `6.11`) |
| `org.freedesktop.Platform.VAAPI.Intel` & `VAAPI.nvidia` | `25.08` | `x86_64` | Required by `org.kde.Platform//6.10` (and `6.11`) |

### Important Inventory Notes

1. **Both KDE `6.10` AND KDE `6.11` stand on `freedesktop 25.08`**:
   Verified directly from live KDE metadata: both `org.kde.Platform//6.10` and `org.kde.Platform//6.11` declare `versions=25.08;25.08-extra;1.4` for their inherited Freedesktop extensions (`GL`, `codecs-extra`, `VAAPI.Intel`, `VAAPI.nvidia`). Upstream `qt6.12` is the first KDE branch that moves to `freedesktop 26.08`. Therefore, hosting `org.kde.Platform//6.10` requires shipping the `25.08` extension set (`GL.default`, `codecs-extra`, `VAAPI.Intel`, `VAAPI.nvidia` at `25.08` / `25.08-extra`), which will also serve `org.kde.Platform//6.11` if ever added, until all 5 KDE apps (`com.heidisql.HeidiSQL`, `net.ankiweb.Anki`, `org.kde.kdenlive`, `org.keepassxc.KeePassXC`, `org.qbittorrent.qBittorrent`) move to `6.12+`.
2. **Build-time-only BaseApps and SDK extensions (not downloaded by end users)**:
   BaseApps are merged into each app's OSTree tree at build time (`org.electronjs.Electron2.BaseApp//26.08` × 35, `org.chromium.Chromium.BaseApp//26.08` × 1, `org.mozilla.firefox.BaseApp//26.08` × 1, `com.riverbankcomputing.PyQt.BaseApp//6.10` × 1), and `sdk-extensions` (`rust-stable` × 19, `node24` × 7, `node22` × 3, `llvm22` × 2, `openjdk21` × 1, `llvm23` × 1, `node26` × 1, `llvm21` × 1) are only needed in CI build containers.
3. **Optional (`no-autodownload: true`) app extension points**:
   `com.valvesoftware.Steam.CompatibilityTool`, `com.valvesoftware.Steam.Utility`, `org.freedesktop.LinuxAudio.Plugins`, `org.gimp.GIMP.Manual`, `org.gimp.GIMP.Plugin`, `org.freedesktop.Sdk.Extension.texlive`, `org.gtk.Gtk3theme.*`, `org.kde.KStyle.*`, `org.kde.PlatformInputContexts`, and `org.inqlude.WaylandDecoration` are opt-in and do not block `flatpak install`.

---

## Build Scripts & Targets

All five runtime and extension targets are pinned in [`pins.json`](./pins.json) and wired into [`.github/workflows/build-runtimes.yml`](../.github/workflows/build-runtimes.yml):

| Target (`runtime` input) | Script | Build System & Container | Exported Refs |
| --- | --- | --- | --- |
| `freedesktop-26.08` | [`build-freedesktop-26.08.sh`](./scripts/build-freedesktop-26.08.sh) | BuildStream (`bst2:fad9b501...`), public CAS `cache.freedesktop-sdk.io:11001` | `Platform`, `Locale`, `GL.default`, `GL.Debug.default`, `codecs-extra`, `VAAPI.*`, `Sdk`, `Sdk.Locale`, `Sdk.Debug`, `Sdk.Docs` + `x86_64` `i686` compat pass (`Compat.i386` + `.Debug`, `Sdk.Compat.i386` + `.Debug`, `GL32.default`, `GL32.Debug.default`, `VAAPI.*.i386`, `codecs_extra.i386`) |
| `freedesktop-25.08-extensions` | [`build-freedesktop-25.08-extensions.sh`](./scripts/build-freedesktop-25.08-extensions.sh) | BuildStream (`bst2:fad9b501...`), public CAS `cache.freedesktop-sdk.io:11001` | Extension-only `25.08` / `25.08-extra` set (`GL.default`, `GL.Debug.default`, `codecs-extra`, plus `VAAPI.Intel` & `VAAPI.nvidia` on `x86_64`) required by KDE `6.10` |
| `gnome-51` | [`build-gnome-51.sh`](./scripts/build-gnome-51.sh) | BuildStream (`bst2:0fadcdca...`), `gbm.gnome.org:11003` + `cache.freedesktop-sdk.io:11001`, `-o arch <arch>` on `flatpak/runtimes-repo.bst` | `org.gnome.Platform//51`, `org.gnome.Platform.Locale//51`, plus optional `org.gnome.Sdk//51`, `Sdk.Locale`, `Sdk.Debug`, & `Sdk.Docs` |
| `gl-nvidia` | [`build-gl-nvidia.sh`](./scripts/build-gl-nvidia.sh) | `flatpak-builder` (`flatpak-github-actions:freedesktop-26.08`), direct-hosted under NVIDIA License Section 2.1.2 | `org.freedesktop.Platform.GL.nvidia-*//1.4` (`x86_64` & `aarch64`) + `GL32.nvidia-*//1.4` (`x86_64`), zero client-side `extra-data` dependency |
| `kde-6.10` | [`build-kde-6.10.sh`](./scripts/build-kde-6.10.sh) | `flatpak-builder` (`flatpak-github-actions:freedesktop-25.08`), pinned `flatpak-kde-runtime` `qt6.10` | `org.kde.Platform//6.10`, `org.kde.Platform.Locale//6.10`, plus optional `org.kde.Sdk//6.10`, `Sdk.Locale`, `Sdk.Debug`, & `Sdk.Docs` |

### BuildStream & OSTree Export Invariants

1. **No `--hardlinks` on `bare-user-only` checkouts**: All BuildStream scripts run `bst artifact checkout` without `--hardlinks` so non-standard Unix file modes remain intact for `ostree fsck`.
2. **Selective export + prune + `ostree fsck`**: Every script imports only allowlisted refs via `flatpak build-commit-from --no-update-summary --disable-fsync`, drops unreferenced intermediate commits with `ostree prune --refs-only --depth=0`, and verifies repository integrity with `ostree fsck` before packaging.
3. **Permanent NVIDIA GC guard**: `tools/gc-ostree-r2.py` enforces `repo_rules.gc_never_prune_ref_prefixes` (`runtime/org.freedesktop.Platform.GL.nvidia-`, `runtime/org.freedesktop.Platform.GL32.nvidia-`), retaining every NVIDIA ref's full commit chain regardless of `--prune-depth`.

### Publishing Runtime Refs Without Touching App Refs

When `.github/workflows/build-runtimes.yml` is dispatched with `publish: true`, it invokes the existing atomic publisher:

```bash
python3 tools/publish-ostree.py \
  --sparse \
  --state-dir "$STATE_DIR" \
  --gpg-homedir "$GNUPGHOME" \
  --collection-id org.flatport.Stable \
  --delete-imported \
  --prune-depth 2 \
  --stream-github-run-id "$GITHUB_RUN_ID" \
  --github-repo "$GITHUB_REPOSITORY"
```

How this stays completely safe for published apps:
- **Shared concurrency lock (`publish-ostree`)**: Serializes with `.github/workflows/build.yml` so runtime and app publishes never race on R2.
- **Sparse R2 sync (`--sparse`)**: Never downloads unchanged app `.filez` blobs; imports `runtime/*` refs (including `.Debug` / `.Docs` / `Sdk.Locale`, skipping static deltas for `.Debug` refs).
- **AppStream isolation**: `merge_appstream_branches_incremental()` only processes `app/*` refs, leaving all existing `appstream/*` and `appstream2/*` catalog entries untouched.
- **Atomic cutover**: New objects and static deltas for the runtime refs are uploaded first, commit objects second, and dual-key GPG-signed `summary` / `summary.idx` last.

---

## Running Locally or in CI

### Dry-Run in GitHub Actions (Default)

Trigger **Actions → Build Runtimes (OSTree)** (`workflow_dispatch`) with:
- `runtime`: `freedesktop-26.08`, `freedesktop-25.08-extensions`, `gnome-51`, `gl-nvidia`, or `kde-6.10`
- `arches`: `both` (or `x86_64` / `aarch64`)
- `include_sdk`: `true` (applies to `freedesktop-26.08`, `gnome-51`, `kde-6.10`)
- `nvidia_versions`: `baseline` (`620.85.02`), `production`, `all`, or comma-separated versions (for `gl-nvidia`)
- `publish`: `false` *(default — builds, verifies refs, attests provenance, uploads artifacts; never touches R2)*

### Running the Build Scripts Inside Their Pinned Containers

```bash
# Freedesktop 26.08 (inside bst2:fad9b501...)
./runtimes/scripts/build-freedesktop-26.08.sh --arch x86_64 --workdir /tmp/bst-work --out-repo /tmp/runtime-repo

# Freedesktop 25.08 extensions for KDE 6.10 (inside bst2:fad9b501...)
./runtimes/scripts/build-freedesktop-25.08-extensions.sh --arch x86_64 --workdir /tmp/bst-2508 --out-repo /tmp/ext-repo

# GNOME 51 (inside bst2:0fadcdca...)
./runtimes/scripts/build-gnome-51.sh --arch x86_64 --workdir /tmp/bst-gnome51 --out-repo /tmp/gnome-repo

# NVIDIA GL extensions (direct-hosted, inside flatpak-github-actions:freedesktop-26.08)
./runtimes/scripts/build-gl-nvidia.sh --arch x86_64 --versions baseline --workdir /tmp/gl-nvidia --out-repo /tmp/nvidia-repo

# KDE 6.10 (inside flatpak-github-actions:freedesktop-25.08)
./runtimes/scripts/build-kde-6.10.sh --arch x86_64 --workdir /tmp/kde-6.10 --out-repo /tmp/kde-repo
```

---

## Automated Runtime Update Checks

[`tools/check-runtime-updates.py`](../tools/check-runtime-updates.py) (Python 3 stdlib only) queries the authoritative upstream repositories for all five active targets in [`pins.json`](./pins.json):

- `freedesktop-26.08` & `freedesktop-25.08-extensions` — GitLab `freedesktop-sdk` branches (`release/26.08`, `release/25.08`) plus the pinned `bst2` container image in `.gitlab-ci.yml`.
- `gnome-51` — GNOME GitLab `gnome-build-meta` (`gnome-51`) plus the pinned `bst2` container image in `.gitlab-ci.yml` / `.gitlab-ci/arch.yml`.
- `kde-6.10` — KDE Invent `flatpak-kde-runtime` (`qt6.10`) plus `runtime-version` checks against `org.kde.Sdk.json.in`.
- `gl-nvidia` — GitHub `flathub/org.freedesktop.Platform.GL.nvidia` (`master`), `versions.sh`, and `data/` metadata verification for newly released production and new-feature NVIDIA Linux driver versions.

Common CLI usage:

```bash
# Read-only status table across all 5 targets (add --exit-code to exit 2 on updates)
python3 tools/check-runtime-updates.py --check

# Check a subset of targets and emit JSON
python3 tools/check-runtime-updates.py --only freedesktop-26.08,gl-nvidia --json

# Apply verified updates to runtimes/pins.json and generate a PR summary
python3 tools/check-runtime-updates.py --apply --markdown /tmp/runtime-updates.md
```

[`.github/workflows/check-runtime-updates.yml`](../.github/workflows/check-runtime-updates.yml) runs this checker daily at `07:15 UTC` (and on manual `workflow_dispatch` with an optional `targets` input). When `runtimes/pins.json` changes, it opens or updates a single pull request on branch `update/runtimes` titled `Update pinned runtime sources` with upstream commit links and copy-paste `gh workflow run build-runtimes.yml` dry-run commands. It never auto-merges and never publishes to `dl.flatport.org/repo/`.

---

## Cutover Safety Checklist

Do **not** switch `RUNTIME_REPO_URL` (`RuntimeRepo=`) in `tools/sync-website.py` or `website/src/server/catalog.ts` from Flathub to `https://dl.flatport.org/repo/flatport.flatpakrepo` until **every** box below is verified:

- [ ] **Repository invariants verified**:
  - Exact upstream ref names (`runtime/<ID>/<ARCH>/<BRANCH>`)
  - No `org.flathub.Stable` collection ID set
  - Dual-key GPG signatures verified on all runtime commits and `summary`
  - Strictly monotonic commit timestamps confirmed
- [ ] **Freedesktop `26.08` (`x86_64` + `aarch64`)** published & signed in `dl.flatport.org/repo/`:
  - `org.freedesktop.Platform//26.08`, `org.freedesktop.Platform.Locale//26.08`
  - `org.freedesktop.Platform.GL.default//26.08` & `26.08-extra`
  - `org.freedesktop.Platform.codecs-extra//26.08-extra`
  - `org.freedesktop.Platform.VAAPI.Intel//26.08` (`x86_64`), `org.freedesktop.Platform.VAAPI.nvidia//26.08` (`x86_64`)
- [ ] **32-bit `x86_64` compatibility extensions** published & verified with `com.valvesoftware.Steam`:
  - `org.freedesktop.Platform.Compat.i386//26.08`
  - `org.freedesktop.Platform.GL32.default//26.08` & `26.08-extra`
  - `org.freedesktop.Platform.VAAPI.Intel.i386//26.08`, `org.freedesktop.Platform.VAAPI.nvidia.i386//26.08`
  - `org.freedesktop.Platform.codecs_extra.i386//26.08-extra`
- [ ] **NVIDIA GL extensions (direct-hosted)** published for baseline (`620-85-02`) and all active Linux driver branches (never GC-pruned):
  - `org.freedesktop.Platform.GL.nvidia-620-85-02//1.4` (`x86_64` + `aarch64`) + active driver versions
  - `org.freedesktop.Platform.GL32.nvidia-620-85-02//1.4` (`x86_64`) + active driver versions
  - Automated driver-version sync job active so new NVIDIA releases land promptly
  - `tools/gc-ostree-r2.py` verified to NEVER prune `GL.nvidia-*` or `GL32.nvidia-*` refs
- [ ] **GNOME `51` (`x86_64` + `aarch64`)** published & signed:
  - `org.gnome.Platform//51`, `org.gnome.Platform.Locale//51`
- [ ] **KDE `6.10` (`x86_64` + `aarch64`) + Freedesktop `25.08` extensions** published & signed:
  - `org.kde.Platform//6.10`, `org.kde.Platform.Locale//6.10`
  - `org.freedesktop.Platform.GL.default//25.08` & `25.08-extra` (`x86_64`, `aarch64`)
  - `org.freedesktop.Platform.codecs-extra//25.08-extra` (`x86_64`, `aarch64`)
  - `org.freedesktop.Platform.VAAPI.Intel//25.08` & `org.freedesktop.Platform.VAAPI.nvidia//25.08` (`x86_64`)
- [ ] **Clean-machine end-to-end verification (no Flathub remote configured)** on:
  - `x86_64` Intel GPU host (Freedesktop app, GNOME app, KDE app, `com.stremio.Stremio`, `com.valvesoftware.Steam`)
  - `x86_64` AMD GPU host (`GL.default//26.08` + `GL32.default//26.08` + `GL.default//25.08` for KDE)
  - `x86_64` NVIDIA GPU host (`GL.nvidia-*//1.4`, `GL32.nvidia-*//1.4`, `VAAPI.nvidia//26.08` & `25.08`)
  - `aarch64` host (`Platform`, `Locale`, `GL.default`, `codecs-extra` across all three runtimes)
- [ ] **Final switch**: Update `RUNTIME_REPO_URL` in `tools/sync-website.py` and `website/src/server/catalog.ts` to `https://dl.flatport.org/repo/flatport.flatpakrepo` and regenerate `.flatpakref` files.
