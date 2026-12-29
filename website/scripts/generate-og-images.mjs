#!/usr/bin/env node
/**
 * Build-time 1200x630 Open Graph / social share card generator for Flatport.
 *
 * Generates content-hashed PNGs under `public/media/og/`:
 *   - public/media/og/site.<hash10>.png
 *   - public/media/og/apps/<slug>.<hash10>.png
 *   - public/media/og/publishers/<slug>.<hash10>.png
 *
 * Also writes `src/data/og-manifest.json` so TanStack Start routes can embed
 * exact immutable `/media/og/...` URLs into SSR and prerendered HTML `<head>`.
 */

import {Resvg} from "@resvg/resvg-js";
import {XMLParser} from "fast-xml-parser";
import {createHash} from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import satori from "satori";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEBSITE_DIR = path.resolve(__dirname, "..");
const APPS_DIR = path.resolve(WEBSITE_DIR, "..", "apps");
const PUBLIC_DIR = path.join(WEBSITE_DIR, "public");
const OG_DIR = path.join(PUBLIC_DIR, "media", "og");
const OG_APPS_DIR = path.join(OG_DIR, "apps");
const OG_PUBLISHERS_DIR = path.join(OG_DIR, "publishers");
const MANIFEST_PATH = path.join(WEBSITE_DIR, "src", "data", "og-manifest.json");

const WIDTH = 1200;
const HEIGHT = 630;
const TEMPLATE_VERSION = "og-v3";

const SITE_SHOWCASE_IDS = [
  "org.libreoffice.LibreOffice",
  "com.canva.Affinity",
  "com.brave.Browser",
  "dev.ardia.Ardia",
  "com.onepassword.OnePassword",
  "md.obsidian.Obsidian",
  "org.localsend.localsend_app",
  "app.zen_browser.zen",
];

const CATEGORY_MAP = {
  AudioVideo: "Media & Audio",
  Audio: "Media & Audio",
  Video: "Media & Audio",
  Music: "Media & Audio",
  Graphics: "Design & Photo",
  Photography: "Design & Photo",
  "2DGraphics": "Design & Photo",
  VectorGraphics: "Design & Photo",
  Development: "Developer Tools",
  IDE: "Developer Tools",
  Office: "Productivity",
  WordProcessor: "Productivity",
  Spreadsheet: "Productivity",
  Finance: "Productivity",
  Network: "Internet & Mail",
  WebBrowser: "Internet & Mail",
  Email: "Internet & Mail",
  Chat: "Communication",
  InstantMessaging: "Communication",
  Utility: "Utilities",
  System: "Utilities",
  Education: "Reading & Notes",
  Literature: "Reading & Notes",
  Game: "Games",
  ActionGame: "Games",
  AdventureGame: "Games",
  ArcadeGame: "Games",
  BoardGame: "Games",
  CardGame: "Games",
  Emulator: "Games",
  KidsGame: "Games",
  LogicGame: "Games",
  RolePlaying: "Games",
  Simulation: "Games",
  SportsGame: "Games",
  StrategyGame: "Games",
};

const TIER_STYLES = {
  gold: {
    label: "Gold",
    bg: "#FEF3C7",
    border: "#F59E0B",
    text: "#92400E",
    dot: "#D97706",
  },
  silver: {
    label: "Silver",
    bg: "#F4F4F5",
    border: "#D4D4D8",
    text: "#27272A",
    dot: "#71717A",
  },
  compatible: {
    label: "Compatible",
    bg: "#E0F2FE",
    border: "#7DD3FC",
    text: "#075985",
    dot: "#0284C7",
  },
};

const PRIMARY_PNG_RE = /^(?:icon)?\d+\.png$/i;

function h(type, props, ...children) {
  const flatChildren = children
    .flat(Infinity)
    .filter((c) => c !== null && c !== undefined && c !== false);
  return {
    type,
    props: {
      ...(props ?? {}),
      ...(flatChildren.length === 1
        ? {children: flatChildren[0]}
        : flatChildren.length > 1
          ? {children: flatChildren}
          : {}),
    },
  };
}

function getPrimaryCategory(categories) {
  for (const cat of categories) {
    if (CATEGORY_MAP[cat]) return CATEGORY_MAP[cat];
  }
  return categories[0] ?? "Desktop Apps";
}

function slugifyPublisher(name) {
  return (
    name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "publisher"
  );
}

