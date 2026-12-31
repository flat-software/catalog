import {createFileRoute, notFound, redirect} from "@tanstack/react-router";
import {CatalogView} from "../components/CatalogView";
import {NotFoundView} from "../components/NotFoundView";
import {SITE_ORIGIN} from "../data/types";
import {
  findCategoryBySlug,
  stripSortFromSearch,
  toCategorySlug,
  validateCatalogSearch,
} from "../lib/catalogRoutes";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/categories/$category/")({
  validateSearch: validateCatalogSearch,
  beforeLoad: ({params, search}) => {
    if (search.sort) {
      throw redirect({
        to: "/categories/$category/sort/$sort",
        params: {category: params.category, sort: search.sort},
        search: stripSortFromSearch(search),
        replace: true,
      });
    }
  },
  loader: async ({params}) => {
    const data = await getCatalogIndex();
    const categoryName = findCategoryBySlug(data.categories, params.category);
    if (!categoryName) {
      throw notFound();
    }
    const categorySlug = toCategorySlug(categoryName);
    return {data, categoryName, categorySlug};
  },
  head: ({loaderData}) => {
    const categoryName = loaderData?.categoryName ?? "Category";
    const categorySlug = loaderData?.categorySlug ?? "";
    const title = `${categoryName} — Flatport`;
    const description = `Hardware-tested ${categoryName} Flatpak apps for Linux on Flatport, with clear privacy safeguards and automatic updates.`;
    const url = categorySlug
      ? `${SITE_ORIGIN}/categories/${categorySlug}`
      : `${SITE_ORIGIN}/`;
    return {
      meta: buildOgMeta({
        title,
        description,
        url,
        imageUrl: getSiteOgImageUrl(),
        imageAlt: `${categoryName} on Flatport`,
      }),
    };
  },
  component: CategoryCatalogPage,
  notFoundComponent: () => <NotFoundView kind="collection" />,
});

function CategoryCatalogPage() {
  const {data, categorySlug} = Route.useLoaderData();
  const search = Route.useSearch();

  return (
    <CatalogView
      data={data}
      initialCategory={categorySlug}
      initialTier="all"
      search={search}
      showHero={false}
    />
  );
}
