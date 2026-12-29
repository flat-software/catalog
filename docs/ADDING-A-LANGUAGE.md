# Adding a New Storefront Language to Flatport

Flatport localizes both the web UI (powered by **LinguiJS** with inline English `<Trans>` / `useLingui()` macros and per-locale `.po` catalogs in `website/src/locales/<locale>/messages.po`) and per-app AppStream catalog copy (`apps/*/translations/<locale>.json`).

This guide is the standard checklist for adding a new language and ensuring every page, control, menu, and modal renders cleanly without horizontal overflow or unexpected line wrapping.

---

## 1. Register the Locale in the Website

1. **`website/lingui.config.ts`**
   - Add the BCP-47 locale tag (e.g., `"pt-BR"`, `"ko"`, `"it"`) to the `locales` array.
2. **`website/src/lib/i18n.tsx`**
   - Append the BCP-47 locale tag to `SUPPORTED_LOCALES`.
   - Add its native full label in `LOCALE_LABELS` (e.g., `ko: "한국어"`).
   - Add its compact 2–3 character label in `LOCALE_SHORT` (shown on mobile and tablet viewports `< 1024px`, e.g., `ko: "KO"`).
   - Add a lazy-loaded `.po` entry to `localeLoaders` so Vite emits a dedicated code-split chunk for the new locale:
     ```ts
     ko: () => import("../locales/ko/messages.po"),
     ```
   - Add a browser-detection branch in `detectBrowserLocale()` so browsers preferring the new language select it automatically.
3. **`website/src/data/types.ts`**
   - Add the locale entry to `LANG_LABELS`.
   - If the language has script/region variants (like `zh` -> `zh-Hans`), update `appSupportsLocale()` if special fallback matching is needed.

---

## 2. Extract and Translate the `.po` Catalog

All UI copy lives directly in React components as inline English using Lingui macros:

- **`<Trans>` / `<Plural>`** from `@lingui/react/macro` for JSX content (including rich inline links/formatting).
- **`const { t, i18n } = useLingui()`** from `@lingui/react/macro` for string attributes (`aria-label`, `placeholder`, `title`) and calling `i18n._(descriptor)`.
- **`msg\`...\``** from `@lingui/core/macro` for module-level lookup tables (such as tier labels, categories, permissions, and provenance labels in `website/src/lib/i18n.tsx`).

Run extraction whenever you add a language or change UI copy:

```bash
cd website
yarn extract
```

This creates or updates `website/src/locales/<locale>/messages.po` with every extracted `msgid` and source-file reference (`#: src/...`).

1. Translate **every** `msgstr ""` entry in `website/src/locales/<locale>/messages.po`, preserving all placeholders (e.g. `{appName}`, `{totalCount}`, `<0>...</0>`, and ICU plural syntax `{0, plural, ...}`).
2. Re-run `yarn extract` and verify the statistics table reports **`0` missing** for the new locale.

> **Note on SSR & hydration:** English (`en`) is imported synchronously in `website/src/lib/i18n.tsx` so TanStack Start static prerendering and initial hydration render complete English immediately with zero flash. Every other locale is dynamically imported on demand as its own code-split chunk by `@lingui/vite-plugin`.

---

## 3. Translate App Catalog Copy (Optional or Staged)

Per-app catalog content falls back cleanly to English when a translation is absent, but for full localization:

1. Add `apps/<app-id>/translations/<locale>.json` for each app (containing `summary`, `description`, `captions`, `releases` keyed by release version—preferring official upstream localized release notes when available—and optional `included_apps` / `name` overrides as needed).
2. Add `<locale>` entries under `store.why_flatport_i18n` in `apps/<app-id>/flatport.json` for apps that define `store.why_flatport`.
3. Update `tools/compile-i18n.py` and `tools/validate.py` if the new locale becomes part of the required baseline locale set, then run:
   ```bash
   python3 tools/compile-i18n.py
   python3 tools/sync-website.py
   ```

---

## 4. Native Editorial Quality & Concise UI Copy Guidelines

All localized copy should follow our **[Wide-Audience Copywriting Guidelines](COPYWRITING.md)**—clear, benefit-first language for everyday users rather than packaging jargon.

### Editorial Localization Bar (No Literal Calques)

Flatport targets **native editorial software copy** (Apple / Linear / Stripe quality), never word-for-word machine translations:

