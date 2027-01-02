export type TierBadgeId = "gold" | "silver" | "compatible" | "pending";

export type MaintenanceTier =
  | "very-active"
  | "active"
  | "steady"
  | "infrequent"
  | "inactive";

export interface MaintenanceActivity {
  tier: MaintenanceTier;
  last_release_date: string;
  days_since_last: number;
  releases_30d: number;
  releases_90d: number;
  releases_365d: number;
  total_releases: number;
}

export type AppProvenance = "source" | "repackaged" | "extra-data";

export type PricingModel = "paid" | "subscription" | "freemium" | "in-app-purchases";

export type PricingPeriod =
  | "month"
  | "year"
  | "one-time"
  | "from-month"
  | "from-year"
  | "from-one-time"
  | "varies";

export interface CatalogPricingHeadline {
  amount?: string | null;
  period: PricingPeriod;
}

export interface CatalogPricingPlan {
  name: string;
  is_free?: boolean;
  amount?: string | null;
  prices?: Record<string, string>;
  period?: PricingPeriod | null;
  summary?: string | null;
  summary_i18n?: Record<string, string>;
}

export interface CatalogPricing {
  model: PricingModel;
  free_tier: boolean;
  headline?: CatalogPricingHeadline | null;
  plans: CatalogPricingPlan[];
  url?: string | null;
}

export interface CatalogScreenshot {
  path: string;
  url: string;
  width: number | null;
  height: number | null;
  retina: boolean;
  theme?: "light" | "dark" | null;
  captions: Record<string, string>;
}

export interface CatalogVideo {
  hls_url?: string | null;
  webm_url: string;
  poster_url?: string | null;
  width: number | null;
  height: number | null;
  duration?: number | null;
  webm_size_bytes?: number | null;
  captions: Record<string, string>;
}

export interface CatalogRelease {
  version: string;
  date: string;
  notes: string[];
  notes_i18n?: Record<string, string[]>;
}

export interface CatalogLicenseInfo {
  raw: string;
  label: string;
  isProprietary: boolean;
  url: string | null;
  text: string | null;
}

export interface DeveloperApproval {
  proof_url: string;
  date?: string;
}

export interface CatalogValidation {
  badge: TierBadgeId;
  wayland: "native" | "xwayland-required";
  sandbox: "strict" | "disclosed";
  disclosures: string[];
  developer_approved?: DeveloperApproval | null;
  tested?: {
    version?: string;
    date?: string;
    environment?: string;
  };
  tier_label: string;
  tier_summary: string;
  disclosure_notes: string[];
}

export interface IncludedApp {
  id: string;
  name: string;
  names: Record<string, string>;
  summary: string;
  summaries: Record<string, string>;
  icon_path: string;
}

export interface AppBuildReport {
  arch: string; // "x86_64" | "aarch64"
  ostree_commit: string;
  checked_at: string;
  runtime: string;
  runtime_eol: boolean;
  electron_version: string | null;
  electron_eol: boolean;
  network_access: boolean;
  unstripped_updaters: string[];
  warnings: string[];
  errors: string[];
  passed: boolean;
  audit_url: string;
  sbom_url: string;
  attestations_url: string;
  installed_size?: number | null;
  download_size?: number | null;
}

