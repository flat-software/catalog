import {Trans, useLingui} from "@lingui/react/macro";
import {Link, useNavigate} from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpDown,
  BadgeCheck,
  BookOpen,
  BriefcaseBusiness,
  CodeXml,
  Cpu,
  Download,
  Gamepad2,
  Globe,
  Headphones,
  Image,
  Languages,
  LayoutGrid,
  type LucideIcon,
  MessagesSquare,
  Monitor,
  Search,
  ShieldCheck,
  Terminal,
  Wrench,
  X,
} from "lucide-react";
import {type FC, type ReactNode, useCallback, useEffect, useMemo, useRef} from "react";
import tiwi from "tiwi";
import {AppCard} from "./AppCard";
import {AppIcon} from "./AppIcon";
import {Harbor} from "./Harbor";
import {Page} from "./Page";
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

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "Media & Audio": Headphones,
  "Design & Photo": Image,
  "Developer Tools": CodeXml,
  Productivity: BriefcaseBusiness,
  "Internet & Mail": Globe,
  Communication: MessagesSquare,
  Utilities: Wrench,
  "Reading & Notes": BookOpen,
  Games: Gamepad2,
  "Desktop Apps": Monitor,
};

const Hero = tiwi.section`
  relative grid items-center gap-3 pt-3 pb-7 sm:py-11
  md:grid-cols-[1.3fr_1fr] lg:grid-cols-[1.15fr_1fr]
`;

const HeroTitle = tiwi.h1`
  display-title mt-2 sm:mt-4 md:text-[clamp(2rem,3.4vw,2.75rem)]!
`;

const HeroSubtitle = tiwi.p`
  mt-4 max-w-[56ch] text-[15px] leading-[1.6] text-muted lg:text-base
`;

const HeroActions = tiwi.div`
  mt-5 flex flex-wrap items-center gap-x-5 gap-y-4 text-[13px] font-medium
  max-sm:justify-center max-sm:[&_a:first-child]:w-full sm:mt-6
  [&_a:not(:first-child)]:inline-flex [&_a]:items-center [&_a]:gap-1.5
`;

const StatsRow = tiwi.div`
  flex flex-wrap items-center gap-4 text-[13px] font-medium text-muted
  max-sm:min-h-20 max-sm:max-w-[55%] max-sm:flex-col max-sm:items-start max-sm:justify-center max-sm:gap-1
`;

const StatItem = tiwi.div`
  inline-flex items-center gap-1.5
`;

const StatValue = tiwi.span`
  font-semibold text-ink
`;

const CatalogLayout = tiwi.div`
  grid grid-cols-1 items-start gap-3 border-t border-rule pt-3
  lg:grid-cols-[12.5rem_minmax(0,1fr)] lg:gap-10 lg:pt-8
`;

const SearchRow = tiwi.div`
  flex flex-wrap items-center justify-between gap-x-5 gap-y-3
`;

const SearchBox = tiwi.div`
  relative min-w-0 grow basis-72
`;

const SearchInput = tiwi.input`
  h-10 w-full rounded-lg border border-rule bg-panel pl-10 pr-9
  text-base text-ink text-ellipsis placeholder:text-sm placeholder:text-muted transition-shadow
  focus:border-coral-500 focus:outline-none focus:ring-3 focus:ring-coral-500/15
  sm:text-sm [&::-webkit-search-cancel-button]:hidden
`;

const ClearSearch = tiwi(ButtonBase)`
  absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted hover:text-ink
`;

const FilterGroup = tiwi.div`
  flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-muted
  lg:mt-4 lg:flex-col lg:items-stretch lg:border-t lg:border-rule lg:pt-4
`;

const FilterToggle = tiwi(ButtonBase)`
  gap-2 rounded-md py-2 font-medium hover:text-ink aria-pressed:text-accent
  lg:justify-start! lg:px-2.5 lg:hover:bg-wash
  after:ml-auto after:h-4 after:w-6 after:rounded-full after:bg-stone-300 dark:after:bg-zinc-600
  after:[background-image:radial-gradient(circle_at_8px_center,white_5px,transparent_6px)]
  aria-pressed:after:bg-coral-600 dark:aria-pressed:after:bg-coral-600 aria-pressed:after:rotate-180
`;

interface CatalogFilterLinkProps {
  readonly target: CatalogLinkTarget;
  readonly search: CatalogSearchParams;
  readonly active: boolean;
  readonly children: ReactNode;
}

