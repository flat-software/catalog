import {createFileRoute, redirect} from "@tanstack/react-router";
import {CatalogView} from "../components/CatalogView";
import {SITE_ORIGIN} from "../data/types";
import {
  buildCatalogLinkTarget,
  findCategoryBySlug,
  stripSortFromSearch,
  toCategorySlug,
  validateHomeSearch,
} from "../lib/catalogRoutes";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/")({
  validateSearch: validateHomeSearch,
  beforeLoad: async ({search}) => {
    if (!search.category && !search.tier && !search.sort) return;
    let matchedSlug: string | null = null;
    if (search.category) {
      const data = await getCatalogIndex();
      const matched = findCategoryBySlug(data.categories, search.category);
      if (matched) {
        matchedSlug = toCategorySlug(matched);
      }
    }
    const matchedTier = search.tier ?? null;
    if (matchedSlug || matchedTier || search.sort) {
      const target = buildCatalogLinkTarget(
        matchedSlug,
        matchedTier,
        "/browse",
        search.sort ?? null,
      );
      throw redirect({
        ...target,
        search: stripSortFromSearch(search),
        replace: true,
      });
    }
  },
  loader: () => getCatalogIndex(),
  head: () => ({
    meta: buildOgMeta({
      title: "Flatport — Verified Linux Desktop Apps",
      description:
        "Trusted, hardware-tested Linux desktop apps that are ready to install, stay up to date automatically, and come with clear privacy safeguards.",
      url: `${SITE_ORIGIN}/`,
      imageUrl: getSiteOgImageUrl(),
      imageAlt: "Flatport — Trusted Linux desktop apps, tested on real hardware.",
    }),
  }),
  component: HomePage,
});

function HomePage() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();

  return (
    <CatalogView
      data={data}
      initialCategory="all"
      initialTier="all"
      search={search}
      showHero
      paginateHome
    />
  );
}
