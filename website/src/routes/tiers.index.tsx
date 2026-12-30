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
import {GuideHeader} from "../components/GuideHeader";
import {Page} from "../components/Page";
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

const Title = tiwi.h1`
  display-title
`;

const Lead = tiwi.p`
  page-lead
`;

const TierGrid = tiwi.div`
  mt-5 space-y-5
`;

const TierSection = tiwi.section`
  grid
  gap-x-7
  surface p-5 sm:p-7
  md:grid-cols-[11rem_minmax(0,1fr)]
`;

const TierTop = tiwi.div`
  flex
  flex-wrap
  items-center
  justify-between
  gap-2
  md:row-span-2
  md:flex-col
  md:items-start
  md:justify-start
  [&>span:first-child]:text-xl
  [&>span:first-child]:tracking-tight
  [&>span:first-child]:font-semibold
  [&_svg]:size-6
`;

const TierCount = tiwi.span`
  text-xs
  font-medium
  text-zinc-500
  dark:text-zinc-400
`;

const TierDesc = tiwi.p`
  mt-4
  md:mt-0
  text-[15px]
  leading-relaxed
  text-zinc-600
  dark:text-zinc-300
  [&_strong]:block
  [&_strong]:mb-2
  [&_strong]:font-semibold
`;

const BulletList = tiwi.ul`
  mt-4
  space-y-3
  text-sm
  leading-relaxed
  text-zinc-600
  dark:text-zinc-300
  [&_svg]:shrink-0 [&_svg]:text-[#2b8a82] dark:[&_svg]:text-[#80cabe]
`;

const BaselineSection = tiwi.section`
  surface mt-5 p-5 sm:p-7
`;

const BaselineEyebrow = tiwi.div`
  inline-flex
  items-center
  gap-2
  text-[13px]
  font-medium
  text-accent
`;

const BaselineTitle = tiwi.h2`
  section-title
  mt-3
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
  mt-7
  grid
  gap-3
  sm:grid-cols-2
`;

const SafetyTile = tiwi.div`
  well min-w-0 p-4
`;

const SafetyTileHeader = tiwi.div`
  flex
  items-center
  gap-2.5
`;

const SafetyIconBox = tiwi.span`
  inline-flex
  shrink-0
  text-accent
`;

const SafetyTileTitle = tiwi.h3`
  text-sm
  font-semibold
  text-zinc-950
  dark:text-zinc-100
`;

const SafetyTileDesc = tiwi.p`
  mt-2
  text-sm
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
    <Page layout="guide">
      <GuideHeader illustration="medal">
        <Title>
          <Trans>Validation Tiers</Trans>
        </Title>
        <Lead>
          <Trans>
            Every app on Flatport is tested on real Linux hardware and given a simple tier, so you can see at a glance how smoothly it runs and what permissions it needs.
          </Trans>
        </Lead>
      </GuideHeader>

      <TierGrid>
        <TierSection>
          <TierTop>
            <TierBadge tier="gold" size="md" />
            <TierCount>{renderTierCount(count, goldLabel)}</TierCount>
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
              <CheckCircle2 size={16} className="mt-1 shrink-0" />
              <span>
                <Trans>
                  Tested on real hardware for smooth, crisp display scaling on modern Linux desktops (Wayland).
                </Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-1 shrink-0" />
              <span>
                <Trans>
                  Strongest privacy: only accesses files you explicitly choose through the system file picker.
                </Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-1 shrink-0" />
              <span>
                <Trans>
                  Stays up to date automatically alongside your other apps—no extra update popups.
                </Trans>
              </span>
            </li>
          </BulletList>
        </TierSection>

        <TierSection>
          <TierTop>
            <TierBadge tier="silver" size="md" />
            <TierCount>{renderTierCount(silverCount, silverLabel)}</TierCount>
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
              <CheckCircle2 size={16} className="mt-1 shrink-0" />
              <span>
                <Trans>Tested on real hardware on modern Linux displays (Wayland).</Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-1 shrink-0" />
              <span>
                <Trans>
                  Every extra permission is reviewed by Flatport and explained in plain language on the app page.
                </Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-1 shrink-0" />
              <span>
                <Trans>
                  Promoted to Gold automatically once the app no longer needs extra permissions.
                </Trans>
              </span>
            </li>
          </BulletList>
        </TierSection>

        <TierSection>
          <TierTop>
            <TierBadge tier="compatible" size="md" />
            <TierCount>{renderTierCount(compatibleCount, compatibleLabel)}</TierCount>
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
              <CheckCircle2 size={16} className="mt-1 shrink-0" />
              <span>
                <Trans>
                  Tested to install and launch reliably right out of the box.
                </Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-1 shrink-0" />
              <span>
                <Trans>
                  Small details like display scaling on high-resolution screens or clipboard sharing may behave slightly differently.
                </Trans>
              </span>
            </li>
          </BulletList>
        </TierSection>
      </TierGrid>

      <BaselineSection>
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
          <Button variant="secondary" size="md" render={<Link to="/browse" />}>
            <span>
              <Trans>Browse all {totalCount} apps</Trans>
            </span>
            <ArrowRight size={14} />
          </Button>
        </BaselineFooter>
      </BaselineSection>
    </Page>
  );
}
