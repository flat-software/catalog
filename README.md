# flat.software Catalog

Curated, patched, and hardware-validated Flatpak packages and storefront for [flat.software](https://flat.software).

## Philosophy

- **Real Flatpak installs:** Host OCI binaries directly whenever licensing permits; use install-time `extra-data` only when proprietary licensing requires it. No first-launch stub installers.
- **Extra-mile packaging & QA:** Modern runtimes (`26.08`+), native Wayland support, codec/plugin/UX patches where needed, and real hardware verification.
- **Tight sandboxes:** No `flatpak-spawn --host`, no `--filesystem=host` or `--filesystem=home`, no wildcard MPRIS/bus ownership.
- **Rich store pages:** High-resolution icons, local screenshots, accurate release notes, validation badges, and multi-language AppStream metadata.

## Repository Layout

```text
├── apps/<app-id>/          # Manifest, metainfo.xml, .desktop, icons/, screenshots/, translations/, flatsoftware.json
├── shared/                 # Shared Flatpak modules and launch helpers
├── tools/                  # Catalog validator, i18n compiler, website sync, CI matrix helpers
├── website/                # flat.software Cloudflare Worker & OCI index builder
└── .github/workflows/      # Validate, Build & Publish, Deploy Website, Check for updates
```

## Local Commands

```bash
# Validate all apps (schema, policy guardrails, icons, screenshots, shell scripts)
python3 tools/validate.py

# Compile translations/*.json into AppStream xml:lang entries in metainfo.xml
python3 tools/compile-i18n.py

# Sync icons, screenshots, and catalog.json into website/packages/home/public/
python3 tools/sync-website.py
```

## Validation Badges

| Badge | Requirements |
| --- | --- |
| `gold` | Native Wayland verified, strict sandbox (no broad disclosures), hosted OCI or clean install-time `extra-data`, automated CI green |
| `verified` | Native Wayland verified, explicit sandbox disclosures documented (e.g., Secret Service keyring or direct camera device), automated CI green |
| `xwayland-only` | Upstream currently requires XWayland (no native Wayland backend yet); explicitly tagged |
| `pending` | Packaged and passing static CI; awaiting hardware verification |
