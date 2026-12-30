#!/usr/bin/env node
/** Render immutable 1200×630 share cards directly from the local catalog. */
import {Resvg, renderAsync} from "@resvg/resvg-js";
import opentype from "@shuding/opentype.js";
import {createJiti} from "jiti";
import {Award, BadgeCheck, CheckCircle2, Cpu, Layers, ShieldCheck} from "lucide-react";
import {createHash} from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import sharp from "sharp";
import {buildCatalogIndex, pickBestIcon} from "../src/server/catalog.ts";

const WEBSITE_DIR = path.resolve(import.meta.dirname, "..");
const APPS_DIR = path.resolve(WEBSITE_DIR, "../apps");
const OG_DIR = path.join(WEBSITE_DIR, "public/media/og");
const MANIFEST_PATH = path.join(WEBSITE_DIR, "src/data/og-manifest.json");
const TEMPLATE_VERSION = "og-v4";
const WIDTH = 1200;
const HEIGHT = 630;
const INK = "#202123";
const MUTED = "#646560";
const CORAL = "#e45f4c";
const NAVY = "#1c3147";
const TIERS = {
  gold: {name: "Gold", icon: Award, color: "#aa6c0c", fill: "#f6b649", opacity: .25},
  silver: {name: "Silver", icon: Award, color: "#5c6782", fill: "#8694ac", opacity: .22},
  compatible: {name: "Compatible", icon: CheckCircle2, color: "#0369a1"},
};

const jiti = createJiti(import.meta.url, {jsx: {runtime: "automatic"}});
const {Harbor} = await jiti.import("../src/components/Harbor.tsx");
const {SQUIRCLE_CLIP_PATH} = await jiti.import("../src/components/AppIcon.tsx");
const brandSvg = fs.readFileSync(path.join(WEBSITE_DIR, "public/repo.svg"), "utf8");
const templateHash = hash(fs.readFileSync(import.meta.filename, "utf8") + SQUIRCLE_CLIP_PATH);
const renderOptions = {font: {loadSystemFonts: false}};

function dataUri(png) {
  return `data:image/png;base64,${png.toString("base64")}`;
}

