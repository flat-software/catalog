# App Icon Specification & Visual Quality Guidelines

Every app in the Flatport catalog ships a single standardized two-zone icon format that looks balanced and native both on **unmasked Linux desktops** (GNOME, KDE Plasma, elementary OS, COSMIC) and on **squircle-cropped surfaces** (modern app docks and `flatport.org`) with zero corner slivers or antialiasing fringe.

---

## 1. Two-Zone Canvas & Tile Geometry

Flatport uses a **shipped outer bleed tile** (`72..952`, `r = 140`) surrounding an **inner optical safe zone** (`96..928`, $n = 2^{1.5}$ superellipse):

| Zone | Master SVG (`1024×1024`) | High-Res PNG (`512×512`) | Purpose |
| :--- | :--- | :--- | :--- |
| **Canvas** | `1024 × 1024` (`viewBox="0 0 1024 1024"`) | `512 × 512` (max hicolor PNG) | Transparent outside the bleed tile |
| **Shipped Outer Bleed Tile** | **`72..952`** (`880 × 880` = **`85.94%`**), margin `72px` (`7.03%`/side), corner radius **`r = 140`** (`~15.9%` of `880`) | **`36..476`** (`440 × 440`), margin `36px`, **`r = 70`** | Tasteful rounded tile displayed raw on GNOME, KDE Plasma, elementary OS, and COSMIC; provides solid opaque bleed for cropped renderers |
| **Inner Safe Zone (Cropped Tile)** | **`96..928`** (`832 × 832` = **`81.25%`**), margin `96px` (`9.375%`/side), superellipse $n = 2^{1.5}$, nominal radius `208px` (`25%` of `832`) | **`48..464`** (`416 × 416`), nominal radius `104px` | Primary optical framing zone matching GNOME HIG (`104/128 = 81.25%`) and store/dock squircle crop |
| **Bleed Clearance** | **`24px`** on straight edges, **`~40px`** (`55.9px` diagonal) at 45° corners | **`12px`** straight, **`~20px`** at 45° corners | Guarantees `100.0%` opaque bleed past the `96..928` superellipse clip—zero antialiasing fringe or corner slivers |

### Exact Master SVG Template (`1024×1024`)

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <!-- Shipped outer bleed tile: 72..952 (880x880, r=140) -->
    <clipPath id="fp-tile-clip">
      <rect x="72" y="72" width="880" height="880" rx="140" ry="140"/>
    </clipPath>
  </defs>
  <g clip-path="url(#fp-tile-clip)">
    <!-- 1. Full-bleed background fill or gradient across 72..952 -->
    <rect x="72" y="72" width="880" height="880" rx="140" ry="140" fill="#FFFFFF"/>

    <!-- 2. Brand artwork centered inside the 96..928 safe zone (~58–64% of canvas for silhouettes) -->

    <!-- 3. Optional inner hairline on the OUTER 72..952 boundary for light/white tiles
            (7px clipped = 3.5px inner stroke; visible on unmasked DEs and cleanly cropped away at 96..928) -->
    <rect x="72" y="72" width="880" height="880" rx="140" ry="140"
          fill="none" stroke="#000000" stroke-opacity="0.08" stroke-width="7"/>
  </g>
</svg>
```

### Reference `96..928` Superellipse Clip Path ($n = 2^{1.5}$)

Cropped renderers (such as `flatport.org` and squircle-masking docks) clip strictly inside the `72..952` bleed tile using this exact path:

```text
M96 356C96 319.8 96.37 283.31 103.9 247.9C111.43 212.49 126.91 178.11 152.51 152.51C178.11 126.91 212.49 111.43 247.9 103.9C283.31 96.37 319.8 96 356 96L668 96C704.2 96 740.69 96.37 776.1 103.9C811.51 111.43 845.89 126.91 871.49 152.51C897.09 178.11 912.57 212.49 920.1 247.9C927.63 283.31 928 319.8 928 356L928 668C928 704.2 927.63 740.69 920.1 776.1C912.57 811.51 897.09 845.89 871.49 871.49C845.89 897.09 811.51 912.57 776.1 920.1C740.69 927.63 704.2 928 668 928L356 928C319.8 928 283.31 927.63 247.9 920.1C212.49 912.57 178.11 897.09 152.51 871.49C126.91 845.89 111.43 811.51 103.9 776.1C96.37 740.69 96 704.2 96 668L96 356Z
```

---

## 2. Visual Rules

1. **No baked outer drop shadows:** Never bake macOS-style drop shadows or ambient glows outside `72..952`. Desktop shells and `flatport.org` apply dynamic theme-aware shadows; baked shadows create double-framing and muddy halos.
2. **100% solid bleed across `72..952`:** Background fills, gradients, and edge colors must extend seamlessly all the way to the `72..952` (`r = 140`) boundary so re-cropping at `96..928` cuts through 100% opaque pixels with zero corner slivers or antialiasing fringe.
3. **Outer-boundary hairline on light tiles:** Pure white or very light tiles (`#FFFFFF`, soft light gradients) include a subtle inner hairline (`stroke="#000000" stroke-opacity="0.08"`, **`3.5px`** inner width on `1024` / **`1.75px`** on `512`) placed on the **outer `72..952` (`r = 140`) boundary**. Unmasked desktops see a crisp light-tile edge, while cropped renderers slice cleanly inside it and draw their own adaptive hairline at `96..928`.
4. **Framing silhouettes, circles, and irregular marks:**
   - Center standalone marks (shields, emblems, mascots, isometric icons) inside the `96..928` safe zone on a clean, high-contrast `72..952` tile fill.
   - Scale the mark's visual bounding box to **`58–64%` of the canvas** (`~600–650px` on `1024×1024`), preserving generous **`13–15%`** breathing room inside the `96..928` safe zone.
   - For circular marks, extend the signature brand fill or gradient across the entire `72..952` tile and center the inner glyph cleanly inside `96..928` so no white corner wedges appear.
