# Contributing & Maintaining Apps in Flatport

This playbook is the end-to-end reference for adding new Flatpak applications to the Flatport catalog and keeping existing packages secure, accurately documented, and storefront-ready.

---

## 1. Adding a New App — End-to-End Checklist

Every app lives under `apps/<app-id>/` using standard reverse-DNS naming (e.g., `apps/com.example.App/`) and contains:

```text
apps/<app-id>/
├── <app-id>.yml                 # Flatpak builder manifest (or path set in flatport.json build.manifest)
├── <app-id>.metainfo.xml        # AppStream metadata (English base + compiled xml:lang entries + FlatPort::* custom keys)
├── <app-id>.desktop             # Desktop entry
├── flatport.json            # Catalog manifest: packaging, arches, runtime, validation tier, disclosures, screenshots
├── icons/                       # Standardized two-zone SVG (1024x1024) or PNGs (<=512x512)
├── screenshots/                 # Local HiDPI screenshots (>=1600px wide, <=2560x1800)
└── translations/                # Storefront translations: de.json, es.json, fr.json, ja.json, zh-Hans.json
```

### Step 1: Eligibility & Packaging Policy

- **Packaging model (`hosted` vs. `extra-data`):**
  - Prefer `"packaging": "hosted"` (or `"hosted-oci"`) whenever upstream licensing allows redistributing compiled or repackaged binaries in our OSTree repository.
  - Use `"packaging": "extra-data"` **only** when proprietary licensing forbids redistribution. Install-time `extra-data` downloads the official vendor binary during `flatpak install` and verifies its exact `size` and `sha256` checksum.
  - Set `"provenance"` in `flatport.json` if overriding the default (`"source"`, `"repackaged"`, or `"extra-data"`).
- **Dual-arch priority (`x86_64` + `aarch64`):**
  - Always package **both `x86_64` and `aarch64`** whenever upstream publishes Linux artifacts for both architectures or can be built cleanly from source for both (`"arches": ["x86_64", "aarch64"]`).
  - Ship `"arches": ["x86_64"]` only when upstream genuinely provides no Linux ARM64 build and source compilation is infeasible.
- **No first-launch stub installers:**
  - The Flatpak must ship a complete, working application at install time (hosted or `extra-data`). Never ship a thin launcher that downloads the application binary on first run.