const CatalogFilterLink: FC<CatalogFilterLinkProps> = ({target, search, active, children}) => {
  const className = active ? "catalog-filter is-selected" : "catalog-filter";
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
  category-list
  flex gap-1 overflow-x-auto py-1 max-lg:-mx-5 max-lg:px-5
  lg:flex-col lg:overflow-visible lg:py-0
`;

const TierBar = tiwi.div`
  tier-list flex flex-wrap items-center gap-x-3 gap-y-1 sm:gap-x-5
`;

const ResultsHeader = tiwi.div`
  mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 py-2
  text-[13px] font-medium text-muted
`;

const DiscoverySection = tiwi.section`
  mt-8 border-b border-rule pb-6
`;

const DiscoveryHeader = tiwi.div`
  mb-5 flex flex-wrap items-center justify-between gap-2
`;

const DiscoveryTitleRow = tiwi.div`
  flex flex-wrap items-baseline gap-x-3 gap-y-1
`;

const DiscoverySubtitle = tiwi.span`
  hidden sm:inline text-[13px] text-muted
`;

const DiscoveryActionBtn = tiwi(ButtonBase)`
  gap-1.5 whitespace-nowrap rounded-sm text-[13px] font-medium text-muted hover:text-accent
`;

const DiscoveryGrid = tiwi.div`
  grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-3
`;

const DiscoveryCard = tiwi.article`
  group flex h-full flex-col gap-3
`;

const EmptyState = tiwi.div`
  border-t border-rule py-16 text-center
`;

const TIER_ORDER: Record<TierBadgeId, number> = {
  gold: 0,
  silver: 1,
  compatible: 2,
  pending: 3,
};

export const CatalogView: FC<CatalogViewProps> = ({data, initialCategory, initialTier, search}) => {
  const {apps, stats, categories} = data;
  const navigate = useNavigate();
  const {locale} = useLocale();
  const {i18n, t} = useLingui();
  const isArmClient = useIsArmClient();

  const resolvedCategory = useMemo(() => {
    if (initialCategory === "all") return "all";
    return findCategoryBySlug(categories, initialCategory) ?? "all";
  }, [categories, initialCategory]);

  const activeCategorySlug = resolvedCategory === "all" ? null : toCategorySlug(resolvedCategory);
  const categoryBar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = categoryBar.current;
    const current = bar?.querySelector<HTMLElement>(".is-selected");
    if (!bar || !current || bar.scrollWidth <= bar.clientWidth) return;
    const offset = current.getBoundingClientRect().left - bar.getBoundingClientRect().left;
    if (offset < 0 || offset + current.offsetWidth > bar.clientWidth) {
      bar.scrollLeft += offset - (bar.clientWidth - current.offsetWidth) / 2;
    }
  }, [activeCategorySlug, locale]);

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
    (value: SortOption) => updateSearch({sort: value === "featured" ? undefined : value}),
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
        const dateDiff = (b.latest_release_date ?? "").localeCompare(a.latest_release_date ?? "");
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
          const dateDiff = (b.latest_release_date ?? "").localeCompare(a.latest_release_date ?? "");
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
  }, [
    apps,
    query,
    tierFilter,
    resolvedCategory,
    armOnly,
    localeOnly,
    effectiveSortBy,
    locale,
    i18n,
  ]);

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
        <div>
          <StatsRow>
            <StatItem>
              <ShieldCheck size={15} className="text-coral-600 dark:text-coral-400" />
              <StatValue>{stats.total}</StatValue>
              <span>
                <Trans>verified apps</Trans>
              </span>
            </StatItem>
            {isArmClient ? (
              <StatItem>
                <Cpu size={15} className="text-muted" />
                <StatValue>{stats.arm64}</StatValue>
                <span>
                  <Trans>on ARM</Trans>
                </span>
              </StatItem>
            ) : null}
          </StatsRow>
          <HeroTitle>
            <Trans>
              Trusted Linux desktop apps,{" "}
              <span className="text-zinc-600 dark:text-zinc-400">tested on real hardware.</span>
            </Trans>
          </HeroTitle>

          <HeroSubtitle>
            <Trans>
              Ready to install, kept up to date automatically, and built with clear privacy
              safeguards—for Intel, AMD, and ARM computers.
            </Trans>
          </HeroSubtitle>

          <HeroActions>
            <Button
              variant="primary"
              size="md"
              className="gap-2"
              render={<a href="/repo.flatpakrepo" download="flatport.flatpakrepo" />}
            >
              <Download size={15} />
              <span>
                <Trans>Add Flatport Repository</Trans>
              </span>
            </Button>
            <Link to="/tiers" className="hover:text-accent">
              <Trans>How tiers work</Trans>
              <ArrowRight size={14} />
            </Link>
            <Link to="/setup" className="text-muted hover:text-ink">
              <Terminal size={15} />
              <Trans>Terminal setup</Trans>
            </Link>
          </HeroActions>
        </div>
        <div className="max-md:absolute max-md:right-0 max-md:top-3 max-md:w-[45%] max-md:max-w-40 sm:max-md:top-2 sm:max-md:w-32">
          <Harbor />
        </div>
      </Hero>

      <CatalogLayout>
        <aside className="min-w-0">
          <CategoryBar ref={categoryBar}>
            <CatalogFilterLink
              target={allCategoriesTarget}
              search={cleanSearch}
              active={resolvedCategory === "all"}
            >
              <LayoutGrid size={16} />
              <Trans>All Categories</Trans>
            </CatalogFilterLink>
            {categories.map((cat) => {
              const Icon = CATEGORY_ICONS[cat] ?? Monitor;
              const slug = toCategorySlug(cat);
              const target = buildCatalogLinkTarget(slug, activeTier);
              const isActive = resolvedCategory === cat;
              return (
                <CatalogFilterLink key={cat} target={target} search={cleanSearch} active={isActive}>
                  <Icon size={16} />
                  {CATEGORY_LABELS[cat] ? i18n._(CATEGORY_LABELS[cat]) : cat}
                </CatalogFilterLink>
              );
            })}
          </CategoryBar>
          <FilterGroup>
            <FilterToggle onClick={toggleArmOnly} aria-pressed={armOnly}>
              <Cpu size={13} />
              <span>ARM64</span>
            </FilterToggle>

            {locale !== "en" ? (
              <FilterToggle onClick={toggleLocaleOnly} aria-pressed={localeOnly}>
                <Languages size={13} />
                <span>
                  <Trans>Supports {currentLangName}</Trans>
                </span>
              </FilterToggle>
            ) : null}
          </FilterGroup>
        </aside>
        <div className="min-w-0">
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
                <ClearSearch onClick={() => setQuery("")} aria-label={t`Clear search`}>
                  <X size={14} />
                </ClearSearch>
              ) : null}
            </SearchBox>

            <TierBar>
              {(
                [
                  ["all", t`All`, stats.total],
                  ["gold", i18n._(TIER_LABELS.gold), stats.gold],
                  ["silver", i18n._(TIER_LABELS.silver), stats.silver],
                  ["compatible", i18n._(TIER_LABELS.compatible), stats.compatible],
                ] as const
              ).map(([key, label, count]) => {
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
                    {label} <span>{count}</span>
                  </CatalogFilterLink>
                );
              })}
            </TierBar>
          </SearchRow>

          {!hasFilters && recentlyUpdatedApps.length > 0 ? (
            <DiscoverySection aria-label={t`Recently Updated`}>
              <DiscoveryHeader>
                <DiscoveryTitleRow>
                  <h2 className="section-title">
                    <Trans>Recently Updated</Trans>
                  </h2>
                  <DiscoverySubtitle>
                    <Trans>Latest verified releases across Flatport</Trans>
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
                      className="block h-full rounded-sm"
                    >
                      <DiscoveryCard>
                        <div className="flex items-center gap-3.5">
                          <AppIcon src={app.icon_path} name={localizedName} size="md" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <h3 className="text-[16px] font-semibold tracking-tight group-hover:underline underline-offset-4">
                                {localizedName}
                              </h3>
                              {app.developer_approved ? (
                                <span className="shrink-0 text-muted" title={t`Developer Approved`}>
                                  <BadgeCheck size={14} />
                                </span>
                              ) : null}
                            </div>
                            <p className="truncate text-[13px] text-muted">
                              {app.developer || app.id}
                            </p>
                          </div>
                        </div>
                        <p className="line-clamp-2 text-sm leading-[1.5] text-zinc-600 dark:text-zinc-300">
                          {localizedSummary}
                        </p>
                        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                          <TierBadge tier={app.badge} />
                          {app.latest_version ? (
                            <span title={`v${app.latest_version}`}>
                              v{formatShortVersion(app.latest_version)}
                            </span>
                          ) : null}
                          <span className="ml-auto">{app.latest_release_date ?? ""}</span>
                        </div>
                      </DiscoveryCard>
                    </Link>
                  );
                })}
              </DiscoveryGrid>
            </DiscoverySection>
          ) : null}

          <ResultsHeader>
            <div className="flex flex-wrap items-center gap-3">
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
                  className="inline-flex items-center whitespace-nowrap rounded-sm text-accent hover:underline underline-offset-4 transition-colors"
                >
                  <Trans>Reset filters</Trans>
                </Link>
              ) : null}
            </div>
            <div>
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
            </div>
          </ResultsHeader>

          {filteredApps.length > 0 ? (
            <section className="app-grid">
              {filteredApps.map((app) => (
                <AppCard key={app.id} app={app} />
              ))}
            </section>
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
        </div>
      </CatalogLayout>
    </Page>
  );
};
