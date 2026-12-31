import {createFileRoute, notFound} from "@tanstack/react-router";
import {CatalogView} from "../components/CatalogView";
import {NotFoundView} from "../components/NotFoundView";
import {SITE_ORIGIN} from "../data/types";
import {
  findCategoryBySlug,
  normalizeSortSlug,
  SORT_ENGLISH_NAMES,
  toCategorySlug,
  validateCatalogSearch,
} from "../lib/catalogRoutes";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/categories/$category/sort/$sort")({
  validateSearch: validateCatalogSearch,
  loader: async ({params}) => {
    const sort = normalizeSortSlug(params.sort);
    if (!sort) {
      throw notFound();
    }
    const data = await getCatalogIndex();
    const categoryName = findCategoryBySlug(data.categories, params.category);
    if (!categoryName) {
      throw notFound();
    }
    const categorySlug = toCategorySlug(categoryName);
    return {data, categoryName, categorySlug, sort};
  },
  head: ({loaderData}) => {
    const categoryName = loaderData?.categoryName ?? "Category";
    const categorySlug = loaderData?.categorySlug ?? "";
    const sort = loaderData?.sort;
    const sortLabel = sort ? SORT_ENGLISH_NAMES[sort] : "";
    const title = sortLabel
      ? `${categoryName} (${sortLabel}) — Flatport`
      : `${categoryName} — Flatport`;
    const description = `Hardware-tested ${categoryName} Flatpak apps for Linux on Flatport, with clear privacy safeguards and automatic updates.`;
    const url =
      categorySlug && sort
        ? `${SITE_ORIGIN}/categories/${categorySlug}/sort/${sort}`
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
  component: CategorySortedCatalogPage,
  notFoundComponent: () => <NotFoundView kind="collection" />,
});

function CategorySortedCatalogPage() {
  const {data, categorySlug, sort} = Route.useLoaderData();
  const search = Route.useSearch();

  return (
    <CatalogView
      data={data}
      initialCategory={categorySlug}
      initialTier="all"
      initialSort={sort}
      search={search}
      showHero={false}
    />
  );
}
