# Adding a New Storefront Language to Flatport

Flatport supports multiple storefront languages across both the web UI (`website/src/lib/i18n.tsx`) and per-app AppStream catalog copy (`apps/*/translations/<locale>.json`).

This guide is the standard checklist for adding a new language and ensuring every page, control, menu, and modal renders cleanly without horizontal overflow or unexpected line wrapping.

---

## 1. Register the Locale in the Website

1. **`website/src/lib/i18n.tsx`**
   - Append the BCP-47 locale tag (e.g., `"pt-BR"`, `"ko"`, `"it"`) to `SUPPORTED_LOCALES`.
   - Add its native full label in `LOCALE_LABELS` (e.g., `ko: "한국어"`).
   - Add its compact 2–3 character label in `LOCALE_SHORT` (shown on mobile and tablet viewports `< 1024px`, e.g., `ko: "KO"`).
   - Add a complete `Messages` entry under `MESSAGES[<locale>]`. TypeScript (`yarn typecheck`) verifies that every required key and formatter function is present.
   - Add a browser-detection branch in `detectBrowserLocale()` so browsers preferring the new language select it automatically.
2. **`website/src/data/types.ts`**
   - Add the locale entry to `LANG_LABELS`.
   - If the language has script/region variants (like `zh` -> `zh-Hans`), update `appSupportsLocale()` if special fallback matching is needed.

---

## 2. Translate App Catalog Copy (Optional or Staged)

Per-app catalog content falls back cleanly to English when a translation is absent, but for full localization:

1. Add `apps/<app-id>/translations/<locale>.json` for each app (containing `summary`, `description`, `captions`, and optional `included_apps` / `name` overrides as needed).
2. Add `<locale>` entries under `store.why_flatport_i18n` in `apps/<app-id>/flatsoftware.json` for apps that define `store.why_flatport`.
3. Update `tools/compile-i18n.py` and `tools/validate.py` if the new locale becomes part of the required baseline locale set, then run:
   ```bash
   python3 tools/compile-i18n.py
   python3 tools/sync-website.py
   ```

---

## 3. Native Editorial Quality & Concise UI Copy Guidelines

### Editorial Localization Bar (No Literal Calques)

Flatport targets **native editorial software copy** (Apple / Linear / Stripe quality), never word-for-word machine translations:

- **Never translate key-by-key in isolation:** Always check the exact UI surface and product context where a string appears (home hero, app card, install split menu, trust & permissions sidebar, tiers explainer, setup guide, dialogs) before writing copy. Reword from the *intended meaning* so it sounds colloquially right and natural to a native speaker—preserving full technical substance and tone rather than mirroring English sentence structure.
- **Translate intent and rhythm, not word-by-word syntax:** Preserve full technical accuracy (Wayland, ARM64, sandboxing, SHA-256 verification, dual-key GPG signing) while rewriting sentences so they read like they were originally authored in that language.
  - *Avoid stiff calques* such as French *"Applications Linux sélectionnées, vérifiées sur matériel réel"* / *"bac à sable strict"*, German *"Kuratierte Linux-Desktop-Apps"*, or Spanish *"curadas"* (which reads as "healed").
  - *Prefer natural, confident phrasing* such as French *"Des apps Linux triées sur le volet, testées sur de vraies machines."* and *"De vrais Flatpaks bien isolés, natifs sous Wayland, prêts pour ARM64 et classés en trois niveaux : Or, Argent et Compatible."*
- **Modern punctuation & tone:** Use clean, modern typography—avoid archaic guillemets (`« »`) in French or Spanish UI strings (prefer plain labels or standard straight quotes `"..."`), and keep user-facing copy free of internal hosting/infrastructure jargon (e.g., R2, static deltas).
- **Accurate terminology:** Verify technical terms match context (e.g., use "许可证" rather than "开源协议" for `app.license` in Chinese, since proprietary apps also appear in the catalog).

### UI Control Character Budgets

