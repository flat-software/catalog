import {createFileRoute, Link} from "@tanstack/react-router";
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
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import {useEffect, useMemo, useState} from "react";
import tiwi from "tiwi";
import {AppCard} from "../components/AppCard";
import {AppIcon} from "../components/AppIcon";
import {TierBadge} from "../components/TierBadge";
import {Button, ButtonBase} from "../components/ui/Button";
import {Select, SelectItem} from "../components/ui/Select";
import {appSupportsLocale, type TierBadgeId} from "../data/types";
import {LOCALE_LABELS, useLocale} from "../lib/i18n";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/")({
  loader: () => getCatalogIndex(),
  component: HomePage,
});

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

const Eyebrow = tiwi.div`
  inline-flex
  max-w-full
  items-center
  gap-1.5
  whitespace-nowrap
  rounded-full
  bg-coral-50
  px-3
  py-1
  text-xs
  font-semibold
  text-coral-700
  ring-1
  ring-coral-500/20
  dark:bg-coral-500/15
  dark:text-coral-400
  dark:ring-coral-500/30
  [&_svg]:shrink-0
`;

const HeroTitle = tiwi.h1`
  mt-4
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

const ResetFiltersBtn = tiwi(ButtonBase)`
  rounded-sm
  text-coral-600
  hover:text-coral-700
  dark:text-coral-400
  dark:hover:text-coral-300