- **Never translate key-by-key in isolation:** Always inspect the `#: src/...` source reference in `messages.po` and check the exact UI surface and product context (home hero, app card, install split menu, trust & permissions sidebar, build & security report modal, tiers explainer, setup guide) before writing copy. Reword from the *intended meaning* so it sounds colloquially right and natural to a native speaker—preserving full technical substance and tone rather than mirroring English sentence structure.
- **Translate intent and rhythm, not word-by-word syntax:** Preserve full technical accuracy (Wayland, ARM64, sandboxing, SHA-256 verification, SBOMs, attestations) while rewriting sentences so they read like they were originally authored in that language.
  - *Avoid stiff calques* such as French *"Applications Linux sélectionnées, vérifiées sur matériel réel"* / *"bac à sable strict"*, German *"Kuratierte Linux-Desktop-Apps"*, or Spanish *"curadas"* (which reads as "healed").
  - *Prefer natural, confident phrasing* such as French *"Des apps Linux triées sur le volet, testées sur de vraies machines."* and *"De vrais Flatpaks bien isolés, natifs sous Wayland, prêts pour ARM64 et classés en trois niveaux : Or, Argent et Compatible."*
- **Modern punctuation & tone:** Use clean, modern typography—avoid archaic guillemets (`« »`) in French or Spanish UI strings (prefer plain labels or standard straight quotes `"..."`), and keep user-facing copy free of internal hosting/infrastructure jargon (e.g., R2, static deltas, GPG details in consumer surfaces).
- **Accurate terminology:** Verify technical terms match context (e.g., use "许可证" rather than "开源协议" for `License` in Chinese, since proprietary apps also appear in the catalog).

### UI Control Character Budgets

German, French, Spanish, and other European languages frequently expand 20–40% beyond English. Keep interactive controls crisp and single-line across desktop, tablet (`768px`), and mobile (`375px`):

| UI Surface | Target Budget (Latin) | Notes |
| --- | --- | --- |
| **Header nav links** (`Catalog`, `Publishers`, `Tiers`, `Setup`) | **6–14 chars** (1 word preferred) | Must fit in one row at `768px` and `1024px` without wrapping. Page `<h1>` titles can be longer (e.g., nav `"Tiers"` -> page `"Validation Tiers"`). |
| **Header CTA** (`Add Repo`) | **<= 18 chars** | Icon-only below `1024px`; full pill on desktop. |
| **Filter pills & category tabs** | **<= 24 chars** | Keep concise so pills flow cleanly without awkward wrapping. |
| **Split install button & menu items** (`Install`, `Copy *`, `Terminal install instructions…`) | **<= 34 chars** | Every dropdown item must stay on 1 line inside `MenuPopup` even on `375px` mobile. |
| **Sidebar action buttons & links** (`Project Website`, `Report packaging issue`, `Build & security report`) | **<= 34 chars** | Must stay 1 line inside the `340px` desktop sidebar (`~290px` inner width). |
| **Modal buttons & collapsible triggers** (`First time? Add Flatport remote`, `Official license & terms`) | **<= 36 chars** | Must stay 1 line inside dialogs at `375px` mobile (`~270px` inner width). |
| **Meta chips & badges** (`Gold`, `Works offline`, `Includes N apps`, `Supported`) | **<= 22 chars** | Never wrap badge labels onto 2 lines. |

---

## 5. Mandatory Automated Real-Browser Layout Audit

Before merging any new language (or modifying UI copy / layout components), you **must** run extraction, typechecking, a production build, and the real-browser Playwright layout audit across all supported locales and viewports:

```bash
cd website
# First-time setup (downloads headless Chromium once):
yarn playwright install chromium

# Mandatory pre-merge verification:
yarn extract && yarn typecheck && yarn build && yarn audit:i18n
```

### What `yarn audit:i18n` Verifies Automatically

`website/scripts/audit-i18n-layout.mjs` automatically reads `SUPPORTED_LOCALES` from `website/src/lib/i18n.tsx`, serves `website/dist/client` locally, waits for each dynamically imported Lingui `.po` catalog chunk to activate, and audits **every locale** across:

- **Routes:** `/`, `/apps/org.libreoffice.libreoffice`, `/apps/com.onepassword.onepassword`, `/publishers`, `/publishers/storytold`, `/tiers`, and `/setup`.
- **Viewports:** `1280×800` (desktop), `1024×800` (laptop), `768×1024` (tablet), and `375×812` (mobile).
- **Interactive overlays (at `1280×800` and `375×812`):** `SearchModal`, Language & Sort `Select` popups, `InstallSplitButton` dropdown menu, `TerminalInstallDialog`, `InstallAllDialog`, `LanguagesModal`, `LicenseModal`, `BuildReportModal`, and `EmbedBadgeModal`.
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

Resolve **every** reported overflow or unintended 2-line wrap (by tightening verbose copy in `website/src/locales/<locale>/messages.po` and/or improving responsive layout in components) until `yarn typecheck && yarn build && yarn audit:i18n` exits `0` with **0 issues across all locales**.
