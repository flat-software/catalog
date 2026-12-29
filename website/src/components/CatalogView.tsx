import {Trans, useLingui} from "@lingui/react/macro";
import {Link, useNavigate} from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpDown,
  BadgeCheck,
  Clock,
  Cpu,
  Download,
  Languages,
  Search,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import {type FC, type ReactNode, useCallback, useEffect, useMemo} from "react";
import tiwi from "tiwi";
import {AppCard} from "./AppCard";
import {AppIcon} from "./AppIcon";
import {TierBadge} from "./TierBadge";
import {Button, ButtonBase} from "./ui/Button";
import {Select, SelectItem} from "./ui/Select";
import {
  appSupportsLocale,
  type CatalogIndexPayload,
  hasDisplayableInstalls,
  type TierBadgeId,
} from "../data/types";
import {useIsArmClient} from "../lib/arch";
import {
  buildCatalogLinkTarget,
  type CatalogLinkTarget,
  type CatalogSearchParams,
  type CatalogTier,
  cleanCatalogSearch,
  findCategoryBySlug,
  type SortOption,
  toCategorySlug,
} from "../lib/catalogRoutes";
import {CATEGORY_LABELS, LOCALE_LABELS, TIER_LABELS, useLocale} from "../lib/i18n";
import {formatShortVersion} from "../lib/version";

export interface CatalogViewProps {
  readonly data: CatalogIndexPayload;
  readonly initialCategory: string; // "all" or category slug
  readonly initialTier: "all" | CatalogTier;
  readonly search: CatalogSearchParams;
}

const Page = tiwi.div`
  mx-auto
  max-w-6xl
  px-4
  pt-10
  sm:px-6
  sm:pt-14
`;

const Hero = tiwi.section`
  relative
  overflow-hidden
  rounded-3xl
  border
  border-stone-200/90
  bg-white
  p-6
  sm:p-10
  shadow-[0_2px_12px_-4px_rgba(0,0,0,0.05)]
  dark:border-zinc-800/90
  dark:bg-zinc-900/80
  dark:shadow-none
`;

const HeroGlow = tiwi.div`
  pointer-events-none
  absolute
  -top-24
  -right-24
  size-80
  rounded-full
  bg-gradient-to-br
  from-coral-100/90
  via-amber-100/50
  to-transparent
  blur-3xl
  dark:from-coral-600/20
  dark:via-amber-500/10
  dark:to-transparent
`;

const HeroTitle = tiwi.h1`
  max-w-3xl
  text-3xl
  sm:text-5xl
  font-bold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
  leading-[1.08]
`;

const HeroSubtitle = tiwi.p`
  mt-4
  max-w-2xl
  text-base
  sm:text-lg
  leading-relaxed
  text-zinc-600
  dark:text-zinc-300
`;

const HeroActions = tiwi.div`
  mt-7
  flex
  flex-wrap
  items-center
  gap-2.5
`;

const StatsRow = tiwi.div`
  mt-7
  pt-6
  border-t
  border-stone-100
  dark:border-zinc-800
  flex
  flex-wrap
  items-center
  gap-x-6
  gap-y-2
  text-xs
  sm:text-sm
  text-zinc-600
  dark:text-zinc-400
`;

const StatItem = tiwi.div`
  inline-flex
  items-center
  gap-1.5
`;

const StatValue = tiwi.span`
  font-semibold
  text-zinc-950
  dark:text-zinc-100
`;

const ControlsSection = tiwi.section`
  mt-10
  space-y-4
`;

const SearchRow = tiwi.div`
  flex
  flex-col
  gap-3
  md:flex-row
  md:items-center
  md:justify-between
`;

const SearchBox = tiwi.div`
  relative
  flex-1
  max-w-md
`;

const SearchInput = tiwi.input`
  w-full
  h-10
  rounded-xl
  border
  border-stone-200
  bg-white
  pl-10
  pr-9
  text-sm
  text-zinc-950
  placeholder:text-zinc-400
  shadow-2xs
  focus:border-coral-500
  focus:outline-none
  focus:ring-2
  focus:ring-coral-500/20
  dark:border-zinc-800
  dark:bg-zinc-900
  dark:text-zinc-100
  dark:placeholder:text-zinc-500
`;

