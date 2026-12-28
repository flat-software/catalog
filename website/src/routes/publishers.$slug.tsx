import {createFileRoute, Link, notFound} from "@tanstack/react-router";
import {ArrowLeft, Code2, Cpu, ExternalLink, ShieldCheck} from "lucide-react";
import {useEffect, useState} from "react";
import tiwi from "tiwi";
import {AppCard} from "../components/AppCard";
import {AppIcon} from "../components/AppIcon";
import {EmbedBadgeModal} from "../components/EmbedBadgeModal";
import {Button} from "../components/ui/Button";
import {SITE_ORIGIN} from "../data/types";
import {useLocale} from "../lib/i18n";
import {getCatalogPublisher} from "../server/catalogFns";

export const Route = createFileRoute("/publishers/$slug")({
  loader: async ({params}) => {
    const publisher = await getCatalogPublisher({data: params.slug});
    if (!publisher) {
      throw notFound();
    }
    return publisher;
  },
  head: ({loaderData}) => ({
    meta: [
      {
        title: loaderData
          ? `${loaderData.name} — Flatport`
          : "Publisher Not Found — Flatport",
      },
      {
        name: "description",
        content: loaderData
          ? `Hardware-verified Flatpak apps published by ${loaderData.name} on Flatport.`
          : "Flatport publisher page",
      },
    ],
  }),
  component: PublisherDetailPage,
});

const Page = tiwi.div`
  mx-auto
  max-w-6xl
  px-4
  pt-8
  sm:px-6
  sm:pt-10
`;

const BackLink = tiwi(Link)`
  inline-flex
  items-center
  gap-1.5
  text-sm
  font-medium
  text-zinc-500
  hover:text-zinc-950
  dark:text-zinc-400
  dark:hover:text-zinc-100
  transition-colors
`;

const HeroCard = tiwi.section`
  mt-5
  rounded-3xl
  border
  border-stone-200/90
  bg-white
  p-6
  sm:p-8
  shadow-2xs
  dark:border-zinc-800/90
  dark:bg-zinc-900/80
`;

const HeroRow = tiwi.div`
  flex
  flex-col
  gap-5
  sm:flex-row
  sm:items-center
  sm:justify-between
`;

const Identity = tiwi.div`
  flex
  items-center
  gap-5
  min-w-0
`;

const MosaicWrap = tiwi.div`
  size-18
  sm:size-20
  shrink-0
  rounded-2xl
  border
  border-stone-200
  bg-stone-100/80
  p-2
  dark:border-zinc-700
  dark:bg-zinc-800/80
  grid
  place-items-center
  ${{
    multi: `grid-cols-2 gap-1.5 p-2`,
    single: `grid-cols-1 p-3`,
  }}
`;

const PubTitle = tiwi.h1`
  text-2xl
  sm:text-4xl
  font-bold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
`;

const StatsBar = tiwi.div`
  mt-2.5
  flex
  flex-wrap
  items-center
  gap-x-4
  gap-y-1.5
  text-xs
  sm:text-sm
  text-zinc-600
  dark:text-zinc-400
`;

const SectionHeading = tiwi.h2`
  mt-10
  mb-4
  text-sm
  font-semibold
  tracking-tight
  text-zinc-600
  dark:text-zinc-400
`;

const AppGrid = tiwi.section`
  grid
  grid-cols-1
  gap-4
  sm:grid-cols-2
  lg:grid-cols-3
`;

const HeroActions = tiwi.div`
  flex
  flex-wrap
  items-center
  gap-2
  shrink-0
`;

function PublisherDetailPage() {
  const pub = Route.useLoaderData();
  const {t} = useLocale();
  const [badgeModalOpen, setBadgeModalOpen] = useState(false);
  const isMulti = pub.icons.length > 1;

  useEffect(() => {
    setBadgeModalOpen(false);
  }, [pub.slug]);

  return (
    <Page>
      <BackLink to="/publishers">
        <ArrowLeft size={15} />
        <span>{t.publishersPage.backToPublishers}</span>
      </BackLink>

      <HeroCard>
        <HeroRow>
          <Identity>
            {isMulti ? (
              <MosaicWrap $multi $single={false}>
                {pub.icons.slice(0, 4).map((icon) => (
                  <AppIcon key={icon} src={icon} name={pub.name} size="sm" className="size-full!" />
                ))}
              </MosaicWrap>
            ) : (
              <AppIcon src={pub.icons[0]} name={pub.name} size="lg" />
            )}
            <div className="min-w-0">
              <PubTitle>{pub.name}</PubTitle>
              <StatsBar>
                <span className="inline-flex items-center gap-1.5 font-medium text-zinc-900 dark:text-zinc-100">
                  <ShieldCheck size={15} className="text-coral-600 dark:text-coral-400" />
                  {t.publishersPage.appCount(pub.appCount)}
                </span>
                {pub.goldCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-amber-400" />
                    {pub.goldCount} {t.tiers.gold.label}
                  </span>
                ) : null}
                {pub.silverCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-zinc-400" />
                    {pub.silverCount} {t.tiers.silver.label}
                  </span>
                ) : null}
                {pub.compatibleCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-sky-500" />
                    {pub.compatibleCount} {t.tiers.compatible.label}
                  </span>
                ) : null}
                {pub.arm64Count > 0 ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                    <Cpu size={14} />
                    {pub.arm64Count} ARM64
                  </span>
                ) : null}
              </StatsBar>
            </div>
          </Identity>

          <HeroActions>
            {pub.website ? (
              <Button
                variant="secondary"
                size="md"
                render={<a href={pub.website} target="_blank" rel="noreferrer" />}
              >
                <span>{t.publishersPage.website}</span>
                <ExternalLink size={14} className="text-zinc-400" />
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="md"
              onClick={() => setBadgeModalOpen(true)}
            >
              <Code2 size={14} className="text-zinc-400" />
              <span>{t.badge.embedButton}</span>
            </Button>
          </HeroActions>
        </HeroRow>
      </HeroCard>

      <SectionHeading>{t.publishersPage.appsBy(pub.name)}</SectionHeading>
      <AppGrid>
        {pub.apps.map((app) => (
          <AppCard key={app.id} app={app} />
        ))}
      </AppGrid>

      <EmbedBadgeModal
        open={badgeModalOpen}
        onOpenChange={setBadgeModalOpen}
        targetUrl={`${SITE_ORIGIN}/publishers/${pub.slug}`}
        targetName={pub.name}
      />
    </Page>
  );
}
