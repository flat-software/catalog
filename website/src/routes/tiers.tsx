import {createFileRoute, Link} from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  MonitorCheck,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import tiwi from "tiwi";
import {TierBadge} from "../components/TierBadge";
import {useLocale} from "../lib/i18n";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/tiers")({
  loader: () => getCatalogIndex(),
  head: () => ({
    meta: [
      {title: "Validation Tiers — Flatport"},
      {
        name: "description",
        content:
          "How Flatport's Gold, Silver, and Compatible trust tiers work so you know what to expect before installing.",
      },
    ],
  }),
  component: TiersPage,
});

const Page = tiwi.div`
  mx-auto
  max-w-4xl
  px-4
  pt-12
  sm:px-6
`;

const Title = tiwi.h1`
  text-3xl
  sm:text-4xl
  font-bold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
`;

const Lead = tiwi.p`
  mt-3
  text-base
  sm:text-lg
  leading-relaxed
  text-zinc-600
  dark:text-zinc-300
`;

const TierGrid = tiwi.div`
  mt-10
  space-y-5
`;

const TierCard = tiwi.section`
  rounded-2xl
  border
  bg-white
  p-6
  sm:p-7
  shadow-2xs
  dark:bg-zinc-900/80
  ${{
    tier: {
      gold: `border-amber-300/70 dark:border-amber-400/30`,
      silver: `border-stone-200 dark:border-zinc-800`,
      compatible: `border-sky-200 dark:border-sky-400/30`,
    },
  }}
`;

const TierTop = tiwi.div`
  flex
  flex-wrap
  items-center
  justify-between
  gap-3
`;

const CountPill = tiwi.span`
  text-xs
  font-medium
  text-zinc-500
  dark:text-zinc-400
`;

const TierDesc = tiwi.p`
  mt-3
  text-sm
  leading-relaxed
  text-zinc-700
  dark:text-zinc-300
`;

const BulletList = tiwi.ul`
  mt-4
  space-y-2
  text-sm
  text-zinc-600
  dark:text-zinc-300
`;

const BaselineCard = tiwi.section`
  mt-10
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

const BaselineEyebrow = tiwi.div`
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
  dark:bg-coral-500/15
  dark:text-coral-400
  dark:ring-coral-500/30
`;

const BaselineTitle = tiwi.h2`
  mt-3.5
  text-xl
  sm:text-2xl
  font-semibold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
`;

const BaselineSubtitle = tiwi.p`
  mt-1.5
  max-w-2xl
  text-sm
  leading-relaxed
  text-zinc-600
  dark:text-zinc-400
`;

const SafetyGrid = tiwi.div`
  mt-6
  grid
  gap-3.5
  sm:grid-cols-2
`;

const SafetyTile = tiwi.div`
  rounded-2xl
  border
  border-stone-200/80
  bg-stone-50/70
  p-4
  dark:border-zinc-800
  dark:bg-zinc-950/50
`;

const SafetyTileHeader = tiwi.div`
  flex
  items-center
  gap-2.5
`;

const SafetyIconBox = tiwi.span`
  inline-flex
  size-8
  shrink-0
  items-center
  justify-center
  rounded-xl
  bg-white
  text-coral-600
  ring-1
  ring-stone-200/90
  shadow-2xs
  dark:bg-zinc-900
  dark:text-coral-400
  dark:ring-zinc-800
`;

const SafetyTileTitle = tiwi.h3`
  text-sm
  font-semibold
  text-zinc-950
  dark:text-zinc-100
`;

const SafetyTileDesc = tiwi.p`
  mt-2
  text-xs
  leading-relaxed
  text-zinc-600
  dark:text-zinc-400
`;

const BaselineFooter = tiwi.div`
  mt-6
  pt-5
  border-t
  border-stone-100
  dark:border-zinc-800
  flex
  items-center
  justify-end
