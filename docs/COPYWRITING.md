# Flatport Copywriting Guidelines

Flatport is built for **everyone installing apps on Linux**—from first-time Linux users coming from macOS or Windows to seasoned desktop enthusiasts. Every user-facing sentence should read with **Apple App Store / macOS clarity**: friendly, confident, plain-spoken, and respectful of the reader's time, without assuming Linux packaging fluency.

---

## 1. Audience & Voice

- **Lead with what the user experiences.** Describe the outcome (launches right away, stays up to date automatically, keeps your files private, looks sharp on modern displays, works on Intel, AMD, and ARM computers) instead of the packaging plumbing that achieved it.
- **Be warm, direct, and honest.** Never talk down to readers, and never exaggerate. Every claim must accurately reflect the shipped Flatpak manifest and launcher behavior.
- **Keep it concise.** Short sentences and clear benefits beat long technical lists. If a sentence reads like a Git commit message or packaging changelog, rewrite it for a human installing an app.

> **The quick test:** Would this sentence feel completely natural in the Apple App Store or macOS System Settings? If not, move the technical detail to a power-user surface and rewrite the user-facing copy in plain language.

---

## 2. Where Technical Details Belong vs. Don't Belong

Flatport intentionally separates **plain-language user surfaces** from **power-user & verification surfaces** so everyday users never hit a wall of jargon while developers and auditors still get every exact detail they need.

### Plain-Language User Surfaces (No Packaging Jargon)

Keep these surfaces focused on real-world benefits, safety, and clarity:

- **Home hero & footer** (`website/src/routes/index.tsx`, `website/src/components/Footer.tsx`)
- **App `<summary>`, `<description>`, and `<releases>` notes** (`apps/<app-id>/<app-id>.metainfo.xml` + `translations/*.json`)
- **"Why Flatport" callout** (`store.why_flatport` + `store.why_flatport_i18n` in `flatport.json`)
- **Trust & Verification sidebar & permission explanations** (`website/src/routes/apps.$appId.tsx`, `TIER_SUMMARIES`, `DISCLOSURE_DETAILS`, `PROVENANCE_TRUST` in `website/src/lib/i18n.tsx`)
- **Validation Tiers overview** (`website/src/routes/tiers.tsx`)
- **Setup page intro & installation steps** (`website/src/routes/setup.tsx`)

### Power-User & Verification Surfaces (Exact Specs Belong Here)

Put exact identifiers, hashes, runtimes, and supply-chain artifacts in these dedicated technical surfaces:

- **Package Details table** on each app page (App ID, exact runtime like `org.gnome.Platform//51`, architectures like `x86_64` / `ARM64`, packaging & provenance labels)
- **Build & Security Report modal** (`OSTree commit` hash, runtime & Electron EOL status, CycloneDX SBOM, JSON audit report, GitHub / SLSA attestations)
- **Technical Details & Signing Keys box** at the bottom of `/setup` (OSTree remote URL, repo manifest URL, public signing key fingerprints)
- **GitHub manifests, PR descriptions, and CI logs** (`flatpak-builder` modules, `finish-args`, `extra-data` checksums, launcher patches)

---

## 3. Jargon to Avoid on User Surfaces (Before → After)

| Avoid on User Surfaces | Prefer Instead |
| --- | --- |
| `"Zero-launcher install with static .NET 4.8 unpacking"` | `"Ready to launch right after install—no setup wizard or extra downloads"` |
| `"177-patch Wine 12 + vkd3d-proton 3.1 GPU stack"` | `"Runs with hardware GPU acceleration"` |
| `"on the current GNOME 51 runtime"` / `"Freedesktop 26.08 runtime"` | Omit from prose (exact runtime is in **Package Details**), or say `"built on up-to-date system libraries"` |
| `"strict portal-only sandboxing"` / `"zero permanent folder access"` / `"without blanket home directory access"` | `"Only accesses the files you choose to open"` / `"Keeps your personal folders private"` |
| `"in-app auto-updater stripped/disabled"` | `"Stays up to date automatically alongside your other apps"` |
| `"crash core dumps disabled"` | `"Protects your vault by disabling crash memory dumps"` / `"Extra privacy safeguards built in"` |
| `"OSTree objects"` / `"signed binary delta updates"` | `"Fast, verified automatic updates"` |
| `"dual-key RSA-4096 GPG"` | `"Digitally signed and checked for tampering"` (put exact key fingerprints in the Technical Details box) |
| `"for both x86_64 and ARM64"` / `"dual-arch"` | `"For Intel, AMD, and ARM computers"` |
| `"native Wayland rendering"` / `"XDG Desktop Portal"` / `"patched zypak"` | `"Smooth, crisp scaling on modern displays (Wayland)"` / `"standard system file picker"` |
| `"fetches official build via verified extra-data download"` | `"Downloads the official app during install and checks its digital fingerprint"` |