function svg(width, height, content) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${content}</svg>`;
}

// Measure and outline the very same Inter glyphs. No browser, platform fonts,
// or character-count estimates are involved in wrapping the titles.
const fonts = new Map();
for (const weight of [400, 500, 600]) {
  const file = `node_modules/@fontsource/inter/files/inter-latin-${weight}-normal.woff`;
  fonts.set(weight, opentype.parse(Uint8Array.from(fs.readFileSync(path.join(WEBSITE_DIR, file))).buffer));
}

function measure(text, size, weight = 600, letterSpacing = -.035) {
  return fonts.get(weight).getAdvanceWidth(text, size, {letterSpacing});
}

function label(text, x, baseline, size, color = INK, weight = 600, letterSpacing = -.035) {
  const glyphs = fonts.get(weight).getPath(text, x, baseline, size, {letterSpacing});
  return `<path fill="${color}" d="${glyphs.toPathData(2)}"/>`;
}

// Prefer one line. For longer names, pick the split with the shortest
// widest line, retaining whole words even for two-line suite names.
function fitTitle(name, width, maxSize) {
  const words = name.trim().split(/\s+/);
  const sizeFor = (lines) =>
    Math.min(maxSize, ...lines.map(line => width / measure(line, 1)));
  const single = sizeFor([name]);
  if (single >= maxSize * .68 || words.length === 1) return {lines: [name], size: single};
  let best = {lines: [name], size: single};
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const size = Math.min(maxSize * .76, sizeFor(lines));
    if (size > best.size) best = {lines, size};
  }
  return best;
}

function summaryLines(summary, width, size = 31) {
  const words = summary.trim().split(/\s+/);
  const fits = text => measure(text, size, 400, -.012) <= width;
  const lines = [];
  for (let row = 0; row < 2 && words.length; row++) {
    const line = [];
    while (words.length && fits([...line, words[0]].join(" "))) line.push(words.shift());
    if (words.length && (row === 1 || !line.length)) {
      if (size > 26) return summaryLines(summary, width, size - 1);
      while (line.length && !fits(line.join(" ") + "…")) line.pop();
      while (line.length > 1 && /^(a|an|and|for|in|of|or|to|with)$/i.test(line.at(-1))) line.pop();
      lines.push(line.join(" ").replace(/[,.;:–—-]+$/, "") + "…");
      break;
    }
    lines.push(line.join(" "));
  }
  return {lines, size};
}

function symbol(icon, x, y, size, color, fill = "none", opacity = 1) {
  return renderToStaticMarkup(createElement(icon, {
    x, y, size, color, fill, fillOpacity: opacity, strokeWidth: 2.25,
  }));
}

function brandWidth(scale = 1) {
  return (46 + measure("Flatport", 34)) * scale;
}

function brand(x, cy, scale = 1, color = INK) {
  // The visible disc in repo.svg spans 33..223, inside a 256px viewBox.
  return `<g transform="translate(${x} ${cy}) scale(${scale})">
    <g transform="translate(-6 -24) scale(.1875)">${brandSvg}</g>
    ${label("Flatport", 46, 11, 34, color)}
  </g>`;
}

// Render the real day-mode hero, including the nested <use> groups. Resolve
// the light palette before Resvg sees the SVG, since it has no page CSS.
function harborArtwork() {
  const css = fs.readFileSync(path.join(WEBSITE_DIR, "src/styles/app.css"), "utf8");
  const banner = css.split(".harbor-banner {")[1].split("&:where")[0];
  const colors = Object.fromEntries(banner.matchAll(/--([\w-]+):\s*(#[\da-f]+);/gi)
    .map(([, key, value]) => [key, value]));
  return renderToStaticMarkup(createElement(Harbor))
    .replaceAll(/var\(--([\w-]+)\)/g, (_, key) => {
      if (!colors[key]) throw new Error(`Missing Harbor color ${key}`);
      return colors[key];
    })
    .replace('class="hidden dark:block"', 'display="none"')
    .replace("<svg ", '<svg x="350" y="180" width="850" height="450" ');
}

function siteCard({total, arm64, harbor}) {
  const left = 64;
  const verified = `${total} verified apps`;
  const statSize = 32;
  const cpuX = left + 46 + measure(verified, statSize, 600, -.022) + 34;
  return `<defs>
    <linearGradient id="cream" x1="0" y1="0" x2="1" y2=".25">
      <stop offset=".26" stop-color="#fffaf0"/><stop offset=".68" stop-color="#fff3d6"/>
    </linearGradient>
    <linearGradient id="fade">
      <stop offset=".44" stop-color="white" stop-opacity="0"/>
      <stop offset=".50" stop-color="white" stop-opacity=".12"/>
      <stop offset=".60" stop-color="white"/>
    </linearGradient>
    <linearGradient id="skyFade" x2="0" y2="1">
      <stop offset=".28" stop-color="white" stop-opacity="0"/>
      <stop offset=".38" stop-color="white"/>
    </linearGradient>
    <mask id="skyMask"><rect width="1200" height="630" fill="url(#skyFade)"/></mask>
    <mask id="coastFade"><rect width="1200" height="630" fill="url(#fade)"/></mask>
  </defs>
  <rect width="1200" height="630" fill="url(#cream)"/>
  <g mask="url(#skyMask)"><g mask="url(#coastFade)">${harbor}</g></g>
  ${brand(left, 76, 1.52, NAVY)}
  ${label("Trusted Linux", left - 4, 202, 84, NAVY)}
  ${label("desktop apps,", left - 4, 288, 84, NAVY)}
  ${label("tested on real", left - 4, 374, 84, "#b44936")}
  ${label("hardware.", left - 4, 460, 84, "#b44936")}
  ${symbol(ShieldCheck, left - 2, 526, 38, CORAL)}
  ${label(verified, left + 46, 556, statSize, NAVY, 600, -.022)}
  ${symbol(Cpu, cpuX, 527, 36, "#53565b")}
  ${label(`${arm64} on ARM`, cpuX + 46, 556, statSize, NAVY, 600, -.022)}`;
}

function warmStage(accent, content, showTopBrand = true) {
  const tint = accent && `rgb(${accent.split(" ").join(",")})`;
  return `<defs>
    <radialGradient id="top" cx=".05" cy="0" r=".78">
      <stop stop-color="${tint || "#ffad62"}" stop-opacity=".14"/>
      <stop offset="1" stop-color="${tint || "#ffad62"}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="bottom" cx="1" cy="1" r=".71">
      <stop stop-color="${tint || "#f2644c"}" stop-opacity=".08"/>
      <stop offset="1" stop-color="${tint || "#f2644c"}" stop-opacity="0"/>
    </radialGradient>
    <filter id="lift" x="-40%" y="-40%" width="180%" height="200%">
      <feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#14120f" flood-opacity=".13"/>
    </filter>
    <filter id="elevation" x="-30%" y="-30%" width="160%" height="180%">
      <feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="#14120f" flood-opacity=".18"/>
    </filter>
  </defs>
  <rect width="1200" height="630" fill="white"/>
  <rect width="1200" height="630" fill="url(#top)"/>
  <rect width="1200" height="630" fill="url(#bottom)"/>
  ${showTopBrand ? brand(60, 68, 1.08) : ""}
  ${content}`;
}

const icons = new Map();
async function iconUri(id, size) {
  if (!icons.has(id)) {
    const file = pickBestIcon(path.join(APPS_DIR, id), id);
    if (!file) throw new Error(`No icon for ${id}`);
    const raster = file.endsWith(".svg")
      ? new Resvg(fs.readFileSync(file), {...renderOptions, fitTo: {mode: "width", value: 512}}).render().asPng()
      : fs.readFileSync(file);
    // Match AppIcon's 96..928 optical tile on a 1024px canvas.
    const png = await sharp(raster).resize(512, 512, {fit: "contain", background: "transparent"})
      .extract({left: 48, top: 48, width: 416, height: 416}).png().toBuffer();
    icons.set(id, png);
  }
  return dataUri(await sharp(icons.get(id)).resize(size, size).png().toBuffer());
}

function appIcon(uri, x, y, size, index = 0) {
  const scale = size / 100;
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <clipPath id="tile${index}"><path d="${SQUIRCLE_CLIP_PATH}"/></clipPath>
    <path d="${SQUIRCLE_CLIP_PATH}" fill="white" filter="url(#lift)"/>
    <image href="${uri}" width="100" height="100" clip-path="url(#tile${index})"/>
    <path d="${SQUIRCLE_CLIP_PATH}" fill="none" stroke="#14120f" stroke-opacity=".11" stroke-width="${1 / scale}"/>
  </g>`;
}

