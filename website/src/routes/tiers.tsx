import {createFileRoute, Link} from "@tanstack/react-router";
import {ArrowRight, CheckCircle2, ShieldAlert} from "lucide-react";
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

const GuaranteeBox = tiwi.section`
  mt-10
  rounded-2xl
  border
  border-stone-200
  bg-zinc-950
  p-6
  sm:p-8
  text-zinc-100
  dark:border-zinc-800
  dark:bg-zinc-900
`;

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

      <GuaranteeBox>
        <div className="flex items-center gap-2 text-coral-500 text-xs font-semibold uppercase tracking-wider">
          <ShieldAlert size={15} />
          <span>{t.tiersPage.baselineEyebrow}</span>
        </div>
        <h2 className="mt-2 text-xl font-semibold text-white">
          {t.tiersPage.baselineHeading}
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 text-sm text-zinc-300">
          {t.tiersPage.baselineBullets.map((line) => (
            <li key={line}>• {line}</li>
          ))}
        </ul>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-medium text-zinc-950 hover:bg-stone-100 transition-colors"
          >
            <span>{t.tiersPage.browseAll(stats.total)}</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </GuaranteeBox>
    </Page>
  );
}
