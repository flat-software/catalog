import rawCatalog from "./catalog.json";

export type TierBadgeId = "gold" | "silver" | "compatible" | "pending";

export interface CatalogScreenshot {
  path: string;
  url: string;
  width: number | null;
  height: number | null;
  retina: boolean;
  captions: Record<string, string>;
}

export interface CatalogRelease {
  version: string;
  date: string;
  notes: string[];
}

export interface CatalogValidation {
  badge: TierBadgeId;
  wayland: "native" | "xwayland-required";
  sandbox: "strict" | "disclosed";
  disclosures: string[];
  tested?: {
    version?: string;
    date?: string;
    environment?: string;
  };
  tier_label: string;
  tier_summary: string;
  disclosure_notes: string[];
}

export interface CatalogApp {
  id: string;
  name: string;
  names: Record<string, string>;
  summary: string;
  summaries: Record<string, string>;
  description: string[];
  descriptions: Record<string, string[]>;
  developer: string;
  license: string;
  categories: string[];
  urls: Record<string, string>;
  packaging: "hosted" | "hosted-oci" | "extra-data";
  arches: string[];
  runtime: string;
  validation: CatalogValidation;
  icon: string | null;
  icon_path: string | null;
  screenshots: CatalogScreenshot[];
  latest_release: CatalogRelease | null;
  releases: CatalogRelease[];
}

export interface CatalogData {
  generated_at: string;
  count: number;
  repo_url: string;
  repo_manifest_url: string;
  apps: CatalogApp[];
}

export const catalog = rawCatalog as CatalogData;

const CATEGORY_MAP: Record<string, string> = {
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
};

export function getPrimaryCategory(app: CatalogApp): string {
  for (const cat of app.categories) {
    if (CATEGORY_MAP[cat]) {
      return CATEGORY_MAP[cat];
    }
  }
  return app.categories[0] ?? "Desktop Apps";
}

export function getAllCategories(): string[] {
  const counts = new Map<string, number>();
  for (const app of catalog.apps) {
    const label = getPrimaryCategory(app);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name]) => name);
}

export function getAppById(id: string): CatalogApp | undefined {
  return catalog.apps.find((app) => app.id === id);
}

export function getCatalogStats() {
  const gold = catalog.apps.filter((a) => a.validation.badge === "gold").length;
  const silver = catalog.apps.filter((a) => a.validation.badge === "silver").length;
  const compatible = catalog.apps.filter((a) => a.validation.badge === "compatible").length;
  const arm64 = catalog.apps.filter((a) => a.arches.includes("aarch64")).length;
  return {
    total: catalog.apps.length,
    gold,
    silver,
    compatible,
    arm64,
  };
}

export const LANG_LABELS: Record<string, string> = {
  en: "English",
  fr: "Français",
  de: "Deutsch",
  es: "Español",
  ja: "日本語",
  "zh-Hans": "中文",
};
