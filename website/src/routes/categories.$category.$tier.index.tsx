import {createFileRoute, notFound, redirect} from "@tanstack/react-router";
import {CatalogView} from "../components/CatalogView";
import {NotFoundView} from "../components/NotFoundView";
import {SITE_ORIGIN} from "../data/types";
import {
  findCategoryBySlug,
  normalizeCatalogTier,
  stripSortFromSearch,
  TIER_ENGLISH_NAMES,
  toCategorySlug,
  validateCatalogSearch,
} from "../lib/catalogRoutes";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/categories/$category/$tier/")({
  validateSearch: validateCatalogSearch,
  beforeLoad: ({params, search}) => {
    if (search.sort) {
      const tier = normalizeCatalogTier(params.tier);
      if (tier) {
        throw redirect({
          to: "/categories/$category/$tier/sort/$sort",
          params: {category: params.category, tier, sort: search.sort},
          search: stripSortFromSearch(search),
          replace: true,
        });
      }
    }
  },
  loader: async ({params}) => {
    const tier = normalizeCatalogTier(params.tier);
    if (!tier) {
      throw notFound();
    }
    const data = await getCatalogIndex();
    const categoryName = findCategoryBySlug(data.categories, params.category);
    if (!categoryName) {
      throw notFound();
    }
    const categorySlug = toCategorySlug(categoryName);
    return {data, categoryName, categorySlug, tier};
  },
  head: ({loaderData}) => {
    const categoryName = loaderData?.categoryName ?? "Apps";
    const categorySlug = loaderData?.categorySlug ?? "";
    const tier = loaderData?.tier;
    const tierLabel = tier ? TIER_ENGLISH_NAMES[tier] : "";
    const title = tierLabel
      ? `${tierLabel} ${categoryName} — Flatport`
      : `${categoryName} — Flatport`;
    const description = tierLabel
      ? `Browse ${tierLabel}-tier ${categoryName} Flatpak apps for Linux on Flatport, tested on real hardware.`
      : `Browse hardware-tested ${categoryName} Flatpak apps on Flatport.`;
    const url =
      categorySlug && tier
        ? `${SITE_ORIGIN}/categories/${categorySlug}/${tier}`
        : `${SITE_ORIGIN}/`;
    return {
      meta: buildOgMeta({
        title,
        description,
        url,
        imageUrl: getSiteOgImageUrl(),
        imageAlt: tierLabel
          ? `${tierLabel} ${categoryName} on Flatport`
          : `${categoryName} on Flatport`,
      }),
    };
  },
  component: CategoryTierCatalogPage,
  notFoundComponent: () => <NotFoundView kind="collection" />,
});

function CategoryTierCatalogPage() {
  const {data, categorySlug, tier} = Route.useLoaderData();
  const search = Route.useSearch();

  return (
    <CatalogView
      data={data}
      initialCategory={categorySlug}
      initialTier={tier}
      initialSort="featured"
      search={search}
      showHero={false}
    />
  );
}
