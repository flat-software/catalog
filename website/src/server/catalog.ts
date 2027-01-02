import {XMLParser} from "fast-xml-parser";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {CATALOG_TIER_SLUGS, SORT_SLUGS, toCategorySlug} from "../lib/catalogRoutes.ts";

function shortFileHash(filePath: string): string {
  return createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").slice(0, 10);
}

let cachedAddedAtMap: Record<string, string> | null = null;

function readAddedAtMap(appsDir: string): Record<string, string> {
  if (cachedAddedAtMap) return cachedAddedAtMap;
  const repoRoot = path.dirname(appsDir);
  const map: Record<string, string> = {};
  try {
    const out = execFileSync(
      "git",
      ["log", "--diff-filter=A", "--name-only", "--format=COMMIT %cI", "--", "apps/*/flatport.json"],
      {cwd: repoRoot, encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 8 * 1024 * 1024},
    );
    let currentTs = "";
    for (const rawLine of out.split("\n")) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith("COMMIT ")) {
        currentTs = line.slice("COMMIT ".length).trim();
        continue;
      }
      if (currentTs && line.startsWith("apps/") && line.endsWith("/flatport.json")) {
        const appId = line.slice("apps/".length, -"/flatport.json".length);
        if (appId && !appId.includes("/")) {
          // Overwrite as we walk backwards in history so earliest add wins
          map[appId] = currentTs;
        }
      }
    }
  } catch {
    // Ignore if git history is unavailable
  }
  cachedAddedAtMap = map;
  return map;
}
import {
  type AppBuildReport,
  type AppProvenance,
  type CatalogApp,
  type CatalogAppSummary,
  type CatalogContentRating,
  type CatalogIndexPayload,
  type CatalogInputSupport,
  type CatalogLicenseInfo,
  type CatalogPricing,
  type CatalogPricingHeadline,
  type CatalogPricingPlan,
  type CatalogRelease,
  type CatalogScreenshot,
  type CatalogStats,
  type CatalogSystemRequirements,
  type CatalogValidation,
  type CatalogVideo,
  type DeveloperApproval,
  getPrimaryCategory,
  type IncludedApp,
  type InputSupportLevel,
  type OarsIntensity,
  type PricingModel,
  type PricingPeriod,
  type PublisherDetail,
  type PublisherSummary,
  REPO_MANIFEST_URL,
  REPO_URL,
  SITE_ORIGIN,
  slugifyPublisher,
  type SystemRequirementTier,
  type TierBadgeId,
} from "../data/types.ts";

import {computeMaintenanceActivity} from "../lib/maintenanceCore.ts";
import {computeOarsMinAge} from "../lib/oars.ts";
import {extractIconAccent} from "./iconAccent.ts";

const TIER_INFO: Record<TierBadgeId, {label: string; summary: string}> = {
  gold: {
    label: "Gold",
    summary: "Works seamlessly out of the box with our tightest privacy sandbox.",
  },
  silver: {
    label: "Silver",
    summary:
      "Runs natively on modern displays, with reviewed access to specific folders, hardware, or developer tools.",
  },
  compatible: {
    label: "Compatible",
    summary: "Tested and works reliably using compatibility mode.",
  },
  pending: {
    label: "Pending",
    summary: "Newly packaged. Awaiting hands-on verification.",
  },
};

const DISCLOSURE_LABELS: Record<string, string> = {
  "secret-service-keyring":
    "Uses the shared desktop keychain rather than isolated per-app encrypted storage",
  "host-command-access": "Can run commands and developer tools outside its sandbox",
  "documents-folder-access": "Can access your Documents folder",
  "pictures-folder-access": "Can access your Pictures folder",
  "videos-folder-access": "Can access your Videos folder",
  "music-folder-access": "Can access your Music folder",
  "media-folders-access":
    "Can access your media folders (Documents, Pictures, Videos, Music)",
  "direct-camera-v4l2":
    "Direct webcam access (until upstream supports the Camera portal)",
  "usb-license-dongle": "USB device access for hardware license dongles",
  "xwayland-required":
    "Runs via compatibility mode (upstream does not yet support native Wayland)",
  "proprietary-extra-data":
    "Downloads the official vendor binary at install time and verifies its checksum",
  "gpu-hardware-access":
    "Direct GPU hardware access for graphics acceleration or compute",
};

const VALID_PROVENANCE = new Set<AppProvenance>(["source", "repackaged", "extra-data"]);
const LIGHT_DEFAULT_ENVS = new Set([
  "gnome",
  "plasma",
  "kde",
  "elementary",
  "xfce",
  "mate",
  "lxde",
  "windows",
  "macos",
]);
const PROPRIETARY_LICENSE_RE = /LicenseRef-proprietary(?:=(https?:\/\/\S+))?/gi;
const LOCAL_LICENSE_URL_RE =
  /^https:\/\/raw\.githubusercontent\.com\/flatport\/catalog\/main\/apps\/([^/]+)\/(.+)$/;

function parseLicenseInfo(rawLicense: string, appId: string, appDir: string): CatalogLicenseInfo {
  const raw = rawLicense.trim();
  if (!raw) {
    return {
      raw: "",
      label: "",
      isProprietary: false,
      url: null,
      text: null,
    };
  }

  let extractedUrl: string | null = null;
  let isProprietary = false;

  let label = raw.replace(PROPRIETARY_LICENSE_RE, (_match, url?: string) => {
    isProprietary = true;
    if (!extractedUrl && url) {
      extractedUrl = url;
    }
    return "Proprietary";
  });

  label = label.replace(/\s+AND\s+/g, " + ").replace(/\s+/g, " ").trim();

  let url: string | null = extractedUrl;
  let text: string | null = null;

  if (url) {
    const localMatch = LOCAL_LICENSE_URL_RE.exec(url);
    if (localMatch && localMatch[1] === appId) {
      const relFile = localMatch[2];
      const resolvedAppDir = path.resolve(appDir) + path.sep;
      const candidate = path.resolve(appDir, relFile);
      if (
        candidate.startsWith(resolvedAppDir) &&
        fs.existsSync(candidate) &&
        fs.statSync(candidate).isFile()
      ) {
        text = fs.readFileSync(candidate, "utf-8").trim();
        url = null;
      }
    }
  }

  return {
    raw,
    label,
    isProprietary,
    url,
    text,
  };
}

function resolveProvenance(
  rawProvenance: string | undefined,
  packaging: "hosted" | "hosted-oci" | "extra-data"
): AppProvenance {
  if (rawProvenance && VALID_PROVENANCE.has(rawProvenance as AppProvenance)) {
    return rawProvenance as AppProvenance;
  }
  return packaging === "extra-data" ? "extra-data" : "repackaged";
}

function stripYamlScalar(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const quote = trimmed[0];
  if (quote === '"' || quote === "'") {
    const endIdx = trimmed.indexOf(quote, 1);
    return endIdx > 0 ? trimmed.slice(1, endIdx).trim() : trimmed.slice(1).trim();
  }
  const hashIdx = trimmed.indexOf("#");
  return (hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed).trim();
}

function manifestHasNetworkAccess(manifestPath: string): boolean {
  if (!fs.existsSync(manifestPath)) return true;
  const raw = fs.readFileSync(manifestPath, "utf-8");
  if (manifestPath.toLowerCase().endsWith(".json")) {
    try {
      const parsed = JSON.parse(raw) as {"finish-args"?: unknown};
      if (Array.isArray(parsed["finish-args"])) {
        return parsed["finish-args"].some((arg) => arg === "--share=network");
      }
      return false;
    } catch {
      return true;
    }
  }

  const lines = raw.split(/\r?\n/);
  let inFinishArgs = false;
  for (const line of lines) {
    if (!inFinishArgs) {
      const match = /^finish-args\s*:(.*)$/.exec(line);
      if (match) {
        const rest = match[1].trim();
        if (rest && !rest.startsWith("#") && rest.startsWith("[")) {
          const closeIdx = rest.indexOf("]");
          const inner = closeIdx >= 0 ? rest.slice(1, closeIdx) : rest.slice(1);
          return inner
            .split(",")
            .map((item) => stripYamlScalar(item))
            .includes("--share=network");
        }
        inFinishArgs = true;
      }
      continue;
    }

    const stripped = line.trim();
    if (!stripped || stripped.startsWith("#")) continue;
    if (!/^\s/.test(line) && !line.startsWith("-")) {
      break;
    }
    const itemMatch = /^-\s+(.*)$/.exec(stripped);
    if (itemMatch && stripYamlScalar(itemMatch[1]) === "--share=network") {
      return true;
    }
  }
  return false;
}

function resolveWebsiteRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, "apps")) && fs.existsSync(path.join(cwd, "website"))) {
    return path.join(cwd, "website");
  }
  return cwd;
}

function resolveAppsDir(): string {
  return path.resolve(resolveWebsiteRoot(), "..", "apps");
}

function readImageDimensions(filePath: string): [number, number] | null {
  const buf = fs.readFileSync(filePath);
  if (buf.length >= 24 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  }
  if (buf.length >= 10 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length - 9) {
      if (buf[i] !== 0xff) break;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
      }
      i += 2 + len;
    }
  }
  if (
    buf.length >= 30 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP" &&
    buf.subarray(12, 16).toString("ascii") === "VP8X"
  ) {
    const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return [w, h];
  }
  return null;
}

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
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

const SUPPORTED_STORE_LOCALES = ["en", "fr", "de", "es", "ja", "ko", "zh-Hans"] as const;
const PRIMARY_PNG_RE = /^(?:icon)?\d+\.png$/i;
const PRIMARY_DARK_PNG_RE = /^(?:icon)?\d+-dark\.png$/i;
const DESKTOP_KEY_LOCALE_RE = /^([A-Za-z0-9-]+)\[([^\]]+)\]$/;

function isPrimaryIcon(filePath: string, appId: string): boolean {
  const name = path.basename(filePath).toLowerCase();
  if (name.includes("symbolic") || name.includes("-dark.")) return false;
  const appIdLower = appId.toLowerCase();
  if (name.endsWith(".svg")) {
    return name === "icon.svg" || name === "scalable.svg" || name === `${appIdLower}.svg`;
  }
  if (name.endsWith(".png")) {
    return PRIMARY_PNG_RE.test(name) || name === `${appIdLower}.png`;
  }
  return false;
}

function isPrimaryDarkIcon(filePath: string, appId: string): boolean {
  const name = path.basename(filePath).toLowerCase();
  if (name.includes("symbolic") || !name.includes("-dark.")) return false;
  const appIdLower = appId.toLowerCase();
  if (name.endsWith(".png")) {
    return PRIMARY_DARK_PNG_RE.test(name) || name === `${appIdLower}-dark.png`;
  }
  if (name.endsWith(".svg")) {
    return name === "icon-dark.svg" || name === `${appIdLower}-dark.svg`;
  }
  return false;
}