const ClearSearch = tiwi(ButtonBase)`
  absolute
  right-2.5
  top-1/2
  -translate-y-1/2
  rounded-md
  p-1
  text-zinc-400
  hover:text-zinc-700
  dark:hover:text-zinc-200
`;

const FilterGroup = tiwi.div`
  flex
  flex-wrap
  items-center
  gap-2
`;

const FilterPill = tiwi(ButtonBase)`
  shrink-0
  gap-1.5
  whitespace-nowrap
  rounded-full
  px-3.5
  py-1.5
  text-xs
  font-medium
  border
  ${{
    active: `bg-zinc-950 border-zinc-950 text-white dark:bg-zinc-100 dark:border-zinc-100 dark:text-zinc-950`,
    inactive: `bg-white border-stone-200 text-zinc-700 hover:border-stone-300 hover:bg-stone-50 dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800`,
  }}
`;

const FILTER_PILL_BASE_CLASS =
  "inline-flex cursor-pointer items-center justify-center outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-500 shrink-0 gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium border";

const FILTER_PILL_ACTIVE_CLASS =
  "bg-zinc-950 border-zinc-950 text-white dark:bg-zinc-100 dark:border-zinc-100 dark:text-zinc-950";

const FILTER_PILL_INACTIVE_CLASS =
  "bg-white border-stone-200 text-zinc-700 hover:border-stone-300 hover:bg-stone-50 dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800";

interface CatalogFilterLinkProps {
  readonly target: CatalogLinkTarget;
  readonly search: CatalogSearchParams;
  readonly active: boolean;
  readonly children: ReactNode;
}

const CatalogFilterLink: FC<CatalogFilterLinkProps> = ({
  target,
  search,
  active,
  children,
}) => {
  const className = `${FILTER_PILL_BASE_CLASS} ${
    active ? FILTER_PILL_ACTIVE_CLASS : FILTER_PILL_INACTIVE_CLASS
  }`;
  const ariaCurrent = active ? ("page" as const) : undefined;

  switch (target.to) {
    case "/":
      return (
        <Link
          to="/"
          search={search}
          resetScroll={false}
          className={className}
          aria-current={ariaCurrent}
        >
          {children}
        </Link>
      );
    case "/categories/$category":
      return (
        <Link
          to="/categories/$category"
          params={target.params}
          search={search}
          resetScroll={false}
          className={className}
          aria-current={ariaCurrent}
        >
          {children}
        </Link>
      );
    case "/tiers/$tier":
      return (
        <Link
          to="/tiers/$tier"
          params={target.params}
          search={search}
          resetScroll={false}
          className={className}
          aria-current={ariaCurrent}
        >
          {children}
        </Link>
      );
    case "/categories/$category/$tier":
      return (
        <Link
          to="/categories/$category/$tier"
          params={target.params}
          search={search}
          resetScroll={false}
          className={className}
          aria-current={ariaCurrent}
        >
          {children}
        </Link>
      );
  }
};

const CategoryBar = tiwi.div`
  flex
  flex-wrap
  items-center
  gap-2
`;

const ResultsHeader = tiwi.div`
  mt-6
  mb-4
  flex
  flex-wrap
  items-center
  justify-between
  gap-3
  text-xs
  font-medium
  text-zinc-500
  dark:text-zinc-400
`;

const ResultsActions = tiwi.div`
  flex
  items-center
  gap-3
`;

const AppGrid = tiwi.section`
  grid
  grid-cols-1
  gap-4
  sm:grid-cols-2
  lg:grid-cols-3
`;

const DiscoverySection = tiwi.section`
  mt-8
  rounded-2xl
  border
  border-stone-200/80
  bg-stone-100/55
  p-4
  sm:p-5
  dark:border-zinc-800/80
  dark:bg-zinc-900/45
`;

const DiscoveryHeader = tiwi.div`
  mb-3.5
  flex
  flex-wrap
  items-center
  justify-between
  gap-2
`;

const DiscoveryTitleRow = tiwi.div`
  flex
  items-center
  gap-2
`;

const DiscoveryHeading = tiwi.h2`
  text-sm
  font-semibold
  tracking-tight
  text-zinc-900
  dark:text-zinc-100
`;

const DiscoverySubtitle = tiwi.span`
  hidden
  sm:inline
  text-xs
  text-zinc-500
  dark:text-zinc-400
`;

