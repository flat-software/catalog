export type TierBadgeId = "gold" | "silver" | "compatible" | "pending";

export type AppProvenance = "source" | "repackaged" | "extra-data";

export interface CatalogScreenshot {
  path: string;
  url: string;
  width: number | null;
  height: number | null;
  retina: boolean;
  theme?: "light" | "dark" | null;
  captions: Record<string, string>;
}

export interface CatalogRelease {
  version: string;
  date: string;
  notes: string[];
}

export interface CatalogLicenseInfo {
  raw: string;
  label: string;
  isProprietary: boolean;
  url: string | null;
  text: string | null;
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
  license_info: CatalogLicenseInfo;
  categories: string[];
  urls: Record<string, string>;
  packaging: "hosted" | "hosted-oci" | "extra-data";
  provenance: AppProvenance;
  network_access: boolean;
  arches: string[];
  runtime: string;
  validation: CatalogValidation;
  icon: string | null;
  icon_path: string | null;
  flatpakref_path: string;
  flatpakref_url: string;
  screenshots: CatalogScreenshot[];
  latest_release: CatalogRelease | null;
  releases: CatalogRelease[];
}

export interface CatalogAppSummary {
  id: string;
  name: string;
  summary: string;
  summaries: Record<string, string>;
  developer: string;
  publisher_slug: string;
  category: string;
  arches: string[];
  badge: TierBadgeId;
  provenance: AppProvenance;
  network_access: boolean;
  icon_path: string | null;
  latest_version: string | null;
}

export interface PublisherSummary {
  slug: string;
  name: string;
  appCount: number;
  goldCount: number;
  silverCount: number;
  compatibleCount: number;
  arm64Count: number;
  icons: string[];
  categories: string[];
}

export interface PublisherDetail extends PublisherSummary {
  apps: CatalogAppSummary[];
  website: string | null;
}

export function slugifyPublisher(name: string): string {
  return (
    name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "publisher"
  );
}

export interface CatalogStats {
  total: number;
  gold: number;
  silver: number;
  compatible: number;
  arm64: number;
}

export interface CatalogIndexPayload {
  generated_at: string;
  repo_url: string;
  repo_manifest_url: string;
  stats: CatalogStats;
  categories: string[];
  apps: CatalogAppSummary[];
}

export const SITE_ORIGIN = "https://flatport.org";
export const REPO_URL = "https://dl.flatport.org/repo/";
export const REPO_MANIFEST_URL = `${SITE_ORIGIN}/repo.flatpakrepo`;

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

export function getPrimaryCategory(categories: string[]): string {
  for (const cat of categories) {
    if (CATEGORY_MAP[cat]) {
      return CATEGORY_MAP[cat];
    }
  }
  return categories[0] ?? "Desktop Apps";
}

export const LANG_LABELS: Record<string, string> = {
  en: "English",
  fr: "Français",
  de: "Deutsch",
  es: "Español",
  ja: "日本語",
  "zh-Hans": "中文",
};