function pickLargestPng(pngs: string[]): string | null {
  if (pngs.length === 0) return null;
  let best = pngs[0];
  let bestScore = -1;
  for (const p of pngs) {
    const dims = readImageDimensions(p);
    const score = dims ? Math.min(dims[0], dims[1]) : 0;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

export function pickBestIcon(appDir: string, appId?: string): string | null {
  const resolvedAppId = appId ?? path.basename(appDir);
  const files = walkFiles(path.join(appDir, "icons"));
  const allPngs = files.filter((f) => {
    const name = path.basename(f).toLowerCase();
    return name.endsWith(".png") && !name.includes("symbolic") && !name.includes("-dark.");
  });
  const allSvgs = files.filter((f) => {
    const name = path.basename(f).toLowerCase();
    return name.endsWith(".svg") && !name.includes("symbolic") && !name.includes("-dark.");
  });

  // Prefer canonical raster PNGs (matching Flatpak exports); keep SVGs as source assets.
  const primaryPngs = allPngs.filter((f) => isPrimaryIcon(f, resolvedAppId));
  if (primaryPngs.length > 0) return pickLargestPng(primaryPngs);
  if (allPngs.length > 0) return pickLargestPng(allPngs);

  const primarySvgs = allSvgs.filter((f) => isPrimaryIcon(f, resolvedAppId));
  if (primarySvgs.length > 0) return primarySvgs[0];
  return allSvgs[0] ?? null;
}

function pickBestDarkIcon(appDir: string, appId?: string): string | null {
  const resolvedAppId = appId ?? path.basename(appDir);
  const files = walkFiles(path.join(appDir, "icons"));
  const darkPngs = files.filter((f) => {
    const name = path.basename(f).toLowerCase();
    return name.endsWith(".png") && isPrimaryDarkIcon(f, resolvedAppId);
  });
  if (darkPngs.length > 0) return pickLargestPng(darkPngs);

  const darkSvgs = files.filter((f) => {
    const name = path.basename(f).toLowerCase();
    return name.endsWith(".svg") && isPrimaryDarkIcon(f, resolvedAppId);
  });
  return darkSvgs[0] ?? null;
}

function normalizeDesktopLocale(raw: string): [string, number] | null {
  const cleaned = raw.trim().split("@")[0].split(".")[0].replace(/_/g, "-");
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  if (lower === "zh-cn" || lower === "zh-hans" || lower === "zh-hans-cn") {
    return ["zh-Hans", 2];
  }
  if (lower === "zh-sg" || lower === "zh-hans-sg" || lower === "zh") {
    return ["zh-Hans", 1];
  }
  if (lower.startsWith("zh-")) {
    return null;
  }
  if (lower === "en" || lower === "fr" || lower === "de" || lower === "es" || lower === "ja" || lower === "ko") {
    return [lower, 2];
  }
  const base = lower.split("-")[0];
  if (base === "en" || base === "fr" || base === "de" || base === "es" || base === "ja" || base === "ko") {
    return [base, 1];
  }
  return null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function pickSubAppIcon(
  appDir: string,
  appId: string,
  suffix: string,
  iconKey: string
): string | null {
  const files = walkFiles(path.join(appDir, "icons")).filter(
    (f) => !path.basename(f).toLowerCase().includes("symbolic")
  );
  if (files.length === 0) return null;

  const byLowerName = new Map<string, string>();
  for (const f of files) {
    const key = path.basename(f).toLowerCase();
    if (!byLowerName.has(key)) {
      byLowerName.set(key, f);
    }
  }

  const stems: string[] = [];
  const addStem = (value: string) => {
    let cleaned = value.trim();
    if (!cleaned) return;
    const lower = cleaned.toLowerCase();
    if (lower.endsWith(".png") || lower.endsWith(".svg")) {
      cleaned = cleaned.slice(0, -4);
    }
    if (cleaned && !stems.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      stems.push(cleaned);
    }
  };

  addStem(suffix);
  if (iconKey) {
    const prefix = `${appId}.`;
    if (iconKey.startsWith(prefix)) {
      addStem(iconKey.slice(prefix.length));
    }
    addStem(iconKey);
  }

  for (const stem of stems) {
    const s = stem.toLowerCase();
    for (const candidate of [`${s}512.png`, `${s}-512.png`, `${s}_512.png`]) {
      const hit = byLowerName.get(candidate);
      if (hit) return hit;
    }
    for (const candidate of [`${s}256.png`, `${s}-256.png`, `${s}_256.png`]) {
      const hit = byLowerName.get(candidate);
      if (hit) return hit;
    }
    const svgHit = byLowerName.get(`${s}.svg`);
    if (svgHit) return svgHit;

    const pngPattern = new RegExp(`^${escapeRegExp(s)}(?:[-_]?\\d+)?\\.png$`, "i");
    const otherPngs = files.filter((f) => pngPattern.test(path.basename(f)));
    if (otherPngs.length > 0) {
      return pickLargestPng(otherPngs);
    }
  }
  return null;
}

function deduplicateKeywords(items: Iterable<string>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const cleaned = raw.trim().replace(/\s+/g, " ");
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

const DESKTOP_KEYWORD_LOCALE_RE = /^(Keywords|GenericName)\[([^\]]+)\]$/;

function parseDesktopKeywords(
  appDir: string,
  appId: string
): {keywords: string[]; keywords_i18n: Record<string, string[]>} {
  const desktopFiles = fs
    .readdirSync(appDir, {withFileTypes: true})
    .filter(
      (entry) =>
        entry.isFile() &&
        (entry.name === `${appId}.desktop` ||
          (entry.name.startsWith(`${appId}.`) && entry.name.endsWith(".desktop")))
    )
    .map((entry) => entry.name)
    .sort((a, b) => (a === `${appId}.desktop` ? -1 : b === `${appId}.desktop` ? 1 : a.localeCompare(b)));

  const baseTerms: string[] = [];
  const localizedTerms = new Map<string, string[]>();

  for (const fname of desktopFiles) {
    const raw = fs.readFileSync(path.join(appDir, fname), "utf-8");
    const isPrimary = fname === `${appId}.desktop`;
    let inEntry = false;
    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      if (line.startsWith("[") && line.endsWith("]")) {
        if (line === "[Desktop Entry]") {
          inEntry = true;
          continue;
        }
        if (inEntry) break;
        continue;
      }
      if (!inEntry) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx < 0) continue;
      const key = line.slice(0, eqIdx).trim();
      const val = line.slice(eqIdx + 1).trim();
      if (!val) continue;

      if (key === "Keywords") {
        for (const kw of val.split(";")) {
          if (kw.trim()) baseTerms.push(kw.trim());
        }
      } else if (key === "GenericName" || (!isPrimary && key === "Name")) {
        baseTerms.push(val);
      } else {
        const match = DESKTOP_KEYWORD_LOCALE_RE.exec(key);
        if (match) {
          const [, field, rawLoc] = match;
          const norm = normalizeDesktopLocale(rawLoc);
          if (!norm || norm[0] === "en") continue;
          const loc = norm[0];
          const bucket = localizedTerms.get(loc) ?? [];
          if (field === "Keywords") {
            for (const kw of val.split(";")) {
              if (kw.trim()) bucket.push(kw.trim());
            }
          } else {
            bucket.push(val);
          }
          localizedTerms.set(loc, bucket);
        }
      }
    }
  }

  const keywords_i18n: Record<string, string[]> = {};
  for (const [loc, list] of localizedTerms.entries()) {
    const deduped = deduplicateKeywords(list);
    if (deduped.length > 0) keywords_i18n[loc] = deduped;
  }

  return {
    keywords: deduplicateKeywords(baseTerms),
    keywords_i18n,
  };
}

function parseIncludedApps(
  appDir: string,
  appId: string,
  appMediaDir: string,
  fallbackIconPath: string | null,
  copyMedia: boolean
): IncludedApp[] {
  const primaryFilename = `${appId}.desktop`;
  const prefix = `${appId}.`;
  const desktopFiles = fs
    .readdirSync(appDir, {withFileTypes: true})
    .filter((entry) => entry.isFile() && entry.name.endsWith(".desktop"))
    .map((entry) => entry.name)
    .sort();

  const included: IncludedApp[] = [];

  for (const fname of desktopFiles) {
    if (fname === primaryFilename || !fname.startsWith(prefix)) continue;
    const suffix = fname.slice(prefix.length, -".desktop".length);
    if (!suffix) continue;

    const raw = fs.readFileSync(path.join(appDir, fname), "utf-8");
    let inEntry = false;
    let entryType = "";
    let noDisplay = false;
    let hidden = false;
    let iconKey = "";
    let baseName = "";
    let baseComment = "";
    let baseGeneric = "";
    const localizedNames = new Map<string, [number, string]>();
    const localizedComments = new Map<string, [number, string]>();
    const localizedGenerics = new Map<string, [number, string]>();

    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      if (line.startsWith("[") && line.endsWith("]")) {
        if (line === "[Desktop Entry]") {
          inEntry = true;
          continue;
        }
        if (inEntry) break;
        continue;
      }
      if (!inEntry) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx < 0) continue;

      const key = line.slice(0, eqIdx).trim();
      const val = line.slice(eqIdx + 1).trim();
      if (!val) continue;

      if (key === "Type") {
        entryType = val;
      } else if (key === "NoDisplay") {
        noDisplay = val.toLowerCase() === "true";
      } else if (key === "Hidden") {
        hidden = val.toLowerCase() === "true";
      } else if (key === "Icon") {
        iconKey = val;
      } else if (key === "Name") {
        baseName = val;
      } else if (key === "Comment") {
        baseComment = val;
      } else if (key === "GenericName") {
        baseGeneric = val;
      } else {
        const match = DESKTOP_KEY_LOCALE_RE.exec(key);
        if (match) {
          const [, field, rawLoc] = match;
          const norm = normalizeDesktopLocale(rawLoc);
          if (!norm) continue;
          const [loc, prio] = norm;
          if (field === "Name") {
            const existing = localizedNames.get(loc);
            if (!existing || prio > existing[0]) {
              localizedNames.set(loc, [prio, val]);
            }
          } else if (field === "Comment") {
            const existing = localizedComments.get(loc);
            if (!existing || prio > existing[0]) {
              localizedComments.set(loc, [prio, val]);
            }
          } else if (field === "GenericName") {
            const existing = localizedGenerics.get(loc);
            if (!existing || prio > existing[0]) {
              localizedGenerics.set(loc, [prio, val]);
            }
          }
        }
      }
    }

    if (entryType !== "Application" || noDisplay || hidden || !baseName) {
      continue;
    }

    const names: Record<string, string> = {en: baseName};
    for (const loc of SUPPORTED_STORE_LOCALES) {
      if (loc === "en") continue;
      const hit = localizedNames.get(loc);
      if (hit) names[loc] = hit[1];
    }

    const summary = baseComment || baseGeneric;
    const summaries: Record<string, string> = {};
    if (summary) summaries.en = summary;
    for (const loc of SUPPORTED_STORE_LOCALES) {
      if (loc === "en") continue;
      const hit = localizedComments.get(loc) ?? localizedGenerics.get(loc);
      if (hit) summaries[loc] = hit[1];
    }

    let subIconPath = fallbackIconPath ?? "";
    const srcIcon = pickSubAppIcon(appDir, appId, suffix, iconKey);
    if (srcIcon) {
      const ext = path.extname(srcIcon).toLowerCase();
      const hash = shortFileHash(srcIcon);
      const destName = `${suffix}.${hash}${ext}`;
      subIconPath = `/media/${appId}/apps/${destName}`;
      if (copyMedia) {
        const appsMediaDir = path.join(appMediaDir, "apps");
        fs.mkdirSync(appsMediaDir, {recursive: true});
        fs.copyFileSync(srcIcon, path.join(appsMediaDir, destName));
      }
    }

    included.push({
      id: `${appId}.${suffix}`,
      name: baseName,
      names,
      summary,
      summaries,
      icon_path: subIconPath,
    });
  }

  included.sort(
    (a, b) =>
      a.name.toLowerCase().localeCompare(b.name.toLowerCase()) ||
      a.id.toLowerCase().localeCompare(b.id.toLowerCase())
  );
  return included;
}

