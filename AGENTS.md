# Packaging & Validation Playbook

## Adding or Updating an App

Each app lives under `apps/<app-id>/` and must contain:

- `<app-id>.yml` — Flatpak manifest targeting the latest Freedesktop/GNOME/KDE runtime (`26.08`, GNOME `51`, etc.).
- `<app-id>.desktop` — Valid Freedesktop desktop entry (`StartupNotify=true`, proper `Categories`, `%U` if URLs/files supported).
- `<app-id>.metainfo.xml` — Valid AppStream metadata with `<summary>`, multi-paragraph `<description>`, `<screenshots>`, `<releases>`, and accurate `project_license`.
- `icons/` — Must include an SVG or at least a 256×256 / 512×512 PNG icon (plus symbolic icon when available).
- `screenshots/` — Local Retina/HiDPI PNG/JPEG/WebP screenshots committed in the app directory (synced to `https://flat.software/media/<app-id>/screenshots/`). Target **≥ 2000px wide (2× Retina)**; hard CI minimum is **≥ 1600px wide** for standard desktop windows (`tools/validate.py` rejects blurry low-res screenshots).
- `translations/*.json` (optional) — Per-locale JSON (`summary`, `description`, `captions`), compiled into `<app-id>.metainfo.xml` via `python3 tools/compile-i18n.py`.
- `flatsoftware.json` — Build configuration, validation badge tier, disclosures, and store media paths.

## Hard Policy Rules (Enforced by `tools/validate.py`)

1. **No host escapes:** `--talk-name=org.freedesktop.Flatpak` (`flatpak-spawn --host`) is forbidden.
2. **No broad host filesystem grants:** `--filesystem=host` and `--filesystem=home` are forbidden; use portals or narrow `xdg-*` grants only when required.
3. **No first-launch stub installers:** Apps must install cleanly at `flatpak install` time and update through `flatpak update`.
4. **No wildcard bus ownership:** Never use `--own-name=org.mpris.MediaPlayer2.*` or `--own-name=org.kde.*`.
5. **Runtime hygiene:** Set `TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"` in wrapper scripts, strip upstream auto-updaters (`app-update.yml`), and prefer `hosted-oci` for redistributable FOSS apps.

## Commit Guidelines

- Keep commit messages concise and descriptive.
- Do not add `Co-Authored-By` trailers.