### Full Callout Example (Affinity)

- **Before (too technical):**
  > *"Zero-launcher install with static .NET 4.8 unpacking, a 177-patch Wine 12 + vkd3d-proton 3.1 GPU stack, in-app auto-updater disabled cleanly, and strict portal-only file access with zero permanent folder permissions."*
- **After (wide-audience clarity):**
  > *"Ready to launch right after install—no setup wizard or extra downloads. Runs with hardware GPU acceleration, stays up to date automatically, and only accesses the files you choose to open."*

---

## 4. Writing App Copy & `"Why Flatport"` Callouts

### App `<summary>` and `<description>` (`metainfo.xml`)

- **Talk about the app itself**, not how Flatport packaged it. Readers opening an app page want to know what the app does, who it's for, and its standout features.
- Never mention `zypak`, `extra-data`, `OSTree`, `FlatPort`, `Freedesktop 26.08`, `GNOME 51`, `host-etc`, or `file-chooser portal` inside `<summary>` or `<description>`.
- If an app has notable packaging advantages on Flatport, put them in `store.why_flatport` (in plain language)—not in `<description>`.

### `"Why Flatport"` Callout (`store.why_flatport` + `why_flatport_i18n`)

- Keep it to **1–2 concise sentences** (hard validation limit: `320` characters; sweet spot: `140–240` characters).
- Focus on concrete user benefits: hardware-tested smooth display scaling, Intel/AMD/ARM compatibility, automatic unified updates, tighter privacy (e.g., only touching Documents or only files you open), or ready-to-launch setup.
- Always provide natural, idiomatic translations in `store.why_flatport_i18n` for all storefront locales (`fr`, `de`, `es`, `ja`, `zh-Hans`).

---

## 5. Release Notes (Mainstream Audience)

Release notes inside `<releases><release><description>` appear directly on each app's store page and in Linux software centers. Treat them like App Store "What's New" notes, never like a raw Git log:

- **Write for everyday Linux desktop users.** Summarize real user-facing improvements in plain, natural English instead of pasting raw GitHub commit titles or PR logs.
- **Strip developer and CI noise.** Remove conventional-commit prefixes (`feat(...):`, `fix(...):`, `chore:`, `ci:`, `docs:`, `refactor:`, `perf:`, `revert:`), GitHub `@handle` credits, pull-request URLs, CI/build/packaging items (such as `Harden-Runner`, `StepSecurity`, `dependabot`, or nightly dry runs), and macOS-only or Windows-only changes (such as DMG notarization, Chocolatey, or Windows installers).
- **Use real upstream highlights, never generic filler.** Avoid placeholder copy like *"playback polish and improvements"* or *"bug fixes and stability improvements"* when real features or fixes shipped. Aim for **1 to 4 concise items** per release. Only when a minor upstream release genuinely contained internal maintenance commits alone should you summarize it cleanly in one line (for example, *"Internal stability and maintenance improvements."*).
- **Follow clean punctuation rules.** Avoid semicolons and em-dashes in release notes so every bullet reads cleanly across languages and compact UI cards.
- **Localize the latest release.** Keep the newest `<release>` translated across all 6 non-English storefront locales (`de`, `es`, `fr`, `ja`, `ko`, `zh-Hans`) in `apps/<app-id>/translations/*.json` and compile them with `python3 tools/compile-i18n.py --app <app-id>`.
- **Automated enforcement.** `tools/validate.py` fails CI on raw conventional-commit prefixes, `@handle` or PR URL artifacts, and CI-only keywords in `<releases>`, and `tools/backfill-releases.py` flags any backfilled release that still needs editorial polish.

---

## 6. Localization Alignment

Every storefront language must follow the same plain-language, wide-audience bar:

- **Translate from meaning and UI context**, never word-for-word English structure. Avoid literal calques (for example, French *"bac à sable strict"* or Spanish *"curadas"*).
- **Use clean, modern punctuation.** Avoid French guillemets (`« »`) in UI copy and callouts.
- **Respect UI character budgets and run the layout audit.** See **[docs/ADDING-A-LANGUAGE.md](ADDING-A-LANGUAGE.md)** for full localization workflows, character budgets per UI surface, and running `yarn extract && yarn typecheck && yarn build && yarn audit:i18n`.
