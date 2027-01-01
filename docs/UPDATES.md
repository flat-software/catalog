# Update & Dependency Review Policy

Flatport uses `flatpak-external-data-checker` to detect upstream updates automatically and open pull requests for review. Automated update PRs **never auto-merge**. Every update is evaluated differently depending on whether it updates the **main application** or a **bundled third-party dependency**.

---

## 1. Main Application Updates

Main app updates (sources marked `is-main-source: true` / `is-important: true`, or the primary application binary/source archive) are reviewed and shipped **as soon as possible** once verified:

1. **Upstream verification:** Inspect the upstream release notes, changelog, and recent commits for regressions or breaking changes (Wayland/X11 behavior, runtime/SDK bumps, Electron/CEF/GTK changes, binary/desktop/icon path changes, or new sandbox/portal needs). Verify detached signatures where upstream provides them.
2. **Release notes & localization:** Add a `<release>` entry in `<app-id>.metainfo.xml` written in plain, mainstream-friendly English per [docs/COPYWRITING.md](COPYWRITING.md), translate it into all 6 non-English storefront locales (`de`, `es`, `fr`, `ja`, `ko`, `zh-Hans`), and run `tools/compile-i18n.py` and `tools/sync-metainfo-custom.py`.
3. **Validation & build:** Confirm `tools/validate.py` and `tools/audit-flatpak.py --manifest-check` pass cleanly, merge with a signed commit, and verify the CI build, binary audit, and OSTree publication succeed across all supported architectures.

---

## 2. Bundled Dependency Bumps (Supply-Chain Cooldown Policy)

Bumping a bundled library or build tool inside another project's Flatpak manifest carries supply-chain risk (compromised maintainer accounts, hijacked PyPI/GitHub/tarball releases, or unintended ABI breaks). Every bundled dependency PR is evaluated by **reason** and **release age**:

| Category | Policy | Required Checks |
| --- | --- | --- |
| **Verified security fix** *(CVE, GHSA, CISA KEV, or verifiable security advisory)* | **Ship immediately** (no cooldown) | Confirm the advisory is real, matches the vulnerable version we ship, and is fixed in the target version. Verify maintainer/provenance and build compatibility. |
| **Non-security bump published `< 24 hours` ago** | **Hold for 24-hour cooldown** | Do not merge during the first 24 hours after upstream publication. Re-check after the cooldown window to ensure the release was not yanked, compromised, or reported malicious. |
| **Non-security bump published `>= 24 hours` ago** | **Review before merging** | Verify the release comes from the expected maintainer/tag, inspect the changelog/diff for suspicious changes, and confirm ABI/CMake/build compatibility with the host application. |
| **Upstream-locked dependency matrix** *(e.g. Blender `deps/versions.cmake`, HandBrake `contrib/`, OBS CEF, matched Electron runtime)* | **Hold unless security-driven or matched to a main-app upgrade** | Do not drift a version-locked library independently from the host app unless backporting a verified security fix that builds cleanly. |

---

## 3. Security Advisories (KEV & EOL)

Flatport's automated `Security Monitor (KEV & EOL)` workflow scans every published OSTree commit's SBOM and audit report against the CISA Known Exploited Vulnerabilities (KEV) catalog and runtime/Electron EOL schedules. Any active KEV hit or EOL engine finding is treated as a **verified security fix** and fast-tracked immediately without waiting for a cooldown.

---

## 4. `x-checker-data` Guidelines

- Add `x-checker-data` to main application sources and bundled libraries wherever a clean, versioned upstream feed exists (GitHub releases/tags, Anitya, PyPI, GNOME, or versioned HTML/JSON endpoints).
- Constrain major/minor branches (`version-query` or regex patterns) for compatibility-pinned libraries (for example `libsoup-2.4` or `lua-5.4`) so automated checks never propose incompatible major jumps.
- Verify every new or modified `x-checker-data` rule live with `flatpak-external-data-checker` before merging so update checks remain error-free.