`;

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

type SortOption = "featured" | "updated" | "installed" | "stars" | "az";

function HomePage() {
  const {apps, stats, categories} = Route.useLoaderData();
  const {locale, t} = useLocale();

  const [query, setQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<"all" | TierBadgeId>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [armOnly, setArmOnly] = useState(false);
  const [localeOnly, setLocaleOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("featured");

  const hasInstallStats = useMemo(
    () => apps.some((app) => (app.installs_30d ?? 0) > 0),
    [apps],
  );
  const effectiveSortBy: SortOption =
    sortBy === "installed" && !hasInstallStats ? "featured" : sortBy;

  useEffect(() => {
    if (locale === "en") {
      setLocaleOnly(false);
    }
  }, [locale]);

  const sortLabels: Record<SortOption, string> = {
    featured: t.home.sortFeatured,
    updated: t.home.sortRecentlyUpdated,
    installed: t.home.sortMostInstalled,
    stars: t.home.sortMostStarred,
    az: t.home.sortAZ,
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
        if (categoryFilter !== "all" && app.category !== categoryFilter) {
          return false;
        }
        if (armOnly && !app.arches.includes("aarch64")) {
          return false;
        }
        if (localeOnly && locale !== "en" && !appSupportsLocale(app.languages, locale)) {
          return false;
        }
        if (!q) {
          return true;
        }
        const locSummary = (app.summaries[locale] ?? app.summary).toLowerCase();
        const locCategory = (t.categories[app.category] ?? app.category).toLowerCase();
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
  }, [apps, query, tierFilter, categoryFilter, armOnly, localeOnly, effectiveSortBy, locale, t.categories]);

  const hasFilters =
    query.trim().length > 0 ||
    tierFilter !== "all" ||
    categoryFilter !== "all" ||
    armOnly ||
    localeOnly;

  return (
    <Page>
      <Hero>
        <HeroGlow />
        <div className="relative">
          <Eyebrow>
            <Sparkles size={13} />
            <span>{t.home.eyebrow}</span>
          </Eyebrow>

          <HeroTitle>
            {t.home.titleLead}{" "}
            <span className="text-coral-600 dark:text-coral-400">{t.home.titleAccent}</span>
          </HeroTitle>

          <HeroSubtitle>{t.home.subtitle}</HeroSubtitle>

          <HeroActions>
            <Button
              variant="primary"
              size="lg"
              className="gap-2"
              render={<a href="/repo.flatpakrepo" download="flatport.flatpakrepo" />}
            >
              <Download size={15} />
              <span>{t.home.addRepoCta}</span>
            </Button>
            <Button
              variant="secondary"
              size="lg"
              render={<Link to="/tiers" />}
            >
              <span>{t.home.howTiersWork}</span>
              <ArrowRight size={14} />
            </Button>
            <Button
              variant="ghost"
              size="lg"
              className="gap-2"
              render={<Link to="/setup" />}
            >
              <Terminal size={15} />
              <span>{t.home.terminalSetup}</span>
            </Button>
          </HeroActions>

          <StatsRow>
            <StatItem>
              <ShieldCheck size={15} className="text-coral-600 dark:text-coral-400" />
              <StatValue>{stats.total}</StatValue>
              <span>{t.home.verifiedApps}</span>
            </StatItem>
            <StatItem>
              <span className="size-2 rounded-full bg-amber-400" />
              <StatValue>{stats.gold}</StatValue>
              <span>{t.tiers.gold.label}</span>
            </StatItem>
            <StatItem>
              <span className="size-2 rounded-full bg-zinc-400" />
              <StatValue>{stats.silver}</StatValue>
              <span>{t.tiers.silver.label}</span>
            </StatItem>
            <StatItem>
              <span className="size-2 rounded-full bg-sky-500" />
              <StatValue>{stats.compatible}</StatValue>
              <span>{t.tiers.compatible.label}</span>
            </StatItem>
            <StatItem>
              <Cpu size={15} className="text-emerald-600 dark:text-emerald-400" />
              <StatValue>{stats.arm64}</StatValue>
              <span>ARM64 + x86_64</span>
            </StatItem>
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
              placeholder={t.home.searchPlaceholder}
              aria-label={t.home.searchPlaceholder}
            />
            {query ? (
              <ClearSearch
                onClick={() => setQuery("")}
                aria-label="Clear search"
              >
                <X size={14} />
              </ClearSearch>
            ) : null}
          </SearchBox>

          <FilterGroup>
            {(
              [
                ["all", `${t.home.all} (${stats.total})`],
                ["gold", `${t.tiers.gold.label} (${stats.gold})`],
                ["silver", `${t.tiers.silver.label} (${stats.silver})`],
                ["compatible", `${t.tiers.compatible.label} (${stats.compatible})`],
              ] as const
            ).map(([key, label]) => (
              <FilterPill
                key={key}
                onClick={() => setTierFilter(key)}
                $active={tierFilter === key}
                $inactive={tierFilter !== key}
                aria-pressed={tierFilter === key}
              >
                {label}
              </FilterPill>
            ))}

            <FilterPill
              onClick={() => setArmOnly((v) => !v)}
              $active={armOnly}
              $inactive={!armOnly}
              aria-pressed={armOnly}
            >
              <Cpu size={13} />
              <span>ARM64</span>
            </FilterPill>

            {locale !== "en" ? (
              <FilterPill
                onClick={() => setLocaleOnly((v) => !v)}
                $active={localeOnly}
                $inactive={!localeOnly}
                aria-pressed={localeOnly}
              >
                <Languages size={13} />
                <span>{t.home.supportsLocaleFilter(LOCALE_LABELS[locale])}</span>
              </FilterPill>
            ) : null}
          </FilterGroup>
        </SearchRow>

        <CategoryBar>
          <FilterPill
            onClick={() => setCategoryFilter("all")}
            $active={categoryFilter === "all"}
            $inactive={categoryFilter !== "all"}
            aria-pressed={categoryFilter === "all"}
          >
            {t.home.allCategories}
          </FilterPill>
          {categories.map((cat) => (
            <FilterPill
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              $active={categoryFilter === cat}
              $inactive={categoryFilter !== cat}
              aria-pressed={categoryFilter === cat}
            >
              {t.categories[cat] ?? cat}
            </FilterPill>
          ))}
        </CategoryBar>
      </ControlsSection>

      {!hasFilters && recentlyUpdatedApps.length > 0 ? (
        <DiscoverySection aria-label={t.home.recentlyUpdatedTitle}>
          <DiscoveryHeader>
            <DiscoveryTitleRow>
              <Clock size={14} className="text-coral-600 dark:text-coral-400" />
              <DiscoveryHeading>{t.home.recentlyUpdatedTitle}</DiscoveryHeading>
              <DiscoverySubtitle>· {t.home.recentlyUpdatedSubtitle}</DiscoverySubtitle>
            </DiscoveryTitleRow>
            {effectiveSortBy !== "updated" ? (
              <DiscoveryActionBtn onClick={() => setSortBy("updated")}>
                <span>{t.home.recentlyUpdatedAction}</span>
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
                                  title={t.app.developerApproved}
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
                      <span>{app.latest_version ? `v${app.latest_version}` : ""}</span>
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
          <span>{t.home.showing(filteredApps.length, stats.total)}</span>
          {hasFilters ? (
            <ResetFiltersBtn
              onClick={() => {
                setQuery("");
                setTierFilter("all");
                setCategoryFilter("all");
                setArmOnly(false);
                setLocaleOnly(false);
              }}
            >
              {t.home.resetFilters}
            </ResetFiltersBtn>
          ) : null}
        </div>
        <ResultsActions>
          <Select<SortOption>
            value={effectiveSortBy}
            onValueChange={setSortBy}
            label={t.home.sortLabel}
            selectedLabel={sortLabels[effectiveSortBy]}
            leadingIcon={
              <ArrowUpDown size={13} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
            }
          >
            <SelectItem value="featured">{t.home.sortFeatured}</SelectItem>
            <SelectItem value="updated">{t.home.sortRecentlyUpdated}</SelectItem>
            {hasInstallStats ? (
              <SelectItem value="installed">{t.home.sortMostInstalled}</SelectItem>
            ) : null}
            <SelectItem value="stars">{t.home.sortMostStarred}</SelectItem>
            <SelectItem value="az">{t.home.sortAZ}</SelectItem>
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
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{t.home.emptyTitle}</p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{t.home.emptySubtitle}</p>
        </EmptyState>
      )}
    </Page>
  );
}