type OrderedNode = Record<string, unknown>;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  preserveOrder: true,
  trimValues: false,
  processEntities: true,
});

function nodeTag(node: OrderedNode): string | null {
  for (const k of Object.keys(node)) {
    if (k !== ":@" && k !== "#text") return k;
  }
  return null;
}

function nodeAttrs(node: OrderedNode): Record<string, string> {
  return ((node[":@"] as Record<string, string> | undefined) ?? {});
}

function nodeChildren(node: OrderedNode, tag: string): OrderedNode[] {
  const val = node[tag];
  return Array.isArray(val) ? (val as OrderedNode[]) : [];
}

function nodeText(nodes: OrderedNode[]): string {
  const parts: string[] = [];
  for (const n of nodes) {
    if (typeof n["#text"] === "string") {
      parts.push(n["#text"]);
    } else {
      const tag = nodeTag(n);
      if (tag) {
        parts.push(nodeText(nodeChildren(n, tag)));
      }
    }
  }
  return parts.join("").replace(/\s+/g, " ").trim();
}

function parseMetainfo(filePath: string) {
  const raw = fs.readFileSync(filePath, "utf-8");
  const parsed = xmlParser.parse(raw) as OrderedNode[];
  const compNode = parsed.find((n) => "component" in n);
  const children = compNode ? nodeChildren(compNode, "component") : [];

  const names: Record<string, string> = {};
  const summaries: Record<string, string> = {};
  const descriptions: Record<string, string[]> = {};
  const urls: Record<string, string> = {};
  const categories: string[] = [];
  const metainfoKeywords: string[] = [];
  const metainfoKeywordsI18n: Record<string, string[]> = {};
  const languages: string[] = [];
  const seenLangs = new Set<string>();
  const releases: CatalogRelease[] = [];
  const captionsByIndex: Array<Record<string, string>> = [];
  const themesByIndex: Array<"light" | "dark" | null> = [];
  const metainfoVideos: CatalogVideo[] = [];
  const oarsAttributes: Record<string, OarsIntensity> = {};
  const inputSupport: CatalogInputSupport = {};
  let hasContentRating = false;
  let license = "";
  let developer = "";

  for (const child of children) {
    const tag = nodeTag(child);
    if (!tag) continue;
    const attrs = nodeAttrs(child);
    const kids = nodeChildren(child, tag);

    if (tag === "name") {
      const lang = attrs["@_xml:lang"] ?? "en";
      const txt = nodeText(kids);
      if (txt) names[lang] = txt;
    } else if (tag === "summary") {
      const lang = attrs["@_xml:lang"] ?? "en";
      const txt = nodeText(kids);
      if (txt) summaries[lang] = txt;
    } else if (tag === "project_license") {
      license = nodeText(kids);
    } else if (tag === "developer") {
      for (const dk of kids) {
        if (nodeTag(dk) === "name") {
          developer = nodeText(nodeChildren(dk, "name"));
        }
      }
    } else if (tag === "developer_name" && !developer) {
      developer = nodeText(kids);
    } else if (tag === "url") {
      const txt = nodeText(kids);
      if (txt) urls[attrs["@_type"] ?? "homepage"] = txt;
    } else if (tag === "categories") {
      for (const ck of kids) {
        if (nodeTag(ck) === "category") {
          const txt = nodeText(nodeChildren(ck, "category"));
          if (txt) categories.push(txt);
        }
      }
    } else if (tag === "keywords") {
      for (const kk of kids) {
        if (nodeTag(kk) === "keyword") {
          const klang = nodeAttrs(kk)["@_xml:lang"] ?? "en";
          const txt = nodeText(nodeChildren(kk, "keyword"));
          if (!txt) continue;
          if (klang === "en") {
            metainfoKeywords.push(txt);
          } else {
            const norm = normalizeDesktopLocale(klang);
            const loc = norm ? norm[0] : klang;
            if (loc === "en") {
              metainfoKeywords.push(txt);
            } else {
              (metainfoKeywordsI18n[loc] ??= []).push(txt);
            }
          }
        }
      }
    } else if (tag === "languages") {
      for (const lk of kids) {
        if (nodeTag(lk) === "lang") {
          const rawLang = nodeText(nodeChildren(lk, "lang"));
          const normalized = normalizeAppStreamLanguage(rawLang);
          if (normalized && !seenLangs.has(normalized)) {
            seenLangs.add(normalized);
            languages.push(normalized);
          }
        }
      }
    } else if (tag === "description") {
      for (const dk of kids) {
        const dtag = nodeTag(dk);
        if (!dtag) continue;
        const dlang = nodeAttrs(dk)["@_xml:lang"] ?? "en";
        const dkids = nodeChildren(dk, dtag);
        if (dtag === "p") {
          const txt = nodeText(dkids);
          if (txt) (descriptions[dlang] ??= []).push(txt);
        } else if (dtag === "ul") {
          for (const li of dkids) {
            if (nodeTag(li) === "li") {
              const liLang = nodeAttrs(li)["@_xml:lang"] ?? dlang;
              const txt = nodeText(nodeChildren(li, "li"));
              if (txt) (descriptions[liLang] ??= []).push(`• ${txt}`);
            }
          }
        }
      }
    } else if (tag === "screenshots") {
      for (const sk of kids) {
        if (nodeTag(sk) !== "screenshot") continue;
        const shotChildren = nodeChildren(sk, "screenshot");
        const caps: Record<string, string> = {};
        let videoNode: OrderedNode | null = null;
        let hasImageNode = false;

        for (const sChild of shotChildren) {
          const childTag = nodeTag(sChild);
          if (childTag === "caption") {
            const lang = nodeAttrs(sChild)["@_xml:lang"] ?? "en";
            const txt = nodeText(nodeChildren(sChild, "caption"));
            if (txt) caps[lang] = txt;
          } else if (childTag === "video" && !videoNode) {
            videoNode = sChild;
          } else if (childTag === "image") {
            hasImageNode = true;
          }
        }

        if (videoNode && !hasImageNode) {
          const vidUrl = nodeText(nodeChildren(videoNode, "video"));
          if (vidUrl) {
            const vAttrs = nodeAttrs(videoNode);
            const parsedW = Number(vAttrs["@_width"]);
            const parsedH = Number(vAttrs["@_height"]);
            metainfoVideos.push({
              hls_url: null,
              webm_url: vidUrl,
              poster_url: null,
              width: Number.isInteger(parsedW) && parsedW > 0 ? parsedW : null,
              height: Number.isInteger(parsedH) && parsedH > 0 ? parsedH : null,
              duration: null,
              captions: caps,
            });
          }
          continue;
        }

        const env = (nodeAttrs(sk)["@_environment"] ?? "").trim().toLowerCase();
        const theme: "light" | "dark" | null = env.endsWith(":dark")
          ? "dark"
          : LIGHT_DEFAULT_ENVS.has(env) || env.endsWith(":light")
            ? "light"
            : null;
        themesByIndex.push(theme);
        captionsByIndex.push(caps);
      }
    } else if (tag === "requires" || tag === "recommends" || tag === "supports") {
      const level: InputSupportLevel =
        tag === "requires" ? "required" : tag === "recommends" ? "recommended" : "supported";
      const rank: Record<InputSupportLevel, number> = {
        supported: 1,
        recommended: 2,
        required: 3,
      };
      for (const rk of kids) {
        if (nodeTag(rk) !== "control") continue;
        const ctrl = nodeText(nodeChildren(rk, "control")).toLowerCase();
        if (
          ctrl === "keyboard" ||
          ctrl === "pointing" ||
          ctrl === "gamepad" ||
          ctrl === "tablet"
        ) {
          const prev = inputSupport[ctrl];
          if (!prev || rank[level] > rank[prev]) {
            inputSupport[ctrl] = level;
          }
        }
      }
    } else if (tag === "content_rating") {
      hasContentRating = true;
      for (const ck of kids) {
        if (nodeTag(ck) !== "content_attribute") continue;
        const attrId = (nodeAttrs(ck)["@_id"] ?? "").trim();
        const val = nodeText(nodeChildren(ck, "content_attribute")).toLowerCase();
        if (attrId && (val === "mild" || val === "moderate" || val === "intense")) {
          oarsAttributes[attrId] = val;
        }
      }
    } else if (tag === "releases") {
      for (const rk of kids) {
        if (nodeTag(rk) !== "release") continue;
        if (releases.length >= 30) break;
        const rattrs = nodeAttrs(rk);
        const notesByLang: Record<string, string[]> = {};
        for (const rChild of nodeChildren(rk, "release")) {
          if (nodeTag(rChild) !== "description") continue;
          for (const rd of nodeChildren(rChild, "description")) {
            const rdTag = nodeTag(rd);
            if (!rdTag) continue;
            const rdLang = nodeAttrs(rd)["@_xml:lang"] ?? "en";
            if (rdTag === "p") {
              const txt = nodeText(nodeChildren(rd, "p"));
              if (txt) (notesByLang[rdLang] ??= []).push(txt);
            } else if (rdTag === "ul") {
              for (const li of nodeChildren(rd, "ul")) {
                if (nodeTag(li) === "li") {
                  const liLang = nodeAttrs(li)["@_xml:lang"] ?? rdLang;
                  const txt = nodeText(nodeChildren(li, "li"));
                  if (txt) (notesByLang[liLang] ??= []).push(`• ${txt}`);
                }
              }
            }
          }
        }
        releases.push({
          version: rattrs["@_version"] ?? "",
          date: rattrs["@_date"] ?? "",
          notes: notesByLang.en ?? [],
          notes_i18n: notesByLang,
        });
      }
    }
  }

  return {
    name: names.en ?? "",
    names,
    summary: summaries.en ?? "",
    summaries,
    description: descriptions.en ?? [],
    descriptions,
    license,
    developer,
    urls,
    categories,
    keywords: deduplicateKeywords(metainfoKeywords),
    keywords_i18n: Object.fromEntries(
      Object.entries(metainfoKeywordsI18n)
        .map(([loc, list]) => [loc, deduplicateKeywords(list)] as const)
        .filter(([, list]) => list.length > 0)
    ),
    languages,
    releases,
    captions: captionsByIndex,
    themes: themesByIndex,
    videos: metainfoVideos,
    content_rating: hasContentRating
      ? ({
          type: "oars-1.1",
          age: computeOarsMinAge(oarsAttributes),
          attributes: oarsAttributes,
        } satisfies CatalogContentRating)
      : null,
    input_support: Object.keys(inputSupport).length > 0 ? inputSupport : null,
  };
}