5. **Respect upstream trademarks:** Keep official brand mark geometry unmodified; standardize only tile framing, bleed geometry, resolution, and shadow hygiene.

---

## 3. Repository Storage & File Formats

- **Preferred master:** Pure vector `apps/<app-id>/icons/icon.svg` with `width="1024" height="1024" viewBox="0 0 1024 1024"`.
- **Raster icons (PNG):** Provide `icon512.png` (`512×512`, the maximum size accepted by `flatpak-builder` for hicolor PNG icons—never install `>512px` PNGs into hicolor) and keep every manifest-installed size (`icon256.png`, `icon128.png`, `icon64.png`, `icon32.png`, `icon16.png`, etc.) synchronized from the exact same standardized master artwork.
- **Icon selection priority (`tools/sync-website.py`):** The website sync prefers non-symbolic `.svg` files first, falling back to the largest non-symbolic `.png`.
- **Symbolic icons:** Keep monochrome tray/symbolic icons (`*symbolic*`) separate and untouched—do not wrap them in a tile.

---

## 4. Store & Desktop Rendering Contract

- **Unmasked Linux DEs (GNOME, KDE Plasma, elementary OS, COSMIC):** Render the shipped `72..952` (`r = 140`) tile raw without runtime masking—harmonious rounded corners, subtle light-tile hairline, zero sharp square edges, and zero baked shadow.
- **Cropped surfaces (`flatport.org` and squircle-cropping docks):** Clip the shipped asset cleanly to the `96..928` ($n = 2^{1.5}$) superellipse with `1024 / 832` (`1.2308×`) optical scaling, dynamic drop-shadow, and an adaptive `96..928` hairline on light surfaces. Because `96..928` sits strictly inside `72..952` with `24–40px` of solid bleed, re-cropping produces razor-sharp edges with zero fringe.

---

## 5. Visual Icon QA Gate

Before merging any new or updated app icon, complete this visual QA gate:

1. **Render a side-by-side contact sheet:** Composite the candidate icon inside the `96..928` superellipse squircle mask next to established reference catalog icons on both **light (`#f7f8fa`)** and **dark (`#18191f`)** backgrounds (and also inspect the raw unmasked `72..952` tile).
2. **Start from official high-fidelity artwork:** Prefer official upstream SVG vectors or native macOS `.icns` artwork over crude raster re-renders or auto-traced marks.
3. **Center optically, not blindly by bounding box:** Center asymmetric silhouettes and 3-fold rotational marks by their visual mass or rotational center rather than raw bounding-box edges so the mark never looks tilted or heavy to one side.
4. **Verify safe-zone breathing room:** Confirm the foreground mark sits comfortably inside the `96..928` safe zone with balanced padding on every edge and corner.
5. **Elevate dark tiles off pure black:** On dark-tile icons, lift the tile background slightly above `#000000` (or add a subtle vertical tonal gradient) so the tile edge separates cleanly from `#18191f` dark mode surfaces without disappearing.
6. **Lock foreground alignment across light and dark variants:** When shipping paired light and dark icon variants, keep the foreground mark's scale and exact pixel position identical between both variants so switching themes never causes the glyph to jump or resize.

---

## 6. Validation Checklist

Before submitting or updating an app icon:

1. Verify `python3 tools/validate.py --no-system-tools` passes with zero icon errors.
2. Confirm every pixel outside `72..952` (`r = 140`) is fully transparent (`alpha = 0`) and **100.0%** of pixels inside the `96..928` superellipse are fully opaque (`alpha = 255`).
3. Confirm the Visual Icon QA Gate contact sheet (light `#f7f8fa` and dark `#18191f`, both cropped `96..928` and raw `72..952`) shows zero corner slivers, fringe, clipping, or optical imbalance against reference catalog icons.