`;

const BrowseLink = tiwi(Link)`
  inline-flex
  h-10
  items-center
  gap-1.5
  rounded-xl
  bg-zinc-950
  px-4
  text-sm
  font-medium
  text-white
  hover:bg-zinc-800
  dark:bg-zinc-100
  dark:text-zinc-950
  dark:hover:bg-white
  transition-colors
`;

const SAFETY_ICONS = [Lock, KeyRound, RefreshCw, MonitorCheck] as const;

function TiersPage() {
  const {stats} = Route.useLoaderData();
  const {t} = useLocale();

  return (
    <Page>
      <Title>{t.tiersPage.title}</Title>
      <Lead>{t.tiersPage.lead}</Lead>

      <TierGrid>
        <TierCard $tier="gold">
          <TierTop>
            <TierBadge tier="gold" size="md" />
            <CountPill>{t.tiersPage.currentlyCount(stats.gold, t.tiers.gold.label)}</CountPill>
          </TierTop>
          <TierDesc>
            <strong className="text-zinc-950 dark:text-zinc-50">{t.tiersPage.goldIntro}</strong>{" "}
            {t.tiersPage.goldBody}
          </TierDesc>
          <BulletList>
            {t.tiersPage.goldBullets.map((line) => (
              <li key={line} className="flex items-start gap-2">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-amber-500 dark:text-amber-400" />
                <span>{line}</span>
              </li>
            ))}
          </BulletList>
        </TierCard>

        <TierCard $tier="silver">
          <TierTop>
            <TierBadge tier="silver" size="md" />
            <CountPill>{t.tiersPage.currentlyCount(stats.silver, t.tiers.silver.label)}</CountPill>
          </TierTop>
          <TierDesc>
            <strong className="text-zinc-950 dark:text-zinc-50">{t.tiersPage.silverIntro}</strong>{" "}
            {t.tiersPage.silverBody}
          </TierDesc>
          <BulletList>
            {t.tiersPage.silverBullets.map((line) => (
              <li key={line} className="flex items-start gap-2">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                <span>{line}</span>
              </li>
            ))}
          </BulletList>
        </TierCard>

        <TierCard $tier="compatible">
          <TierTop>
            <TierBadge tier="compatible" size="md" />
            <CountPill>
              {t.tiersPage.currentlyCount(stats.compatible, t.tiers.compatible.label)}
            </CountPill>
          </TierTop>
          <TierDesc>
            <strong className="text-zinc-950 dark:text-zinc-50">{t.tiersPage.compatIntro}</strong>{" "}
            {t.tiersPage.compatBody}
          </TierDesc>
          <BulletList>
            {t.tiersPage.compatBullets.map((line) => (
              <li key={line} className="flex items-start gap-2">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-400" />
                <span>{line}</span>
              </li>
            ))}
          </BulletList>
        </TierCard>
      </TierGrid>

      <BaselineCard>
        <BaselineEyebrow>
          <ShieldCheck size={13} />
          <span>{t.tiersPage.baselineEyebrow}</span>
        </BaselineEyebrow>
        <BaselineTitle>{t.tiersPage.baselineHeading}</BaselineTitle>
        <BaselineSubtitle>{t.tiersPage.baselineSubtitle}</BaselineSubtitle>

        <SafetyGrid>
          {t.tiersPage.baselineItems.map((item, idx) => {
            const Icon = SAFETY_ICONS[idx] ?? ShieldCheck;
            return (
              <SafetyTile key={item.title}>
                <SafetyTileHeader>
                  <SafetyIconBox>
                    <Icon size={16} />
                  </SafetyIconBox>
                  <SafetyTileTitle>{item.title}</SafetyTileTitle>
                </SafetyTileHeader>
                <SafetyTileDesc>{item.desc}</SafetyTileDesc>
              </SafetyTile>
            );
          })}
        </SafetyGrid>

        <BaselineFooter>
          <BrowseLink to="/">
            <span>{t.tiersPage.browseAll(stats.total)}</span>
            <ArrowRight size={14} />
          </BrowseLink>
        </BaselineFooter>
      </BaselineCard>
    </Page>
  );
}
