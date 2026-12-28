# Screenshot Capture & Store Quality Guidelines

Consistent, sharp screenshots are a core part of our catalog's reputation. Every app listing in this repository must follow these guidelines.

## 1. Resolution & Aspect Ratio

- **Target (Retina / 2× HiDPI):** **`2560×1600` (16:10)** or **`2560×1440` (16:9)** lossless PNG (or crisp high-quality JPEG/WebP for photographic/video UIs).
- **Hard CI minimum:** **`≥ 1600px` wide** for standard desktop windows (`tools/validate.py` fails CI on low-res screenshots unless explicitly flagged `compact_screenshots` for small floating widgets like mini-players).
- **Hard CI maximum:** **`≤ 2560×1800`** (`tools/validate.py` fails CI on oversized 3K/4K captures). Always run `python3 tools/resize-screenshots.py` after adding screenshots to Lanczos-downscale anything larger while preserving aspect ratio.
- **Aspect ratio:** Prefer **16:10** (`1.60`) or **16:9** (`1.78`). Standard desktop screenshots outside `4:3` (`1.33`) to `21:9` (`2.35`) trigger a validation warning unless exempted as a compact widget.
- **Never stretch or crop UI chrome:** Preserve the natural window aspect ratio—the store UI handles consistent gallery framing without cutting off toolbars or menus.

## 2. Capture & Composition Checklist

1. **Show the real app in action:** Capture populated, realistic sample content (a real project, playlist, document, or API request) rather than an empty sign-in wall whenever possible.
2. **Privacy & cleanliness:** Never show personal emails, real chats, API keys, desktop notifications, debug overlays, or unrelated background windows.
3. **HiDPI scaling:** Capture at **2× scale** (`scale=2`) on a native Wayland session so text, icons, and vector elements stay razor-sharp on Retina displays.
4. **Window framing:** Prefer **full-screen, edge-to-edge app UI captures** (like `com.dbxio.dbx`'s dark and light shots) with no wallpaper or decorative backdrop—let the application interface fill the entire frame (`1280×800` or `1280×720` logical pixels at 2× = `2560×1600` / `2560×1440` physical pixels). Reserve floating-window framing with a backdrop only for small fixed-size utility windows that cannot meaningfully fill a full-bleed viewport.
5. **Coverage & light/dark variants (2–4 screenshots per app):**
   - `screenshot1`: Primary hero view (default workspace).
   - `screenshot2`: Secondary workflow or alternate theme (light/dark counterpart).
   - `screenshot3–4` (optional): Key differentiating views (e.g., timeline, node editor, settings, compact mini-player).
   - When an app ships both light and dark screenshots, tag each `<screenshot>` element in `<app-id>.metainfo.xml` with standard AppStream `environment="gnome"` (light/default) or `environment="gnome:dark"` (dark), keeping `type="default"` on the first screenshot. **Never use `environment="gnome:light"`** — AppStream 1.0 treats the bare desktop identifier (`gnome`) as the light/default style and `appstreamcli validate` rejects `gnome:light` (`W: screenshot-invalid-env-style gnome:light`). Both FlatPort's website and AppStream-compliant software centers use this attribute to default to the screenshot matching the user's active theme while keeping all screenshots browsable.
6. **Descriptive captions:** Every screenshot must have a concise, user-facing English caption in `<app-id>.metainfo.xml` plus matching translations in `translations/<lang>.json`.

## 3. Repository Storage & Metadata

- Place files in `apps/<app-id>/screenshots/screenshot1.{png,jpg,webp}` (sequentially numbered).
- List them in `apps/<app-id>/flatsoftware.json` under `store.screenshots`.
- For apps with explicit light & dark screenshot pairs, annotate `<screenshot>` tags in `<app-id>.metainfo.xml` using standard AppStream 1.0 `environment` qualifiers (`environment="gnome:dark"` for dark mode and `environment="gnome"` for light/default mode — never `environment="gnome:light"`):

  ```xml
  <screenshots>
    <screenshot environment="gnome:dark" type="default">
      <image>https://raw.githubusercontent.com/flatport/catalog/main/apps/com.example.App/screenshots/01-dark.png</image>
      <caption>Main workspace in dark mode</caption>
    </screenshot>
    <screenshot environment="gnome">
      <image>https://raw.githubusercontent.com/flatport/catalog/main/apps/com.example.App/screenshots/02-light.png</image>
      <caption>Main workspace in light mode</caption>
    </screenshot>
  </screenshots>
  ```

- If an app includes an intentionally small widget screenshot (e.g., a floating mini-player), add its relative path to `store.compact_screenshots`.
- Run `python3 tools/resize-screenshots.py` and `python3 tools/validate.py` to enforce both the `1600px` minimum and `2560×1800` maximum before building `website/`.

## 4. Store UI Rendering Contract

To keep store pages visually uniform across mixed upstream aspect ratios without distorting screenshots:

- Render carousel cards inside a **uniform `16:10` stage** (or fixed-height gallery row) using **`object-fit: contain`** on a subtle neutral or app-`<branding>` tinted backdrop with crisp rounded corners.
- Serve responsive `@1x` / `@2x` thumbnails for gallery strips and open the full-resolution Retina asset on click/lightbox.
- When screenshots carry AppStream light/dark `environment` metadata (`environment="gnome"` for light, `environment="gnome:dark"` for dark), default the gallery to the first screenshot matching the user's active theme (and update on theme toggle) while keeping every screenshot accessible in the thumbnail strip and prev/next navigation.
