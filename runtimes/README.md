# Flatport Source-Built Flatpak Runtimes

This directory defines the source-built runtime and extension pipeline for `dl.flatport.org/repo/`.

## Architecture: Zero Flathub Dependency

Flatport's goal is full self-hosting of all runtimes and extensions required by catalog applications on `https://dl.flatport.org/repo/`:

1. **Source-built runtimes & core extensions** — `org.freedesktop.Platform//26.08`, `org.gnome.Platform//51`, `org.kde.Platform//6.10`, and all open-source Freedesktop extensions (`Locale`, `GL.default`, `GL32.default`, `Compat.i386`, `VAAPI.Intel`, `VAAPI.nvidia`, `codecs-extra`, and their 32-bit `i386` equivalents, plus the `25.08` extension set for KDE `6.10`) are built from pinned upstream sources recorded in [`pins.json`](./pins.json).
2. **`extra-data` extensions for proprietary NVIDIA drivers** — `org.freedesktop.Platform.GL.nvidia-*` and `org.freedesktop.Platform.GL32.nvidia-*` (branch `1.4`) are packaged as lightweight Flatpak `extra-data` extensions (baseline: `620-85-02`). End-user machines download the SHA-256-verified `.run` installer directly from `download.nvidia.com` and extract it locally via `apply_extra`, avoiding proprietary binary redistribution on `dl.flatport.org`.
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

#### 2. NVIDIA `extra-data` Extensions (branch `1.4`, never GC-pruned)

| Ref | Branch | Arches | Notes |
| --- | --- | --- | --- |
| `org.freedesktop.Platform.GL.nvidia-620-85-02` *(+ all active driver versions)* | `1.4` | `x86_64`, `aarch64` | `extra-data` installer from `download.nvidia.com`; never GC-pruned for rollback safety |
| `org.freedesktop.Platform.GL32.nvidia-620-85-02` *(+ all active driver versions)* | `1.4` | `x86_64` | 32-bit NVIDIA GL for Steam/Proton/Wine; never GC-pruned |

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

## How BuildStream Builds & Exports Runtimes

### 1. Reproducible Checkout + Public CAS Cache

`runtimes/scripts/build-freedesktop-26.08.sh` reads `runtimes/pins.json`, checks out `freedesktop-sdk` at the exact pinned commit (`54059bef8f1ade4a78e8a87fdcf46b1cfbc405e8`), and generates a read-only `buildstream.conf` pointing at the upstream public CAS cache (`https://cache.freedesktop-sdk.io:11001`, `push: false`).

Because the commit matches upstream `release/26.08`, BuildStream pulls prebuilt elements from the public CAS cache whenever cache keys match and only builds locally on a cache miss, keeping CI runs fast while preserving full source reproducibility.

### 2. Native + 32-bit Compat Passes

- **Native pass (`x86_64` or `aarch64`)**:
  ```bash
  bst --config "$BST_CONF" \
    -o bootstrap_build_arch "$ARCH" \
    -o target_arch "$ARCH" \
    build flatpak-release-repo.bst
  ```
- **32-bit compat pass (`x86_64` only)**:
  ```bash
  bst --config "$BST_CONF" \
    -o bootstrap_build_arch x86_64 \
    -o target_arch i686 \
    build flatpak-release-repo.bst
  ```
  Upstream `flatpak-release-repo.bst` defines `copy-refs` when `target_arch == 'i686'`, exporting `Compat.i386`, `GL32.default` (`26.08` & `26.08-extra`), `VAAPI.Intel.i386`, `VAAPI.nvidia.i386`, and `codecs_extra.i386` directly under `x86_64`.

### 3. Selective OSTree Export & Verification

The script checks out `flatpak-release-repo.bst` (`bare-user-only`), initializes an `archive-z2` output OSTree repo, and imports **only** the allowlisted runtime (and optional SDK) refs from `runtimes/pins.json` via `flatpak build-commit-from --no-update-summary --disable-fsync` (preserving monotonic current timestamps rather than reusing upstream's fixed epoch). This keeps upstream `.Debug`, `.Docs`, and diagnostic utility refs (`clinfo`, `glxinfo`, `vainfo`, `vdpauinfo`, `vulkaninfo`) out of Flatport's repository. Finally, it asserts every expected ref is present and passes `ostree fsck`.

### 4. Publishing Runtime Refs Without Touching App Refs

When `.github/workflows/build-runtimes.yml` is dispatched with `publish: true`, it invokes the existing atomic publisher:

```bash
python3 tools/publish-ostree.py \
  --sparse \
  --state-dir "$STATE_DIR" \
  --gpg-homedir "$GNUPGHOME" \
  --delete-imported \
  --prune-depth 2 \
  --prune-debug \
  --stream-github-run-id "$GITHUB_RUN_ID" \
  --github-repo "$GITHUB_REPOSITORY"
```

How this stays completely safe for published apps:
- **Shared concurrency lock (`publish-ostree`)**: Serializes with `.github/workflows/build.yml` so runtime and app publishes never race on R2.
- **Sparse R2 sync (`--sparse`)**: Never downloads unchanged app `.filez` blobs; imports only the new `runtime/*` refs and skips `runtime/*.Debug/*`.
- **AppStream isolation**: `merge_appstream_branches_incremental()` only processes `app/*` refs, leaving all existing `appstream/*` and `appstream2/*` catalog entries untouched.
- **Atomic cutover**: New objects and static deltas for the runtime refs are uploaded first, commit objects second, and dual-key GPG-signed `summary` / `summary.idx` last.

---

## Running Locally or in CI

### Dry-Run in GitHub Actions (Default)

Trigger **Actions → Build Runtimes (OSTree)** (`workflow_dispatch`) with:
- `runtime`: `freedesktop-26.08`
- `arches`: `both` (or `x86_64` / `aarch64`)
- `include_sdk`: `true`
- `publish`: `false` *(default — builds, verifies refs, attests provenance, uploads artifacts; never touches R2)*

### Running the Build Script Inside the Pinned BuildStream Container

```bash
./runtimes/scripts/build-freedesktop-26.08.sh \
  --arch x86_64 \
  --workdir /tmp/bst-work \
  --out-repo /tmp/runtime-repo
```

Pass `--no-sdk` to export only `Platform` + extensions, or `--skip-i386` on `x86_64` to skip the 32-bit compatibility pass during quick smoke tests.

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
- [ ] **NVIDIA `extra-data` extensions** published for baseline (`620-85-02`) and all active Linux driver branches (never GC-pruned):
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