const RUNTIME_REPO_URL = "https://dl.flathub.org/repo/flathub.flatpakrepo";

function normalizeAppStreamLanguage(raw: string): string {
  const cleaned = raw.trim().replace(/_/g, "-");
  if (!cleaned) return "";
  const lower = cleaned.toLowerCase();
  if (lower === "zh-cn" || lower === "zh-sg" || lower === "zh-hans") return "zh-Hans";
  if (lower === "zh-tw" || lower === "zh-hk" || lower === "zh-mo" || lower === "zh-hant") {
    return "zh-Hant";
  }
  if (lower === "en-us") return "en";
  const parts = cleaned.split("-");
  if (parts.length === 2 && parts[1].length === 2) {
    return `${parts[0].toLowerCase()}-${parts[1].toUpperCase()}`;
  }
  return cleaned;
}

interface GithubStarEntry {
  repo: string;
  url: string;
  stars: number;
}

function readGithubStars(publicDir: string): Record<string, GithubStarEntry> {
  const starsPath = path.join(publicDir, "github-stars.json");
  if (!fs.existsSync(starsPath)) {
    return {};
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(starsPath, "utf-8")) as {
      repos?: Record<string, GithubStarEntry>;
    };
    return parsed.repos ?? {};
  } catch {
    return {};
  }
}

interface InstallStatsEntry {
  installs_30d?: number;
  updates_30d?: number;
  installs_total?: number;
  updates_total?: number;
}

function readInstallStats(publicDir: string): Record<string, InstallStatsEntry> {
  const statsPath = path.join(publicDir, "install-stats.json");
  if (!fs.existsSync(statsPath)) {
    return {};
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(statsPath, "utf-8")) as {
      apps?: Record<string, InstallStatsEntry>;
    };
    return parsed.apps ?? {};
  } catch {
    return {};
  }
}

const ARCH_ORDER: Record<string, number> = {
  x86_64: 0,
  aarch64: 1,
};

