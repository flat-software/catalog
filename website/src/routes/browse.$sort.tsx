import {createFileRoute, notFound} from "@tanstack/react-router";
import {CatalogView} from "../components/CatalogView";
import {NotFoundView} from "../components/NotFoundView";
import {SITE_ORIGIN} from "../data/types";
import {
  normalizeSortSlug,
  SORT_ENGLISH_NAMES,
  validateCatalogSearch,
} from "../lib/catalogRoutes";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/browse/$sort")({
  validateSearch: validateCatalogSearch,
  loader: async ({params}) => {
    const sort = normalizeSortSlug(params.sort);
    if (!sort) {
      throw notFound();
    }
    const data = await getCatalogIndex();
    return {data, sort};
  },
  head: ({loaderData}) => {
    const sort = loaderData?.sort;
    const sortLabel = sort ? SORT_ENGLISH_NAMES[sort] : "All Apps";
    const title = `Browse Apps (${sortLabel}) — Flatport`;
    const description =
      "Browse the full catalog of verified, hardware-tested Linux desktop apps on Flatport.";
    const url = sort ? `${SITE_ORIGIN}/browse/${sort}` : `${SITE_ORIGIN}/browse`;
    return {
      meta: buildOgMeta({
        title,
        description,
        url,
        imageUrl: getSiteOgImageUrl(),
        imageAlt: `Browse Apps (${sortLabel}) on Flatport`,
      }),
    };
  },
  component: BrowseSortedPage,
  notFoundComponent: () => <NotFoundView kind="collection" />,
});

function BrowseSortedPage() {
  const {data, sort} = Route.useLoaderData();
  const search = Route.useSearch();

  return (
    <CatalogView
      data={data}
      initialCategory="all"
      initialTier="all"
      initialSort={sort}
      search={search}
      showHero={false}
      infiniteScroll
    />
  );
}
