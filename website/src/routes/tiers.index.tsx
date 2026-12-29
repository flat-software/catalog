import {Trans, useLingui} from "@lingui/react/macro";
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
import {Button} from "../components/ui/Button";
import {SITE_ORIGIN} from "../data/types";
import {TIER_LABELS} from "../lib/i18n";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/tiers/")({
  loader: () => getCatalogIndex(),
  head: () => ({
    meta: buildOgMeta({
      title: "Validation Tiers — Flatport",
      description:
        "How Flatport's Gold, Silver, and Compatible trust tiers work so you know what to expect before installing.",
      url: `${SITE_ORIGIN}/tiers`,
      imageUrl: getSiteOgImageUrl(),
      imageAlt: "Flatport Validation Tiers",
    }),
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

function TiersPage() {
  const {stats} = Route.useLoaderData();
  const {i18n} = useLingui();

  const goldLabel = i18n._(TIER_LABELS.gold);
  const silverLabel = i18n._(TIER_LABELS.silver);
  const compatibleLabel = i18n._(TIER_LABELS.compatible);
  const count = stats.gold;
  const silverCount = stats.silver;
  const compatibleCount = stats.compatible;
  const totalCount = stats.total;

  const renderTierCount = (tierCount: number, tier: string) => (
    <Trans>
      {tierCount} apps currently {tier}
    </Trans>
  );

  return (
    <Page>
      <Title>
        <Trans>Validation Tiers</Trans>
      </Title>
      <Lead>
        <Trans>
          Every app on Flatport is tested on real Linux hardware and given a simple tier, so you can see at a glance how smoothly it runs and what permissions it needs.
        </Trans>
      </Lead>

      <TierGrid>
        <TierCard $tier="gold">
          <TierTop>
            <TierBadge tier="gold" size="md" />
            <CountPill>{renderTierCount(count, goldLabel)}</CountPill>
          </TierTop>
          <TierDesc>
            <strong className="text-zinc-950 dark:text-zinc-50">
              <Trans>Works seamlessly out of the box with our strongest privacy protection.</Trans>
            </strong>{" "}
            <Trans>
              Gold apps feel right at home on modern Linux displays with sharp scaling and need no permanent access to your personal folders, hardware, or developer tools.
            </Trans>
          </TierDesc>
          <BulletList>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-amber-500 dark:text-amber-400" />
              <span>
                <Trans>
                  Tested on real hardware for smooth, crisp display scaling on modern Linux desktops (Wayland).
                </Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-amber-500 dark:text-amber-400" />
              <span>
                <Trans>
                  Strongest privacy: only accesses files you explicitly choose through the system file picker.
                </Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-amber-500 dark:text-amber-400" />
              <span>
                <Trans>
                  Stays up to date automatically alongside your other apps—no extra update popups.
                </Trans>
              </span>
            </li>
          </BulletList>
        </TierCard>

        <TierCard $tier="silver">
          <TierTop>
            <TierBadge tier="silver" size="md" />
            <CountPill>{renderTierCount(silverCount, silverLabel)}</CountPill>
          </TierTop>
          <TierDesc>
            <strong className="text-zinc-950 dark:text-zinc-50">
              <Trans>Runs natively on modern displays, with reviewed access to specific folders, hardware, or developer tools.</Trans>
            </strong>{" "}
            <Trans>
              Silver apps run just as smoothly as Gold, but have direct access to a specific resource outside their sandbox—such as your Documents, Pictures, or Music folder, your webcam, or local developer tools.
            </Trans>
          </TierDesc>
          <BulletList>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
              <span>
                <Trans>Tested on real hardware on modern Linux displays (Wayland).</Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
              <span>
                <Trans>
                  Every extra permission is reviewed by Flatport and explained in plain language on the app page.
                </Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
              <span>
                <Trans>
                  Promoted to Gold automatically once the app no longer needs extra permissions.
                </Trans>
              </span>
            </li>
          </BulletList>
        </TierCard>

        <TierCard $tier="compatible">
          <TierTop>
            <TierBadge tier="compatible" size="md" />
            <CountPill>{renderTierCount(compatibleCount, compatibleLabel)}</CountPill>
          </TierTop>
          <TierDesc>
            <strong className="text-zinc-950 dark:text-zinc-50">
              <Trans>Tested and works reliably using compatibility mode.</Trans>
            </strong>{" "}
            <Trans>
              Compatible apps use legacy display compatibility (XWayland) or specialized hardware access while full support for modern Linux displays is still in progress.
            </Trans>
          </TierDesc>
          <BulletList>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>
                <Trans>
                  Tested to install and launch reliably right out of the box.
                </Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>
                <Trans>
                  Small details like display scaling on high-resolution screens or clipboard sharing may behave slightly differently.
                </Trans>
              </span>
            </li>
          </BulletList>
        </TierCard>
      </TierGrid>

      <BaselineCard>
        <BaselineEyebrow>
          <ShieldCheck size={13} />
          <span>
            <Trans>Included with every app</Trans>
          </span>
        </BaselineEyebrow>
        <BaselineTitle>
          <Trans>Built-in safety standards across all tiers</Trans>
        </BaselineTitle>
        <BaselineSubtitle>
          <Trans>
            Before any app receives a Gold, Silver, or Compatible badge, it passes our automated security and quality checks.
          </Trans>
        </BaselineSubtitle>

        <SafetyGrid>
          <SafetyTile>
            <SafetyTileHeader>
              <SafetyIconBox>
                <Lock size={16} />
              </SafetyIconBox>
              <SafetyTileTitle>
                <Trans>Private by default</Trans>
              </SafetyTileTitle>
            </SafetyTileHeader>
            <SafetyTileDesc>
              <Trans>
                Apps stay safely isolated without blanket access to your computer or home folder—any extra permission, such as developer command access, is clearly flagged on the app's page.
              </Trans>
            </SafetyTileDesc>
          </SafetyTile>

          <SafetyTile>
            <SafetyTileHeader>
              <SafetyIconBox>
                <KeyRound size={16} />
              </SafetyIconBox>
              <SafetyTileTitle>
                <Trans>Verified &amp; signed</Trans>
              </SafetyTileTitle>
            </SafetyTileHeader>
            <SafetyTileDesc>
              <Trans>
                Every app and update is digitally signed and checked for tampering—never unverified downloads on first launch.
              </Trans>
            </SafetyTileDesc>
          </SafetyTile>

          <SafetyTile>
            <SafetyTileHeader>
              <SafetyIconBox>
                <RefreshCw size={16} />
              </SafetyIconBox>
              <SafetyTileTitle>
                <Trans>Automatic, unified updates</Trans>
              </SafetyTileTitle>
            </SafetyTileHeader>
            <SafetyTileDesc>
              <Trans>
                Every app updates together cleanly in one place, without separate pop-up updaters running in the background.
              </Trans>
            </SafetyTileDesc>
          </SafetyTile>

          <SafetyTile>
            <SafetyTileHeader>
              <SafetyIconBox>
                <MonitorCheck size={16} />
              </SafetyIconBox>
              <SafetyTileTitle>
                <Trans>Verified on real hardware</Trans>
              </SafetyTileTitle>
            </SafetyTileHeader>
            <SafetyTileDesc>
              <Trans>
                Every tier badge is backed by hands-on testing on real Linux computers, never self-declared.
              </Trans>
            </SafetyTileDesc>
          </SafetyTile>
        </SafetyGrid>

        <BaselineFooter>
          <Button variant="solid" size="md" render={<Link to="/" />}>
            <span>
              <Trans>Browse all {totalCount} apps</Trans>
            </span>
            <ArrowRight size={14} />
          </Button>
        </BaselineFooter>
      </BaselineCard>
    </Page>
  );
}