function readBuildReports(websiteRoot: string): Record<string, AppBuildReport[]> {
  const provenancePath = path.join(websiteRoot, "src", "data", "provenance.json");
  if (!fs.existsSync(provenancePath)) {
    return {};
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(provenancePath, "utf-8")) as
      | {apps?: Record<string, unknown>}
      | Record<string, unknown>;
    const rawApps =
      parsed &&
      typeof parsed === "object" &&
      "apps" in parsed &&
      parsed.apps &&
      typeof parsed.apps === "object"
        ? (parsed.apps as Record<string, unknown>)
        : (parsed as Record<string, unknown>);
    const out: Record<string, AppBuildReport[]> = {};
    for (const [appId, entry] of Object.entries(rawApps)) {
      let reports: AppBuildReport[] = [];
      if (Array.isArray(entry)) {
        reports = entry.filter((r): r is AppBuildReport => Boolean(r && typeof r === "object"));
      } else if (entry && typeof entry === "object") {
        const obj = entry as Record<string, unknown>;
        if (Array.isArray(obj.reports)) {
          reports = obj.reports.filter((r): r is AppBuildReport => Boolean(r && typeof r === "object"));
        } else if (Array.isArray(obj.build_reports)) {
          reports = obj.build_reports.filter((r): r is AppBuildReport =>
            Boolean(r && typeof r === "object")
          );
        } else {
          const container =
            obj.arches && typeof obj.arches === "object" && !Array.isArray(obj.arches)
              ? (obj.arches as Record<string, unknown>)
              : obj;
          for (const [archKey, val] of Object.entries(container)) {
            if (val && typeof val === "object" && "ostree_commit" in val) {
              const rep = val as AppBuildReport;
              reports.push({...rep, arch: rep.arch || archKey});
            }
          }
        }
      }
      if (reports.length > 0) {
        reports.sort(
          (a, b) =>
            (ARCH_ORDER[a.arch] ?? 99) - (ARCH_ORDER[b.arch] ?? 99) ||
            a.arch.localeCompare(b.arch)
        );
        out[appId] = reports;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function readPublishedApps(websiteRoot: string): Record<string, string[]> | null {
  if (process.env.FLATPORT_INCLUDE_UNPUBLISHED === "1") {
    return null;
  }
  const provenancePath = path.join(websiteRoot, "src", "data", "provenance.json");
  if (!fs.existsSync(provenancePath)) {
    return null;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(provenancePath, "utf-8")) as {
      published_apps?: unknown;
    };
    const raw = parsed?.published_apps;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    const out: Record<string, string[]> = {};
    for (const [appId, arches] of Object.entries(raw as Record<string, unknown>)) {
      if (Array.isArray(arches)) {
        const clean = arches.filter((a): a is string => typeof a === "string" && a.trim().length > 0);
        if (clean.length > 0) {
          out[appId] = clean;
        }
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}

function readPublishedVersions(websiteRoot: string): Record<string, Record<string, string>> | null {
  if (process.env.FLATPORT_INCLUDE_UNPUBLISHED === "1") {
    return null;
  }
  const provenancePath = path.join(websiteRoot, "src", "data", "provenance.json");
  if (!fs.existsSync(provenancePath)) {
    return null;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(provenancePath, "utf-8")) as {
      published_versions?: unknown;
    };
    const raw = parsed?.published_versions;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    const out: Record<string, Record<string, string>> = {};
    for (const [appId, archMap] of Object.entries(raw as Record<string, unknown>)) {
      if (!archMap || typeof archMap !== "object" || Array.isArray(archMap)) continue;
      const clean: Record<string, string> = {};
      for (const [arch, ver] of Object.entries(archMap as Record<string, unknown>)) {
        if (typeof ver === "string" && ver.trim().length > 0) {
          clean[arch] = ver.trim();
        }
      }
      if (Object.keys(clean).length > 0) {
        out[appId] = clean;
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}

function reconcilePublishedReleases(
  appId: string,
  releases: CatalogRelease[],
  publishedVersionsMap: Record<string, Record<string, string>> | null,
  effectiveArches: string[],
  pinnedVersionsLog: string[]
): CatalogRelease[] {
  if (!publishedVersionsMap) {
    return releases;
  }
  const liveByArch = publishedVersionsMap[appId];
  if (!liveByArch) {
    return releases;
  }
  const relevantVersions = effectiveArches
    .map((arch) => liveByArch[arch])
    .filter((v): v is string => typeof v === "string" && v.length > 0);
  const liveVersions =
    relevantVersions.length > 0 ? relevantVersions : Object.values(liveByArch).filter(Boolean);
  if (liveVersions.length === 0) {
    return releases;
  }

  const indices = liveVersions.map((ver) => releases.findIndex((rel) => rel.version === ver));
  if (indices.every((idx) => idx >= 0)) {
    const startIdx = Math.max(...indices);
    if (startIdx > 0) {
      pinnedVersionsLog.push(
        `${appId} (git=${releases[0]?.version ?? "?"} -> live=${releases[startIdx]?.version ?? "?"})`
      );
      return releases.slice(startIdx);
    }
    return releases;
  }

  // Fallback if live OSTree version is absent from git metainfo <releases>:
  // never advertise an unbuilt newer git version.
  const primaryLiveVer =
    liveByArch.x86_64 ?? liveByArch.aarch64 ?? liveVersions[0] ?? "";
  if (!primaryLiveVer) {
    return releases;
  }
  const matchedIdx = releases.findIndex((rel) => rel.version === primaryLiveVer);
  if (matchedIdx >= 0) {
    if (matchedIdx > 0) {
      pinnedVersionsLog.push(
        `${appId} (git=${releases[0]?.version ?? "?"} -> live=${primaryLiveVer})`
      );
    }
    return releases.slice(matchedIdx);
  }
  pinnedVersionsLog.push(
    `${appId} (git=${releases[0]?.version ?? "?"} -> live=${primaryLiveVer} [unlisted in metainfo])`
  );
  return [{version: primaryLiveVer, date: "", notes: [], notes_i18n: {}}];
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function releaseIsoDate(dateStr: string | undefined, fallbackIso: string): string {
  if (!dateStr) return fallbackIso;
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00:00Z`;
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().replace(/\.\d{3}Z$/, "Z");
  }
  return fallbackIso;
}

function buildAtomFeed(apps: CatalogApp[], generatedAt: string): string {
  const sorted = [...apps].sort((a, b) => {
    const da = a.latest_release?.date ?? "";
    const db = b.latest_release?.date ?? "";
    if (da !== db) return db.localeCompare(da);
    return a.name.localeCompare(b.name);
  });

  const entries = sorted.map((app) => {
    const pageUrl = `${SITE_ORIGIN}/apps/${app.slug}`;
    const updated = releaseIsoDate(app.latest_release?.date, generatedAt);
    const versionSuffix = app.latest_release?.version ? ` v${app.latest_release.version}` : "";
    const title = `${app.name}${versionSuffix}`;
    const summary = app.summary || `${app.name} on Flatport`;
    return [
      "  <entry>",
      `    <id>${escapeXml(pageUrl)}</id>`,
      `    <title>${escapeXml(title)}</title>`,
      `    <link href="${escapeXml(pageUrl)}" rel="alternate" type="text/html"/>`,
      `    <updated>${escapeXml(updated)}</updated>`,
      app.developer
        ? `    <author><name>${escapeXml(app.developer)}</name></author>`
        : null,
      `    <summary>${escapeXml(summary)}</summary>`,
      "  </entry>",
    ]
      .filter(Boolean)
      .join("\n");
  });

  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    "  <title>Flatport Catalog</title>",
    "  <subtitle>Curated, patched, and hardware-verified Flatpak desktop apps</subtitle>",
    `  <id>${SITE_ORIGIN}/feed.xml</id>`,
    `  <icon>${SITE_ORIGIN}/repo.svg</icon>`,
    `  <link href="${SITE_ORIGIN}/feed.xml" rel="self" type="application/atom+xml"/>`,
    `  <link href="${SITE_ORIGIN}/" rel="alternate" type="text/html"/>`,
    `  <updated>${escapeXml(generatedAt)}</updated>`,
    ...entries,
    "</feed>",
    "",
  ].join("\n");
}

function buildUpdatesAtomFeed(apps: CatalogApp[], generatedAt: string): string {
  const sorted = [...apps]
    .sort((a, b) => {
      const da = a.latest_release?.date ?? "";
      const db = b.latest_release?.date ?? "";
      if (da !== db) return db.localeCompare(da);
      return b.name.toLowerCase().localeCompare(a.name.toLowerCase());
    })
    .slice(0, 30);

  const entries = sorted.map((app) => {
    const slug = app.slug.toLowerCase();
    const pageUrl = `${SITE_ORIGIN}/apps/${slug}`;
    const version = (app.latest_release?.version ?? "").trim();
    const updated = releaseIsoDate(app.latest_release?.date, generatedAt);
    const entryId = version ? `${pageUrl}#v${version}` : pageUrl;
    const versionSuffix = version ? ` v${version}` : "";
    const title = `${app.name}${versionSuffix}`;
    const summary = app.summary || `${app.name} on Flatport`;
    const notes = app.latest_release?.notes ?? [];

    const htmlParts: string[] = [];
    if (app.icon) {
      htmlParts.push(
        `<p><img src="${escapeXml(app.icon)}" alt="${escapeXml(app.name)}" width="48" height="48" /></p>`
      );
    }
    htmlParts.push(`<p>${escapeXml(summary)}</p>`);
    const listItems = notes
      .map((line) => line.replace(/^•\s*/, "").trim())
      .filter(Boolean)
      .map((line) => `<li>${escapeXml(line)}</li>`)
      .join("");
    if (listItems) {
      htmlParts.push(`<ul>${listItems}</ul>`);
    }
    const contentHtml = htmlParts.join("");

    return [
      "  <entry>",
      `    <id>${escapeXml(entryId)}</id>`,
      `    <title>${escapeXml(title)}</title>`,
      `    <link href="${escapeXml(pageUrl)}" rel="alternate" type="text/html"/>`,
      app.icon ? `    <link href="${escapeXml(app.icon)}" rel="icon"/>` : null,
      `    <updated>${escapeXml(updated)}</updated>`,
      app.developer
        ? `    <author><name>${escapeXml(app.developer)}</name></author>`
        : null,
      `    <summary>${escapeXml(summary)}</summary>`,
      `    <content type="html">${escapeXml(contentHtml)}</content>`,
      "  </entry>",
    ]
      .filter(Boolean)
      .join("\n");
  });

  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    "  <title>Flatport App Updates</title>",
    "  <subtitle>Latest 30 verified Flatpak app releases on Flatport</subtitle>",
    `  <id>${SITE_ORIGIN}/updates.xml</id>`,
    `  <icon>${SITE_ORIGIN}/repo.svg</icon>`,
    `  <link href="${SITE_ORIGIN}/updates.xml" rel="self" type="application/atom+xml"/>`,
    `  <link href="${SITE_ORIGIN}/" rel="alternate" type="text/html"/>`,
    `  <updated>${escapeXml(generatedAt)}</updated>`,
    ...entries,
    "</feed>",
    "",
  ].join("\n");
}

function buildLlmsTxt(apps: CatalogApp[]): string {
  const gold = apps.filter((a) => a.validation.badge === "gold").length;
  const silver = apps.filter((a) => a.validation.badge === "silver").length;
  const compatible = apps.filter((a) => a.validation.badge === "compatible").length;
  const sorted = [...apps].sort((a, b) => a.name.localeCompare(b.name));

  const lines: string[] = [
    "# Flatport",
    "",
    "> Curated, patched, and hardware-verified Flatpak desktop apps for Linux.",
    "",
    "## Repository",
    `- Website: ${SITE_ORIGIN}/`,
    `- OSTree Remote URL: ${REPO_URL}`,
    `- Repo Manifest (.flatpakrepo): ${REPO_MANIFEST_URL}`,
    `- Catalog JSON: ${SITE_ORIGIN}/catalog.json`,
    `- Atom Feed: ${SITE_ORIGIN}/feed.xml`,
    `- App Updates Feed: ${SITE_ORIGIN}/updates.xml`,
    `- Setup Command: flatpak remote-add --if-not-exists flatport ${REPO_MANIFEST_URL}`,
    "",
    "## Validation Tiers",
    `- Gold (${gold}): Native Wayland, strict privacy sandbox, no extra host permissions.`,
    `- Silver (${silver}): Native Wayland with specific audited system permissions.`,
    `- Compatible (${compatible}): Verified via X11 compatibility mode (XWayland) or specialized hardware access.`,
    "",
    `## Apps (${apps.length})`,
    ...sorted.map((app) => {
      const version = app.latest_release?.version ? ` v${app.latest_release.version}` : "";
      const tier = app.validation.tier_label;
      return `- [${app.name}${version}](${SITE_ORIGIN}/apps/${app.slug}) (\`${app.id}\`, ${tier}): ${app.summary} — Install ref: ${app.flatpakref_url}`;
    }),
    "",
  ];
  return lines.join("\n");
}

function readRepoGpgKey(publicDir: string): string {
  const repoManifestPath = path.join(publicDir, "repo.flatpakrepo");
  const raw = fs.readFileSync(repoManifestPath, "utf-8");
  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith("GPGKey=")) {
      const key = line.slice("GPGKey=".length).trim();
      if (key) return key;
    }
  }
  throw new Error(`Missing GPGKey= entry in ${repoManifestPath}`);
}

function buildFlatpakRef(title: string, appId: string, gpgKey: string): string {
  const safeTitle = (title || appId).replace(/[\r\n]+/g, " ").trim();
  return [
    "[Flatpak Ref]",
    `Title=${safeTitle}`,
    `Name=${appId}`,
    "Branch=stable",
    `Url=${REPO_URL}`,
    "SuggestRemoteName=flatport",
    `GPGKey=${gpgKey}`,
    `RuntimeRepo=${RUNTIME_REPO_URL}`,
    "IsRuntime=false",
    "",
  ].join("\n");
}

let cachedApps: CatalogApp[] | null = null;
let cachedAt = 0;

export function loadAllCatalogApps(copyMedia = false): CatalogApp[] {
  if (cachedApps && !copyMedia && Date.now() - cachedAt < 5_000) {
    return cachedApps;
  }

  const websiteRoot = resolveWebsiteRoot();
  const appsDir = resolveAppsDir();
  const publicDir = path.join(websiteRoot, "public");
  const mediaDir = path.join(publicDir, "media");
  const flatpakRefsDir = path.join(publicDir, "apps");
  const githubStarsMap = readGithubStars(publicDir);
  const installStatsMap = readInstallStats(publicDir);
  const buildReportsMap = readBuildReports(websiteRoot);
  const publishedAppsMap = readPublishedApps(websiteRoot);
  const publishedVersionsMap = readPublishedVersions(websiteRoot);
  const addedAtMap = readAddedAtMap(appsDir);
  const skippedUnpublished: string[] = [];
  const pinnedVersionsLog: string[] = [];
  let gpgKey = "";

  if (copyMedia) {
    gpgKey = readRepoGpgKey(publicDir);
    fs.mkdirSync(mediaDir, {recursive: true});
    for (const entry of fs.readdirSync(mediaDir, {withFileTypes: true})) {
      if (entry.name === "og") continue;
      fs.rmSync(path.join(mediaDir, entry.name), {recursive: true, force: true});
    }
    fs.rmSync(flatpakRefsDir, {recursive: true, force: true});
    fs.mkdirSync(flatpakRefsDir, {recursive: true});
  }

  const dirs = fs
    .readdirSync(appsDir, {withFileTypes: true})
    .filter((d) => d.isDirectory() && !d.name.startsWith("."))
    .map((d) => d.name)
    .sort();

  const apps: CatalogApp[] = [];

  for (const appId of dirs) {
    const appDir = path.join(appsDir, appId);
    const metaPath = path.join(appDir, "flatport.json");
    const metainfoPath = path.join(appDir, `${appId}.metainfo.xml`);
    if (!fs.existsSync(metaPath) || !fs.existsSync(metainfoPath)) {
      continue;
    }

    const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8")) as {
      id: string;
      packaging: "hosted" | "hosted-oci" | "extra-data";
      provenance?: string;
      arches: string[];
      runtime: string;
      build?: {manifest?: string};
      validation: {
        badge: TierBadgeId;
        wayland: "native" | "xwayland-required";
        sandbox: "strict" | "disclosed";
        disclosures?: string[];
        developer_approved?: {proof_url?: string; date?: string} | null;
        tested?: {version?: string; date?: string; environment?: string};
      };
      store?: {
        screenshots?: string[];
        keywords?: string[];
        videos?: Array<{
          hls_url?: string | null;
          webm_url?: string;
          poster_url?: string | null;
          width?: number | null;
          height?: number | null;
          duration?: number | null;
          webm_size_bytes?: number | null;
          captions?: Record<string, string>;
        }>;
        why_flatport?: string;
        why_flatport_i18n?: Record<string, string>;
        pricing?: {
          model?: string;
          free_tier?: boolean;
          headline?: {
            amount?: string | null;
            period?: string;
          } | null;
          plans?: Array<{
            name?: string;
            is_free?: boolean;
            amount?: string | null;
            prices?: Record<string, string>;
            period?: string | null;
            summary?: string | null;
            summary_i18n?: Record<string, string>;
          }>;
          url?: string | null;
        } | null;
        system_requirements?: {
          minimum?: {
            cpu?: string | null;
            cpu_cores?: number | null;
            apple_silicon?: string | null;
            ram?: string | null;
            ram_gb?: number | null;
            gpu?: string | null;
            vram_gb?: number | null;
            vulkan?: string | null;
            opengl?: string | null;
            storage?: string | null;
            storage_gb?: number | null;
          } | null;
          recommended?: {
            cpu?: string | null;
            cpu_cores?: number | null;
            apple_silicon?: string | null;
            ram?: string | null;
            ram_gb?: number | null;
            gpu?: string | null;
            vram_gb?: number | null;
            vulkan?: string | null;
            opengl?: string | null;
            storage?: string | null;
            storage_gb?: number | null;
          } | null;
          note?: string | null;
          note_i18n?: Record<string, string>;
        } | null;
      };
    };

    let effectiveArches = meta.arches;
    if (publishedAppsMap) {
      const publishedArches = publishedAppsMap[meta.id];
      if (!publishedArches || publishedArches.length === 0) {
        skippedUnpublished.push(meta.id);
        continue;
      }
      const publishedSet = new Set(publishedArches);
      effectiveArches = meta.arches.filter((arch) => publishedSet.has(arch));
      if (effectiveArches.length === 0) {
        skippedUnpublished.push(meta.id);
        continue;
      }
    }

    const manifestName = meta.build?.manifest ?? `${appId}.yml`;
    const networkAccess = manifestHasNetworkAccess(path.join(appDir, manifestName));
    const provenance = resolveProvenance(meta.provenance, meta.packaging);

    const info = parseMetainfo(metainfoPath);
    const desktopKw = parseDesktopKeywords(appDir, meta.id);
    const storeKeywords = Array.isArray(meta.store?.keywords)
      ? meta.store.keywords.filter((k): k is string => typeof k === "string" && Boolean(k.trim()))
      : [];
    const mergedKeywords = deduplicateKeywords([
      ...storeKeywords,
      ...info.keywords,
      ...desktopKw.keywords,
    ]);
    const mergedKeywordsI18n: Record<string, string[]> = {};
    for (const loc of new Set([
      ...Object.keys(info.keywords_i18n),
      ...Object.keys(desktopKw.keywords_i18n),
    ])) {
      const merged = deduplicateKeywords([
        ...(info.keywords_i18n[loc] ?? []),
        ...(desktopKw.keywords_i18n[loc] ?? []),
      ]);
      if (merged.length > 0) mergedKeywordsI18n[loc] = merged;
    }
    const licenseInfo = parseLicenseInfo(info.license, meta.id, appDir);
    const appMediaDir = path.join(mediaDir, appId);

    let iconPath: string | null = null;
    let iconDarkPath: string | null = null;
    let iconUrl: string | null = null;
    const bestIcon = pickBestIcon(appDir, appId);
    const bestDarkIcon = pickBestDarkIcon(appDir, appId);
    const iconAccent = extractIconAccent(appDir, bestIcon);
    if (bestIcon) {
      const ext = path.extname(bestIcon).toLowerCase();
      const hash = shortFileHash(bestIcon);
      const destName = `icon.${hash}${ext}`;
      iconPath = `/media/${appId}/${destName}`;
      iconUrl = `${SITE_ORIGIN}${iconPath}`;
      if (copyMedia) {
        fs.mkdirSync(appMediaDir, {recursive: true});
        fs.copyFileSync(bestIcon, path.join(appMediaDir, destName));
      }
    }
    if (bestDarkIcon) {
      const ext = path.extname(bestDarkIcon).toLowerCase();
      const hash = shortFileHash(bestDarkIcon);
      const destName = `icon-dark.${hash}${ext}`;
      iconDarkPath = `/media/${appId}/${destName}`;
      if (copyMedia) {
        fs.mkdirSync(appMediaDir, {recursive: true});
        fs.copyFileSync(bestDarkIcon, path.join(appMediaDir, destName));
      }
    }

    const includedApps = parseIncludedApps(
      appDir,
      meta.id,
      appMediaDir,
      iconPath,
      copyMedia
    );

    const shotsOut: CatalogScreenshot[] = [];
    const storeShots = meta.store?.screenshots ?? [];
    for (let i = 0; i < storeShots.length; i++) {
      const relShot = storeShots[i];
      const src = path.join(appDir, relShot);
      if (!fs.existsSync(src)) continue;
      const ext = path.extname(src).toLowerCase();
      const stem = path.basename(src, path.extname(src));
      const hash = shortFileHash(src);
      const hashedName = `${stem}.${hash}${ext}`;
      const shotPath = `/media/${appId}/screenshots/${hashedName}`;
      if (copyMedia) {
        const shotsDir = path.join(appMediaDir, "screenshots");
        fs.mkdirSync(shotsDir, {recursive: true});
        fs.copyFileSync(src, path.join(shotsDir, hashedName));
      }
      const dims = readImageDimensions(src);
      const [w, h] = dims ?? [null, null];
      shotsOut.push({
        path: shotPath,
        url: `${SITE_ORIGIN}${shotPath}`,
        width: w,
        height: h,
        retina: Boolean(w && w >= 2000),
        theme: info.themes[i] ?? null,
        captions: info.captions[i] ?? {},
      });
    }

    const videosOut: CatalogVideo[] = [];
    const rawStoreVideos = meta.store?.videos;
    if (Array.isArray(rawStoreVideos) && rawStoreVideos.length > 0) {
      for (const item of rawStoreVideos) {
        if (!item || typeof item !== "object") continue;
        const webmUrl = typeof item.webm_url === "string" ? item.webm_url.trim() : "";
        if (!webmUrl) continue;
        const caps: Record<string, string> = {};
        if (item.captions && typeof item.captions === "object") {
          for (const [k, v] of Object.entries(item.captions)) {
            if (typeof v === "string" && k.trim() && v.trim()) {
              caps[k.trim()] = v.trim();
            }
          }
        }
        const hlsUrl =
          typeof item.hls_url === "string" && item.hls_url.trim() ? item.hls_url.trim() : null;
        const posterUrl =
          typeof item.poster_url === "string" && item.poster_url.trim()
            ? item.poster_url.trim()
            : null;
        const width =
          typeof item.width === "number" && Number.isInteger(item.width) && item.width > 0
            ? item.width
            : null;
        const height =
          typeof item.height === "number" && Number.isInteger(item.height) && item.height > 0
            ? item.height
            : null;
        const duration =
          typeof item.duration === "number" && Number.isInteger(item.duration) && item.duration > 0
            ? item.duration
            : null;
        const webmSize =
          typeof item.webm_size_bytes === "number" &&
          Number.isInteger(item.webm_size_bytes) &&
          item.webm_size_bytes > 0
            ? item.webm_size_bytes
            : null;
        videosOut.push({
          hls_url: hlsUrl,
          webm_url: webmUrl,
          poster_url: posterUrl,
          width,
          height,
          duration,
          ...(webmSize !== null ? {webm_size_bytes: webmSize} : {}),
          captions: caps,
        });
      }
    } else if (info.videos.length > 0) {
      videosOut.push(...info.videos);
    }

    const badge = meta.validation.badge ?? "pending";
    const tierMeta = TIER_INFO[badge] ?? TIER_INFO.pending;
    const disclosures = meta.validation.disclosures ?? [];
    const rawDevApproved = meta.validation.developer_approved;
    const developerApproved: DeveloperApproval | null =
      rawDevApproved &&
      typeof rawDevApproved.proof_url === "string" &&
      rawDevApproved.proof_url.trim()
        ? {
            proof_url: rawDevApproved.proof_url.trim(),
            ...(typeof rawDevApproved.date === "string" && rawDevApproved.date.trim()
              ? {date: rawDevApproved.date.trim()}
              : {}),
          }
        : null;
    const whyFlatport =
      typeof meta.store?.why_flatport === "string" && meta.store.why_flatport.trim()
        ? meta.store.why_flatport.trim()
        : null;
    const rawWhyI18n = meta.store?.why_flatport_i18n;
    const whyFlatportI18n: Record<string, string> = {};
    if (rawWhyI18n && typeof rawWhyI18n === "object") {
      for (const [loc, val] of Object.entries(rawWhyI18n)) {
        if (typeof val === "string" && val.trim()) {
          whyFlatportI18n[loc] = val.trim();
        }
      }
    }

    const VALID_PRICING_MODELS = new Set<PricingModel>([
      "paid",
      "subscription",
      "freemium",
      "in-app-purchases",
    ]);
    const VALID_PRICING_PERIODS = new Set<PricingPeriod>([
      "month",
      "year",
      "one-time",
      "from-month",
      "from-year",
      "from-one-time",
      "varies",
    ]);
    const rawPricing = meta.store?.pricing;
    let pricing: CatalogPricing | null = null;
    if (
      rawPricing &&
      typeof rawPricing === "object" &&
      typeof rawPricing.model === "string" &&
      VALID_PRICING_MODELS.has(rawPricing.model as PricingModel)
    ) {
      const plans: CatalogPricingPlan[] = [];
      if (Array.isArray(rawPricing.plans)) {
        for (const p of rawPricing.plans) {
          if (!p || typeof p !== "object" || typeof p.name !== "string" || !p.name.trim()) {
            continue;
          }
          const summaryI18n: Record<string, string> = {};
          if (p.summary_i18n && typeof p.summary_i18n === "object") {
            for (const [loc, val] of Object.entries(p.summary_i18n)) {
              if (typeof val === "string" && val.trim()) {
                summaryI18n[loc] = val.trim();
              }
            }
          }
          const pricesMap: Record<string, string> = {};
          if (p.prices && typeof p.prices === "object") {
            for (const [curr, val] of Object.entries(p.prices)) {
              if (typeof val === "string" && val.trim()) {
                pricesMap[curr.toUpperCase()] = val.trim();
              }
            }
          }
          const period =
            typeof p.period === "string" && VALID_PRICING_PERIODS.has(p.period as PricingPeriod)
              ? (p.period as PricingPeriod)
              : null;
          plans.push({
            name: p.name.trim(),
            ...(p.is_free ? {is_free: true} : {}),
            ...(typeof p.amount === "string" && p.amount.trim() ? {amount: p.amount.trim()} : {}),
            ...(Object.keys(pricesMap).length > 0 ? {prices: pricesMap} : {}),
            ...(period ? {period} : {}),
            ...(typeof p.summary === "string" && p.summary.trim() ? {summary: p.summary.trim()} : {}),
            ...(Object.keys(summaryI18n).length > 0 ? {summary_i18n: summaryI18n} : {}),
          });
        }
      }
      const rawHeadline = rawPricing.headline;
      const headline: CatalogPricingHeadline | null =
        rawHeadline &&
        typeof rawHeadline === "object" &&
        typeof rawHeadline.period === "string" &&
        VALID_PRICING_PERIODS.has(rawHeadline.period as PricingPeriod)
          ? {
              ...(typeof rawHeadline.amount === "string" && rawHeadline.amount.trim()
                ? {amount: rawHeadline.amount.trim()}
                : {}),
              period: rawHeadline.period as PricingPeriod,
            }
          : null;
      pricing = {
        model: rawPricing.model as PricingModel,
        free_tier: Boolean(rawPricing.free_tier),
        ...(headline ? {headline} : {}),
        plans,
        ...(typeof rawPricing.url === "string" && rawPricing.url.trim()
          ? {url: rawPricing.url.trim()}
          : {}),
      };
    }

    const parseReqTier = (
      raw:
        | {
            cpu?: string | null;
            cpu_cores?: number | null;
            apple_silicon?: string | null;
            ram?: string | null;
            ram_gb?: number | null;
            gpu?: string | null;
            vram_gb?: number | null;
            vulkan?: string | null;
            opengl?: string | null;
            storage?: string | null;
            storage_gb?: number | null;
          }
        | null
        | undefined,
    ): SystemRequirementTier | null => {
      if (!raw || typeof raw !== "object") return null;
      const tier: SystemRequirementTier = {};
      if (typeof raw.cpu === "string" && raw.cpu.trim()) tier.cpu = raw.cpu.trim();
      if (typeof raw.cpu_cores === "number" && Number.isFinite(raw.cpu_cores) && raw.cpu_cores > 0) {
        tier.cpu_cores = raw.cpu_cores;
      }
      if (typeof raw.apple_silicon === "string" && raw.apple_silicon.trim()) {
        tier.apple_silicon = raw.apple_silicon.trim();
      }
      if (typeof raw.ram === "string" && raw.ram.trim()) tier.ram = raw.ram.trim();
      if (typeof raw.ram_gb === "number" && Number.isFinite(raw.ram_gb) && raw.ram_gb > 0) {
        tier.ram_gb = raw.ram_gb;
      }
      if (typeof raw.gpu === "string" && raw.gpu.trim()) tier.gpu = raw.gpu.trim();
      if (typeof raw.vram_gb === "number" && Number.isFinite(raw.vram_gb) && raw.vram_gb > 0) {
        tier.vram_gb = raw.vram_gb;
      }
      if (typeof raw.vulkan === "string" && raw.vulkan.trim()) tier.vulkan = raw.vulkan.trim();
      if (typeof raw.opengl === "string" && raw.opengl.trim()) tier.opengl = raw.opengl.trim();
      if (typeof raw.storage === "string" && raw.storage.trim()) tier.storage = raw.storage.trim();
      if (typeof raw.storage_gb === "number" && Number.isFinite(raw.storage_gb) && raw.storage_gb > 0) {
        tier.storage_gb = raw.storage_gb;
      }
      return Object.keys(tier).length > 0 ? tier : null;
    };

    const rawSysReq = meta.store?.system_requirements;
    let systemRequirements: CatalogSystemRequirements | null = null;
    if (rawSysReq && typeof rawSysReq === "object") {
      const minimum = parseReqTier(rawSysReq.minimum);
      const recommended = parseReqTier(rawSysReq.recommended);
      if (minimum || recommended) {
        const noteI18n: Record<string, string> = {};
        if (rawSysReq.note_i18n && typeof rawSysReq.note_i18n === "object") {
          for (const [loc, val] of Object.entries(rawSysReq.note_i18n)) {
            if (typeof val === "string" && val.trim()) {
              noteI18n[loc] = val.trim();
            }
          }
        }
        systemRequirements = {
          ...(minimum ? {minimum} : {}),
          ...(recommended ? {recommended} : {}),
          ...(typeof rawSysReq.note === "string" && rawSysReq.note.trim()
            ? {note: rawSysReq.note.trim()}
            : {}),
          ...(Object.keys(noteI18n).length > 0 ? {note_i18n: noteI18n} : {}),
        };
      }
    }

    const validation: CatalogValidation = {
      ...meta.validation,
      disclosures,
      developer_approved: developerApproved,
      tier_label: tierMeta.label,
      tier_summary: tierMeta.summary,
      disclosure_notes: disclosures.map(
        (code) =>
          DISCLOSURE_LABELS[code] ??
          code.replaceAll("-", " ").replace(/^\w/, (c) => c.toUpperCase())
      ),
    };

    const slug = meta.id.toLowerCase();
    const flatpakrefPath = `/apps/${slug}.flatpakref`;
    const flatpakrefUrl = `${SITE_ORIGIN}${flatpakrefPath}`;
    if (copyMedia) {
      fs.writeFileSync(
        path.join(flatpakRefsDir, `${slug}.flatpakref`),
        buildFlatpakRef(info.name, meta.id, gpgKey),
        "utf-8"
      );
    }

    const starEntry = githubStarsMap[meta.id];
    const githubStars = typeof starEntry?.stars === "number" ? starEntry.stars : null;
    const githubRepo = typeof starEntry?.repo === "string" ? starEntry.repo : null;
    const installEntry = installStatsMap[meta.id];
    const rawInstalls30d = installEntry?.installs_30d;
    const installs30d =
      typeof rawInstalls30d === "number" && Number.isFinite(rawInstalls30d) && rawInstalls30d > 0
        ? Math.floor(rawInstalls30d)
        : null;

    const buildReports = buildReportsMap[meta.id] ?? [];
    const primarySizeReport =
      buildReports.find(
        (r) => r.arch === "x86_64" && (r.installed_size != null || r.download_size != null)
      ) ??
      buildReports.find((r) => r.installed_size != null || r.download_size != null) ??
      null;
    const installedSize =
      typeof primarySizeReport?.installed_size === "number" &&
      Number.isFinite(primarySizeReport.installed_size) &&
      primarySizeReport.installed_size > 0
        ? primarySizeReport.installed_size
        : null;
    const downloadSize =
      typeof primarySizeReport?.download_size === "number" &&
      Number.isFinite(primarySizeReport.download_size) &&
      primarySizeReport.download_size > 0
        ? primarySizeReport.download_size
        : null;

    const liveReleases = reconcilePublishedReleases(
      meta.id,
      info.releases,
      publishedVersionsMap,
      effectiveArches,
      pinnedVersionsLog
    );

    apps.push({
      id: meta.id,
      slug,
      name: info.name,
      names: info.names,
      summary: info.summary,
      summaries: info.summaries,
      description: info.description,
      descriptions: info.descriptions,
      developer: info.developer,
      license: info.license,
      license_info: licenseInfo,
      categories: info.categories,
      ...(mergedKeywords.length > 0 ? {keywords: mergedKeywords} : {}),
      ...(Object.keys(mergedKeywordsI18n).length > 0 ? {keywords_i18n: mergedKeywordsI18n} : {}),
      urls: info.urls,
      packaging: meta.packaging,
      provenance,
      network_access: networkAccess,
      arches: effectiveArches,
      runtime: meta.runtime,
      languages: info.languages,
      github_stars: githubStars,
      github_repo: githubRepo,
      installs_30d: installs30d,
      why_flatport: whyFlatport,
      ...(Object.keys(whyFlatportI18n).length > 0 ? {why_flatport_i18n: whyFlatportI18n} : {}),
      ...(pricing ? {pricing} : {}),
      ...(systemRequirements ? {system_requirements: systemRequirements} : {}),
      ...(info.content_rating ? {content_rating: info.content_rating} : {}),
      ...(info.input_support ? {input_support: info.input_support} : {}),
      validation,
      icon: iconUrl,
      icon_path: iconPath,
      ...(iconDarkPath ? {icon_dark_path: iconDarkPath} : {}),
      ...(iconAccent ? {icon_accent: iconAccent} : {}),
      flatpakref_path: flatpakrefPath,
      flatpakref_url: flatpakrefUrl,
      screenshots: shotsOut,
      videos: videosOut,
      included_apps: includedApps,
      latest_release: liveReleases[0] ?? null,
      releases: liveReleases,
      ...(addedAtMap[meta.id] ? {added_at: addedAtMap[meta.id]} : {}),
      ...(computeMaintenanceActivity(liveReleases)
        ? {maintenance: computeMaintenanceActivity(liveReleases)}
        : {}),
      ...(installedSize !== null ? {installed_size: installedSize} : {}),
      ...(downloadSize !== null ? {download_size: downloadSize} : {}),
      ...(buildReports.length > 0 ? {build_reports: buildReports} : {}),
    });
  }

  cachedApps = apps;
  cachedAt = Date.now();

  if (copyMedia && skippedUnpublished.length > 0) {
    console.log(
      `[flatport] Skipped ${skippedUnpublished.length} unpublished app(s) not yet in OSTree repo: ${skippedUnpublished.join(", ")}`
    );
  }
  if (copyMedia && pinnedVersionsLog.length > 0) {
    console.log(
      `[flatport] Pinned ${pinnedVersionsLog.length} app(s) to live OSTree repo version(s): ${pinnedVersionsLog.join(", ")}`
    );
  }

  if (copyMedia) {
    const generatedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
    const publicPayload = {
      generated_at: generatedAt,
      count: apps.length,
      repo_url: REPO_URL,
      repo_manifest_url: REPO_MANIFEST_URL,
      apps,
    };
    fs.writeFileSync(
      path.join(publicDir, "catalog.json"),
      JSON.stringify(publicPayload, null, 2) + "\n",
      "utf-8"
    );
    fs.writeFileSync(
      path.join(publicDir, "feed.xml"),
      buildAtomFeed(apps, generatedAt),
      "utf-8"
    );
    fs.writeFileSync(
      path.join(publicDir, "updates.xml"),
      buildUpdatesAtomFeed(apps, generatedAt),
      "utf-8"
    );
    fs.writeFileSync(
      path.join(publicDir, "llms.txt"),
      buildLlmsTxt(apps),
      "utf-8"
    );
  }

  return apps;
}

export function getPrerenderSortPaths(): string[] {
  const index = buildCatalogIndex();
  const paths: string[] = [];
  for (const sort of SORT_SLUGS) {
    paths.push(`/browse/${sort}`);
  }
  for (const tier of CATALOG_TIER_SLUGS) {
    for (const sort of SORT_SLUGS) {
      paths.push(`/tiers/${tier}/sort/${sort}`);
    }
  }
  for (const cat of index.categories) {
    const slug = toCategorySlug(cat);
    for (const sort of SORT_SLUGS) {
      paths.push(`/categories/${slug}/sort/${sort}`);
    }
    for (const tier of CATALOG_TIER_SLUGS) {
      for (const sort of SORT_SLUGS) {
        paths.push(`/categories/${slug}/${tier}/sort/${sort}`);
      }
    }
  }
  return paths;
}

export function syncCatalogAssets(): void {
  const apps = loadAllCatalogApps(true);
  console.log(`[flatport] Synced ${apps.length} catalog apps directly from ../apps/`);
}

export function buildCatalogIndex(): CatalogIndexPayload {
  const apps = loadAllCatalogApps(false);
  const stats: CatalogStats = {
    total: apps.length,
    gold: apps.filter((a) => a.validation.badge === "gold").length,
    silver: apps.filter((a) => a.validation.badge === "silver").length,
    compatible: apps.filter((a) => a.validation.badge === "compatible").length,
    arm64: apps.filter((a) => a.arches.includes("aarch64")).length,
  };

  const catCounts = new Map<string, number>();
  const summaries: CatalogAppSummary[] = apps.map((app) => {
    const category = getPrimaryCategory(app.categories);
    const devName = app.developer || app.id;
    catCounts.set(category, (catCounts.get(category) ?? 0) + 1);
    return {
      id: app.id,
      slug: app.slug,
      name: app.name,
      names: app.names,
      summary: app.summary,
      summaries: app.summaries,
      developer: devName,
      publisher_slug: slugifyPublisher(devName),
      category,
      ...(app.keywords && app.keywords.length > 0 ? {keywords: app.keywords} : {}),
      ...(app.keywords_i18n && Object.keys(app.keywords_i18n).length > 0
        ? {keywords_i18n: app.keywords_i18n}
        : {}),
      arches: app.arches,
      languages: app.languages,
      github_stars: app.github_stars,
      github_repo: app.github_repo,
      installs_30d: app.installs_30d ?? null,
      badge: app.validation.badge,
      developer_approved: Boolean(app.validation.developer_approved),
      provenance: app.provenance,
      network_access: app.network_access,
      icon_path: app.icon_path,
      ...(app.icon_dark_path ? {icon_dark_path: app.icon_dark_path} : {}),
      ...(app.icon_accent ? {icon_accent: app.icon_accent} : {}),
      included_apps_count: app.included_apps.length,
      ...(app.pricing ? {pricing: app.pricing} : {}),
      latest_version: app.latest_release?.version ?? null,
      latest_release_date: app.latest_release?.date || null,
      ...(app.added_at ? {added_at: app.added_at} : {}),
      ...(app.maintenance ? {maintenance: app.maintenance} : {}),
    };
  });

  const categories = [...catCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name]) => name);

  return {
    generated_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    repo_url: REPO_URL,
    repo_manifest_url: REPO_MANIFEST_URL,
    stats,
    categories,
    apps: summaries,
  };
}

