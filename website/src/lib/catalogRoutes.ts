import type {TierBadgeId} from "../data/types";

export type SortOption = "featured" | "added" | "updated" | "installed" | "stars" | "az";
export type CatalogTier = "gold" | "silver" | "compatible";

export interface CatalogSearchParams {
  q?: string;
  arm?: boolean;
  lang?: boolean;
  sort?: Exclude<SortOption, "featured">;
}

export interface HomeSearchParams extends CatalogSearchParams {
  tier?: CatalogTier;
  category?: string;
}

export type CatalogLinkTarget =
  | {to: "/"; params?: undefined}
  | {to: "/browse"; params?: undefined}
  | {to: "/categories/$category"; params: {category: string}}
  | {to: "/tiers/$tier"; params: {tier: CatalogTier}}
  | {to: "/categories/$category/$tier"; params: {category: string; tier: CatalogTier}};

export const VALID_CATALOG_TIERS = new Set<CatalogTier>([
  "gold",
  "silver",
  "compatible",
]);

export const TIER_ENGLISH_NAMES: Record<CatalogTier, string> = {
  gold: "Gold",
  silver: "Silver",
  compatible: "Compatible",
};

const VALID_SORTS = new Set<Exclude<SortOption, "featured">>([
  "added",
  "updated",
  "installed",
  "stars",
  "az",
]);

export function toCategorySlug(cat: string): string {
  return cat
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isCatalogTier(value: string | null | undefined): value is CatalogTier {
  if (!value) return false;
  return VALID_CATALOG_TIERS.has(value as CatalogTier);
}

export function normalizeCatalogTier(raw: string | null | undefined): CatalogTier | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  return isCatalogTier(normalized) ? normalized : null;
}

export function findCategoryBySlug(
  categories: readonly string[],
  rawSlug: string | null | undefined,
): string | null {
  if (!rawSlug) return null;
  const target = toCategorySlug(rawSlug.trim());
  if (!target || target === "all") return null;
  for (const cat of categories) {
    if (toCategorySlug(cat) === target) {
      return cat;
    }
  }
  return null;
}

export function buildCatalogPath(
  categorySlug?: string | null,
  tier?: CatalogTier | TierBadgeId | "all" | null,
): string {
  const cat = categorySlug && categorySlug !== "all" ? categorySlug : null;
  const validTier = tier && tier !== "all" && isCatalogTier(tier) ? tier : null;
  if (cat && validTier) {
    return `/categories/${cat}/${validTier}`;
  }
  if (cat) {
    return `/categories/${cat}`;
  }
  if (validTier) {
    return `/tiers/${validTier}`;
  }
  return "/";
}

export function buildCatalogLinkTarget(
  categorySlug?: string | null,
  tier?: CatalogTier | "all" | null,
  basePath: "/" | "/browse" = "/",
): CatalogLinkTarget {
  const cat = categorySlug && categorySlug !== "all" ? categorySlug : null;
  const validTier = tier && tier !== "all" && isCatalogTier(tier) ? tier : null;
  if (cat && validTier) {
    return {
      to: "/categories/$category/$tier",
      params: {category: cat, tier: validTier},
    };
  }
  if (cat) {
    return {
      to: "/categories/$category",
      params: {category: cat},
    };
  }
  if (validTier) {
    return {
      to: "/tiers/$tier",
      params: {tier: validTier},
    };
  }
  return {to: basePath};
}

function parseBoolParam(val: unknown): boolean | undefined {
  if (val === true || val === 1 || val === "1" || val === "true") {
    return true;
  }
  return undefined;
}

export function validateCatalogSearch(raw: Record<string, unknown>): CatalogSearchParams {
  const out: CatalogSearchParams = {};

  if (typeof raw.q === "string" && raw.q.length > 0) {
    out.q = raw.q;
  }

  if (parseBoolParam(raw.arm)) {
    out.arm = true;
  }

  if (parseBoolParam(raw.lang)) {
    out.lang = true;
  }

  if (typeof raw.sort === "string") {
    const normalized = raw.sort.trim().toLowerCase() as Exclude<SortOption, "featured">;
    if (VALID_SORTS.has(normalized)) {
      out.sort = normalized;
    }
  }

  return out;
}

export function validateHomeSearch(raw: Record<string, unknown>): HomeSearchParams {
  const out: HomeSearchParams = validateCatalogSearch(raw);

  if (typeof raw.tier === "string") {
    const normalized = normalizeCatalogTier(raw.tier);
    if (normalized) {
      out.tier = normalized;
    }
  }

  if (typeof raw.category === "string") {
    const slug = toCategorySlug(raw.category.trim());
    if (slug && slug !== "all") {
      out.category = slug;
    }
  }

  return out;
}

export function cleanCatalogSearch(search: CatalogSearchParams): CatalogSearchParams {
  const out: CatalogSearchParams = {};
  if (search.q) out.q = search.q;
  if (search.arm) out.arm = true;
  if (search.lang) out.lang = true;
  if (search.sort) out.sort = search.sort;
  return out;
}
