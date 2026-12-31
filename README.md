# Flatport Catalog

Curated, patched, and hardware-validated Flatpak packages and storefront for [Flatport](https://flatport.org).

## Philosophy

- **Real Flatpak installs:** Host OCI binaries directly whenever licensing permits; use install-time `extra-data` only when proprietary licensing requires it. No first-launch stub installers.
- **Extra-mile packaging & QA:** Modern runtimes (`26.08`+), native Wayland support, codec/plugin/UX patches where needed, and real hardware verification.
- **Tight sandboxes:** No `flatpak-spawn --host`, no `--filesystem=host` or `--filesystem=home`, no wildcard MPRIS/bus ownership.
- **Rich store pages:** High-resolution icons, local screenshots, accurate release notes, validation badges, and multi-language AppStream metadata.

## Repository Layout

```text
├── apps/<app-id>/          # Manifest, metainfo.xml, .desktop, icons/, screenshots/, translations/, flatport.json
├── docs/                   # Contributor playbook, icon spec, and screenshot guidelines
├── shared/                 # Shared Flatpak modules and launch helpers
├── tools/                  # Catalog validator, security auditor, i18n compiler, website sync, CI helpers
├── website/                # flatport.org Cloudflare Worker & catalog storefront
└── .github/workflows/      # Validate, Build & Publish, Deploy Website, Security Monitor, Check for updates
```

## Documentation & Contributing Apps

- **[App Contributor & Maintainer Playbook](docs/CONTRIBUTING-APPS.md)** — End-to-end checklist for adding new apps, updating existing releases (routine vs. major), running the local validation chain, and understanding what CI enforces automatically.
- **[Wide-Audience Copywriting Guidelines](docs/COPYWRITING.md)** — Voice, plain-language standards, jargon to avoid on user-facing surfaces, and where exact technical specs belong.
- **[Icon Specification & Visual Guidelines](docs/icons.md)** — Standardized two-zone `72..952` bleed tile and `96..928` superellipse safe zone geometry for SVGs and PNGs.
- **[Screenshot Capture & Store Guidelines](docs/screenshots.md)** — Full-bleed 2× HiDPI capture rules, `1600px`–`2560×1800` resolution bounds, and AppStream light/dark theme tagging.
- **[Adding a Storefront Language](docs/ADDING-A-LANGUAGE.md)** — Checklist for registering a new website locale, UI copy character budgets, and running the mandatory Playwright multi-locale layout audit (`yarn audit:i18n`).

## Local Commands

```bash
# Validate all apps (schema, policy guardrails, icons, screenshots, shell scripts)
python3 tools/validate.py

# Compile translations/*.json into AppStream xml:lang entries in metainfo.xml
python3 tools/compile-i18n.py

# Sync icons, screenshots, and catalog.json into website/public/
python3 tools/sync-website.py
```

## Validation Tiers

| Tier | Label | Meaning |
| --- | --- | --- |
| `gold` | **Gold** | Works seamlessly out of the box with our tightest privacy sandbox (native Wayland hardware-verified, strict sandbox, CI green). |
| `silver` | **Silver** | Works great natively with specific reviewed permissions clearly disclosed in plain English (e.g., system keychain, Documents/Media folder, or direct webcam). |
| `compatible` | **Compatible** | Tested and works reliably using compatibility mode (upstream currently requires XWayland or special hardware access). |
| `pending` | **Pending** | Internal pre-QA state: packaged and passing static CI, awaiting hands-on verification. |

## License

This repository is licensed under `GPL-3.0-only` ([LICENSE](LICENSE)).

- AppStream `*.metainfo.xml` files declare `<metadata_license>CC0-1.0</metadata_license>`.
- Upstream patches and derivative artwork under `apps/<app-id>/` follow each upstream project's respective license, as declared in each app's `<project_license>` field.
