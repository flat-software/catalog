import {Trans, useLingui} from "@lingui/react/macro";
import {Link, useNavigate} from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpDown,
  Award,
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
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";
import {
  type CSSProperties,
  type FC,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import tiwi from "tiwi";
import {
  appSupportsLocale,
  type CatalogIndexPayload,
  hasDisplayableInstalls,
  type TierBadgeId,
} from "../data/types";
import {
  buildCatalogLinkTarget,
  type CatalogLinkTarget,
  type CatalogSearchParams,
  type CatalogTier,
  cleanCatalogSearch,
  findCategoryBySlug,
  type NonFeaturedSort,
  type SortOption,
  stripSortFromSearch,
  toCategorySlug,
} from "../lib/catalogRoutes";
import {CATEGORY_LABELS, LOCALE_LABELS, TIER_LABELS, useLocale} from "../lib/i18n";
import {AppCard} from "./AppCard";
import {Harbor} from "./Harbor";
import {Page} from "./Page";
import {Button, ButtonBase} from "./ui/Button";
import {Select, SelectItem} from "./ui/Select";

export interface CatalogViewProps {
  readonly data: CatalogIndexPayload;
  readonly initialCategory: string; // "all" or category slug
  readonly initialTier: "all" | CatalogTier;
  readonly initialSort?: SortOption;
  readonly search: CatalogSearchParams;
  readonly showHero?: boolean;
  readonly paginateHome?: boolean;
  readonly infiniteScroll?: boolean;
}

const HOME_APP_LIMIT = 18;
const INFINITE_BATCH_SIZE = 24;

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
  surface harbor-banner relative isolate mt-6 flex items-center overflow-hidden
  rounded-[10px] p-5 pt-[52%] sm:mt-7 sm:p-7 sm:pt-[51%]
  md:min-h-[min(23vw,17rem)] md:py-7 lg:px-8 xl:px-9
`;

const HeroTitle = tiwi.h1`
  display-title mt-2.5 text-[1.625rem] text-[#1c3147] dark:text-[#fff6e6]
  sm:text-[clamp(1.75rem,3vw,2.25rem)]!
`;

const HeroSubtitle = tiwi.p`
  mt-2.5 max-w-[52ch] text-sm leading-[1.55] text-[#53565b] dark:text-[#cacbde] lg:text-[15px]
`;

const HeroActions = tiwi.div`
  mt-4 flex flex-wrap items-center gap-2.5 text-[13px] font-medium
  max-sm:flex-col max-sm:items-stretch max-sm:[&>a]:w-full sm:mt-5
`;

const StatsRow = tiwi.div`
  inline-flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-medium text-[#53565b] dark:text-[#cacbde]
`;

const StatItem = tiwi.div`
  inline-flex items-center gap-1.5
`;

const StatValue = tiwi.span`
  font-semibold text-ink
`;

const FilterBarWrap = tiwi.div`
  sticky
  top-[57px]
  z-30
  -mx-2
  px-2
  py-2.5
  bg-canvas/90
  backdrop-blur-xl
  border-b
  border-transparent
  transition-colors
  duration-150
  ${{
    stuck: `border-rule!`,
  }}
`;

const FilterBarInner = tiwi.div`
  flex
  flex-col
  gap-2
  lg:flex-row
  lg:items-center
  lg:gap-2.5
`;

const CategoryBar = tiwi.div`
  category-list
  flex
  min-w-0
  flex-1
  items-center
  gap-1.5
  overflow-x-auto
  py-0.5
`;

const ControlsGroup = tiwi.div`
  flex
  shrink-0
  items-center
  gap-1.5
  overflow-x-auto
  py-0.5
  [scrollbar-width:none]
  [&::-webkit-scrollbar]:hidden
`;

const ToggleSwitch: FC = () => (
  <span className="switch-track" aria-hidden="true">
    <span className="switch-thumb" />
  </span>
);

const QueryChip = tiwi(ButtonBase)`
  inline-flex
  h-6
  items-center
  gap-1
  rounded-md
  bg-coral-50
  px-2
  text-xs
  font-medium
  text-accent
  hover:bg-coral-100
  dark:bg-coral-500/15
  dark:hover:bg-coral-500/25
`;

interface CatalogFilterLinkProps {
  readonly target: CatalogLinkTarget;
  readonly search: CatalogSearchParams;
  readonly active: boolean;
  readonly baseClassName?: string;
  readonly children: ReactNode;
}

const CatalogFilterLink: FC<CatalogFilterLinkProps> = ({
  target,
  search,
  active,
  baseClassName = "catalog-filter",
  children,
}) => {
  const className = active ? `${baseClassName} is-selected` : baseClassName;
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
    case "/browse":
      return (
        <Link
          to="/browse"
          search={search}
          resetScroll={false}
          className={className}
          aria-current={ariaCurrent}
        >
          {children}
        </Link>
      );
    case "/browse/$sort":
      return (
        <Link
          to="/browse/$sort"
          params={target.params}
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
    case "/categories/$category/sort/$sort":
      return (
        <Link
          to="/categories/$category/sort/$sort"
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
    case "/tiers/$tier/sort/$sort":
      return (
        <Link
          to="/tiers/$tier/sort/$sort"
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
    case "/categories/$category/$tier/sort/$sort":
      return (
        <Link
          to="/categories/$category/$tier/sort/$sort"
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

const ResultsHeader = tiwi.div`
  mt-5
  mb-3
  flex
  flex-wrap
  items-center
  justify-between
  gap-x-3
  gap-y-2
  text-xs
  font-medium
  text-muted
`;

const DiscoverySection = tiwi.section`
  mt-5
`;

const DiscoveryHeader = tiwi.div`
  mb-2.5
  flex
  flex-wrap
  items-center
  justify-between
  gap-2
`;

const DiscoveryGrid = tiwi.div`
  grid
  grid-cols-1
  gap-3.5
  sm:grid-cols-2
  lg:grid-cols-3
`;

const EmptyState = tiwi.div`
  surface py-16 text-center
`;

const BrowseFooter = tiwi.div`
  mt-8
  flex
  flex-col
  items-center
  justify-center
  gap-2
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
  initialSort,
  search,
  showHero = false,
  paginateHome = false,
  infiniteScroll = false,
}) => {
  const {apps, stats, categories} = data;
  const navigate = useNavigate();
  const {locale} = useLocale();
  const {i18n, t} = useLingui();

  const resolvedCategory = useMemo(() => {
    if (initialCategory === "all") return "all";
    return findCategoryBySlug(categories, initialCategory) ?? "all";
  }, [categories, initialCategory]);

  const activeCategorySlug = resolvedCategory === "all" ? null : toCategorySlug(resolvedCategory);
  const categoryBarRef = useRef<HTMLDivElement>(null);
  const stickySentinelRef = useRef<HTMLDivElement>(null);
  const [isBarStuck, setIsBarStuck] = useState(false);
  const [catScrollEdges, setCatScrollEdges] = useState({left: false, right: false});

  useEffect(() => {
    if (!showHero) {
      const onScroll = () => setIsBarStuck(window.scrollY > 4);
      onScroll();
      window.addEventListener("scroll", onScroll, {passive: true});
      return () => window.removeEventListener("scroll", onScroll);
    }
    const sentinel = stickySentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsBarStuck(!entry.isIntersecting);
        }
      },
      {rootMargin: "-58px 0px 0px 0px", threshold: 0},
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [showHero]);

  const updateCatScrollEdges = useCallback(() => {
    const el = categoryBarRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setCatScrollEdges((prev) =>
      prev.left === left && prev.right === right ? prev : {left, right},
    );
  }, []);

  useEffect(() => {
    const bar = categoryBarRef.current;
    if (!bar) return;
    const current = bar.querySelector<HTMLElement>(".is-selected");
    if (current && bar.scrollWidth > bar.clientWidth) {
      const offset = current.getBoundingClientRect().left - bar.getBoundingClientRect().left;
      if (offset < 0 || offset + current.offsetWidth > bar.clientWidth) {
        bar.scrollLeft += offset - (bar.clientWidth - current.offsetWidth) / 2;
      }
    }
    updateCatScrollEdges();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateCatScrollEdges);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [activeCategorySlug, locale, updateCatScrollEdges]);

  const categoryMaskStyle = useMemo<CSSProperties | undefined>(() => {
    if (catScrollEdges.left && catScrollEdges.right) {
      const mask =
        "linear-gradient(to right, transparent, black 20px, black calc(100% - 20px), transparent)";
      return {maskImage: mask, WebkitMaskImage: mask};
    }
    if (catScrollEdges.right) {
      const mask = "linear-gradient(to right, black calc(100% - 24px), transparent)";
      return {maskImage: mask, WebkitMaskImage: mask};
    }
    if (catScrollEdges.left) {
      const mask = "linear-gradient(to right, transparent, black 24px)";
      return {maskImage: mask, WebkitMaskImage: mask};
    }
    return undefined;
  }, [catScrollEdges]);

  const tierFilter: "all" | CatalogTier = initialTier;
  const activeTier: CatalogTier | null = tierFilter === "all" ? null : tierFilter;
  const basePath: "/" | "/browse" = showHero ? "/" : "/browse";

  const cleanSearch = useMemo(() => cleanCatalogSearch(search), [search]);
  const filterSearch = useMemo(() => stripSortFromSearch(cleanSearch), [cleanSearch]);
  const query = cleanSearch.q ?? "";
  const armOnly = Boolean(cleanSearch.arm);
  const localeOnly = locale !== "en" && Boolean(cleanSearch.lang);
  const sortBy: SortOption = initialSort ?? cleanSearch.sort ?? "featured";
  const activeSort: NonFeaturedSort | null = sortBy === "featured" ? null : sortBy;

  const currentTarget = useMemo(
    () => buildCatalogLinkTarget(activeCategorySlug, activeTier, basePath, activeSort),
    [activeCategorySlug, activeTier, basePath, activeSort],
  );

  const updateSearch = useCallback(
    (patch: Partial<CatalogSearchParams>, options?: {replace?: boolean}) => {
      const next = stripSortFromSearch(cleanCatalogSearch({...filterSearch, ...patch}));
      void navigate({
        ...currentTarget,
        search: next,
        replace: options?.replace ?? false,
        resetScroll: false,
      });
    },
    [filterSearch, currentTarget, navigate],
  );

  const clearQuery = useCallback(
    () => updateSearch({q: undefined}, {replace: true}),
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
    (value: SortOption) => {
      const nextSort: NonFeaturedSort | null = value === "featured" ? null : value;
      const targetBase: "/" | "/browse" = showHero ? (nextSort ? "/browse" : "/") : "/browse";
      const target = buildCatalogLinkTarget(activeCategorySlug, activeTier, targetBase, nextSort);
      void navigate({
        ...target,
        search: filterSearch,
        resetScroll: showHero && Boolean(nextSort),
      });
    },
    [showHero, activeCategorySlug, activeTier, filterSearch, navigate],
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
    added: t`Recently added`,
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
        const keywordsText = [
          ...(app.keywords ?? []),
          ...(app.keywords_i18n?.[locale] ?? []),
        ]
          .join(" ")
          .toLowerCase();
        const haystack = `${app.name.toLowerCase()} ${app.id.toLowerCase()} ${app.summary.toLowerCase()} ${locSummary} ${app.developer.toLowerCase()} ${app.category.toLowerCase()} ${locCategory} ${keywordsText}`;
        const tokens = q.split(/\s+/).filter(Boolean);
        return tokens.every((token) => haystack.includes(token));
      })
      .sort((a, b) => {
        if (effectiveSortBy === "added") {
          const aMs = a.added_at ? Date.parse(a.added_at) : 0;
          const bMs = b.added_at ? Date.parse(b.added_at) : 0;
          if (bMs !== aMs) return bMs - aMs;
        }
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

  const isHomePreview = paginateHome && !hasFilters && effectiveSortBy === "featured";
  const useInfiniteScroll = infiniteScroll && !isHomePreview;

  const [visibleCount, setVisibleCount] = useState(INFINITE_BATCH_SIZE);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVisibleCount(INFINITE_BATCH_SIZE);
  }, [resolvedCategory, tierFilter, query, armOnly, localeOnly, effectiveSortBy]);

  const displayedApps = useMemo(() => {
    if (isHomePreview) {
      return filteredApps.slice(0, HOME_APP_LIMIT);
    }
    if (useInfiniteScroll) {
      return filteredApps.slice(0, visibleCount);
    }
    return filteredApps;
  }, [filteredApps, isHomePreview, useInfiniteScroll, visibleCount]);

  const hasMoreInfinite = useInfiniteScroll && visibleCount < filteredApps.length;

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(prev + INFINITE_BATCH_SIZE, filteredApps.length));
  }, [filteredApps.length]);

  useEffect(() => {
    if (!hasMoreInfinite) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore();
        }
      },
      {rootMargin: "320px 0px"},
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMoreInfinite, loadMore]);

  const currentLangName = LOCALE_LABELS[locale];
  const shownCount = isHomePreview ? displayedApps.length : filteredApps.length;
  const totalCount = stats.total;

  const resetTarget = useMemo(
    () => buildCatalogLinkTarget(null, null, basePath, activeSort),
    [basePath, activeSort],
  );

  const allCategoriesTarget = buildCatalogLinkTarget(null, activeTier, basePath, activeSort);
  const goldToggleTarget = buildCatalogLinkTarget(
    activeCategorySlug,
    tierFilter === "gold" ? null : "gold",
    basePath,
    activeSort,
  );
  const goldActive = tierFilter === "gold";

  const filterBarContent = (
    <>
      <CategoryBar
        ref={categoryBarRef}
        onScroll={updateCatScrollEdges}
        style={categoryMaskStyle}
      >
        <CatalogFilterLink
          target={allCategoriesTarget}
          search={filterSearch}
          active={resolvedCategory === "all"}
        >
          <LayoutGrid size={14} className="text-coral-600 dark:text-coral-500" />
          <Trans>All</Trans>
        </CatalogFilterLink>
        {categories.map((cat) => {
          const Icon = CATEGORY_ICONS[cat] ?? Monitor;
          const slug = toCategorySlug(cat);
          const target = buildCatalogLinkTarget(slug, activeTier, basePath, activeSort);
          const isActive = resolvedCategory === cat;
          return (
            <CatalogFilterLink
              key={cat}
              target={target}
              search={filterSearch}
              active={isActive}
            >
              <Icon size={14} className={CATEGORY_COLORS[cat]} />
              {CATEGORY_LABELS[cat] ? i18n._(CATEGORY_LABELS[cat]) : cat}
            </CatalogFilterLink>
          );
        })}
      </CategoryBar>

      <div className="hidden h-5 w-px shrink-0 bg-rule lg:block" aria-hidden="true" />

      <ControlsGroup>
        <CatalogFilterLink
          target={goldToggleTarget}
          search={filterSearch}
          active={goldActive}
          baseClassName="filter-toggle"
        >
          <Award
            size={13}
            className={
              goldActive
                ? "text-[#aa6c0c] dark:text-[#e7b75f] fill-[#f6b649]/25"
                : "text-[#aa6c0c] dark:text-[#e7b75f]"
            }
          />
          <span>{i18n._(TIER_LABELS.gold)}</span>
          <ToggleSwitch />
        </CatalogFilterLink>

        <button
          type="button"
          className="filter-toggle"
          onClick={toggleArmOnly}
          aria-pressed={armOnly}
        >
          <Cpu size={13} />
          <span>ARM64</span>
          <ToggleSwitch />
        </button>

        {locale !== "en" ? (
          <button
            type="button"
            className="filter-toggle"
            onClick={toggleLocaleOnly}
            aria-pressed={localeOnly}
          >
            <Languages size={13} />
            <span>
              <Trans>Supports {currentLangName}</Trans>
            </span>
            <ToggleSwitch />
          </button>
        ) : null}
      </ControlsGroup>
    </>
  );

  const browseHeading = useMemo(() => {
    const catName =
      resolvedCategory !== "all"
        ? CATEGORY_LABELS[resolvedCategory]
          ? i18n._(CATEGORY_LABELS[resolvedCategory])
          : resolvedCategory
        : null;
    const tierName = tierFilter !== "all" ? i18n._(TIER_LABELS[tierFilter]) : null;
    if (catName && tierName) return `${catName} · ${tierName}`;
    if (catName) return catName;
    if (tierName) return tierName;
    return t`Catalog`;
  }, [resolvedCategory, tierFilter, i18n, t]);

  return (
    <Page layout="flush">
      {showHero ? (
        <div className="page-width">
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
                <StatItem>
                  <Cpu size={15} className="text-muted" />
                  <StatValue>{stats.arm64}</StatValue>
                  <span>
                    <Trans>on ARM</Trans>
                  </span>
                </StatItem>
              </StatsRow>
              <HeroTitle>
                <Trans>
                  Trusted Linux desktop apps,{" "}
                  <span className="text-[#b44936] dark:text-coral-400">
                    tested on real hardware.
                  </span>
                </Trans>
              </HeroTitle>

              <HeroSubtitle>
                <Trans>
                  Ready to install, kept up to date automatically, and built with clear privacy
                  safeguards, for Intel, AMD, and ARM computers.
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
                <Button
                  variant="ghost"
                  size="md"
                  className="gap-1.5 text-ink/85 hover:bg-black/6 hover:text-ink dark:text-zinc-200 dark:hover:bg-white/10 dark:hover:text-white"
                  render={<Link to="/tiers" />}
                >
                  <span>
                    <Trans>How tiers work</Trans>
                  </span>
                  <ArrowRight size={14} />
                </Button>
              </HeroActions>
            </div>
          </Hero>
        </div>
      ) : null}

      <div className="page-width">
        {showHero ? (
          <div ref={stickySentinelRef} className="mt-3 h-px -mb-px sm:mt-4" aria-hidden="true" />
        ) : null}
        <FilterBarWrap $stuck={isBarStuck}>
          <FilterBarInner>{filterBarContent}</FilterBarInner>
        </FilterBarWrap>
        {showHero && !hasFilters && recentlyUpdatedApps.length > 0 ? (
          <DiscoverySection aria-label={t`Recently Updated`}>
            <DiscoveryHeader>
              <h2 className="section-title">
                <Trans>Recently Updated</Trans>
              </h2>
              <ButtonBase
                type="button"
                onClick={() =>
                  void navigate({
                    to: "/browse/$sort",
                    params: {sort: "updated"},
                  })
                }
                className="gap-1.5 whitespace-nowrap rounded-sm text-xs font-medium text-muted hover:text-accent"
              >
                <span>
                  <Trans>Sort by recent</Trans>
                </span>
                <ArrowRight size={12} />
              </ButtonBase>
            </DiscoveryHeader>

            <DiscoveryGrid>
              {recentlyUpdatedApps.map((app) => (
                <AppCard key={app.id} app={app} />
              ))}
            </DiscoveryGrid>
          </DiscoverySection>
        ) : null}

        <ResultsHeader>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
            {showHero ? (
              <h2 className="section-title text-ink">
                <Trans>All apps</Trans>
              </h2>
            ) : (
              <h1 className="section-title text-ink">
                {browseHeading}
              </h1>
            )}
            <span>
              <Trans>
                Showing {shownCount} of {totalCount} apps
              </Trans>
            </span>
            {query ? (
              <QueryChip type="button" onClick={clearQuery} aria-label={t`Clear search`}>
                <span>“{query}”</span>
                <X size={12} />
              </QueryChip>
            ) : null}
            {hasFilters ? (
              <CatalogFilterLink
                target={resetTarget}
                search={{}}
                active={false}
                baseClassName="inline-flex items-center whitespace-nowrap rounded-sm text-accent hover:underline underline-offset-4 transition-colors"
              >
                <Trans>Reset filters</Trans>
              </CatalogFilterLink>
            ) : null}
          </div>
          <div>
            <Select<SortOption>
              value={effectiveSortBy}
              onValueChange={setSortBy}
              label={t`Sort apps`}
              selectedLabel={sortLabels[effectiveSortBy]}
              surface
              leadingIcon={
                <ArrowUpDown size={13} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
              }
            >
              <SelectItem value="featured">
                <Trans>Featured</Trans>
              </SelectItem>
              <SelectItem value="added">
                <Trans>Recently added</Trans>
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

        {displayedApps.length > 0 ? (
          <section className="app-grid">
            {displayedApps.map((app) => (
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

        {isHomePreview && filteredApps.length > HOME_APP_LIMIT ? (
          <BrowseFooter>
            <Button
              variant="outline"
              size="lg"
              className="gap-2 border-0 bg-panel px-5 text-ink shadow-[var(--surface-shadow)] hover:bg-(--hover-panel) hover:shadow-[var(--surface-shadow-hover)]"
              render={<Link to="/browse" />}
            >
              <span>
                <Trans>Browse all {totalCount} apps</Trans>
              </span>
              <ArrowRight size={15} />
            </Button>
          </BrowseFooter>
        ) : null}

        {hasMoreInfinite ? (
          <BrowseFooter ref={sentinelRef}>
            <Button variant="outline" size="md" onClick={loadMore}>
              <Trans>Load more</Trans>
            </Button>
          </BrowseFooter>
        ) : null}
      </div>
    </Page>
  );
};