German, French, Spanish, and other European languages frequently expand 20–40% beyond English. Keep interactive controls crisp and single-line across desktop, tablet (`768px`), and mobile (`375px`):

| UI Surface | Target Budget (Latin) | Notes |
| --- | --- | --- |
| **Header nav links** (`nav.catalog`, `nav.publishers`, `nav.tiers`, `nav.setup`) | **6–14 chars** (1 word preferred) | Must fit in one row at `768px` and `1024px` without wrapping. Page `<h1>` titles can be longer (e.g., nav `"Tiers"` -> page `"Validation Tiers"`). |
| **Header CTA** (`nav.addRepo`) | **<= 18 chars** | Icon-only below `1024px`; full pill on desktop. |
| **Hero eyebrow pill** (`home.eyebrow`) | **<= 38 chars** | Must fit on 1 line inside the hero card at `375px` mobile. |
| **Filter pills & category tabs** | **<= 24 chars** | Keep concise so pills flow cleanly without awkward wrapping. |
| **Split install button & menu items** (`app.installApp`, `app.copy*`, `app.terminalInstructions`) | **<= 34 chars** | Every dropdown item must stay on 1 line inside `MenuPopup` even on `375px` mobile. |
| **Sidebar action buttons & links** (`app.projectWebsite`, `app.reportPackagingIssue`, `app.learnTiers`) | **<= 34 chars** | Must stay 1 line inside the `340px` desktop sidebar (`~290px` inner width). |
| **Modal buttons & collapsible triggers** (`app.firstTimeRemoteDrawer`, `app.openVendorTerms`) | **<= 36 chars** | Must stay 1 line inside dialogs at `375px` mobile (`~270px` inner width). |
| **Meta chips & badges** (`tiers.*.label`, `app.worksOffline`, `app.includesAppsChip`) | **<= 22 chars** | Never wrap badge labels onto 2 lines. |

---

## 4. Mandatory Automated Real-Browser Layout Audit

Before merging any new language (or modifying UI copy / layout components), you **must** run the real-browser Playwright layout audit across all supported locales and viewports:

```bash
cd website
# First-time setup (downloads headless Chromium once):
yarn playwright install chromium

# Mandatory pre-merge verification:
yarn typecheck && yarn build && yarn audit:i18n
```

### What `yarn audit:i18n` Verifies Automatically

`website/scripts/audit-i18n-layout.mjs` automatically reads `SUPPORTED_LOCALES` from `website/src/lib/i18n.tsx`, serves `website/dist/client` locally, and audits **every locale** across:

- **Routes:** `/`, `/apps/org.libreoffice.libreoffice`, `/apps/com.onepassword.onepassword`, `/publishers`, `/publishers/storytold`, `/tiers`, and `/setup`.
- **Viewports:** `1280×800` (desktop), `1024×800` (laptop), `768×1024` (tablet), and `375×812` (mobile).
- **Interactive overlays (at `1280×800` and `375×812`):** `SearchModal`, Language & Sort `Select` popups, `InstallSplitButton` dropdown menu, `TerminalInstallDialog`, `InstallAllDialog`, `LanguagesModal`, `LicenseModal`, and `EmbedBadgeModal`.
- **Checks enforced (0 violations required to pass):**
  - No document horizontal overflow (`scrollWidth <= clientWidth`)
  - Single-row top navigation bar integrity (no nav item dropping onto a second row or overflowing the viewport)
  - No single-line control, button, nav link, chip, badge, or menu item unexpectedly wrapping onto 2+ lines
  - No clipped or viewport-overflowing buttons, labels, or popups

### Debugging a Single Locale Quickly

You can filter by locale, route, or viewport while iterating on copy or CSS fixes:

```bash
cd website
yarn build && node scripts/audit-i18n-layout.mjs --locale de,fr --route /,/setup --viewport 768,375
```

Resolve **every** reported overflow or unintended 2-line wrap (by tightening verbose copy in `i18n.tsx` and/or improving responsive layout in components) until `yarn typecheck && yarn build && yarn audit:i18n` exits `0` with **0 issues across all locales**.
