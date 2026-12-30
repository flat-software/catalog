import {createFileRoute} from "@tanstack/react-router";
import {CatalogView} from "../components/CatalogView";
import {SITE_ORIGIN} from "../data/types";
import {validateCatalogSearch} from "../lib/catalogRoutes";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/browse")({
  validateSearch: validateCatalogSearch,
  loader: () => getCatalogIndex(),
  head: () => ({
    meta: buildOgMeta({
      title: "Browse All Apps — Flatport",
      description:
        "Browse the full catalog of verified, hardware-tested Linux desktop apps on Flatport.",
      url: `${SITE_ORIGIN}/browse`,
      imageUrl: getSiteOgImageUrl(),
      imageAlt: "Browse All Apps on Flatport",
    }),
  }),
  component: BrowsePage,
});

function BrowsePage() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();

  return (
    <CatalogView
      data={data}
      initialCategory="all"
      initialTier="all"
      search={search}
      showHero={false}
      infiniteScroll
    />
  );
}