const DiscoveryActionBtn = tiwi(ButtonBase)`
  shrink-0
  gap-1
  whitespace-nowrap
  rounded-md
  text-xs
  font-medium
  text-coral-600
  hover:text-coral-700
  dark:text-coral-400
  dark:hover:text-coral-300
`;

const DiscoveryGrid = tiwi.div`
  grid
  grid-cols-1
  gap-3
  md:grid-cols-3
`;

const DiscoveryCard = tiwi.article`
  group
  flex
  h-full
  flex-col
  justify-between
  rounded-xl
  border
  border-stone-200/90
  bg-white
  p-4
  shadow-[0_1px_2px_rgba(0,0,0,0.03)]
  hover:border-stone-300
  hover:shadow-[0_8px_20px_-12px_rgba(0,0,0,0.12)]
  hover:-translate-y-0.5
  dark:border-zinc-800/90
  dark:bg-zinc-900/95
  dark:hover:border-zinc-700
  transition-all
  duration-150
`;

const EmptyState = tiwi.div`
  rounded-2xl
  border
  border-dashed
  border-stone-300
  bg-white
  p-12
  text-center
  dark:border-zinc-800
  dark:bg-zinc-900/60
`;

const TIER_ORDER: Record<TierBadgeId, number> = {
  gold: 0,
  silver: 1,
  compatible: 2,
  pending: 3,
};