const BROAD_APPSTREAM_CATEGORIES = new Set([
  "Network",
  "Office",
  "AudioVideo",
  "Graphics",
  "Development",
  "Utility",
  "System",
  "Education",
]);

const TIER_RANK: Record<TierBadgeId, number> = {
  gold: 3,
  silver: 2,
  compatible: 1,
  pending: 0,
};

function toAppSummary(app: CatalogApp): CatalogAppSummary {
  const devName = app.developer || app.id;
  return {
    id: app.id,
    slug: app.slug,
    name: app.name,
    names: app.names,
    summary: app.summary,
    summaries: app.summaries,
    developer: devName,
    publisher_slug: slugifyPublisher(devName),
    category: getPrimaryCategory(app.categories),
    ...(app.keywords && app.keywords.length > 0 ? {keywords: app.keywords} : {}),
    ...(app.keywords_i18n && Object.keys(app.keywords_i18n).length > 0
      ? {keywords_i18n: app.keywords_i18n}
      : {}),
    arches: app.arches,
    languages: app.languages,
    github_stars: app.github_stars,
    github_repo: app.github_repo,
    installs_30d: app.installs_30d ?? null,
    badge: app.validation.badge,
    developer_approved: Boolean(app.validation.developer_approved),
    provenance: app.provenance,
    network_access: app.network_access,
    icon_path: app.icon_path,
    ...(app.icon_dark_path ? {icon_dark_path: app.icon_dark_path} : {}),
    ...(app.icon_accent ? {icon_accent: app.icon_accent} : {}),
    included_apps_count: app.included_apps.length,
    ...(app.pricing ? {pricing: app.pricing} : {}),
    latest_version: app.latest_release?.version ?? null,
    latest_release_date: app.latest_release?.date || null,
    ...(app.added_at ? {added_at: app.added_at} : {}),
    ...(app.maintenance ? {maintenance: app.maintenance} : {}),
  };
}

