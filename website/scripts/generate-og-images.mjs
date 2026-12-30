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
  const verified = `${total} verified apps`;
  const cpuX = 144 + measure(verified, 29, 600, -.022);
  return `<defs>
    <linearGradient id="cream" x1="0" y1="0" x2="1" y2=".25">
      <stop offset=".26" stop-color="#fffaf0"/><stop offset=".68" stop-color="#fff3d6"/>
    </linearGradient>
    <linearGradient id="fade">
      <stop offset=".39" stop-color="white" stop-opacity="0"/>
      <stop offset=".45" stop-color="white" stop-opacity=".1"/>
      <stop offset=".55" stop-color="white"/>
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
  ${brand(72, 82, 1.34, NAVY)}
  ${label("Trusted Linux", 68, 194, 73, NAVY)}
  ${label("desktop apps,", 68, 270, 73, NAVY)}
  ${label("tested on real", 68, 346, 73, "#b44936")}
  ${label("hardware.", 68, 422, 73, "#b44936")}
  ${symbol(ShieldCheck, 70, 469, 34, CORAL)}
  ${label(verified, 114, 496, 29, NAVY, 600, -.022)}
  ${symbol(Cpu, cpuX, 470, 32, "#53565b")}
  ${label(`${arm64} on ARM`, cpuX + 43, 496, 29, NAVY, 600, -.022)}`;
}

function warmStage(accent, content) {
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
  ${brand(60, 68, 1.08)}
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

function tierBadge(tier, x, cy, prefix = "", size = 27) {
  const {icon, name, color, fill, opacity} = tier;
  const iconSize = Math.round(size * 1.2);
  return symbol(icon, x, cy - iconSize / 2, iconSize, color, fill, opacity)
    + label(prefix + name, x + iconSize + 7, cy + Math.round(size * 0.33), size, color, 600, -.018);
}

function tagWidth(text, size = 23, hasIcon = false) {
  const padX = Math.round(size * 0.62);
  const iconGap = hasIcon ? Math.round(size * 1.32) : 0;
  return measure(text, size, 500, -.012) + padX * 2 + iconGap;
}

function tag(text, x, cy, background, color, icon, size = 23) {
  const padX = Math.round(size * 0.62);
  const iconSize = Math.round(size * 1.04);
  const iconGap = icon ? Math.round(size * 1.32) : 0;
  const height = Math.round(size * 1.9);
  const width = tagWidth(text, size, Boolean(icon));
  return `<rect x="${x}" y="${cy - height / 2}" width="${width}" height="${height}" rx="9" fill="${background}"/>
    ${icon ? symbol(icon, x + padX, cy - iconSize / 2, iconSize, color) : ""}
    ${label(text, x + padX + iconGap, cy + Math.round(size * 0.32), size, color, 500, -.012)}`;
}

async function screenshot(file) {
  // Downsample once, without cropping or re-encoding fine UI text as JPEG.
  const {data, info: {width, height, channels}} = await sharp(file)
    .resize(564, 492, {fit: "inside", withoutEnlargement: true})
    .raw().toBuffer({resolveWithObject: true});
  const png = await sharp(data, {raw: {width, height, channels}}).png({compressionLevel: 2}).toBuffer();
  const x = Math.round(868 - width / 2);
  const y = Math.round(315 - height / 2);
  // Some captures already include the native window shadow and transparent
  // margins. Let them sit directly on the stage without a second frame.
  if (channels === 4 && data[4 * Math.floor(width / 2) + 3] < 128) {
    return `<image href="${dataUri(png)}" x="${x}" y="${y}" width="${width}" height="${height}"/>`;
  }
  const rect = `width="${width}" height="${height}" rx="13"`;
  return `<g transform="translate(${x} ${y})">
    <clipPath id="window"><rect ${rect}/></clipPath>
    <rect ${rect} fill="white" filter="url(#elevation)"/>
    <image href="${dataUri(png)}" width="${width}" height="${height}" clip-path="url(#window)"/>
    <rect ${rect} fill="none" stroke="#14120f" stroke-opacity=".16"/>
  </g>`;
}

async function appCard(app, shot) {
  const left = 60;
  const width = 492;
  const title = fitTitle(app.name, width, 82);
  const twoLines = title.lines.length === 2;
  const developerWidth = width - (app.approved ? 42 : 0);
  const developerSize = Math.min(32, developerWidth / measure(app.developer, 1, 500, -.015));
  const developerEnd = left + measure(app.developer, developerSize, 500, -.015);
  const tier = TIERS[app.badge];
  const summary = summaryLines(app.summary, width, 31);
  const iconSize = twoLines ? 92 : 116;
  const iconY = twoLines ? 116 : 124;
  const icon = await iconUri(app.id, shot ? iconSize : 320);
  const bundleText = app.bundle ? (app.bundle === 1 ? "1 app included" : `${app.bundle} apps included`) : "";
  const tierX = shot ? left + iconSize + 26 : left;
  const iconCenterY = iconY + iconSize / 2;

  return warmStage(app.accent, `
    ${shot ? appIcon(icon, left, iconY, iconSize) : appIcon(icon, 710, 155, 320)}
    <g transform="translate(0 ${shot ? 0 : -26})">
      ${tier ? tierBadge(tier, tierX, shot ? (bundleText ? iconCenterY - 14 : iconCenterY) : 200, "", 30) : ""}
      ${bundleText ? label(bundleText, tierX + 2, shot ? (tier ? iconCenterY + 26 : iconCenterY + 9) : 244, 24, MUTED, 500, -.015) : ""}
      ${title.lines.map((line, i) => label(line, left - 3, 356 - (title.lines.length - i - 1) * title.size * 1.07, title.size)).join("")}
      ${label(app.developer, left, 408, developerSize, MUTED, 500, -.015)}
      ${app.approved ? symbol(BadgeCheck, developerEnd + 10, 380, 32, "#2563eb") : ""}
      ${summary.lines.map((line, i) => label(line, left, 464 + i * 42, summary.size, "#3e4043", 400, -.012)).join("")}
    </g>
    ${shot ? await screenshot(shot) : ""}
  `);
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
