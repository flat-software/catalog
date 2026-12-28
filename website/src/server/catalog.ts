import {XMLParser} from "fast-xml-parser";
import fs from "node:fs";
import path from "node:path";
import {
  type CatalogApp,
  type CatalogAppSummary,
  type CatalogIndexPayload,
  type CatalogRelease,
  type CatalogScreenshot,
  type CatalogStats,
  type CatalogValidation,
  getPrimaryCategory,
  REPO_MANIFEST_URL,
  REPO_URL,
  SITE_ORIGIN,
  type TierBadgeId,
} from "../data/types.ts";

const TIER_INFO: Record<TierBadgeId, {label: string; summary: string}> = {
  gold: {
    label: "Gold",
    summary: "Works seamlessly out of the box with our tightest privacy sandbox.",
  },
  silver: {
    label: "Silver",
    summary: "Works great natively, with specific reviewed system permissions.",
  },
  compatible: {
    label: "Compatible",
    summary: "Tested and works reliably using compatibility mode.",
  },
  pending: {
    label: "Pending",
    summary: "Newly packaged; awaiting hands-on verification.",
  },
};

const DISCLOSURE_LABELS: Record<string, string> = {
  "secret-service-keyring": "Saves login credentials in your system keychain",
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
};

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

function pickBestIcon(appDir: string): string | null {
  const files = walkFiles(path.join(appDir, "icons"));
  const svgs = files.filter(
    (f) => f.toLowerCase().endsWith(".svg") && !path.basename(f).toLowerCase().includes("symbolic")
  );
  if (svgs.length > 0) return svgs[0];
  const pngs = files.filter(
    (f) => f.toLowerCase().endsWith(".png") && !path.basename(f).toLowerCase().includes("symbolic")
  );
  if (pngs.length === 0) return null;
  let best = pngs[0];
  let bestScore = 0;
  for (const p of pngs) {
    const dims = readImageDimensions(p);
    const score = dims ? Math.min(dims[0], dims[1]) : 0;
    if (score >= bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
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
  const releases: CatalogRelease[] = [];
  const captionsByIndex: Array<Record<string, string>> = [];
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
        const caps: Record<string, string> = {};
        for (const sChild of nodeChildren(sk, "screenshot")) {
          if (nodeTag(sChild) === "caption") {
            const lang = nodeAttrs(sChild)["@_xml:lang"] ?? "en";
            const txt = nodeText(nodeChildren(sChild, "caption"));
            if (txt) caps[lang] = txt;
          }
        }
        captionsByIndex.push(caps);
      }
    } else if (tag === "releases") {
      for (const rk of kids) {
        if (nodeTag(rk) !== "release") continue;
        if (releases.length >= 10) break;
        const rattrs = nodeAttrs(rk);
        const notes: string[] = [];
        for (const rChild of nodeChildren(rk, "release")) {
          if (nodeTag(rChild) !== "description") continue;
          for (const rd of nodeChildren(rChild, "description")) {
            const rdTag = nodeTag(rd);
            if (rdTag === "p") {
              const txt = nodeText(nodeChildren(rd, "p"));
              if (txt) notes.push(txt);
            } else if (rdTag === "ul") {
              for (const li of nodeChildren(rd, "ul")) {
                if (nodeTag(li) === "li") {
                  const txt = nodeText(nodeChildren(li, "li"));
                  if (txt) notes.push(`• ${txt}`);
                }
              }
            }
          }
        }
        releases.push({
          version: rattrs["@_version"] ?? "",
          date: rattrs["@_date"] ?? "",
          notes,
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
    releases,
    captions: captionsByIndex,
  };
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

  if (copyMedia) {
    fs.rmSync(mediaDir, {recursive: true, force: true});
    fs.mkdirSync(mediaDir, {recursive: true});
  }

  const dirs = fs
    .readdirSync(appsDir, {withFileTypes: true})
    .filter((d) => d.isDirectory() && !d.name.startsWith("."))
    .map((d) => d.name)
    .sort();

  const apps: CatalogApp[] = [];

  for (const appId of dirs) {
    const appDir = path.join(appsDir, appId);
    const metaPath = path.join(appDir, "flatsoftware.json");
    const metainfoPath = path.join(appDir, `${appId}.metainfo.xml`);
    if (!fs.existsSync(metaPath) || !fs.existsSync(metainfoPath)) {
      continue;
    }

    const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8")) as {
      id: string;
      packaging: "hosted" | "hosted-oci" | "extra-data";
      arches: string[];
      runtime: string;
      validation: {
        badge: TierBadgeId;
        wayland: "native" | "xwayland-required";
        sandbox: "strict" | "disclosed";
        disclosures?: string[];
        tested?: {version?: string; date?: string; environment?: string};
      };
      store?: {screenshots?: string[]};
    };

    const info = parseMetainfo(metainfoPath);
    const appMediaDir = path.join(mediaDir, appId);

    let iconPath: string | null = null;
    let iconUrl: string | null = null;
    const bestIcon = pickBestIcon(appDir);
    if (bestIcon) {
      const ext = path.extname(bestIcon).toLowerCase();
      const destName = `icon${ext}`;
      iconPath = `/media/${appId}/${destName}`;
      iconUrl = `${SITE_ORIGIN}${iconPath}`;
      if (copyMedia) {
        fs.mkdirSync(appMediaDir, {recursive: true});
        fs.copyFileSync(bestIcon, path.join(appMediaDir, destName));
      }
    }

    const shotsOut: CatalogScreenshot[] = [];
    const storeShots = meta.store?.screenshots ?? [];
    for (let i = 0; i < storeShots.length; i++) {
      const relShot = storeShots[i];
      const src = path.join(appDir, relShot);
      if (!fs.existsSync(src)) continue;
      const baseName = path.basename(src);
      const shotPath = `/media/${appId}/screenshots/${baseName}`;
      if (copyMedia) {
        const shotsDir = path.join(appMediaDir, "screenshots");
        fs.mkdirSync(shotsDir, {recursive: true});
        fs.copyFileSync(src, path.join(shotsDir, baseName));
      }
      const dims = readImageDimensions(src);
      const [w, h] = dims ?? [null, null];
      shotsOut.push({
        path: shotPath,
        url: `${SITE_ORIGIN}${shotPath}`,
        width: w,
        height: h,
        retina: Boolean(w && w >= 2000),
        captions: info.captions[i] ?? {},
      });
    }

    const badge = meta.validation.badge ?? "pending";
    const tierMeta = TIER_INFO[badge] ?? TIER_INFO.pending;
    const disclosures = meta.validation.disclosures ?? [];
    const validation: CatalogValidation = {
      ...meta.validation,
      disclosures,
      tier_label: tierMeta.label,
      tier_summary: tierMeta.summary,
      disclosure_notes: disclosures.map(
        (code) =>
          DISCLOSURE_LABELS[code] ??
          code.replaceAll("-", " ").replace(/^\w/, (c) => c.toUpperCase())
      ),
    };

    apps.push({
      id: meta.id,
      name: info.name,
      names: info.names,
      summary: info.summary,
      summaries: info.summaries,
      description: info.description,
      descriptions: info.descriptions,
      developer: info.developer,
      license: info.license,
      categories: info.categories,
      urls: info.urls,
      packaging: meta.packaging,
      arches: meta.arches,
      runtime: meta.runtime,
      validation,
      icon: iconUrl,
      icon_path: iconPath,
      screenshots: shotsOut,
      latest_release: info.releases[0] ?? null,
      releases: info.releases,
    });
  }

  cachedApps = apps;
  cachedAt = Date.now();

  if (copyMedia) {
    const publicPayload = {
      generated_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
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
  }

  return apps;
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
    catCounts.set(category, (catCounts.get(category) ?? 0) + 1);
    return {
      id: app.id,
      name: app.name,
      summary: app.summary,
      summaries: app.summaries,
      developer: app.developer,
      category,
      arches: app.arches,
      badge: app.validation.badge,
      icon_path: app.icon_path,
      latest_version: app.latest_release?.version ?? null,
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

export function findCatalogApp(appId: string): CatalogApp | null {
  return loadAllCatalogApps(false).find((a) => a.id === appId) ?? null;
}