export function findCatalogApp(appId: string): {
  app: CatalogApp;
  publisherSlug: string;
  siblingApps: CatalogAppSummary[];
  similarApps: CatalogAppSummary[];
} | null {
  const all = loadAllCatalogApps(false);
  const needle = appId.toLowerCase();
  const app = all.find((a) => a.id.toLowerCase() === needle);
  if (!app) return null;
  const pubSlug = slugifyPublisher(app.developer || app.id);
  const siblingApps: CatalogAppSummary[] = all
    .filter((other) => other.id !== app.id && slugifyPublisher(other.developer || other.id) === pubSlug)
    .map(toAppSummary)
    .sort((a, b) => a.name.localeCompare(b.name));

  const siblingIds = new Set(siblingApps.map((s) => s.id));
  const appCategories = new Set(app.categories);
  const appPrimaryCategory = getPrimaryCategory(app.categories);

  const similarApps: CatalogAppSummary[] = all
    .filter((other) => other.id !== app.id && !siblingIds.has(other.id))
    .map((other) => {
      let categoryScore = 0;
      for (const cat of other.categories) {
        if (appCategories.has(cat)) {
          categoryScore += BROAD_APPSTREAM_CATEGORIES.has(cat) ? 1 : 3;
        }
      }
      const primaryMatch = getPrimaryCategory(other.categories) === appPrimaryCategory ? 1 : 0;
      return {other, categoryScore, primaryMatch};
    })
    .sort((a, b) => {
      if (b.categoryScore !== a.categoryScore) return b.categoryScore - a.categoryScore;
      if (b.primaryMatch !== a.primaryMatch) return b.primaryMatch - a.primaryMatch;
      const tierDiff = TIER_RANK[b.other.validation.badge] - TIER_RANK[a.other.validation.badge];
      if (tierDiff !== 0) return tierDiff;
      const starDiff = (b.other.github_stars ?? -1) - (a.other.github_stars ?? -1);
      if (starDiff !== 0) return starDiff;
      return a.other.name.localeCompare(b.other.name);
    })
    .slice(0, 3)
    .map(({other}) => toAppSummary(other));

  return {app, publisherSlug: pubSlug, siblingApps, similarApps};
}

