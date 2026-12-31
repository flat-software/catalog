import {createFileRoute, notFound} from "@tanstack/react-router";
import {CatalogView} from "../components/CatalogView";
import {NotFoundView} from "../components/NotFoundView";
import {SITE_ORIGIN} from "../data/types";
import {
  findCategoryBySlug,
  normalizeCatalogTier,
  normalizeSortSlug,
  SORT_ENGLISH_NAMES,
  TIER_ENGLISH_NAMES,
  toCategorySlug,
  validateCatalogSearch,
} from "../lib/catalogRoutes";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/categories/$category/$tier/sort/$sort")({
  validateSearch: validateCatalogSearch,
  loader: async ({params}) => {
    const tier = normalizeCatalogTier(params.tier);
    const sort = normalizeSortSlug(params.sort);
    if (!tier || !sort) {
      throw notFound();
    }
    const data = await getCatalogIndex();
    const categoryName = findCategoryBySlug(data.categories, params.category);
    if (!categoryName) {
      throw notFound();
    }
    const categorySlug = toCategorySlug(categoryName);
    return {data, categoryName, categorySlug, tier, sort};
  },
  head: ({loaderData}) => {
    const categoryName = loaderData?.categoryName ?? "Apps";
    const categorySlug = loaderData?.categorySlug ?? "";
    const tier = loaderData?.tier;
    const sort = loaderData?.sort;
    const tierLabel = tier ? TIER_ENGLISH_NAMES[tier] : "";
    const sortLabel = sort ? SORT_ENGLISH_NAMES[sort] : "";
    const baseTitle = tierLabel ? `${tierLabel} ${categoryName}` : categoryName;
    const title = sortLabel ? `${baseTitle} (${sortLabel}) — Flatport` : `${baseTitle} — Flatport`;
    const description = tierLabel
      ? `Browse ${tierLabel}-tier ${categoryName} Flatpak apps for Linux on Flatport, tested on real hardware.`
      : `Browse hardware-tested ${categoryName} Flatpak apps on Flatport.`;
    const url =
      categorySlug && tier && sort
        ? `${SITE_ORIGIN}/categories/${categorySlug}/${tier}/sort/${sort}`
        : `${SITE_ORIGIN}/`;
    return {
      meta: buildOgMeta({
        title,
        description,
        url,
        imageUrl: getSiteOgImageUrl(),
        imageAlt: `${baseTitle} on Flatport`,
      }),
    };
  },
  component: CategoryTierSortedCatalogPage,
  notFoundComponent: () => <NotFoundView kind="collection" />,
});

function CategoryTierSortedCatalogPage() {
  const {data, categorySlug, tier, sort} = Route.useLoaderData();
  const search = Route.useSearch();

  return (
    <CatalogView
      data={data}
      initialCategory={categorySlug}
      initialTier={tier}
      initialSort={sort}
      search={search}
      showHero={false}
    />
  );
}
