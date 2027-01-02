# Packaging & Validation Playbook

## Non-Negotiable Host Security Rule

- **NEVER execute third-party binaries, scripts, or `.app` bundles downloaded from the internet on the host machine.**
- Read-only asset extraction (e.g., extracting `.icns` icons or inspecting archives with `tar`, `ar`, `unzip`, `bsdtar`, `hdiutil attach -readonly -nobrowse`, `readelf`, `strings`) is allowed only when needed to inspect files or pull artwork — immediately unmount/clean up afterwards and **never** run anything inside.
- All binary execution, runtime testing, screenshot capture, and QA **must** run strictly inside isolated Linux containers (Docker), CI runners, or dedicated Linux test hardware.

## Adding or Updating an App

Each app lives under `apps/<app-id>/` and must contain:

- `<app-id>.yml` — Flatpak manifest targeting the latest Freedesktop/GNOME/KDE runtime (`26.08`, GNOME `51`, etc.).
- `<app-id>.desktop` — Valid Freedesktop desktop entry (`StartupNotify=true`, proper `Categories`, `%U` if URLs/files supported).
- `<app-id>.metainfo.xml` — Valid AppStream metadata with `<summary>`, multi-paragraph `<description>`, `<screenshots>`, `<releases>`, and accurate `project_license`.
- `icons/` — Must include an SVG or at least a 256×256 / 512×512 PNG icon (plus symbolic icon when available).
- `screenshots/` — Local Retina/HiDPI PNG/JPEG/WebP screenshots committed in the app directory (synced to `https://flatport.org/media/<app-id>/screenshots/`). Target **≥ 2000px wide (2× Retina)**; hard CI minimum is **≥ 1600px wide** for standard desktop windows (`tools/validate.py` rejects blurry low-res screenshots).
- `translations/*.json` (optional) — Per-locale JSON (`summary`, `description`, `captions`), compiled into `<app-id>.metainfo.xml` via `python3 tools/compile-i18n.py`.
- `flatport.json` — Build configuration, validation badge tier, disclosures, and store media paths. For ARM64-compatible games (native or when ARM64/FEX support ships), set `store.system_requirements.{minimum,recommended}.apple_silicon` (e.g. `"Apple M1 or newer"`, `"Apple M1 Pro / M2 or newer"`, `"Apple M2 Pro or newer"`) while keeping `cpu` and `gpu` clean for Intel/AMD PCs.

## App ID Convention

- **When upstream already defines a Linux reverse-DNS App ID** (in its binary/Wayland `app_id`, D-Bus name, `.desktop` file, upstream Flatpak, or Flathub listing): preserve upstream's exact App ID verbatim so dock icons, D-Bus activation, and cross-remote upgrades/user data stay intact.
- **When we choose the App ID** (upstream only ships macOS/Windows/generic `.deb`/AppImage with no Linux reverse-DNS ID, or for our own packages): always use `<tld>.<vendor>.<AppName>` with **lowercase** domain segments and a **PascalCase** final segment matching the app name (e.g. `com.front.Front`, `com.getupnote.UpNote`, `com.automattic.Beeper`, `org.flatport.Select`).

## Hard Policy Rules (Enforced by `tools/validate.py`)

1. **No raw shared keychain access:** `--talk-name=org.freedesktop.secrets` is forbidden; use `shared/modules/secret-portal-bridge/secret-portal-bridge.json` (or Electron `--enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption`) for isolated per-app encrypted storage via `org.freedesktop.portal.Secret`.
2. **No broad host filesystem grants:** `--filesystem=host` and `--filesystem=home` are forbidden; use portals or narrow `xdg-*` grants only when required.
3. **Host command access (`--talk-name=org.freedesktop.Flatpak`):** Only permitted for developer tools/IDEs that explicitly disclose `"host-command-access"` in `flatport.json` (`validation.sandbox: "disclosed"`, capped at Silver).
4. **No first-launch stub installers:** Apps must install cleanly at `flatpak install` time and update through `flatpak update`.
5. **No wildcard bus ownership:** Never use `--own-name=org.mpris.MediaPlayer2.*` or `--own-name=org.kde.*`.
6. **Runtime hygiene:** Set `TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"` in wrapper scripts, strip upstream auto-updaters (`app-update.yml`), run `patch-electron-desktop-filename` on Electron `app.asar`, refresh `icon-theme.cache` in GTK/GNOME builds, and prefer `hosted` OSTree binaries for redistributable FOSS apps (`extra-data` only when proprietary licensing disallows redistribution).

## Release Notes Workflow

Every app update PR must prepend a new `<release version="..." date="YYYY-MM-DD">` entry (reverse chronological order) in `apps/<app-id>/<app-id>.metainfo.xml` with concise, accurate bulleted release notes from upstream.

### DaVinci Resolve Studio (`com.blackmagicdesign.ResolveStudio`)

- **Do not use BMD's `downloads.json` `desc` field** — it only contains a brief 2–3 sentence marketing summary rather than the actual changelog.
- **Primary source (complete Studio changelog):** Use Blackmagic Design's official **"Read More"** release notes page (`https://www.blackmagicdesign.com/support/readme/<releaseId>`, where `<releaseId>` comes from `https://www.blackmagicdesign.com/api/support/latest-stable-version/davinci-resolve-studio/linux`) or the `ReadMe` bundled in the Linux installer zip. This includes Studio-only features and fixes (e.g., tethered camera control, DCDM encode, Fusion/AI/scripting updates).
- **Fallback / cross-check:** Apple's Mac App Store API (`https://itunes.apple.com/lookup?id=571213070`) returns clean bulleted release notes with matching wording, but reflects the free macOS edition (omits Studio-only bullets and typically lags BMD's website by 1–2 days).
- After updating `<releases>` in `com.blackmagicdesign.ResolveStudio.metainfo.xml`, run `python3 tools/validate.py` and `python3 tools/compile-i18n.py --check`.

## Commit Guidelines

- Keep commit messages concise and descriptive.
- Do not add `Co-Authored-By` trailers.