function truncateWords(text, maxChars) {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > maxChars * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,.;:–—-]+$/, "")}…`;
}

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results.sort();
}

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  if (
    buf.length >= 24 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  }
  return null;
}

function isPrimaryIcon(filePath, appId) {
  const name = path.basename(filePath).toLowerCase();
  if (name.includes("symbolic")) return false;
  const appIdLower = appId.toLowerCase();
  if (name.endsWith(".svg")) {
    return name === "icon.svg" || name === "scalable.svg" || name === `${appIdLower}.svg`;
  }
  if (name.endsWith(".png")) {
    return PRIMARY_PNG_RE.test(name) || name === `${appIdLower}.png`;
  }
  return false;
}

function pickLargestPng(pngs) {
  if (pngs.length === 0) return null;
  let best = pngs[0];
  let bestScore = -1;
  for (const p of pngs) {
    const dims = readPngDimensions(p);
    const score = dims ? Math.min(dims[0], dims[1]) : 0;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

function pickBestIcon(appDir, appId) {
  const files = walkFiles(path.join(appDir, "icons"));
  const allSvgs = files.filter(
    (f) => f.toLowerCase().endsWith(".svg") && !path.basename(f).toLowerCase().includes("symbolic")
  );
  const allPngs = files.filter(
    (f) => f.toLowerCase().endsWith(".png") && !path.basename(f).toLowerCase().includes("symbolic")
  );
  const primarySvgs = allSvgs.filter((f) => isPrimaryIcon(f, appId));
  if (primarySvgs.length > 0) return primarySvgs[0];
  const primaryPngs = allPngs.filter((f) => isPrimaryIcon(f, appId));
  if (primaryPngs.length > 0) return pickLargestPng(primaryPngs);
  if (allSvgs.length > 0) return allSvgs[0];
  return pickLargestPng(allPngs);
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  preserveOrder: true,
  trimValues: false,
  processEntities: true,
});

function nodeTag(node) {
  for (const k of Object.keys(node)) {
    if (k !== ":@" && k !== "#text") return k;
  }
  return null;
}

function nodeAttrs(node) {
  return node[":@"] ?? {};
}

function nodeChildren(node, tag) {
  return Array.isArray(node[tag]) ? node[tag] : [];
}

function nodeText(nodes) {
  const parts = [];
  for (const n of nodes) {
    if (typeof n["#text"] === "string") {
      parts.push(n["#text"]);
    } else {
      const tag = nodeTag(n);
      if (tag) parts.push(nodeText(nodeChildren(n, tag)));
    }
  }
  return parts.join("").replace(/\s+/g, " ").trim();
}

function parseMetainfo(filePath) {
  const raw = fs.readFileSync(filePath, "utf-8");
  const parsed = xmlParser.parse(raw);
  const compNode = parsed.find((n) => "component" in n);
  const children = compNode ? nodeChildren(compNode, "component") : [];

  let name = "";
  let summary = "";
  let developer = "";
  const categories = [];

  for (const child of children) {
    const tag = nodeTag(child);
    if (!tag) continue;
    const attrs = nodeAttrs(child);
    const kids = nodeChildren(child, tag);
    const lang = attrs["@_xml:lang"];

    if (tag === "name" && (!lang || lang === "en")) {
      const txt = nodeText(kids);
      if (txt && (!name || !lang)) name = txt;
    } else if (tag === "summary" && (!lang || lang === "en")) {
      const txt = nodeText(kids);
      if (txt && (!summary || !lang)) summary = txt;
    } else if (tag === "developer") {
      for (const dk of kids) {
        if (nodeTag(dk) === "name") {
          const txt = nodeText(nodeChildren(dk, "name"));
          if (txt) developer = txt;
        }
      }
    } else if (tag === "developer_name" && !developer) {
      developer = nodeText(kids);
    } else if (tag === "categories") {
      for (const ck of kids) {
        if (nodeTag(ck) === "category") {
          const txt = nodeText(nodeChildren(ck, "category"));
          if (txt) categories.push(txt);
        }
      }
    }
  }

  return {name, summary, developer, categories};
}

const fileHashCache = new Map();
function fileHash16(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return "none";
  let cached = fileHashCache.get(filePath);
  if (!cached) {
    cached = createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").slice(0, 16);
    fileHashCache.set(filePath, cached);
  }
  return cached;
}

function hashObject10(payload) {
  return createHash("sha256")
    .update(TEMPLATE_VERSION)
    .update("\n")
    .update(JSON.stringify(payload))
    .digest("hex")
    .slice(0, 10);
}

const iconDataUriCache = new Map();
async function loadIconDataUri(filePath, targetSize = 180) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const cacheKey = `${filePath}@${targetSize}`;
  if (iconDataUriCache.has(cacheKey)) {
    return iconDataUriCache.get(cacheKey);
  }

  const ext = path.extname(filePath).toLowerCase();
  let pngBuffer;
  if (ext === ".svg") {
    const svgText = fs.readFileSync(filePath, "utf-8");
    const resvg = new Resvg(svgText, {
      fitTo: {mode: "width", value: targetSize},
      background: "rgba(0,0,0,0)",
    });
    const rawPng = resvg.render().asPng();
    pngBuffer = await sharp(rawPng)
      .resize(targetSize, targetSize, {
        fit: "contain",
        background: {r: 0, g: 0, b: 0, alpha: 0},
      })
      .png({compressionLevel: 2})
      .toBuffer();
  } else {
    pngBuffer = await sharp(filePath)
      .resize(targetSize, targetSize, {
        fit: "contain",
        background: {r: 0, g: 0, b: 0, alpha: 0},
      })
      .png({compressionLevel: 2})
      .toBuffer();
  }

  const uri = `data:image/png;base64,${pngBuffer.toString("base64")}`;
  iconDataUriCache.set(cacheKey, uri);
  return uri;
}

async function loadScreenshotDataUri(filePath, maxWidth = 860, maxHeight = 640) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const img = sharp(filePath);
  const meta = await img.metadata();
  const srcW = meta.width ?? maxWidth;
  const srcH = meta.height ?? maxHeight;

  const scale = Math.min(maxWidth / srcW, maxHeight / srcH, 1);
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  // Flatten alpha onto crisp dark/white surface and encode as high-quality JPEG for fast resvg decode
  const jpgBuffer = await img
    .resize(outW, outH, {fit: "inside", withoutEnlargement: true})
    .flatten({background: "#18181B"})
    .jpeg({quality: 92})
    .toBuffer();

  return {
    uri: `data:image/jpeg;base64,${jpgBuffer.toString("base64")}`,
    width: outW,
    height: outH,
  };
}

function loadFonts() {
  const interDir = path.join(WEBSITE_DIR, "node_modules", "@fontsource", "inter", "files");
  const weights = [400, 500, 600, 700, 800];
  const fonts = [];
  for (const weight of weights) {
    const latinPath = path.join(interDir, `inter-latin-${weight}-normal.woff`);
    const latinExtPath = path.join(interDir, `inter-latin-ext-${weight}-normal.woff`);
    fonts.push({
      name: "Inter",
      data: fs.readFileSync(latinPath),
      weight,
      style: "normal",
    });
    if (fs.existsSync(latinExtPath)) {
      fonts.push({
        name: "Inter Ext",
        data: fs.readFileSync(latinExtPath),
        weight,
        style: "normal",
      });
    }
  }
  return fonts;
}

function renderBrandHeader(brandIconUri, rightText, pillText = null) {
  return h(
    "div",
    {
      style: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
      },
    },
    h(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "center",
          gap: "12px",
        },
      },
      h("img", {
        src: brandIconUri,
        width: 34,
        height: 34,
        style: {width: "34px", height: "34px"},
      }),
      h(
        "span",
        {
          style: {
            fontSize: "24px",
            fontWeight: 700,
            letterSpacing: "-0.03em",
            color: "#18181B",
          },
        },
        "Flatport"
      ),
      pillText
        ? h(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                marginLeft: "4px",
                padding: "5px 14px",
                borderRadius: "999px",
                backgroundColor: "#FFF1EC",
                border: "1px solid rgba(228, 95, 76, 0.28)",
                color: "#C04938",
                fontSize: "15px",
                fontWeight: 600,
                letterSpacing: "-0.01em",
              },
            },
            pillText
          )
        : null
    ),
    rightText
      ? h(
          "span",
          {
            style: {
              fontSize: "18px",
              fontWeight: 600,
              color: "#71717A",
              letterSpacing: "-0.01em",
            },
          },
          rightText
        )
      : null
  );
}

function renderTierPill(badge) {
  const style = TIER_STYLES[badge];
  if (!style) return null;
  return h(
    "div",
    {
      style: {
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "5px 14px",
        borderRadius: "999px",
        backgroundColor: style.bg,
        border: `1.5px solid ${style.border}`,
        color: style.text,
        fontSize: "16px",
        fontWeight: 700,
        letterSpacing: "-0.01em",
      },
    },
    h("div", {
      style: {
        width: "8px",
        height: "8px",
        borderRadius: "999px",
        backgroundColor: style.dot,
      },
    }),
    h("span", {}, style.label)
  );
}

/**
 * Full-bleed 1200x630 warm editorial canvas.
 * Places content inside an explicitly bounded inner frame so Satori/Yoga
 * never pushes padded content past the 1200x630 canvas bounds.
 */
function renderCardShell(innerNode, {padX = 56, padY = 48} = {}) {
  const innerW = WIDTH - padX * 2;
  const innerH = HEIGHT - padY * 2;
  return h(
    "div",
    {
      style: {
        position: "relative",
        display: "flex",
        width: `${WIDTH}px`,
        height: `${HEIGHT}px`,
        backgroundImage: "linear-gradient(135deg, #FAF9F6 0%, #F5F1EA 56%, #FBF3EE 100%)",
        fontFamily: "Inter, Inter Ext",
        color: "#18181B",
        overflow: "hidden",
      },
    },
    // Top warm coral hairline accent
    h("div", {
      style: {
        position: "absolute",
        top: "0px",
        left: "0px",
        width: `${WIDTH}px`,
        height: "5px",
        backgroundImage: "linear-gradient(90deg, #FD7C5C 0%, #E45F4C 55%, #F59E0B 100%)",
      },
    }),
    // Soft atmospheric corner glow
    h("div", {
      style: {
        position: "absolute",
        top: "-180px",
        right: "-140px",
        width: "560px",
        height: "560px",
        borderRadius: "999px",
        backgroundImage:
          "radial-gradient(circle, rgba(253,124,92,0.16) 0%, rgba(245,158,11,0.06) 45%, rgba(250,249,246,0) 72%)",
      },
    }),
    // Explicitly bounded inner safe area
    h(
      "div",
      {
        style: {
          position: "absolute",
          top: `${padY}px`,
          left: `${padX}px`,
          width: `${innerW}px`,
          height: `${innerH}px`,
          display: "flex",
          flexDirection: "column",
        },
      },
      innerNode
    )
  );
}

function renderSiteCard({brandIconUri, showcaseIcons, totalApps, arm64Apps}) {
  return renderCardShell(
    h(
      "div",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "1088px",
          height: "534px",
        },
      },
      renderBrandHeader(brandIconUri, "flatport.org", "Verified Linux Apps"),
      h(
        "div",
        {
          style: {
            display: "flex",
            flexDirection: "column",
          },
        },
        h(
          "div",
          {
            style: {
              display: "flex",
              flexDirection: "column",
              fontSize: "58px",
              fontWeight: 800,
              lineHeight: 1.07,
              letterSpacing: "-0.04em",
              color: "#09090B",
            },
          },
          h("span", {}, "Trusted Linux desktop apps,"),
          h("span", {style: {color: "#E45F4C"}}, "tested on real hardware.")
        ),
        h(
          "div",
          {
            style: {
              marginTop: "18px",
              fontSize: "22px",
              fontWeight: 400,
              lineHeight: 1.45,
              color: "#52525B",
              maxWidth: "880px",
              letterSpacing: "-0.01em",
            },
          },
          "Ready to install, kept up to date automatically, and built with clear privacy safeguards for Intel, AMD, and ARM computers."
        )
      ),
      // Showcase dock
      h(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "16px 22px",
            borderRadius: "24px",
            backgroundColor: "rgba(255, 255, 255, 0.94)",
            border: "1px solid rgba(24, 24, 27, 0.08)",
            boxShadow: "0 14px 36px -14px rgba(24, 24, 27, 0.12)",
          },
        },
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              gap: "14px",
            },
          },
          ...showcaseIcons.map((item) =>
            h(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "82px",
                  height: "82px",
                  borderRadius: "20px",
                  backgroundColor: "#FAF9F7",
                  border: "1px solid rgba(24, 24, 27, 0.07)",
                },
              },
              h("img", {
                src: item.uri,
                width: 66,
                height: 66,
                style: {width: "66px", height: "66px", objectFit: "contain"},
              })
            )
          )
        ),
        h(
          "div",
          {
            style: {
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              justifyContent: "center",
              paddingLeft: "22px",
              borderLeft: "1px solid #E7E5E4",
            },
          },
          h(
            "span",
            {
              style: {
                fontSize: "34px",
                fontWeight: 800,
                letterSpacing: "-0.03em",
                color: "#09090B",
                lineHeight: 1.0,
              },
            },
            `${totalApps}`
          ),
          h(
            "span",
            {
              style: {
                marginTop: "4px",
                fontSize: "15px",
                fontWeight: 600,
                color: "#52525B",
              },
            },
            "verified apps"
          ),
          h(
            "span",
            {
              style: {
                marginTop: "2px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#059669",
              },
            },
            `${arm64Apps} on ARM`
          )
        )
      )
    ),
    {padX: 56, padY: 48}
  );
}

function renderAppCard({brandIconUri, app, iconUri, screenshot}) {
  const titleSize = app.name.length <= 13 ? 48 : app.name.length <= 20 ? 42 : 35;
  const clampedSummary = truncateWords(app.summary, 108);
  const clampedDeveloper = truncateWords(app.developer || app.id, 28);
  const tierPill = renderTierPill(app.badge);
  const hasArm64 = app.arches.includes("aarch64");

  // Exact geometry inside 1096 x 538 inner area (padX=52, padY=46)
  // Left column: 520px, gap: 36px, Right column: 540px
  const stageW = 540;
  const stageH = 538;
  const stageMaxW = 496;
  const stageMaxH = 472;
  let frameW = stageMaxW;
  let frameH = 310;
  if (screenshot) {
    const ratio = screenshot.width / screenshot.height;
    if (stageMaxW / ratio <= stageMaxH) {
      frameW = stageMaxW;
      frameH = Math.round(stageMaxW / ratio);
    } else {
      frameH = stageMaxH;
      frameW = Math.round(stageMaxH * ratio);
    }
  }

  return renderCardShell(
    h(
      "div",
      {
        style: {
          display: "flex",
          flexDirection: "row",
          alignItems: "stretch",
          justifyContent: "space-between",
          width: "1096px",
          height: "538px",
        },
      },
      // Left column (520px)
      h(
        "div",
        {
          style: {
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "520px",
            height: "538px",
          },
        },
        // Top mini brand mark
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              gap: "10px",
            },
          },
          h("img", {
            src: brandIconUri,
            width: 28,
            height: 28,
            style: {width: "28px", height: "28px"},
          }),
          h(
            "span",
            {
              style: {
                fontSize: "21px",
                fontWeight: 700,
                letterSpacing: "-0.025em",
                color: "#3F3F46",
              },
            },
            "Flatport"
          )
        ),
        // Center app identity
        h(
          "div",
          {
            style: {
              display: "flex",
              flexDirection: "column",
            },
          },
          iconUri
            ? h(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: "96px",
                    height: "96px",
                    borderRadius: "24px",
                    backgroundColor: "#FFFFFF",
                    border: "1px solid rgba(24, 24, 27, 0.08)",
                    boxShadow: "0 10px 28px -10px rgba(24, 24, 27, 0.14)",
                  },
                },
                h("img", {
                  src: iconUri,
                  width: 80,
                  height: 80,
                  style: {width: "80px", height: "80px", objectFit: "contain"},
                })
              )
            : null,
          h(
            "div",
            {
              style: {
                marginTop: "22px",
                fontSize: `${titleSize}px`,
                fontWeight: 800,
                lineHeight: 1.08,
                letterSpacing: "-0.035em",
                color: "#09090B",
              },
            },
            app.name
          ),
          h(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
                marginTop: "14px",
              },
            },
            h(
              "span",
              {
                style: {
                  fontSize: "20px",
                  fontWeight: 500,
                  color: "#52525B",
                  letterSpacing: "-0.01em",
                },
              },
              `by ${clampedDeveloper}`
            ),
            tierPill
          ),
          h(
            "div",
            {
              style: {
                marginTop: "18px",
                fontSize: "21px",
                fontWeight: 400,
                lineHeight: 1.44,
                color: "#52525B",
                letterSpacing: "-0.01em",
              },
            },
            clampedSummary
          )
        ),
        // Footer bar
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              gap: "10px",
              paddingTop: "16px",
              borderTop: "1px solid rgba(24, 24, 27, 0.09)",
            },
          },
          h(
            "span",
            {
              style: {
                fontSize: "17px",
                fontWeight: 600,
                color: "#52525B",
              },
            },
            "flatport.org"
          ),
          h("span", {style: {color: "#D4D4D8", fontSize: "17px"}}, "·"),
          h(
            "span",
            {
              style: {
                fontSize: "16px",
                fontWeight: 500,
                color: "#71717A",
              },
            },
            app.primaryCategory
          ),
          hasArm64
            ? h(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    marginLeft: "auto",
                    padding: "4px 11px",
                    borderRadius: "999px",
                    backgroundColor: "#ECFDF5",
                    border: "1px solid rgba(5, 150, 105, 0.25)",
                    color: "#047857",
                    fontSize: "13px",
                    fontWeight: 600,
                  },
                },
                "Intel & ARM"
              )
            : null
        )
      ),
      // Right column (540px) screenshot stage
      h(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: `${stageW}px`,
            height: `${stageH}px`,
            borderRadius: "28px",
            backgroundImage: "linear-gradient(145deg, #F2ECE3 0%, #EAE2D6 100%)",
            border: "1px solid rgba(24, 24, 27, 0.07)",
          },
        },
        screenshot
          ? h(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: `${frameW}px`,
                  height: `${frameH}px`,
                  borderRadius: "14px",
                  overflow: "hidden",
                  backgroundColor: "#18181B",
                  border: "1px solid rgba(24, 24, 27, 0.14)",
                  boxShadow:
                    "0 24px 48px -12px rgba(24, 24, 27, 0.28), 0 6px 16px -4px rgba(24, 24, 27, 0.12)",
                },
              },
              h("img", {
                src: screenshot.uri,
                width: frameW,
                height: frameH,
                style: {
                  width: `${frameW}px`,
                  height: `${frameH}px`,
                  objectFit: "cover",
                },
              })
            )
          : null
      )
    ),
    {padX: 52, padY: 46}
  );
}

function renderPublisherCard({brandIconUri, publisher, appItems}) {
  const nameSize =
    publisher.name.length <= 18 ? 58 : publisher.name.length <= 28 ? 48 : 40;
  const appCountLabel =
    publisher.appCount === 1
      ? "1 verified app"
      : `${publisher.appCount} verified apps`;

  const statPills = [];
  if (publisher.goldCount > 0) {
    statPills.push({dot: "#D97706", label: `${publisher.goldCount} Gold`});
  }
  if (publisher.silverCount > 0) {
    statPills.push({dot: "#71717A", label: `${publisher.silverCount} Silver`});
  }
  if (publisher.compatibleCount > 0) {
    statPills.push({dot: "#0284C7", label: `${publisher.compatibleCount} Compatible`});
  }

  const isSingleApp = publisher.appCount === 1 && appItems.length === 1;
  const overflowCount = Math.max(0, publisher.appCount - 8);
  const shownIcons = appItems.slice(0, 8);

  return renderCardShell(
    h(
      "div",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "1088px",
          height: "534px",
        },
      },
      renderBrandHeader(brandIconUri, "flatport.org", "Publisher"),
      // Center publisher hero
      h(
        "div",
        {
          style: {
            display: "flex",
            flexDirection: "column",
          },
        },
        h(
          "div",
          {
            style: {
              fontSize: `${nameSize}px`,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.035em",
              color: "#09090B",
            },
          },
          publisher.name
        ),
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
              marginTop: "20px",
            },
          },
          h(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                padding: "8px 18px",
                borderRadius: "999px",
                backgroundColor: "#FFF1EC",
                border: "1.5px solid rgba(228, 95, 76, 0.28)",
                color: "#C04938",
                fontSize: "19px",
                fontWeight: 700,
              },
            },
            appCountLabel
          ),
          ...statPills.map((pill) =>
            h(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "8px 16px",
                  borderRadius: "999px",
                  backgroundColor: "rgba(255, 255, 255, 0.9)",
                  border: "1px solid #E7E5E4",
                  color: "#3F3F46",
                  fontSize: "18px",
                  fontWeight: 600,
                },
              },
              h("div", {
                style: {
                  width: "9px",
                  height: "9px",
                  borderRadius: "999px",
                  backgroundColor: pill.dot,
                },
              }),
              h("span", {}, pill.label)
            )
          ),
          publisher.arm64Count > 0
            ? h(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    padding: "8px 16px",
                    borderRadius: "999px",
                    backgroundColor: "#ECFDF5",
                    border: "1px solid rgba(5, 150, 105, 0.25)",
                    color: "#047857",
                    fontSize: "17px",
                    fontWeight: 600,
                  },
                },
                "Intel & ARM"
              )
            : null
        )
      ),
      // Bottom showcase
      isSingleApp
        ? h(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: "24px",
                padding: "20px 26px",
                borderRadius: "24px",
                backgroundColor: "rgba(255, 255, 255, 0.94)",
                border: "1px solid rgba(24, 24, 27, 0.08)",
                boxShadow: "0 14px 36px -14px rgba(24, 24, 27, 0.12)",
              },
            },
            appItems[0].uri
              ? h(
                  "div",
                  {
                    style: {
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: "88px",
                      height: "88px",
                      borderRadius: "22px",
                      backgroundColor: "#FAF9F7",
                      border: "1px solid rgba(24, 24, 27, 0.07)",
                    },
                  },
                  h("img", {
                    src: appItems[0].uri,
                    width: 72,
                    height: 72,
                    style: {width: "72px", height: "72px", objectFit: "contain"},
                  })
                )
              : null,
            h(
              "div",
              {
                style: {
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                },
              },
              h(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                  },
                },
                h(
                  "span",
                  {
                    style: {
                      fontSize: "28px",
                      fontWeight: 700,
                      letterSpacing: "-0.025em",
                      color: "#09090B",
                    },
                  },
                  appItems[0].name
                ),
                renderTierPill(appItems[0].badge)
              ),
              h(
                "span",
                {
                  style: {
                    marginTop: "6px",
                    fontSize: "19px",
                    fontWeight: 400,
                    color: "#52525B",
                  },
                },
                truncateWords(appItems[0].summary, 88)
              )
            )
          )
        : h(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "18px 22px",
                borderRadius: "24px",
                backgroundColor: "rgba(255, 255, 255, 0.94)",
                border: "1px solid rgba(24, 24, 27, 0.08)",
                boxShadow: "0 14px 36px -14px rgba(24, 24, 27, 0.12)",
              },
            },
            h(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: "14px",
                },
              },
              ...shownIcons.map((item) =>
                h(
                  "div",
                  {
                    style: {
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: "86px",
                      height: "86px",
                      borderRadius: "20px",
                      backgroundColor: "#FAF9F7",
                      border: "1px solid rgba(24, 24, 27, 0.07)",
                    },
                  },
                  h("img", {
                    src: item.uri,
                    width: 70,
                    height: 70,
                    style: {width: "70px", height: "70px", objectFit: "contain"},
                  })
                )
              )
            ),
            overflowCount > 0
              ? h(
                  "div",
                  {
                    style: {
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      width: "120px",
                      height: "86px",
                      borderRadius: "20px",
                      backgroundColor: "#FFF1EC",
                      border: "1px solid rgba(228, 95, 76, 0.25)",
                    },
                  },
                  h(
                    "span",
                    {
                      style: {
                        fontSize: "28px",
                        fontWeight: 800,
                        color: "#C04938",
                        lineHeight: 1.0,
                      },
                    },
                    `+${overflowCount}`
                  ),
                  h(
                    "span",
                    {
                      style: {
                        marginTop: "3px",
                        fontSize: "14px",
                        fontWeight: 600,
                        color: "#C04938",
                      },
                    },
                    "more apps"
                  )
                )
              : null
          )
    ),
    {padX: 56, padY: 48}
  );
}

async function renderToPng(element, fonts) {
  const svg = await satori(element, {
    width: WIDTH,
    height: HEIGHT,
    fonts,
  });
  const resvg = new Resvg(svg, {
    fitTo: {mode: "width", value: WIDTH},
  });
  return resvg.render().asPng();
}

function readPublishedApps() {
  if (process.env.FLATPORT_INCLUDE_UNPUBLISHED === "1") {
    return null;
  }
  const provenancePath = path.join(WEBSITE_DIR, "src", "data", "provenance.json");
  if (!fs.existsSync(provenancePath)) {
    return null;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(provenancePath, "utf-8"));
    const raw = parsed?.published_apps;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    const out = {};
    for (const [appId, arches] of Object.entries(raw)) {
      if (Array.isArray(arches)) {
        const clean = arches.filter((a) => typeof a === "string" && a.trim().length > 0);
        if (clean.length > 0) out[appId] = clean;
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}

function loadAppsFromSource() {
  const publishedAppsMap = readPublishedApps();
  const dirs = fs
    .readdirSync(APPS_DIR, {withFileTypes: true})
    .filter((d) => d.isDirectory() && !d.name.startsWith("."))
    .map((d) => d.name)
    .sort();

  const apps = [];
  for (const appId of dirs) {
    const appDir = path.join(APPS_DIR, appId);
    const metaPath = path.join(appDir, "flatport.json");
    const metainfoPath = path.join(appDir, `${appId}.metainfo.xml`);
    if (!fs.existsSync(metaPath) || !fs.existsSync(metainfoPath)) continue;

    const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
    let effectiveArches = Array.isArray(meta.arches) ? meta.arches : [];
    if (publishedAppsMap) {
      const publishedArches = publishedAppsMap[meta.id];
      if (!publishedArches || publishedArches.length === 0) continue;
      const publishedSet = new Set(publishedArches);
      effectiveArches = effectiveArches.filter((arch) => publishedSet.has(arch));
      if (effectiveArches.length === 0) continue;
    }
    const info = parseMetainfo(metainfoPath);
    const iconFile = pickBestIcon(appDir, appId);
    const storeShots = meta.store?.screenshots ?? [];
    let primaryScreenshot = null;
    for (const relShot of storeShots) {
      const candidate = path.join(appDir, relShot);
      if (fs.existsSync(candidate)) {
        primaryScreenshot = candidate;
        break;
      }
    }

    apps.push({
      id: meta.id,
      slug: meta.id.toLowerCase(),
      name: info.name || meta.id,
      summary: info.summary || "",
      developer: info.developer || meta.id,
      publisherSlug: slugifyPublisher(info.developer || meta.id),
      primaryCategory: getPrimaryCategory(info.categories),
      badge: meta.validation?.badge ?? "pending",
      arches: effectiveArches,
      iconFile,
      primaryScreenshot,
    });
  }
  return apps;
}

function pruneDirectory(dir, keepBasenames) {
  if (!fs.existsSync(dir)) return 0;
  let removed = 0;
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (entry.isFile() && !keepBasenames.has(entry.name)) {
      fs.rmSync(path.join(dir, entry.name), {force: true});
      removed += 1;
    }
  }
  return removed;
}

async function runPool(items, concurrency, worker) {
  let cursor = 0;
  const runners = Array.from({length: Math.min(concurrency, items.length)}, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
}

async function main() {
  const startedAt = Date.now();
  fs.mkdirSync(OG_APPS_DIR, {recursive: true});
  fs.mkdirSync(OG_PUBLISHERS_DIR, {recursive: true});

  const fonts = loadFonts();
  const brandSvgPath = path.join(PUBLIC_DIR, "repo.svg");
  const brandHash = fileHash16(brandSvgPath);
  const brandIconUri = await loadIconDataUri(brandSvgPath, 128);

  const apps = loadAppsFromSource();
  const appsByIdLower = new Map(apps.map((a) => [a.id.toLowerCase(), a]));

  const publisherGroups = new Map();
  for (const app of apps) {
    const list = publisherGroups.get(app.publisherSlug) ?? [];
    list.push(app);
    publisherGroups.set(app.publisherSlug, list);
  }
  const publishers = [...publisherGroups.entries()]
    .map(([slug, group]) => {
      const sortedGroup = [...group].sort((a, b) => a.name.localeCompare(b.name));
      return {
        slug,
        name: sortedGroup[0].developer,
        appCount: sortedGroup.length,
        goldCount: sortedGroup.filter((a) => a.badge === "gold").length,
        silverCount: sortedGroup.filter((a) => a.badge === "silver").length,
        compatibleCount: sortedGroup.filter((a) => a.badge === "compatible").length,
        arm64Count: sortedGroup.filter((a) => a.arches.includes("aarch64")).length,
        apps: sortedGroup,
      };
    })
    .sort((a, b) => a.slug.localeCompare(b.slug));

  const manifest = {
    site: "",
    apps: {},
    publishers: {},
  };

  const keepRoot = new Set();
  const keepApps = new Set();
  const keepPublishers = new Set();

  let generatedCount = 0;
  let cachedCount = 0;

  // 1. Site card
  const showcaseApps = SITE_SHOWCASE_IDS.map((id) => appsByIdLower.get(id.toLowerCase())).filter(
    Boolean
  );
  if (showcaseApps.length < 8) {
    for (const app of apps) {
      if (showcaseApps.length >= 8) break;
      if (!showcaseApps.some((s) => s.id === app.id) && app.iconFile) {
        showcaseApps.push(app);
      }
    }
  }
  const totalApps = apps.length;
  const arm64Apps = apps.filter((a) => a.arches.includes("aarch64")).length;
  const siteHash = hashObject10({
    kind: "site",
    brandHash,
    totalApps,
    arm64Apps,
    showcase: showcaseApps.map((a) => [a.id, fileHash16(a.iconFile)]),
  });
  const siteFileName = `site.${siteHash}.png`;
  const siteOutPath = path.join(OG_DIR, siteFileName);
  keepRoot.add(siteFileName);
  manifest.site = `/media/og/${siteFileName}`;

  const tasks = [];
  if (fs.existsSync(siteOutPath)) {
    cachedCount += 1;
  } else {
    tasks.push(async () => {
      const showcaseIcons = [];
      for (const app of showcaseApps) {
        const uri = await loadIconDataUri(app.iconFile, 160);
        if (uri) showcaseIcons.push({name: app.name, uri});
      }
      const png = await renderToPng(
        renderSiteCard({brandIconUri, showcaseIcons, totalApps, arm64Apps}),
        fonts
      );
      fs.writeFileSync(siteOutPath, png);
      generatedCount += 1;
    });
  }

  // 2. Per-app cards
  for (const app of apps) {
    const appHash = hashObject10({
      kind: "app",
      brandHash,
      id: app.id,
      name: app.name,
      developer: app.developer,
      summary: app.summary,
      badge: app.badge,
      primaryCategory: app.primaryCategory,
      hasArm64: app.arches.includes("aarch64"),
      iconHash: fileHash16(app.iconFile),
      shotHash: fileHash16(app.primaryScreenshot),
    });
    const fileName = `${app.slug}.${appHash}.png`;
    const outPath = path.join(OG_APPS_DIR, fileName);
    keepApps.add(fileName);
    manifest.apps[app.slug] = `/media/og/apps/${fileName}`;

    if (fs.existsSync(outPath)) {
      cachedCount += 1;
    } else {
      tasks.push(async () => {
        const [iconUri, screenshot] = await Promise.all([
          loadIconDataUri(app.iconFile, 180),
          loadScreenshotDataUri(app.primaryScreenshot, 860, 640),
        ]);
        const png = await renderToPng(
          renderAppCard({brandIconUri, app, iconUri, screenshot}),
          fonts
        );
        fs.writeFileSync(outPath, png);
        generatedCount += 1;
      });
    }
  }

  // 3. Per-publisher cards
  for (const publisher of publishers) {
    const shownApps = publisher.apps.slice(0, 8);
    const pubHash = hashObject10({
      kind: "publisher",
      brandHash,
      slug: publisher.slug,
      name: publisher.name,
      appCount: publisher.appCount,
      goldCount: publisher.goldCount,
      silverCount: publisher.silverCount,
      compatibleCount: publisher.compatibleCount,
      arm64Count: publisher.arm64Count,
      shownApps: shownApps.map((a) => ({
        id: a.id,
        name: a.name,
        summary: publisher.appCount === 1 ? a.summary : "",
        badge: a.badge,
        iconHash: fileHash16(a.iconFile),
      })),
    });
    const fileName = `${publisher.slug}.${pubHash}.png`;
    const outPath = path.join(OG_PUBLISHERS_DIR, fileName);
    keepPublishers.add(fileName);
    manifest.publishers[publisher.slug] = `/media/og/publishers/${fileName}`;

    if (fs.existsSync(outPath)) {
      cachedCount += 1;
    } else {
      tasks.push(async () => {
        const appItems = await Promise.all(
          shownApps.map(async (a) => ({
            name: a.name,
            summary: a.summary,
            badge: a.badge,
            uri: await loadIconDataUri(a.iconFile, 176),
          }))
        );
        const png = await renderToPng(
          renderPublisherCard({brandIconUri, publisher, appItems}),
          fonts
        );
        fs.writeFileSync(outPath, png);
        generatedCount += 1;
      });
    }
  }

  const concurrency = Math.max(2, Math.min(8, os.cpus().length));
  await runPool(tasks, concurrency, (fn) => fn());

  // Prune stale hashed PNGs
  pruneDirectory(OG_DIR, keepRoot);
  pruneDirectory(OG_APPS_DIR, keepApps);
  pruneDirectory(OG_PUBLISHERS_DIR, keepPublishers);

  // Write deterministic manifest JSON (only rewrite if changed)
  const manifestJson = JSON.stringify(manifest, null, 2) + "\n";
  const existingManifest = fs.existsSync(MANIFEST_PATH)
    ? fs.readFileSync(MANIFEST_PATH, "utf-8")
    : null;
  if (existingManifest !== manifestJson) {
    fs.writeFileSync(MANIFEST_PATH, manifestJson, "utf-8");
  }

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);
  console.log(
    `[flatport:og] ${generatedCount} generated, ${cachedCount} cached (${1 + apps.length + publishers.length} total: 1 site + ${apps.length} apps + ${publishers.length} publishers) in ${elapsedSec}s`
  );
}

main().catch((err) => {
  console.error("[flatport:og] Failed:", err);
  process.exit(1);
});