function tierBadgeWidth(tier, prefix = "", size = 27) {
  const iconSize = Math.round(size * 1.2);
  return iconSize + 7 + measure(prefix + tier.name, size, 600, -.018);
}

function tierBadge(tier, x, cy, prefix = "", size = 27) {
  const {icon, name, color, fill, opacity} = tier;
  const iconSize = Math.round(size * 1.2);
  return symbol(icon, x, cy - iconSize / 2, iconSize, color, fill, opacity)
    + label(prefix + name, x + iconSize + 7, cy + Math.round(size * 0.33), size, color, 600, -.018);
}

async function screenshot(file, isGame = false) {
  // Overflowing hero crop anchored at (x=588, y=136) past the right & bottom edges:
  // - Desktop apps: show ~50% left & ~50% top so window chrome, sidebar, and UI lead cleanly.
  // - Games: fill the overflowing frame with attention/center framing so the focal action isn't clipped to empty sky.
  const originX = 588;
  const originY = 136;
  const visibleW = WIDTH - originX; // 612
  const visibleH = HEIGHT - originY; // 494

  let srcBuf = fs.readFileSync(file);
  let meta = await sharp(srcBuf).metadata();
  // Trim transparent desktop-capture margins so the window corner sits crisply at (originX, originY).
  if (meta.hasAlpha) {
    try {
      const {data, info} = await sharp(srcBuf).trim({threshold: 10}).toBuffer({resolveWithObject: true});
      if (info.width > 200 && info.height > 200) {
        srcBuf = data;
        meta = info;
      }
    } catch {
      // keep original if trim fails on uniform image
    }
  }
  const srcW = meta.width || 1920;
  const srcH = meta.height || 1080;
  const aspect = srcW / srcH;

  let cropW, cropH, png;
  if (isGame) {
    cropW = visibleW + 24;
    cropH = visibleH + 24;
    png = await sharp(srcBuf)
      .resize(cropW, cropH, {fit: "cover", position: sharp.strategy.attention, kernel: sharp.kernel.lanczos3})
      .png({compressionLevel: 2})
      .toBuffer();
  } else {
    // Target showing ~50% width and ~50% height (clamped cleanly for ultrawide shots).
    const targetW = Math.round(Math.max(visibleW * 2, Math.min(visibleH * 2 * aspect, visibleW * 2.4)));
    const targetH = Math.round(targetW / aspect);

    // Only keep the visible + small bleed region so embedded PNGs stay small & razor sharp.
    cropW = Math.min(targetW, visibleW + 24);
    cropH = Math.min(targetH, visibleH + 24);
    png = await sharp(srcBuf)
      .resize(targetW, targetH, {fit: "fill", kernel: sharp.kernel.lanczos3})
      .extract({left: 0, top: 0, width: cropW, height: cropH})
      .png({compressionLevel: 2})
      .toBuffer();
  }

  const rect = `width="${cropW}" height="${cropH}" rx="16"`;
  return `<g transform="translate(${originX} ${originY})">
    <clipPath id="window"><rect ${rect}/></clipPath>
    <rect ${rect} fill="white" filter="url(#elevation)"/>
    <image href="${dataUri(png)}" width="${cropW}" height="${cropH}" clip-path="url(#window)"/>
    <rect ${rect} fill="none" stroke="#14120f" stroke-opacity=".16" stroke-width="1.25"/>
  </g>`;
}