export const CatalogView: FC<CatalogViewProps> = ({
  data,
  initialCategory,
  initialTier,
  search,
}) => {
  const {apps, stats, categories} = data;
  const navigate = useNavigate();
  const {locale} = useLocale();
  const {i18n, t} = useLingui();
  const isArmClient = useIsArmClient();

  const resolvedCategory = useMemo(() => {
    if (initialCategory === "all") return "all";
    return findCategoryBySlug(categories, initialCategory) ?? "all";
  }, [categories, initialCategory]);

  const activeCategorySlug =
    resolvedCategory === "all" ? null : toCategorySlug(resolvedCategory);
  const tierFilter: "all" | CatalogTier = initialTier;
  const activeTier: CatalogTier | null = tierFilter === "all" ? null : tierFilter;

  const cleanSearch = useMemo(() => cleanCatalogSearch(search), [search]);
  const query = cleanSearch.q ?? "";
  const armOnly = Boolean(cleanSearch.arm);
  const localeOnly = locale !== "en" && Boolean(cleanSearch.lang);
  const sortBy: SortOption = cleanSearch.sort ?? "featured";

  const currentTarget = useMemo(
    () => buildCatalogLinkTarget(activeCategorySlug, activeTier),
    [activeCategorySlug, activeTier],
  );

  const updateSearch = useCallback(
    (patch: Partial<CatalogSearchParams>, options?: {replace?: boolean}) => {
      const next = cleanCatalogSearch({...cleanSearch, ...patch});
      void navigate({
        ...currentTarget,
        search: next,
        replace: options?.replace ?? false,
        resetScroll: false,
      });
    },
    [cleanSearch, currentTarget, navigate],
  );

  const setQuery = useCallback(
    (value: string) => updateSearch({q: value || undefined}, {replace: true}),
    [updateSearch],
  );
  const toggleArmOnly = useCallback(
    () => updateSearch({arm: armOnly ? undefined : true}),
    [updateSearch, armOnly],
  );
  const toggleLocaleOnly = useCallback(
    () => updateSearch({lang: localeOnly ? undefined : true}),
    [updateSearch, localeOnly],
  );
  const setSortBy = useCallback(
    (value: SortOption) =>
      updateSearch({sort: value === "featured" ? undefined : value}),
    [updateSearch],
  );

  const hasInstallStats = useMemo(
    () => apps.some((app) => hasDisplayableInstalls(app.installs_30d)),
    [apps],
  );
  const effectiveSortBy: SortOption =
    sortBy === "installed" && !hasInstallStats ? "featured" : sortBy;

  useEffect(() => {
    if (locale === "en" && cleanSearch.lang) {
      updateSearch({lang: undefined}, {replace: true});
    }
  }, [locale, cleanSearch.lang, updateSearch]);

  const sortLabels: Record<SortOption, string> = {
    featured: t`Featured`,
    updated: t`Recently updated`,
    installed: t`Most installed`,
    stars: t`Most Starred`,
    az: t`A–Z`,
  };

  const recentlyUpdatedApps = useMemo(() => {
    return [...apps]
      .filter((app) => Boolean(app.latest_release_date))
      .sort((a, b) => {
        const dateDiff = (b.latest_release_date ?? "").localeCompare(
          a.latest_release_date ?? "",
        );
        if (dateDiff !== 0) return dateDiff;
        const tierDiff = TIER_ORDER[a.badge] - TIER_ORDER[b.badge];
        if (tierDiff !== 0) return tierDiff;
        return a.name.localeCompare(b.name);
      })
      .slice(0, 3);
  }, [apps]);

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...apps]
      .filter((app) => {
        if (tierFilter !== "all" && app.badge !== tierFilter) {
          return false;
        }
        if (resolvedCategory !== "all" && app.category !== resolvedCategory) {
          return false;
        }
        if (armOnly && !app.arches.includes("aarch64")) {
          return false;
        }
        if (localeOnly && !appSupportsLocale(app.languages, locale)) {
          return false;
        }
        if (!q) {
          return true;
        }
        const locSummary = (app.summaries[locale] ?? app.summary).toLowerCase();
        const locCategory = (
          CATEGORY_LABELS[app.category] ? i18n._(CATEGORY_LABELS[app.category]) : app.category
        ).toLowerCase();
        return (
          app.name.toLowerCase().includes(q) ||
          app.id.toLowerCase().includes(q) ||
          app.summary.toLowerCase().includes(q) ||
          locSummary.includes(q) ||
          app.developer.toLowerCase().includes(q) ||
          app.category.toLowerCase().includes(q) ||
          locCategory.includes(q)
        );
      })
      .sort((a, b) => {
        if (effectiveSortBy === "updated") {
          const dateDiff = (b.latest_release_date ?? "").localeCompare(
            a.latest_release_date ?? "",
          );
          if (dateDiff !== 0) return dateDiff;
        }
        if (effectiveSortBy === "installed") {
          const installDiff = (b.installs_30d ?? -1) - (a.installs_30d ?? -1);
          if (installDiff !== 0) return installDiff;
        }
        if (effectiveSortBy === "stars") {
          const starDiff = (b.github_stars ?? -1) - (a.github_stars ?? -1);
          if (starDiff !== 0) return starDiff;
        }
        if (effectiveSortBy === "az") {
          return a.name.localeCompare(b.name);
        }
        const tierDiff = TIER_ORDER[a.badge] - TIER_ORDER[b.badge];
        if (tierDiff !== 0) return tierDiff;
        return a.name.localeCompare(b.name);
      });
  }, [apps, query, tierFilter, resolvedCategory, armOnly, localeOnly, effectiveSortBy, locale, i18n]);

  const hasFilters =
    query.trim().length > 0 ||
    tierFilter !== "all" ||
    resolvedCategory !== "all" ||
    armOnly ||
    localeOnly;

  const searchPlaceholder = t`Search apps, developers, or App IDs...`;
  const currentLangName = LOCALE_LABELS[locale];
  const shownCount = filteredApps.length;
  const totalCount = stats.total;

  const resetSearch = useMemo<CatalogSearchParams>(
    () => (sortBy === "featured" ? {} : {sort: sortBy}),
    [sortBy],
  );

  const allCategoriesTarget = buildCatalogLinkTarget(null, activeTier);

  return (
    <Page>
      <Hero>
        <HeroGlow />
        <div className="relative">
          <HeroTitle>
            <Trans>
              Trusted Linux desktop apps,{" "}
              <span className="text-coral-600 dark:text-coral-400">tested on real hardware.</span>
            </Trans>
          </HeroTitle>

          <HeroSubtitle>
            <Trans>
              Ready to install, kept up to date automatically, and built with clear privacy safeguards—for Intel, AMD, and ARM computers.
            </Trans>
          </HeroSubtitle>

          <HeroActions>
            <Button
              variant="primary"
              size="lg"
              className="gap-2"
              render={<a href="/repo.flatpakrepo" download="flatport.flatpakrepo" />}
            >
              <Download size={15} />
              <span>
                <Trans>Add Flatport Repository</Trans>
              </span>
            </Button>
            <Button
              variant="secondary"
              size="lg"
              render={<Link to="/tiers" />}
            >
              <span>
                <Trans>How tiers work</Trans>
              </span>
              <ArrowRight size={14} />
            </Button>
            <Button
              variant="ghost"
              size="lg"
              className="gap-2"
              render={<Link to="/setup" />}
            >
              <Terminal size={15} />
              <span>
                <Trans>Terminal setup</Trans>
              </span>
            </Button>
          </HeroActions>

          <StatsRow>
            <StatItem>
              <ShieldCheck size={15} className="text-coral-600 dark:text-coral-400" />
              <StatValue>{stats.total}</StatValue>
              <span>
                <Trans>verified apps</Trans>
              </span>
            </StatItem>
            <StatItem>
              <span className="size-2 rounded-full bg-amber-400" />
              <StatValue>{stats.gold}</StatValue>
              <span>{i18n._(TIER_LABELS.gold)}</span>
            </StatItem>
            <StatItem>
              <span className="size-2 rounded-full bg-zinc-400" />
              <StatValue>{stats.silver}</StatValue>
              <span>{i18n._(TIER_LABELS.silver)}</span>
            </StatItem>
            <StatItem>
              <span className="size-2 rounded-full bg-sky-500" />
              <StatValue>{stats.compatible}</StatValue>
              <span>{i18n._(TIER_LABELS.compatible)}</span>
            </StatItem>
            {isArmClient ? (
              <StatItem>
                <Cpu size={15} className="text-emerald-600 dark:text-emerald-400" />
                <StatValue>{stats.arm64}</StatValue>
                <span>
                  <Trans>on ARM</Trans>
                </span>
              </StatItem>
            ) : null}
          </StatsRow>
        </div>
      </Hero>

      <ControlsSection>
        <SearchRow>
          <SearchBox>
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
            />
            <SearchInput
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
            />
            {query ? (
              <ClearSearch
                onClick={() => setQuery("")}
                aria-label={t`Clear search`}
              >
                <X size={14} />
              </ClearSearch>
            ) : null}
          </SearchBox>

          <FilterGroup>
            {(
              [
                ["all", `${t`All`} (${stats.total})`],
                ["gold", `${i18n._(TIER_LABELS.gold)} (${stats.gold})`],
                ["silver", `${i18n._(TIER_LABELS.silver)} (${stats.silver})`],
                ["compatible", `${i18n._(TIER_LABELS.compatible)} (${stats.compatible})`],
              ] as const
            ).map(([key, label]) => {
              const target = buildCatalogLinkTarget(
                activeCategorySlug,
                key === "all" ? null : key,
              );
              const isActive = tierFilter === key;
              return (
                <CatalogFilterLink
                  key={key}
                  target={target}
                  search={cleanSearch}
                  active={isActive}
                >
                  {label}
                </CatalogFilterLink>
              );
            })}

            <FilterPill
              onClick={toggleArmOnly}
              $active={armOnly}
              $inactive={!armOnly}
              aria-pressed={armOnly}
            >
              <Cpu size={13} />
              <span>ARM64</span>
            </FilterPill>

            {locale !== "en" ? (
              <FilterPill
                onClick={toggleLocaleOnly}
                $active={localeOnly}
                $inactive={!localeOnly}
                aria-pressed={localeOnly}
              >
                <Languages size={13} />
                <span>
                  <Trans>Supports {currentLangName}</Trans>
                </span>
              </FilterPill>
            ) : null}
          </FilterGroup>
        </SearchRow>

        <CategoryBar>
          <CatalogFilterLink
            target={allCategoriesTarget}
            search={cleanSearch}
            active={resolvedCategory === "all"}
          >
            <Trans>All Categories</Trans>
          </CatalogFilterLink>
          {categories.map((cat) => {
            const slug = toCategorySlug(cat);
            const target = buildCatalogLinkTarget(slug, activeTier);
            const isActive = resolvedCategory === cat;
            return (
              <CatalogFilterLink
                key={cat}
                target={target}
                search={cleanSearch}
                active={isActive}
              >
                {CATEGORY_LABELS[cat] ? i18n._(CATEGORY_LABELS[cat]) : cat}
              </CatalogFilterLink>
            );
          })}
        </CategoryBar>
      </ControlsSection>

      {!hasFilters && recentlyUpdatedApps.length > 0 ? (
        <DiscoverySection aria-label={t`Recently Updated`}>
          <DiscoveryHeader>
            <DiscoveryTitleRow>
              <Clock size={14} className="text-coral-600 dark:text-coral-400" />
              <DiscoveryHeading>
                <Trans>Recently Updated</Trans>
              </DiscoveryHeading>
              <DiscoverySubtitle>
                · <Trans>Latest verified releases across Flatport</Trans>
              </DiscoverySubtitle>
            </DiscoveryTitleRow>
            {effectiveSortBy !== "updated" ? (
              <DiscoveryActionBtn onClick={() => setSortBy("updated")}>
                <span>
                  <Trans>Sort by recent</Trans>
                </span>
                <ArrowRight size={12} />
              </DiscoveryActionBtn>
            ) : null}
          </DiscoveryHeader>

          <DiscoveryGrid>
            {recentlyUpdatedApps.map((app) => {
              const localizedName = app.names?.[locale] ?? app.name;
              const localizedSummary = app.summaries[locale] ?? app.summary;
              return (
                <Link
                  key={app.id}
                  to="/apps/$appId"
                  params={{appId: app.slug}}
                  className="block h-full"
                >
                  <DiscoveryCard>
                    <div>
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <AppIcon src={app.icon_path} name={localizedName} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 min-w-0">
                              <h3 className="truncate text-sm font-semibold tracking-tight text-zinc-950 group-hover:text-coral-700 dark:text-zinc-50 dark:group-hover:text-coral-400 transition-colors">
                                {localizedName}
                              </h3>
                              {app.developer_approved ? (
                                <span
                                  className="inline-flex shrink-0 text-blue-600 dark:text-blue-400"
                                  title={t`Developer Approved`}
                                >
                                  <BadgeCheck size={13} />
                                </span>
                              ) : null}
                            </div>
                            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                              {app.developer || app.id}
                            </p>
                          </div>
                        </div>
                        <TierBadge tier={app.badge} size="sm" />
                      </div>
                      <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {localizedSummary}
                      </p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-stone-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                      <span title={app.latest_version ? `v${app.latest_version}` : undefined}>
                        {app.latest_version ? `v${formatShortVersion(app.latest_version)}` : ""}
                      </span>
                      <span>{app.latest_release_date ?? ""}</span>
                    </div>
                  </DiscoveryCard>
                </Link>
              );
            })}
          </DiscoveryGrid>
        </DiscoverySection>
      ) : null}

      <ResultsHeader>
        <div className="flex items-center gap-3">
          <span>
            <Trans>
              Showing {shownCount} of {totalCount} apps
            </Trans>
          </span>
          {hasFilters ? (
            <Link
              to="/"
              search={resetSearch}
              resetScroll={false}
              className="inline-flex items-center whitespace-nowrap rounded-sm text-coral-600 hover:text-coral-700 dark:text-coral-400 dark:hover:text-coral-300 transition-colors"
            >
              <Trans>Reset filters</Trans>
            </Link>
          ) : null}
        </div>
        <ResultsActions>
          <Select<SortOption>
            value={effectiveSortBy}
            onValueChange={setSortBy}
            label={t`Sort apps`}
            selectedLabel={sortLabels[effectiveSortBy]}
            leadingIcon={
              <ArrowUpDown size={13} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
            }
          >
            <SelectItem value="featured">
              <Trans>Featured</Trans>
            </SelectItem>
            <SelectItem value="updated">
              <Trans>Recently updated</Trans>
            </SelectItem>
            {hasInstallStats ? (
              <SelectItem value="installed">
                <Trans>Most installed</Trans>
              </SelectItem>
            ) : null}
            <SelectItem value="stars">
              <Trans>Most Starred</Trans>
            </SelectItem>
            <SelectItem value="az">
              <Trans>A–Z</Trans>
            </SelectItem>
          </Select>
        </ResultsActions>
      </ResultsHeader>

      {filteredApps.length > 0 ? (
        <AppGrid>
          {filteredApps.map((app) => (
            <AppCard key={app.id} app={app} />
          ))}
        </AppGrid>
      ) : (
        <EmptyState>
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            <Trans>No apps match those filters.</Trans>
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            <Trans>Try clearing your search or switching tiers.</Trans>
          </p>
        </EmptyState>
      )}
    </Page>
  );
};
