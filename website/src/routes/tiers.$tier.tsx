import {createFileRoute, notFound} from "@tanstack/react-router";
import {CatalogView} from "../components/CatalogView";
import {NotFoundView} from "../components/NotFoundView";
import {SITE_ORIGIN} from "../data/types";
import {
  normalizeCatalogTier,
  TIER_ENGLISH_NAMES,
  validateCatalogSearch,
} from "../lib/catalogRoutes";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/tiers/$tier")({
  validateSearch: validateCatalogSearch,
  loader: async ({params}) => {
    const tier = normalizeCatalogTier(params.tier);
    if (!tier) {
      throw notFound();
    }
    const data = await getCatalogIndex();
    return {data, tier};
  },
  head: ({loaderData}) => {
    const tier = loaderData?.tier;
    const tierLabel = tier ? TIER_ENGLISH_NAMES[tier] : "Verified";
    const title = `${tierLabel} Apps — Flatport`;
    const description = `Browse ${tierLabel}-tier verified Linux desktop apps on Flatport, tested on real hardware.`;
    const url = tier ? `${SITE_ORIGIN}/tiers/${tier}` : `${SITE_ORIGIN}/tiers`;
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
  component: TierCatalogPage,
  notFoundComponent: () => <NotFoundView kind="collection" />,
});

function TierCatalogPage() {
  const {data, tier} = Route.useLoaderData();
  const search = Route.useSearch();

  return (
    <CatalogView
      data={data}
      initialCategory="all"
      initialTier={tier}
      search={search}
      showHero={false}
    />
  );
}
