import {createFileRoute, notFound} from "@tanstack/react-router";
import {CatalogView} from "../components/CatalogView";
import {NotFoundView} from "../components/NotFoundView";
import {SITE_ORIGIN} from "../data/types";
import {
  normalizeCatalogTier,
  normalizeSortSlug,
  SORT_ENGLISH_NAMES,
  TIER_ENGLISH_NAMES,
  validateCatalogSearch,
} from "../lib/catalogRoutes";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/tiers/$tier/sort/$sort")({
  validateSearch: validateCatalogSearch,
  loader: async ({params}) => {
    const tier = normalizeCatalogTier(params.tier);
    const sort = normalizeSortSlug(params.sort);
    if (!tier || !sort) {
      throw notFound();
    }
    const data = await getCatalogIndex();
    return {data, tier, sort};
  },
  head: ({loaderData}) => {
    const tier = loaderData?.tier;
    const sort = loaderData?.sort;
    const tierLabel = tier ? TIER_ENGLISH_NAMES[tier] : "Verified";
    const sortLabel = sort ? SORT_ENGLISH_NAMES[sort] : "";
    const title = sortLabel
      ? `${tierLabel} Apps (${sortLabel}) — Flatport`
      : `${tierLabel} Apps — Flatport`;
    const description = `Browse ${tierLabel}-tier verified Linux desktop apps on Flatport, tested on real hardware.`;
    const url =
      tier && sort ? `${SITE_ORIGIN}/tiers/${tier}/sort/${sort}` : `${SITE_ORIGIN}/tiers`;
    return {
      meta: buildOgMeta({
        title,
        description,
        url,
        imageUrl: getSiteOgImageUrl(),
        imageAlt: `${tierLabel} Apps on Flatport`,
      }),
    };
  },
  component: TierSortedCatalogPage,
  notFoundComponent: () => <NotFoundView kind="collection" />,
});

function TierSortedCatalogPage() {
  const {data, tier, sort} = Route.useLoaderData();
  const search = Route.useSearch();

  return (
    <CatalogView
      data={data}
      initialCategory="all"
      initialTier={tier}
      initialSort={sort}
      search={search}
      showHero={false}
    />
  );
}