- **Hard sandbox rules (enforced statically and on compiled OSTree `/metadata`):**
  - **Forbidden permissions:**
    - `--filesystem=host` (including `:ro`, `:rw`, `:create`)
    - `--filesystem=home` (including `:ro`, `:rw`, `:create`)
    - `--own-name=org.mpris.MediaPlayer2.*` (wildcard MPRIS; declare a single bus name)
    - `--own-name=org.kde.*` (wildcard KDE bus ownership)
    - `--socket=session-bus` and `--socket=system-bus` (unrestricted D-Bus access)
    - `--talk-name=org.freedesktop.secrets` (shared desktop keychain access — always use isolated per-app storage via `org.freedesktop.portal.Secret` instead; see the **Mandatory Flatport Optimizations Checklist** below)
  - **Restricted elevated permissions (mandatory security review, capped at Silver / Compatible, never Gold):**
    - `--talk-name=org.freedesktop.Flatpak` (`flatpak-spawn --host`) grants **arbitrary unsandboxed host command execution** as the user — effectively a full sandbox escape that could manipulate other host apps or read host browser profiles/cookies, SSH/GPG keys, and arbitrary files.
      - **Eligible categories only:** Restricted strictly to **IDEs, terminals, developer tools, and AI coding/agent assistants (e.g., Claude, ChatGPT)** where invoking local shells, compilers, or MCP servers is an essential user-facing capability.
      - **Never permitted for consumer apps:** Never grant `org.freedesktop.Flatpak` to chat, messaging, media, or general-purpose apps (for example, to drive a user's host browser or capture session cookies; bundle an isolated in-sandbox browser/runtime instead).
      - **Enforcement:** Requires an explicit security-reviewed entry in `HOST_COMMAND_ACCESS_ALLOWLIST` in `tools/audit-flatpak.py` **plus** `validation.sandbox: "disclosed"` and `"host-command-access"` in `validation.disclosures`. CI rejects un-allowlisted apps automatically.
  - **Wayland-only for Wayland-native apps:** Grant only `--socket=wayland` (never `--socket=fallback-x11`, `--socket=x11`, or `--share=ipc`) on apps marked `validation.wayland: "native"`. Reserve `--socket=x11` + `--share=ipc` strictly for `validation.wayland: "xwayland-required"` apps.
- **Supported (non-EOL) runtimes only:**
  - Use an actively supported runtime branch enforced by `tools/audit-flatpak.py` (prefer the latest branch):
    - `org.freedesktop.Platform`: `25.08`, **`26.08`**
    - `org.gnome.Platform`: `49`, `50`, **`51`**
    - `org.kde.Platform`: `6.8`, `6.9`, **`6.10`**
  - Keep `runtime` in `flatport.json` synchronized with `runtime` / `runtime-version` in the Flatpak manifest.
- **Disable upstream auto-updaters:**
  - All updates must flow through Flatpak/OSTree.
  - Any Electron app referencing `app.asar` **must** delete `resources/app-update.yml` during build or `apply_extra.sh` (enforced both statically by `tools/validate.py` and on built `/files` trees by `tools/audit-flatpak.py`).
  - For non-Electron apps, disable built-in self-updaters via build flags, config defaults, or launcher flags.
- **Host workstation isolation (non-negotiable):**
  - Never execute third-party binaries, scripts, or `.app` bundles downloaded from the internet on a developer's host machine. Read-only archive/DMG extraction solely to pull static assets (like `.icns` icons) is fine if cleaned up immediately, but all binary execution, runtime inspection, screenshot capture, and QA testing must run strictly inside isolated Linux containers, CI runners, or dedicated Linux test hardware.

### Mandatory Flatport Optimizations Checklist

Before finalizing **any** new app or major repackaging PR, verify every applicable Flatport optimization below:

1. **Isolated per-app secret storage (`org.freedesktop.portal.Secret`) — never `--talk-name=org.freedesktop.secrets`:**
   - **Non-Electron apps** using Secret Service (`libsecret`, Rust `keyring`/`oo7`/`zbus-secret-service`, QtKeychain, etc.): include `- ../../shared/modules/secret-portal-bridge/secret-portal-bridge.json` in `modules:` and launch every binary/CLI entry point via `exec /app/bin/secret-portal-bridge-exec <binary> "$@"`. (For `libsecret`-only C/C++ apps that cannot run the in-sandbox D-Bus bridge, `shared/modules/libsecret-portal-shim/libsecret-portal-shim.json` is also available.)
   - **Electron / Chromium apps:** pass `--enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption` in the launcher (combined with `WaylandWindowDecorations` and `WebRTCPipeWireCapturer,WebRtcPipeWireCamera` for media/conferencing apps).
2. **Electron launcher & Wayland integration:**
   - Remove `resources/app-update.yml` (enforced by CI).
   - Patch `resources/app.asar` with `patch-electron-desktop-filename --desktop-filename <app-id> <path>/resources/app.asar` during build or `apply_extra.sh` so Wayland `app_id` and dock icon matching work reliably.
   - Set `--unset-env=ELECTRON_RUN_AS_NODE`, `--env=ELECTRON_OZONE_PLATFORM_HINT=auto`, `--env=ELECTRON_TRASH=gio`, `--env=XCURSOR_PATH=/run/host/user-share/icons:/run/host/share/icons`, launch through `zypak-wrapper` with `--ozone-platform-hint=auto --enable-wayland-ime`, and set per-app `TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"`.
3. **Wayland-only, minimal folder access & localized portal permission prompts:**
   - Wayland-native apps must grant only `--socket=wayland` (never `--socket=fallback-x11`, `--socket=x11`, or `--share=ipc`). Set `QT_QPA_PLATFORM=wayland` for Qt apps and `GDK_BACKEND=wayland` where needed.
   - **Avoid unnecessary static `xdg-documents` / `xdg-music` / `xdg-pictures` / `xdg-videos` grants:** Editors, IDEs, vaults, and creative apps with native `org.freedesktop.portal.FileChooser` dialogs must rely on the portal instead of static folder grants. Only grant `xdg-download` for browsers/downloaders/chat apps, or scoped/portal-chosen folders when an app genuinely needs an automatic output or library directory.
   - Whenever an app accesses the microphone or camera, add localized `--metadata=X-Sandbox-Permissions=microphone[...]` / `camera[...]` strings across all 7 locales (`en`, `de`, `es`, `fr`, `ja`, `ko`, `zh_CN`).
4. **Source builds & dual-arch (`x86_64` + `aarch64`):**
   - Package both `x86_64` and `aarch64` whenever upstream ships ARM64 artifacts or builds cleanly from source.
   - For smaller open-source apps, prefer building from source even if upstream ships prebuilt binaries, unless source compilation carries major downsides.
   - Add `disable-submodules: true` to external `type: git` sources whose submodules are unnecessary or private.
5. **Icons & GTK `icon-theme.cache`:**
   - Export square PNG icons (`256x256` and `512x512`) only — never export `/export/share/icons/hicolor/scalable/apps/*.svg`.
   - In GTK/GNOME/Meson/CMake builds, always remove and rebuild `/app/share/icons/hicolor/icon-theme.cache` after installing/overriding icons.
6. **Automated update tracking (`x-checker-data`):**
   - Add verified `x-checker-data` rules (`is-main-source: true` on the primary source) on every versioned archive, binary, or `extra-data` source and verify with `flatpak-external-data-checker --lint`.

---

### Step 2: Upstream Verification

Never reference unpinned floating URLs. Every downloaded archive, binary, or `extra-data` payload must pin an immutable release URL and its exact `sha256` checksum (plus `size` for `extra-data`).

Whenever upstream publishes detached cryptographic signatures alongside release archives, verify the downloaded artifact with `tools/verify-upstream-sig.py` before pinning its hash in the manifest (the script prints the verified `sha256=<hex>` on success):

```bash
# OpenPGP / GPG detached signature
python3 tools/verify-upstream-sig.py gpg \
  --artifact <downloaded-archive> \
  --sig <downloaded-archive.asc> \
  --keyring <upstream-pubring.gpg> \
  --fingerprint <EXPECTED_FINGERPRINT>

# Minisign signature (--pubkey accepts a key string or path to a .pub file)
python3 tools/verify-upstream-sig.py minisign \
  --artifact <downloaded-archive> \
  --sig <downloaded-archive.minisig> \
  --pubkey <PUBKEY_OR_FILE>

# Sigstore Cosign bundle (--oidc-issuer defaults to GitHub Actions)
python3 tools/verify-upstream-sig.py cosign \
  --artifact <downloaded-archive> \
  --bundle <downloaded-archive.sigstore.json> \
  --identity-regexp '<EXPECTED_CERT_IDENTITY_REGEX>' \
  --oidc-issuer https://token.actions.githubusercontent.com
```

---

### Step 3: AppStream Metadata & Rich Storefront Data

Author `apps/<app-id>/<app-id>.metainfo.xml` cleanly so both `flatport.org` and Linux software centers display rich, accurate store pages:

- **Identity & core copy:** Matching `<id>` and `<launchable type="desktop-id">`, `<name>`, concise `<summary>`, multi-paragraph `<description>`, `<metadata_license>CC0-1.0</metadata_license>`, `<content_rating type="oars-1.1">`, and `<requires>`. Keep user-facing descriptions focused on what the app does in plain language—see **[docs/COPYWRITING.md](COPYWRITING.md)**.
- **Developer:** Use the AppStream 1.0 `<developer id="..."><name>...</name></developer>` block.
- **Verified URLs & GitHub stars:**
  - Verify every `<url>` (`homepage`, `bugtracker`, `help`, `vcs-browser`) returns a live, official destination (never leave legacy domains or broken links).
  - For open-source apps hosted on GitHub, always include `<url type="vcs-browser">https://github.com/<owner>/<repo></url>`. `tools/fetch-github-stars.py` discovers repositories in priority order `vcs-browser` → `bugtracker` → `homepage` to populate live GitHub star counts on the storefront.
- **Categories:** Include at least one standard FreeDesktop `<categories><category>...</category></categories>` entry.
- **Verified UI `<languages>`:**
  - Declare `<languages><lang>...</lang></languages>` **strictly matching the UI translations actually shipped inside the packaged application** (inspect installed `.mo`, Qt `.qm`, or bundled locale JSON/YAML files rather than guessing).
  - `tools/sync-website.py` normalizes common codes (`zh_CN` → `zh-Hans`, `zh_TW` → `zh-Hant`, `en_US` → `en`).
- **Clean `<project_license>`:**
  - Use a valid SPDX expression (e.g., `MIT`, `Apache-2.0`, `GPL-3.0-or-later`).
  - For proprietary apps, use `LicenseRef-proprietary=https://<official-eula-url>` (or point to a bundled license text file in the app directory at `https://raw.githubusercontent.com/flatport/catalog/main/apps/<app-id>/<license.txt>`, which `tools/sync-website.py` renders inline).
- **Real `<releases>` notes:**
  - Include `<release version="..." date="YYYY-MM-DD">` entries written in plain, mainstream-friendly English with real upstream highlights (1 to 4 concise items per release, plus optional `<url>` to the upstream release). Never paste raw GitHub commit logs, conventional-commit prefixes, `@handle` credits, PR URLs, CI/build noise, macOS/Windows-only items, or generic placeholders. Keep the latest release localized across all 6 non-English locales (`de`, `es`, `fr`, `ja`, `ko`, `zh-Hans`). See **[docs/COPYWRITING.md](COPYWRITING.md)**.
- **Optional storefront highlights & upstream endorsement (`flatport.json`):**
  - `store.why_flatport` (optional non-empty string, `<= 320` characters): A concise, plain-language note explaining concrete user benefits on Flatport (ready to launch, crisp scaling on modern displays, Intel/AMD/ARM support, automatic updates, or stronger privacy)—never raw runtime numbers or packaging jargon. Follow **[docs/COPYWRITING.md](COPYWRITING.md)** and ensure every claim matches the shipped manifest and launcher scripts.
  - `store.system_requirements` (optional object for games and hardware-intensive apps): Define `minimum` and/or `recommended` tiers (`cpu`, `ram`, `gpu`, `storage`, optional `apple_silicon`, plus structured numeric fields). For ARM64-compatible games (native `aarch64` or once ARM64/FEX support ships), set `apple_silicon` (e.g., `"Apple M1 or newer"`, `"Apple M1 Pro / M2 or newer"`, `"Apple M2 Pro or newer"`) while keeping `cpu` and `gpu` concise for Intel/AMD PCs.
  - `validation.developer_approved` (optional object): Marks packages explicitly endorsed by the upstream developer. Requires `proof_url` (an `https://` URL pointing to public maintainer confirmation, README link, or release workflow) and accepts an optional `date` (`YYYY-MM-DD`). See **[docs/developer-release-trigger.md](developer-release-trigger.md)** for details on developer approval and secretless release notifications.
- **6-locale storefront localization (`translations/*.json`):**
  - Keep the English base copy directly in `<app-id>.metainfo.xml` and provide 5 translation JSON files under `apps/<app-id>/translations/`:
    - `de.json`, `es.json`, `fr.json`, `ja.json`, `zh-Hans.json` (6 total storefront locales with English). (To add a brand-new storefront language to Flatport itself, see **[docs/ADDING-A-LANGUAGE.md](ADDING-A-LANGUAGE.md)**.)
  - Each JSON file has the structure:
    ```json
    {
      "summary": "Localized one-line summary",
      "description": [
        "Localized first paragraph.",
        "Localized second paragraph."
      ],
      "captions": [
        "Localized caption for screenshot 1",
        "Localized caption for screenshot 2"
      ]
    }
    ```
  - Compile translations into `xml:lang` elements in `<app-id>.metainfo.xml`:
    ```bash
    python3 tools/compile-i18n.py --app <app-id>
    ```

---

### Step 4: Icons

Follow the full specification in **[docs/icons.md](icons.md)**. Key requirements:

- **Two-zone geometry:** Use a `1024×1024` master SVG (`viewBox="0 0 1024 1024"`) with a shipped outer bleed tile at **`72..952`** (`880×880`, **`r = 140`**) and artwork optically framed inside the **`96..928`** superellipse safe zone (`36..476` / `r = 70` on `512×512` PNG).
- **100% solid bleed & clean exterior:** Every pixel inside `96..928` must be **100% opaque** (`alpha = 255`) so squircle-cropped surfaces never show corner slivers or fringe; every pixel outside `72..952` must be fully transparent (`alpha = 0`).
- **Zero baked outer drop shadows:** Never bake outer shadows or ambient glows. On white or very light tiles, add the subtle outer-boundary inner hairline (`stroke="#000000" stroke-opacity="0.08"`, `3.5px` inner width on `1024`).
- **Formats:** Prefer pure vector `icons/icon.svg`. When shipping raster icons, cap PNGs at **`≤ 512×512`** (maximum accepted by `flatpak-builder` for hicolor; CI requires an SVG or a square PNG `≥ 256×256`), keep all installed sizes synchronized from the same master, and leave `*symbolic*` monochrome icons un-tiled.
- **Visual Icon QA Gate (mandatory before merging):**
  - Always render a side-by-side light (`#f7f8fa`) and dark (`#18191f`) squircle contact sheet against reference catalog icons before merging.
  - Prefer official upstream vector or macOS `.icns` artwork over crude re-renders.
  - Center asymmetric or 3-fold rotational marks optically (by visual mass or rotational center, not raw bounding box) and verify generous safe-zone breathing room.
  - Elevate dark tiles off pure black so they separate cleanly in dark mode, and keep foreground mark scale and pixel position identical between light and dark variants.
- **Multi-app packages (`.desktop` suites):** Packages that export multiple launcher apps (such as LibreOffice) may include additional visible desktop files named `<app-id>.<suffix>.desktop` (with `Type=Application` and without `NoDisplay=true` or `Hidden=true`) alongside dedicated icons `icons/<suffix>512.png`, `icons/<suffix>256.png`, or `icons/<suffix>.svg`. Both `tools/sync-website.py` and `website/src/server/catalog.ts` automatically detect them, normalize localized `Name[...]` / `Comment[...]` entries, copy sub-app icons to `website/public/media/<app-id>/apps/`, and render an **Included in this package** section on the storefront.
- **Refresh GTK `icon-theme.cache` after overriding icons in GTK/GNOME/Meson/CMake apps:** Upstream build systems (such as Meson `gnome.post_install(gtk_update_icon_cache: true)`) often generate `/app/share/icons/hicolor/icon-theme.cache` while the upstream `.svg` icon still exists. Because OSTree normalizes all file mtimes to epoch `0`, GTK trusts a stale cache (`0 >= 0`), tries to load the deleted `.svg`, and renders `image-missing` in-app (for example, on `AdwStatusPage` welcome screens). Always remove and rebuild `icon-theme.cache` at the end of your final icon-override module (enforced both statically and on compiled OSTree builds by `tools/audit-flatpak.py`):
  ```yaml
      - |
        rm -f /app/share/icons/hicolor/icon-theme.cache
        if command -v gtk4-update-icon-cache >/dev/null 2>&1; then
          gtk4-update-icon-cache -q -t -f /app/share/icons/hicolor
        elif command -v gtk-update-icon-cache >/dev/null 2>&1; then
          gtk-update-icon-cache -q -t -f /app/share/icons/hicolor
        fi
  ```

---

### Step 5: Screenshots

Follow the full specification in **[docs/screenshots.md](screenshots.md)**. Key requirements:

- **Full-screen, edge-to-edge UI captures:** Capture the real application populated with clean sample data (no personal emails, secrets, or empty sign-in walls) filling the viewport edge-to-edge at 2× HiDPI (`2560×1600` 16:10 or `2560×1440` 16:9 preferred).
- **Zero decorative clutter:** Never include fake hardware/laptop bezels, desktop wallpapers, OS top bars/docks/menu bars, or promotional marketing overlays.
- **Hard CI resolution bounds:**
  - **Minimum:** `≥ 1600px` wide (unless explicitly listed in `store.compact_screenshots` in `flatport.json` for small fixed-size widgets).
  - **Maximum:** `≤ 2560×1800`. Always normalize oversized 3K/4K captures with Lanczos downscaling:
    ```bash
    python3 tools/resize-screenshots.py --app <app-id>
    ```
- **Shot counts & light/dark pairs:** Ship **2–4 screenshots** for desktop apps and **6–10 diverse in-game screenshots** for games (varied biomes, gameplay, combat, menus, multiplayer), listed in `flatport.json` (`store.screenshots`) and `<app-id>.metainfo.xml`. Tag light/dark theme variants with AppStream 1.0 `environment="gnome"` (light/default) and `environment="gnome:dark"` (dark), keeping `type="default"` on the first screenshot. **Never use `environment="gnome:light"`** — `appstreamcli validate` rejects `:light` (`W: screenshot-invalid-env-style gnome:light`).
- **Mandatory visual inspection:** Open and visually inspect every final screenshot image after capture and resizing to verify sharp 2× typography, clean framing, accurate captions, and zero visual defects before opening a PR.

#### Video Trailers (Optional)

Apps and games may optionally include hosted video trailers (adaptive fMP4 HLS up to 4K + AppStream 1.0 VP9 WebM fallback + WebP poster) served from `https://dl.flatport.org/media/<app-id>/trailers/<hash10>/`:

1. **Publish to R2 via GitHub Actions:** Trigger **Publish App Trailer (R2)** (`.github/workflows/publish-trailer.yml`) with `app_id`, `source_url` (direct video URL or official YouTube/Vimeo/PeerTube URL), and optional `start_sec` / `duration_sec` (default `45`s). Or transcode locally with `python3 tools/prepare-trailer.py --input <file-or-url> --app <app-id> --out <dir>` (produces `2160p`/`1440p`/`1080p`/`720p`/`480p` fMP4 HLS capped at source height without upscaling, `fallback.webm` capped at 1080p, `poster.webp` capped at 2560×1440, and `trailer-meta.json`).
2. **Add to `flatport.json`:** Paste the emitted entry into `store.videos` (supports localized `captions` per locale; `webm_url`, `width`, `height`, and `duration` are required, and `hls_url` + `poster_url` are recommended).
3. **Sync AppStream `<custom>` metadata:** Run `python3 tools/sync-metainfo-custom.py --app <app-id>` to mirror `store.videos` into `FlatPort::videos` inside `<app-id>.metainfo.xml`. You may also optionally add an AppStream 1.0 `<screenshot><video container="webm" codec="vp9" width="..." height="...">https://dl.flatport.org/.../fallback.webm</video></screenshot>` element (the workflow step summary prints both snippets ready to paste).

---

### Step 6: Sandbox Disclosures, Hardware QA & Tier Assignment

1. **Disclose every audited sensitive permission in `flatport.json`:**
   When `validation.sandbox` is `"disclosed"`, `validation.disclosures` must be non-empty and declare every sensitive permission present in `finish-args` / compiled `/metadata`. Recognized disclosure codes enforced by `tools/audit-flatpak.py` and rendered on the storefront by `tools/sync-website.py`:

   | Disclosure Code | Triggering Permission / Condition |
   | --- | --- |
   | `documents-folder-access` | `--filesystem=xdg-documents` (`:ro` / `:rw` / `:create`) |
   | `pictures-folder-access` | `--filesystem=xdg-pictures` (`:ro` / `:rw` / `:create`) |
   | `videos-folder-access` | `--filesystem=xdg-videos` (`:ro` / `:rw` / `:create`) |
   | `music-folder-access` | `--filesystem=xdg-music` (`:ro` / `:rw` / `:create`) |
   | `media-folders-access` | Access across multiple media XDG folders (Documents, Pictures, Videos, Music) |
   | `direct-camera-v4l2` | `--device=all` for direct webcam V4L2 access |
   | `usb-license-dongle` | `--device=all` for USB hardware license dongles |
   | `xwayland-required` | `--socket=x11` when upstream does not support native Wayland |
   | `proprietary-extra-data` | Install-time vendor binary download with checksum verification |

2. **Perform hands-on hardware QA:**
   Install and run the built Flatpak on real Linux desktop hardware in a native Wayland session (testing both `x86_64` and `aarch64` where applicable). Verify:
   - Clean startup without updater prompts, crash dialogs, or missing-icon placeholders.
   - Native Wayland rendering, HiDPI scaling, keyboard/IME input, and clipboard.
   - File open/save dialogs via XDG Desktop Portals, plus audio/media/GPU acceleration as applicable.
   - No unexpected sandbox permission errors in app logs.

   Record the test result in `flatport.json` under `validation.tested` (`version`, `arch`, `date`, and `environment`: `"wayland-hardware-verified"` or `"wayland-nvidia"`).

3. **Assign the validation tier (`validation.badge`):**
   - **`gold`** — `wayland: "native"` + `sandbox: "strict"` (empty `disclosures`), hardware-verified on a native Wayland session, CI green.
   - **`silver`** — `wayland: "native"` + `sandbox: "disclosed"` (all sensitive permissions explicitly audited and listed in `disclosures`), hardware-verified on a native Wayland session, CI green.
   - **`compatible`** — Tested and verified working reliably using compatibility mode (`wayland: "xwayland-required"`) or specialized hardware access.
   - **`pending`** — Temporary pre-QA state only while passing static CI prior to hands-on hardware verification.

4. **Sync signed `FlatPort::*` AppStream custom keys:**
   Run `tools/sync-metainfo-custom.py` so `FlatPort::tier`, `FlatPort::wayland`, `FlatPort::sandbox`, `FlatPort::disclosures`, and `FlatPort::tested-*` in `<app-id>.metainfo.xml` match `flatport.json` exactly (CI rejects any drift or manual spoofing):
   ```bash
   python3 tools/sync-metainfo-custom.py --app <app-id>
   ```

---

### Step 7: Pre-PR Local Validation Chain

Run the full validation chain from the repository root before opening a pull request:

```bash
python3 tools/resize-screenshots.py --check && \
python3 tools/compile-i18n.py --check && \
python3 tools/sync-metainfo-custom.py --check && \
python3 tools/validate.py && \
python3 tools/audit-flatpak.py --self-test && \
python3 tools/audit-flatpak.py --manifest-check && \
python3 tools/sync-website.py && \
(cd website && yarn typecheck && yarn build)
```

> [!NOTE]
> `tools/validate.py` automatically runs `desktop-file-validate` and `appstreamcli validate --no-net` when those binaries are installed (as in the CI container). On non-Linux development machines without them, `python3 tools/validate.py --no-system-tools` runs all schema, policy, icon, screenshot, and script checks locally.

---

## 2. Updating an App (Routine vs. Major New Version)

Nightly automation (`.github/workflows/check-updates.yml`) opens `update/<app-id>` PRs via `flatpak-external-data-checker` when new upstream releases appear, upstream maintainers can also trigger immediate update checks without tokens via **[docs/developer-release-trigger.md](developer-release-trigger.md)** (`.github/workflows/upstream-release-check.yml`), or maintainers can bump versions manually. Match the scope of review to the size of the release:

| Check | Routine / Patch & Minor Bump | Major New Version / UI Redesign |
| --- | --- | --- |
| Upstream signature & SHA-256 pinning | Required | Required |
| Permission-creep diff check | Required | Required |
| Runtime & bundled Electron EOL check | Required | Required |
| `<releases>` changelog entry | Required | Required |
| Re-verify `<languages>` against shipped locales | Spot-check if upstream added locales | Required |
| Refresh screenshots & captions (`+ translations/*.json`) | Only if UI changed noticeably | Required on UI redesigns |
| Refresh icon (`docs/icons.md` two-zone spec) | Only if upstream rebranded | Required if upstream rebranded |
| Hands-on hardware QA & `validation.tested` update | Required for functional/runtime/permission changes | Required |

### Update Checklist

1. **Verify upstream signatures & pin new hashes:**
   - Whenever upstream provides GPG, Minisign, or Cosign signatures, verify the new release archive(s) for every supported architecture (`x86_64`, `aarch64`) with `tools/verify-upstream-sig.py` and update the pinned URLs, `sha256` digests (and `size` for `extra-data`).
2. **Run the permission-creep diff check:**
   Compare your branch against `origin/main` to catch any newly introduced `finish-args`:
   ```bash
   python3 tools/audit-flatpak.py --manifest-check --base origin/main --head HEAD
   ```
   - Any newly added forbidden permission fails immediately.
   - Any newly added sensitive permission fails unless explicitly audited and added to `validation.disclosures` in `flatport.json` (and synced via `tools/sync-metainfo-custom.py`).
   - Adding `--share=network` to a previously offline app prints a warning and requires explicit maintainer review.
3. **Check runtime and bundled Electron EOL status:**
   - Confirm `flatport.json` `runtime` and the manifest's runtime branch are still within the supported set in `tools/audit-flatpak.py` (`org.freedesktop.Platform` `25.08`/`26.08`, `org.gnome.Platform` `49`/`50`/`51`, `org.kde.Platform` `6.8`/`6.9`/`6.10`).
   - For Electron apps, confirm the bundled Electron major version meets or exceeds the supported floor (`>= 37`, checked automatically against compiled OSTree builds in CI) and verify that `resources/app-update.yml` is still removed if upstream altered its packaging layout.
4. **Update `<releases>` in `<app-id>.metainfo.xml`:**
   - Prepend a new `<release version="..." date="YYYY-MM-DD">` block at the top of `<releases>` with concise, accurate upstream release notes (`<description>` with `<p>` and/or `<ul><li>` items).
   - For proprietary upstream installers without GitHub releases—such as DaVinci Resolve Studio (`com.blackmagicdesign.ResolveStudio`)—source the changelog directly from the vendor's official support release notes / installer README, keeping structured section headings (`<p><em>Cut Page</em></p>`, `<p><em>Color Page</em></p>`, etc.) with `<ul><li>` bullets for major releases and a focused bullet list for point releases.
5. **Refresh storefront assets, languages, and hardware QA on major versions:**
   - If a major release introduces a redesigned UI, capture fresh 2× HiDPI screenshots (light and dark if supported), run `python3 tools/resize-screenshots.py --app <app-id>`, visually inspect every image, update English captions and `translations/*.json`, and run `python3 tools/compile-i18n.py --app <app-id>`.
   - If upstream changed its brand icon, regenerate the standardized `72..952` / `96..928` icon per [docs/icons.md](icons.md).
   - Inspect the updated package's shipped locale resources and sync `<languages><lang>` in `<app-id>.metainfo.xml`.
   - Re-test on real Linux desktop hardware, update `validation.tested` (`version`, `arch`, `date`, `environment`) in `flatport.json`, run `python3 tools/sync-metainfo-custom.py`, and finish with the full [Pre-PR Local Validation Chain](#step-7-pre-pr-local-validation-chain).

---

## 3. What CI Enforces Automatically

Every pull request and `main` commit passes through four automated GitHub Actions workflows (plus nightly `check-updates.yml` PRs):

| Workflow | File | Triggers | Automated Enforcement & Outputs |
| --- | --- | --- | --- |
| **Validate** | `.github/workflows/validate.yml` | Every PR, push to `main`, manual dispatch | Runs inside the `freedesktop-26.08` Flatpak container: `tools/validate.py` (including `desktop-file-validate` and `appstreamcli validate --no-net`), `tools/compile-i18n.py --check`, `tools/sync-metainfo-custom.py --check`, `tools/sync-website.py`, `tools/publish-ostree.py --self-test`, `tools/audit-flatpak.py --self-test`, and `tools/audit-flatpak.py --manifest-check` (with `--base`/`--head` permission-creep diffing on PRs). Separately runs `yarn install --immutable`, `yarn build`, and `yarn typecheck` in `website/`. |
| **Build & Publish (OSTree)** | `.github/workflows/build.yml` | Push to `main` touching `apps/**` or `shared/**`, manual dispatch | Computes per-arch (`x86_64`, `aarch64`) build matrix via `tools/changed-apps.py`, builds each app with `flatpak-builder`, and runs: (1) compiled `/metadata` and `/files` audit via `tools/audit-flatpak.py --ostree-repo` (verifying non-EOL runtime, sandbox policy & disclosures, stripped `app-update.yml`, and bundled Electron EOL floor), (2) Anchore **Syft** CycloneDX SBOM generation (`sbom.cdx.json`) over `/files`, and (3) **SLSA build provenance attestation** (`actions/attest-build-provenance@v2`). Merges & GPG-signs commits into the R2 OSTree repo via `tools/publish-ostree.py`, publishes immutable commit-addressed provenance (`audit.json` + `sbom.cdx.json`) to R2 under `provenance/commits/<ostree-commit>/`, and deploys the updated website. |
| **Deploy Website** | `.github/workflows/deploy-website.yml` | Push to `main` (`website/**`, app metadata/media), **daily at `07:00 UTC`**, manual dispatch | Refreshes live GitHub star counts via `tools/fetch-github-stars.py --out website/public/github-stars.json`, regenerates `catalog.json`, static per-app `.flatpakref` files (`/apps/<slug>.flatpakref`), Atom feed (`/feed.xml`), and `/llms.txt` during the website build, runs `yarn typecheck`, and deploys `dist/client` to Cloudflare. |
| **Security Monitor (KEV & EOL)** | `.github/workflows/security-monitor.yml` | **Nightly at `06:00 UTC`**, manual dispatch | Audits catalog manifests for runtime EOL drift, resolves live published OSTree commit hashes from `dl.flatport.org/repo/refs/heads/app/<app-id>/<arch>/stable`, fetches commit-addressed `audit.json` and `sbom.cdx.json` from `dl.flatport.org/provenance/commits/<commit>/`, and scans every SBOM with Anchore **Grype** for **CISA KEV** (actively exploited vulnerabilities) while checking for EOL Electron engines and EOL Flatpak runtimes. Automatically opens or updates a GitHub issue labeled `security-advisory` whenever findings appear. |
