import {createFileRoute, Link} from "@tanstack/react-router";
import {ArrowRight, Cpu, Download, Search, ShieldCheck, Sparkles, X} from "lucide-react";
import {useMemo, useState} from "react";
import tiwi from "tiwi";
import {AppCard} from "../components/AppCard";
import {CopyCommand} from "../components/CopyCommand";
import {
  catalog,
  getAllCategories,
  getCatalogStats,
  getPrimaryCategory,
  type TierBadgeId,
} from "../data/catalog";

export const Route = createFileRoute("/")({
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
`;

const Eyebrow = tiwi.div`
  inline-flex
  items-center
  gap-1.5
  rounded-full
  bg-coral-50
  px-3
  py-1
  text-xs
  font-semibold
  text-coral-700
  ring-1
  ring-coral-500/20
`;

const HeroTitle = tiwi.h1`
  mt-4
  max-w-3xl
  text-3xl
  sm:text-5xl
  font-bold
  tracking-tight
  text-zinc-950
  leading-[1.08]
`;

const HeroSubtitle = tiwi.p`
  mt-4
  max-w-2xl
  text-base
  sm:text-lg
  leading-relaxed
  text-zinc-600
`;

const SetupGrid = tiwi.div`
  mt-7
  grid
  gap-3
  lg:grid-cols-[1fr_auto]
  lg:items-center
`;

const HeroActions = tiwi.div`
  flex
  flex-wrap
  items-center
  gap-2.5
`;

const PrimaryCta = tiwi.a`
  inline-flex
  items-center
  justify-center
  gap-2
  rounded-xl
  bg-zinc-950
  px-4
  py-2.5
  text-sm
  font-medium
  text-white
  hover:bg-zinc-800
  transition-colors
`;

const SecondaryLink = tiwi(Link)`
  inline-flex
  items-center
  justify-center
  gap-1.5
  rounded-xl
  border
  border-stone-200
  bg-stone-50
  px-4
  py-2.5
  text-sm
  font-medium
  text-zinc-800
  hover:bg-stone-100
  transition-colors
`;

const StatsRow = tiwi.div`
  mt-7
  pt-6
  border-t
  border-stone-100
  flex
  flex-wrap
  items-center
  gap-x-6
  gap-y-2
  text-xs
  sm:text-sm
  text-zinc-600
`;

const StatItem = tiwi.div`
  inline-flex
  items-center
  gap-1.5
`;

const StatValue = tiwi.span`
  font-semibold
  text-zinc-950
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
  rounded-xl
  border
  border-stone-200
  bg-white
  py-2.5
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
`;

const ClearSearch = tiwi.button`
  absolute
  right-2.5
  top-1/2
  -translate-y-1/2
  rounded-md
  p-1
  text-zinc-400
  hover:text-zinc-700
  cursor-pointer
`;

const FilterGroup = tiwi.div`
  flex
  flex-wrap
  items-center
  gap-2
`;

const FilterPill = tiwi.button`
  inline-flex
  items-center
  gap-1.5
  rounded-full
  px-3.5
  py-1.5
  text-xs
  font-medium
  border
  cursor-pointer
  transition-colors
  ${{
    active: `bg-zinc-950 border-zinc-950 text-white`,
    inactive: `bg-white border-stone-200 text-zinc-700 hover:border-stone-300 hover:bg-stone-50`,
  }}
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
  items-center
  justify-between
  text-xs
  font-medium
  text-zinc-500
`;

const AppGrid = tiwi.section`
  grid
  grid-cols-1
  gap-4
  sm:grid-cols-2
  lg:grid-cols-3
`;

const EmptyState = tiwi.div`
  rounded-2xl
  border
  border-dashed
  border-stone-300
  bg-white
  p-12
  text-center
`;

const TIER_ORDER: Record<TierBadgeId, number> = {
  gold: 0,
  silver: 1,
  compatible: 2,
  pending: 3,
};

function HomePage() {
  const stats = useMemo(() => getCatalogStats(), []);
  const categories = useMemo(() => getAllCategories(), []);

  const [query, setQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<"all" | TierBadgeId>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [armOnly, setArmOnly] = useState(false);

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...catalog.apps]
      .filter((app) => {
        if (tierFilter !== "all" && app.validation.badge !== tierFilter) {
          return false;
        }
        if (categoryFilter !== "all" && getPrimaryCategory(app) !== categoryFilter) {
          return false;
        }
        if (armOnly && !app.arches.includes("aarch64")) {
          return false;
        }
        if (!q) {
          return true;
        }
        return (
          app.name.toLowerCase().includes(q) ||
          app.id.toLowerCase().includes(q) ||
          app.summary.toLowerCase().includes(q) ||
          app.developer.toLowerCase().includes(q) ||
          getPrimaryCategory(app).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const tierDiff = TIER_ORDER[a.validation.badge] - TIER_ORDER[b.validation.badge];
        if (tierDiff !== 0) return tierDiff;
        return a.name.localeCompare(b.name);
      });
  }, [query, tierFilter, categoryFilter, armOnly]);

  const hasFilters =
    query.trim().length > 0 ||
    tierFilter !== "all" ||
    categoryFilter !== "all" ||
    armOnly;

  return (
    <Page>
      <Hero>
        <HeroGlow />
        <div className="relative">
          <Eyebrow>
            <Sparkles size={13} />
            <span>OSTree Flatpak Repository · Dual-Key GPG Signed</span>
          </Eyebrow>

          <HeroTitle>
            Curated Linux desktop apps,{" "}
            <span className="text-coral-600">hardware-verified.</span>
          </HeroTitle>

          <HeroSubtitle>
            Real Flatpak packages with tight sandboxes, native Wayland testing,
            ARM64 builds, and transparent Gold, Silver, and Compatible trust tiers.
          </HeroSubtitle>

          <SetupGrid>
            <CopyCommand command="flatpak remote-add --if-not-exists flatport https://flatport.org/repo.flatpakrepo" />
            <HeroActions>
              <PrimaryCta href="/repo.flatpakrepo" download="flatport.flatpakrepo">
                <Download size={15} />
                <span>.flatpakrepo</span>
              </PrimaryCta>
              <SecondaryLink to="/tiers">
                <span>How tiers work</span>
                <ArrowRight size={14} />
              </SecondaryLink>
            </HeroActions>
          </SetupGrid>

          <StatsRow>
            <StatItem>
              <ShieldCheck size={15} className="text-coral-600" />
              <StatValue>{stats.total}</StatValue>
              <span>verified apps</span>
            </StatItem>
            <StatItem>
              <span className="size-2 rounded-full bg-amber-400" />
              <StatValue>{stats.gold}</StatValue>
              <span>Gold</span>
            </StatItem>
            <StatItem>
              <span className="size-2 rounded-full bg-zinc-400" />
              <StatValue>{stats.silver}</StatValue>
              <span>Silver</span>
            </StatItem>
            <StatItem>
              <span className="size-2 rounded-full bg-sky-500" />
              <StatValue>{stats.compatible}</StatValue>
              <span>Compatible</span>
            </StatItem>
            <StatItem>
              <Cpu size={15} className="text-emerald-600" />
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
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <SearchInput
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search apps, developers, or App IDs..."
              aria-label="Search apps"
            />
            {query ? (
              <ClearSearch
                type="button"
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
                ["all", `All (${stats.total})`],
                ["gold", `Gold (${stats.gold})`],
                ["silver", `Silver (${stats.silver})`],
                ["compatible", `Compatible (${stats.compatible})`],
              ] as const
            ).map(([key, label]) => (
              <FilterPill
                key={key}
                type="button"
                onClick={() => setTierFilter(key)}
                $active={tierFilter === key}
                $inactive={tierFilter !== key}
              >
                {label}
              </FilterPill>
            ))}

            <FilterPill
              type="button"
              onClick={() => setArmOnly((v) => !v)}
              $active={armOnly}
              $inactive={!armOnly}
            >
              <Cpu size={13} />
              <span>ARM64</span>
            </FilterPill>
          </FilterGroup>
        </SearchRow>

        <CategoryBar>
          <FilterPill
            type="button"
            onClick={() => setCategoryFilter("all")}
            $active={categoryFilter === "all"}
            $inactive={categoryFilter !== "all"}
          >
            All Categories
          </FilterPill>
          {categories.map((cat) => (
            <FilterPill
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              $active={categoryFilter === cat}
              $inactive={categoryFilter !== cat}
            >
              {cat}
            </FilterPill>
          ))}
        </CategoryBar>
      </ControlsSection>

      <ResultsHeader>
        <span>
          Showing {filteredApps.length} of {stats.total} apps
        </span>
        {hasFilters ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setTierFilter("all");
              setCategoryFilter("all");
              setArmOnly(false);
            }}
            className="text-coral-600 hover:text-coral-700 cursor-pointer"
          >
            Reset filters
          </button>
        ) : null}
      </ResultsHeader>

      {filteredApps.length > 0 ? (
        <AppGrid>
          {filteredApps.map((app) => (
            <AppCard key={app.id} app={app} />
          ))}
        </AppGrid>
      ) : (
        <EmptyState>
          <p className="text-sm font-medium text-zinc-900">No apps match those filters.</p>
          <p className="mt-1 text-xs text-zinc-500">
            Try clearing your search or switching tiers.
          </p>
        </EmptyState>
      )}
    </Page>
  );
}