async function appCard(app, shot) {
  const left = 60;
  const right = 1140;
  const width = 492;
  const title = fitTitle(app.name, width, 84);
  const twoLines = title.lines.length === 2;
  const developerWidth = width - (app.approved ? 42 : 0);
  const developerSize = Math.min(32, developerWidth / measure(app.developer, 1, 500, -.015));
  const developerEnd = left + measure(app.developer, developerSize, 500, -.015);
  const tier = TIERS[app.badge];
  const summary = summaryLines(app.summary, width, 31);
  const iconSize = twoLines ? 132 : 156;
  const iconY = twoLines ? 66 : 74;
  const icon = await iconUri(app.id, shot ? iconSize : 320);
  const bundleText = app.bundle ? (app.bundle === 1 ? "1 app included" : `${app.bundle} apps included`) : "";
  const headerCy = 64;
  const logoScale = 1.02;
  const logoX = right - brandWidth(logoScale);
  const tierSize = 29;
  const dividerX = logoX - 24;
  const tierX = tier ? dividerX - 22 - tierBadgeWidth(tier, "", tierSize) : dividerX;
  const titleBaseline = twoLines ? 344 : 332;
  const devBaseline = titleBaseline + 54;
  const summaryStart = devBaseline + 58;

  return warmStage(app.accent, `
    ${tier ? tierBadge(tier, tierX, headerCy, "", tierSize) : ""}
    ${tier ? `<line x1="${dividerX}" y1="${headerCy - 16}" x2="${dividerX}" y2="${headerCy + 16}" stroke="#14120f" stroke-opacity=".15" stroke-width="1.5" stroke-linecap="round"/>` : ""}
    ${brand(logoX, headerCy, logoScale)}
    ${shot ? appIcon(icon, left, iconY, iconSize) : appIcon(icon, 710, 155, 320)}
    <g transform="translate(0 ${shot ? 0 : -26})">
      ${title.lines.map((line, i) => label(line, left - 3, titleBaseline - (title.lines.length - i - 1) * title.size * 1.07, title.size)).join("")}
      ${label(app.developer, left, devBaseline, developerSize, MUTED, 500, -.015)}
      ${app.approved ? symbol(BadgeCheck, developerEnd + 10, devBaseline - 28, 32, "#2563eb") : ""}
      ${summary.lines.map((line, i) => label(line, left, summaryStart + i * 42, summary.size, "#3e4043", 400, -.012)).join("")}
      ${bundleText ? label(bundleText, left, summaryStart + summary.lines.length * 42 + 12, 24, MUTED, 500, -.015) : ""}
    </g>
    ${shot ? await screenshot(shot, app.category === "Games") : ""}
  `, false);
}

async function publisherIcons(apps) {
  const count = apps.length;
  const columns = count <= 4 ? Math.min(2, count) : 3;
  const rows = Math.ceil(count / columns);
  const size = count === 1 ? 276 : columns === 2 ? 190 : 134;
  const gap = 26;
  const icons = await Promise.all(apps.map(async (app, i) => {
    const row = Math.floor(i / columns);
    const inRow = Math.min(columns, count - row * columns);
    const x = 900 - size / 2 + (i % columns - (inRow - 1) / 2) * (size + gap);
    const y = (count === 1 ? 278 : 315) - size / 2 + (row - (rows - 1) / 2) * (size + gap);
    return appIcon(await iconUri(app.id, size), x, y, size, i);
  }));
  if (count === 1) {
    const name = apps[0].name;
    const size = Math.min(36, 450 / measure(name, 1));
    icons.push(label(name, 900 - measure(name, size) / 2, 480, size));
  }
  return icons.join("");
}

