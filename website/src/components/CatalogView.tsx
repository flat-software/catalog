import {Trans, useLingui} from "@lingui/react/macro";
import {Link, useNavigate} from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpDown,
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
import {Harbor} from "./Harbor";
import {Page} from "./Page";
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

const CATEGORY_COLORS: Record<string, string> = {
  "Media & Audio": "text-[#b84e72] dark:text-[#ef97b5]",
  "Design & Photo": "text-[#ce6048] dark:text-[#ff9277]",
  "Developer Tools": "text-[#6761ac] dark:text-[#aba4fa]",
  Productivity: "text-[#ac701d] dark:text-[#edb65f]",
  "Internet & Mail": "text-[#347a9d] dark:text-[#7fc3e5]",
  Communication: "text-[#277e77] dark:text-[#70cbbd]",
  Utilities: "text-[#687489] dark:text-[#a3afc3]",
  "Reading & Notes": "text-[#a66b3d] dark:text-[#e1ab78]",
  Games: "text-[#92589a] dark:text-[#d599df]",
  "Desktop Apps": "text-[#497958] dark:text-[#94cba6]",
};

const Hero = tiwi.section`
  surface harbor-banner relative isolate mt-5 flex items-center overflow-hidden
  rounded-[1.375rem] p-5 pb-[50%] sm:mt-7 sm:p-8 sm:pb-[48%]
  md:min-h-[min(28vw,22rem)] md:py-8 lg:px-10 xl:px-12
`;

const HeroTitle = tiwi.h1`
  display-title mt-3 text-[1.875rem] text-[#1c3147] dark:text-[#fff6e6]
  sm:text-[clamp(2rem,3.5vw,2.75rem)]!
`;

const HeroSubtitle = tiwi.p`
  mt-3 max-w-[55ch] text-[15px] leading-[1.6] text-[#53565b] dark:text-[#cacbde] lg:text-base
`;

const HeroActions = tiwi.div`
  mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 text-[13px] font-medium
  max-sm:justify-center max-sm:[&>a]:w-full sm:mt-6
  [&_a]:inline-flex [&_a]:items-center [&_a]:gap-1.5
`;

const StatsRow = tiwi.div`
  inline-flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-medium text-muted
`;

const StatItem = tiwi.div`
  inline-flex items-center gap-1.5
`;

const StatValue = tiwi.span`
  font-semibold text-ink
`;

const CatalogLayout = tiwi.div`
  mt-4 grid grid-cols-1 items-start gap-4
  lg:mt-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-6
`;

const SearchRow = tiwi.div`
  flex flex-wrap items-center justify-between gap-x-5 gap-y-3
`;

const SearchBox = tiwi.div`
  relative min-w-0 grow basis-72
`;

const SearchInput = tiwi.input`
  h-11 w-full rounded-xl bg-panel shadow-[var(--surface-shadow)] pl-10 pr-9
  text-base text-ink text-ellipsis placeholder:text-sm placeholder:text-muted transition-shadow
  focus:outline-none focus:ring-2 focus:ring-coral-500/35
  sm:text-sm [&::-webkit-search-cancel-button]:hidden
`;

const ClearSearch = tiwi(ButtonBase)`
  absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted hover:text-ink
`;

const FilterGroup = tiwi.div`
  flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-muted
  mt-2 lg:flex-col lg:items-stretch lg:border-t lg:border-rule lg:pt-2
`;

const FilterToggle = tiwi(ButtonBase)`
  gap-2 rounded-md py-2 font-medium hover:text-ink aria-pressed:text-accent
  lg:justify-start! lg:px-2.5 lg:hover:bg-wash [&>svg]:shrink-0 after:shrink-0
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
  tier-list flex max-w-full flex-wrap items-center rounded-xl bg-wash p-1 max-sm:grow max-sm:justify-between
`;

const ResultsHeader = tiwi.div`
  mt-5 mb-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 [&_button]:border-0 [&_button]:bg-panel [&_button]:shadow-[var(--surface-shadow)]
  text-[13px] font-medium text-muted
`;

const DiscoverySection = tiwi.section`
  mt-6
`;

const DiscoveryHeader = tiwi.div`
  mb-3 flex flex-wrap items-center justify-between gap-2
`;

const DiscoveryTitleRow = tiwi.div`
  flex flex-wrap items-baseline gap-x-3 gap-y-1
`;

const DiscoverySubtitle = tiwi.span`
  hidden xl:inline text-[13px] text-muted
`;

const DiscoveryActionBtn = tiwi(ButtonBase)`
  gap-1.5 whitespace-nowrap rounded-sm text-[13px] font-medium text-muted hover:text-accent
`;

const DiscoveryGrid = tiwi.div`
  recent-apps grid grid-cols-1 gap-4 md:grid-cols-3
`;

const EmptyState = tiwi.div`
  surface py-16 text-center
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
        <Harbor />
        <div className="relative min-w-0 md:w-[57%] xl:w-[56%]">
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
              <span className="text-[#b44936] dark:text-coral-400">tested on real hardware.</span>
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
              className="gap-2 max-sm:px-2 max-sm:text-[13px]"
              render={<a href="/repo.flatpakrepo" download="flatport.flatpakrepo" />}
            >
              <Download size={15} />
              <span>
                <Trans>Add Flatport Repository</Trans>
              </span>
            </Button>
            <div className="flex flex-wrap gap-x-4 gap-y-2 max-sm:justify-center">
              <Link to="/tiers" className="hover:text-accent">
                <Trans>How tiers work</Trans>
                <ArrowRight size={14} />
              </Link>
              <Link to="/setup" className="text-muted hover:text-ink">
                <Terminal size={15} />
                <Trans>Terminal setup</Trans>
              </Link>
            </div>
          </HeroActions>
        </div>
      </Hero>

      <CatalogLayout>
        <aside className="min-w-0 lg:sticky lg:top-[5.25rem] lg:surface lg:p-2.5 lg:max-h-[calc(100vh-6.25rem)] lg:overflow-y-auto">
          <CategoryBar ref={categoryBar}>
            <CatalogFilterLink
              target={allCategoriesTarget}
              search={cleanSearch}
              active={resolvedCategory === "all"}
            >
              <LayoutGrid size={17} className="text-coral-600 dark:text-coral-500" />
              <Trans>All Categories</Trans>
            </CatalogFilterLink>
            {categories.map((cat) => {
              const Icon = CATEGORY_ICONS[cat] ?? Monitor;
              const slug = toCategorySlug(cat);
              const target = buildCatalogLinkTarget(slug, activeTier);
              const isActive = resolvedCategory === cat;
              return (
                <CatalogFilterLink key={cat} target={target} search={cleanSearch} active={isActive}>
                  <Icon size={17} className={CATEGORY_COLORS[cat]} />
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
                {recentlyUpdatedApps.map((app) => (
                  <AppCard key={app.id} app={app} recent />
                ))}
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
            <section className="app-grid lg:max-[72rem]:grid-cols-2">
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