export function buildPublishersList(): PublisherSummary[] {
  const all = loadAllCatalogApps(false);
  const groups = new Map<string, CatalogApp[]>();
  for (const app of all) {
    const devName = app.developer || app.id;
    const slug = slugifyPublisher(devName);
    const list = groups.get(slug) ?? [];
    list.push(app);
    groups.set(slug, list);
  }

  const summaries: PublisherSummary[] = [];
  for (const [slug, group] of groups.entries()) {
    const name = group[0].developer || group[0].id;
    const cats = [...new Set(group.map((a) => getPrimaryCategory(a.categories)))];
    const iconApps = group.filter((a) => Boolean(a.icon_path)).slice(0, 4);
    summaries.push({
      slug,
      name,
      appCount: group.length,
      goldCount: group.filter((a) => a.validation.badge === "gold").length,
      silverCount: group.filter((a) => a.validation.badge === "silver").length,
      compatibleCount: group.filter((a) => a.validation.badge === "compatible").length,
      arm64Count: group.filter((a) => a.arches.includes("aarch64")).length,
      icons: iconApps.map((a) => a.icon_path as string),
      darkIcons: iconApps.map((a) => a.icon_dark_path ?? null),
      categories: cats,
    });
  }

  return summaries.sort((a, b) => b.appCount - a.appCount || a.name.localeCompare(b.name));
}

export function findCatalogPublisher(slug: string): PublisherDetail | null {
  const all = loadAllCatalogApps(false);
  const group = all.filter((a) => slugifyPublisher(a.developer || a.id) === slug);
  if (group.length === 0) return null;

  const name = group[0].developer || group[0].id;
  const apps: CatalogAppSummary[] = group
    .map((app) => ({
      id: app.id,
      slug: app.slug,
      name: app.name,
      names: app.names,
      summary: app.summary,
      summaries: app.summaries,
      developer: app.developer || app.id,
      publisher_slug: slug,
      category: getPrimaryCategory(app.categories),
      arches: app.arches,
      languages: app.languages,
      github_stars: app.github_stars,
      github_repo: app.github_repo,
      installs_30d: app.installs_30d ?? null,
      badge: app.validation.badge,
      developer_approved: Boolean(app.validation.developer_approved),
      provenance: app.provenance,
      network_access: app.network_access,
      icon_path: app.icon_path,
      ...(app.icon_dark_path ? {icon_dark_path: app.icon_dark_path} : {}),
      ...(app.icon_accent ? {icon_accent: app.icon_accent} : {}),
      included_apps_count: app.included_apps.length,
      ...(app.pricing ? {pricing: app.pricing} : {}),
      latest_version: app.latest_release?.version ?? null,
      latest_release_date: app.latest_release?.date || null,
      ...(app.added_at ? {added_at: app.added_at} : {}),
      ...(app.maintenance ? {maintenance: app.maintenance} : {}),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Only show a shared publisher website when there's a single app or all share the same homepage host
  const homepages = group.map((a) => a.urls.homepage).filter((u): u is string => Boolean(u));
  let website: string | null = null;
  if (homepages.length === 1) {
    website = homepages[0];
  } else if (homepages.length > 1) {
    try {
      const hosts = new Set(homepages.map((u) => new URL(u).hostname));
      if (hosts.size === 1) {
        website = new URL(homepages[0]).origin;
      }
    } catch {
      website = null;
    }
  }

  const iconApps = group.filter((a) => Boolean(a.icon_path)).slice(0, 4);
  return {
    slug,
    name,
    appCount: group.length,
    goldCount: group.filter((a) => a.validation.badge === "gold").length,
    silverCount: group.filter((a) => a.validation.badge === "silver").length,
    compatibleCount: group.filter((a) => a.validation.badge === "compatible").length,
    arm64Count: group.filter((a) => a.arches.includes("aarch64")).length,
    icons: iconApps.map((a) => a.icon_path as string),
    darkIcons: iconApps.map((a) => a.icon_dark_path ?? null),
    categories: [...new Set(apps.map((a) => a.category))],
    apps,
    website,
  };
}