async function publisherCard({name, count, apps, tiers}) {
  const left = 60;
  const title = fitTitle(name, 560, 92);
  const twoLines = title.lines.length === 2;
  const baseline = twoLines ? 378 : 344;
  const countText = `${count} ${count === 1 ? "app" : "apps"}`;
  return warmStage(apps[0].accent, `
    ${label("Publisher", left, twoLines ? 202 : 228, 34, "#b63d2e", 600, -.022)}
    ${title.lines.map((line, i) => label(line, left - 4, baseline - (title.lines.length - i - 1) * title.size * 1.07, title.size)).join("")}
    ${symbol(Object.values(tiers).some(Boolean) ? ShieldCheck : Layers, left - 1, baseline + 40, 40, CORAL)}
    ${label(countText, left + 52, baseline + 72, 38, MUTED, 500, -.02)}
    ${await publisherIcons(apps)}
  `);
}

function hash(data) {
  return createHash("sha256").update(data).digest("hex").slice(0, 10);
}

function primaryScreenshot(id) {
  const dir = path.join(APPS_DIR, id);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, "flatport.json"), "utf8"));
  return meta.store?.screenshots?.map(file => path.join(dir, file)).find(file => fs.existsSync(file));
}

async function main() {
  const start = performance.now();
  const {apps} = buildCatalogIndex();
  const manifest = {site: "", apps: {}, publishers: {}};
  const tasks = [];
  const keep = new Set();
  for (const dir of ["apps", "publishers"]) fs.mkdirSync(path.join(OG_DIR, dir), {recursive: true});

  function schedule(stem, inputs, render) {
    const digest = hash(JSON.stringify([TEMPLATE_VERSION, templateHash, brandSvg, stem, inputs]));
    const name = `${stem}.${digest}.png`;
    const file = path.join(OG_DIR, name);
    keep.add(file);
    if (!fs.existsSync(file)) {
      tasks.push(async () => {
        const body = await render();
        const png = await renderAsync(svg(WIDTH, HEIGHT, body), renderOptions);
        fs.writeFileSync(file, png.asPng());
      });
    }
    return `/media/og/${name}`;
  }

  const verified = apps.filter(app => TIERS[app.badge]);
  const site = {
    total: verified.length,
    arm64: verified.filter(app => app.arches.includes("aarch64")).length,
    harbor: harborArtwork(),
  };
  manifest.site = schedule("site", site, () => siteCard(site));

  const publishers = new Map();
  for (const app of apps) {
    const shot = primaryScreenshot(app.id);
    const inputs = {
      id: app.id,
      name: app.name,
      developer: app.developer,
      approved: app.developer_approved,
      summary: app.summary,
      category: app.category,
      badge: app.badge,
      arm64: app.arches.includes("aarch64"),
      bundle: app.included_apps_count,
      accent: app.icon_accent,
      icon: app.icon_path, // The catalog path includes the file's content hash.
      screenshot: shot && hash(fs.readFileSync(shot)),
    };
    manifest.apps[app.slug] = schedule(`apps/${app.slug}`, inputs, () => appCard(inputs, shot));
    const group = publishers.get(app.publisher_slug) ?? [];
    group.push(inputs);
    publishers.set(app.publisher_slug, group);
  }

  for (const slug of [...publishers.keys()].sort()) {
    const group = publishers.get(slug);
    const inputs = {
      name: group[0].developer,
      count: group.length,
      arm64: group.filter(app => app.arm64).length,
      tiers: Object.fromEntries(Object.keys(TIERS).map(key => [key, group.filter(app => app.badge === key).length])),
      apps: group.slice(0, 9).map(({id, name, icon, accent}) => ({id, name, icon, accent})),
    };
    manifest.publishers[slug] = schedule(`publishers/${slug}`, inputs, () => publisherCard(inputs));
  }

  let cursor = 0;
  await Promise.all(Array.from({length: Math.min(os.availableParallelism(), 8)}, async () => {
    while (cursor < tasks.length) await tasks[cursor++]();
  }));

  for (const name of fs.readdirSync(OG_DIR, {recursive: true})) {
    const file = path.join(OG_DIR, name);
    if (name.endsWith(".png") && !keep.has(file)) fs.rmSync(file);
  }
  const json = JSON.stringify(manifest, null, 2) + "\n";
  if (!fs.existsSync(MANIFEST_PATH) || fs.readFileSync(MANIFEST_PATH, "utf8") !== json) {
    fs.writeFileSync(MANIFEST_PATH, json);
  }
  const seconds = ((performance.now() - start) / 1000).toFixed(2);
  console.log(`[flatport:og] ${tasks.length} generated, ${keep.size - tasks.length} cached`
    + ` (${keep.size} total: 1 site + ${apps.length} apps + ${publishers.size} publishers) in ${seconds}s`);
}

await main();
