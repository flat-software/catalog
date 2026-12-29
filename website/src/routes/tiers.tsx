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
import {TIER_LABELS} from "../lib/i18n";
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
          Every app on Flatport is packaged, verified on real Linux hardware, and assigned a simple tier so you know at a glance how cleanly it runs and what permissions it asks for.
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
              <Trans>Works seamlessly out of the box with our tightest privacy sandbox.</Trans>
            </strong>{" "}
            <Trans>
              Gold apps run natively on modern Linux desktops with crisp HiDPI scaling and require no extra host folder, keychain, or raw device permissions.
            </Trans>
          </TierDesc>
          <BulletList>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-amber-500 dark:text-amber-400" />
              <span>
                <Trans>
                  Hardware-tested on native Wayland with smooth scaling and desktop integration.
                </Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-amber-500 dark:text-amber-400" />
              <span>
                <Trans>
                  Strict sandbox: files are accessed only through system file pickers you approve.
                </Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-amber-500 dark:text-amber-400" />
              <span>
                <Trans>
                  Clean automated updates via Flatpak with upstream auto-updaters disabled.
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
              <Trans>Works great natively, with specific reviewed system permissions.</Trans>
            </strong>{" "}
            <Trans>
              Silver apps run natively just like Gold, but need one or more narrow permissions—such as saving login tokens in your system keychain, reading a dedicated Documents or Pictures folder, or accessing your webcam directly.
            </Trans>
          </TierDesc>
          <BulletList>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
              <span>
                <Trans>Hardware-tested on native Wayland.</Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
              <span>
                <Trans>
                  Every extra permission is audited by Flatport and explained in plain English on the app page.
                </Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
              <span>
                <Trans>
                  Upgraded to Gold automatically whenever upstream adopts stricter portals.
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
              Compatible apps rely on legacy display compatibility (XWayland) or specialized hardware access because upstream does not yet offer native Wayland support.
            </Trans>
          </TierDesc>
          <BulletList>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>
                <Trans>
                  Packaged and verified to install and launch cleanly through Flatpak.
                </Trans>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>
                <Trans>
                  Minor quirks like fractional HiDPI scaling or clipboard sharing may differ from native apps.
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
            Before any app receives a Gold, Silver, or Compatible badge, it passes our automated security and packaging checks.
          </Trans>
        </BaselineSubtitle>

        <SafetyGrid>
          <SafetyTile>
            <SafetyTileHeader>
              <SafetyIconBox>
                <Lock size={16} />
              </SafetyIconBox>
              <SafetyTileTitle>
                <Trans>Sandboxed by default</Trans>
              </SafetyTileTitle>
            </SafetyTileHeader>
            <SafetyTileDesc>
              <Trans>
                Apps stay isolated in their container and can never run commands on your host or silently browse your home folder.
              </Trans>
            </SafetyTileDesc>
          </SafetyTile>

          <SafetyTile>
            <SafetyTileHeader>
              <SafetyIconBox>
                <KeyRound size={16} />
              </SafetyIconBox>
              <SafetyTileTitle>
                <Trans>Cryptographically signed</Trans>
              </SafetyTileTitle>
            </SafetyTileHeader>
            <SafetyTileDesc>
              <Trans>
                Every release and update is signed with dual keys and checksum-verified—never unverified first-launch installers.
              </Trans>
            </SafetyTileDesc>
          </SafetyTile>

          <SafetyTile>
            <SafetyTileHeader>
              <SafetyIconBox>
                <RefreshCw size={16} />
              </SafetyIconBox>
              <SafetyTileTitle>
                <Trans>One clean update stream</Trans>
              </SafetyTileTitle>
            </SafetyTileHeader>
            <SafetyTileDesc>
              <Trans>
                Built-in auto-updaters are disabled so every app stays up to date cleanly and predictably through Flatpak.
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
                Badges are backed by recorded launch verification on real Linux desktops—never self-declared by upstream.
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