export interface SystemRequirementTier {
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

export interface CatalogSystemRequirements {
  minimum?: SystemRequirementTier | null;
  recommended?: SystemRequirementTier | null;
  note?: string | null;
  note_i18n?: Record<string, string>;
}

export type OarsIntensity = "mild" | "moderate" | "intense";

export interface CatalogContentRating {
  type: "oars-1.1";
  age: number;
  attributes: Record<string, OarsIntensity>;
}

export type InputSupportLevel = "required" | "recommended" | "supported";

export interface CatalogInputSupport {
  keyboard?: InputSupportLevel;
  pointing?: InputSupportLevel;
  gamepad?: InputSupportLevel;
  tablet?: InputSupportLevel;
}

export interface CatalogApp {
  id: string;
  slug: string;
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
  keywords?: string[];
  keywords_i18n?: Record<string, string[]>;
  urls: Record<string, string>;
  packaging: "hosted" | "hosted-oci" | "extra-data";
  provenance: AppProvenance;
  network_access: boolean;
  arches: string[];
  runtime: string;
  languages: string[];
  github_stars: number | null;
  github_repo: string | null;
  installs_30d?: number | null;
  why_flatport?: string | null;
  why_flatport_i18n?: Record<string, string>;
  pricing?: CatalogPricing | null;
  system_requirements?: CatalogSystemRequirements | null;
  content_rating?: CatalogContentRating | null;
  input_support?: CatalogInputSupport | null;
  validation: CatalogValidation;
  icon: string | null;
  icon_path: string | null;
  icon_dark_path?: string | null;
  icon_accent?: string | null;
  flatpakref_path: string;
  flatpakref_url: string;
  screenshots: CatalogScreenshot[];
  videos: CatalogVideo[];
  included_apps: IncludedApp[];
  latest_release: CatalogRelease | null;
  releases: CatalogRelease[];
  added_at?: string | null;
  maintenance?: MaintenanceActivity | null;
  installed_size?: number | null;
  download_size?: number | null;
  build_reports?: AppBuildReport[];
}

export interface CatalogAppSummary {
  id: string;
  slug: string;
  name: string;
  names?: Record<string, string>;
  summary: string;
  summaries: Record<string, string>;
  developer: string;
  publisher_slug: string;
  category: string;
  keywords?: string[];
  keywords_i18n?: Record<string, string[]>;
  arches: string[];
  languages: string[];
  github_stars: number | null;
  github_repo: string | null;
  installs_30d?: number | null;
  badge: TierBadgeId;
  developer_approved?: boolean;
  provenance: AppProvenance;
  network_access: boolean;
  icon_path: string | null;
  icon_dark_path?: string | null;
  icon_accent?: string | null;
  included_apps_count: number;
  pricing?: CatalogPricing | null;
  latest_version: string | null;
  latest_release_date?: string | null;
  added_at?: string | null;
  maintenance?: MaintenanceActivity | null;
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
  darkIcons?: (string | null)[];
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
  ko: "한국어",
  "zh-Hans": "中文",
};

export function formatStarCount(stars: number): string {
  if (stars >= 100_000) {
    return `${(stars / 1_000).toFixed(1)}k`;
  }
  if (stars >= 1_000) {
    return `${(stars / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(stars);
}

export const MIN_DISPLAY_INSTALLS = 100;

export function hasDisplayableInstalls(
  count: number | null | undefined,
): count is number {
  return count != null && count >= MIN_DISPLAY_INSTALLS;
}

export function formatInstallCount(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (count >= 100_000) {
    return `${(count / 1_000).toFixed(1)}k`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(count);
}

export function formatByteSize(bytes: number | null | undefined): string | null {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) {
    return null;
  }
  if (bytes >= 999_500_000) {
    return `${(bytes / 1_000_000_000).toFixed(1).replace(/\.0$/, "")} GB`;
  }
  if (bytes >= 10_000_000) {
    return `${Math.round(bytes / 1_000_000)} MB`;
  }
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toFixed(1).replace(/\.0$/, "")} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1_000))} KB`;
}

export function appSupportsLocale(languages: string[], locale: string): boolean {
  if (languages.length === 0) return false;
  if (languages.includes(locale)) return true;
  if (locale === "zh-Hans") {
    return languages.includes("zh");
  }
  return languages.some((code) => code.startsWith(`${locale}-`));
}

function capitalizeFirst(value: string, loc: string): string {
  if (!value) return value;
  const first = value.charAt(0);
  try {
    return first.toLocaleUpperCase(loc) + value.slice(1);
  } catch {
    return first.toUpperCase() + value.slice(1);
  }
}

export function formatLanguageDisplay(
  code: string,
  displayLocale: string
): {localized: string; native: string} {
  let localized = code;
  let native = code;
  try {
    const locNames = new Intl.DisplayNames([displayLocale], {type: "language"});
    localized = capitalizeFirst(locNames.of(code) ?? code, displayLocale);
  } catch {
    localized = code;
  }
  try {
    const natNames = new Intl.DisplayNames([code], {type: "language"});
    native = capitalizeFirst(natNames.of(code) ?? localized, code);
  } catch {
    native = localized;
  }
  return {localized, native};
}
