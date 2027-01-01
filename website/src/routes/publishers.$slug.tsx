import {Plural, Trans, useLingui} from "@lingui/react/macro";
import {createFileRoute, Link, notFound} from "@tanstack/react-router";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Code2,
  Cpu,
  Download,
  ExternalLink,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import {useId, useState} from "react";
import tiwi from "tiwi";
import {AppCard} from "../components/AppCard";
import {AppIcon} from "../components/AppIcon";
import {CopyCommand} from "../components/CopyCommand";
import {EmbedBadgeModal} from "../components/EmbedBadgeModal";
import {Page} from "../components/Page";
import {Button} from "../components/ui/Button";
import {
  CollapsiblePanel,
  CollapsibleRoot,
  CollapsibleTrigger,
} from "../components/ui/Collapsible";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../components/ui/Dialog";
import {Switch} from "../components/ui/Switch";
import {type PublisherDetail, SITE_ORIGIN} from "../data/types";
import {
  formatFlatpakInstallCommand,
  formatFlatpakRemoteAddCommand,
  useUserInstallMode,
} from "../lib/installPreference";
import {TIER_LABELS} from "../lib/i18n";
import {buildOgMeta, getPublisherOgImageUrl, getSiteOgImageUrl} from "../lib/og";
import {NotFoundView} from "../components/NotFoundView";
import {getCatalogPublisher} from "../server/catalogFns";

export const Route = createFileRoute("/publishers/$slug")({
  loader: async ({params}) => {
    const publisher = await getCatalogPublisher({data: params.slug});
    if (!publisher) {
      throw notFound();
    }
    return publisher;
  },
  head: ({loaderData}) => {
    const title = loaderData
      ? `${loaderData.name} — Flatport`
      : "Publisher Not Found — Flatport";
    const description = loaderData
      ? `Hardware-verified Flatpak apps published by ${loaderData.name} on Flatport.`
      : "Flatport publisher page";
    const url = loaderData
      ? `${SITE_ORIGIN}/publishers/${loaderData.slug}`
      : `${SITE_ORIGIN}/publishers`;
    const imageUrl = loaderData
      ? getPublisherOgImageUrl(loaderData.slug)
      : getSiteOgImageUrl();
    return {
      meta: buildOgMeta({
        title,
        description,
        url,
        imageUrl,
        imageAlt: loaderData ? `${loaderData.name} on Flatport` : "Flatport Publishers",
      }),
    };
  },
  component: PublisherDetailPage,
  notFoundComponent: () => <NotFoundView kind="publisher" />,
});

const BackLink = tiwi(Link)`
  inline-flex
  items-center
  gap-1.5
  text-[13px]
  font-medium
  text-muted
  hover:text-ink
  transition-colors
`;

const Hero = tiwi.section`
  warm-stage mt-5 p-5 sm:p-7
`;

const HeroRow = tiwi.div`
  flex
  flex-col
  gap-6
  lg:flex-row
  lg:items-center
  lg:justify-between
`;

const Identity = tiwi.div`
  flex
  items-center
  gap-4
  min-w-0
`;

const MosaicWrap = tiwi.div`
  rounded-[10px] bg-panel/80 p-1.5
  size-18
  sm:size-20
  shrink-0
  auto-rows-fr
  grid
  place-items-center
  ${{
    multi: `grid-cols-2 gap-1.5`,
    single: `grid-cols-1 p-3`,
  }}
`;

const PubTitle = tiwi.h1`
  display-title max-sm:text-2xl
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
  section-title
  mt-8
  mb-4
`;

const AppGrid = tiwi.section`
  app-grid
`;

const HeroActions = tiwi.div`
  flex
  flex-wrap
  items-center
  gap-2
  lg:justify-end
  lg:max-w-[52%]
`;

const ToggleRow = tiwi.div`
  flex
  items-center
  justify-between
  gap-4
  py-2
`;

const DrawerCard = tiwi.div`
  well p-3
`;

const DrawerTrigger = tiwi(CollapsibleTrigger)`
  w-full
  justify-between
  text-xs
  sm:text-sm
`;

function PublisherDetailPage() {
  const pub = Route.useLoaderData();
  return <PublisherDetailContent key={pub.slug} pub={pub} />;
}

function PublisherDetailContent({pub}: {readonly pub: PublisherDetail}) {
  const {i18n, t} = useLingui();
  const [badgeModalOpen, setBadgeModalOpen] = useState(false);
  const [installAllOpen, setInstallAllOpen] = useState(false);
  const [remoteDrawerOpen, setRemoteDrawerOpen] = useState(false);
  const [userOnly, setUserOnly] = useUserInstallMode();
  const toggleId = useId();
  const isMulti = pub.icons.length > 1;
  const hasMultipleApps = pub.apps.length >= 2;
  const appsCount = pub.apps.length;
  const pubName = pub.name;
  const installAllCommand = formatFlatpakInstallCommand(
    pub.apps.map((app) => app.id),
    userOnly,
  );
  const remoteAddCommand = formatFlatpakRemoteAddCommand(userOnly);

  return (
    <Page layout="detail">
      <BackLink to="/publishers">
        <ArrowLeft size={15} />
        <span>
          <Trans>All Publishers</Trans>
        </span>
      </BackLink>

      <Hero>
        <HeroRow>
          <Identity>
            {isMulti ? (
              <MosaicWrap $multi $single={false}>
                {pub.icons.slice(0, 4).map((icon, idx) => (
                  <AppIcon
                    key={icon}
                    src={icon}
                    darkSrc={pub.darkIcons?.[idx]}
                    name={pub.name}
                    size="sm"
                    className="size-full!"
                  />
                ))}
              </MosaicWrap>
            ) : (
              <AppIcon src={pub.icons[0]} darkSrc={pub.darkIcons?.[0]} name={pub.name} size="lg" />
            )}
            <div className="min-w-0">
              <PubTitle>{pub.name}</PubTitle>
              <StatsBar>
                <span className="inline-flex items-center gap-1.5 font-medium text-zinc-900 dark:text-zinc-100">
                  <ShieldCheck size={15} className="text-coral-600 dark:text-coral-400" />
                  <Plural value={pub.appCount} one="# app" other="# apps" />
                </span>
                {pub.goldCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[#c69232]" />
                    {pub.goldCount} {i18n._(TIER_LABELS.gold)}
                  </span>
                ) : null}
                {pub.silverCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-zinc-400" />
                    {pub.silverCount} {i18n._(TIER_LABELS.silver)}
                  </span>
                ) : null}
                {pub.compatibleCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[#7391ab]" />
                    {pub.compatibleCount} {i18n._(TIER_LABELS.compatible)}
                  </span>
                ) : null}
                {pub.arm64Count > 0 ? (
                  <span className="inline-flex items-center gap-1 text-muted">
                    <Cpu size={14} />
                    {pub.arm64Count} ARM64
                  </span>
                ) : null}
              </StatsBar>
            </div>
          </Identity>

          <HeroActions>
            {hasMultipleApps ? (
              <Button
                variant="primary"
                size="md"
                onClick={() => setInstallAllOpen(true)}
              >
                <Download size={14} />
                <span>
                  <Trans>Install all {appsCount}</Trans>
                </span>
              </Button>
            ) : null}
            {pub.website ? (
              <Button
                variant="secondary"
                size="md"
                render={<a href={pub.website} target="_blank" rel="noreferrer" />}
              >
                <span>
                  <Trans>Publisher Website</Trans>
                </span>
                <ExternalLink size={14} className="text-muted" />
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="md"
              onClick={() => setBadgeModalOpen(true)}
            >
              <Code2 size={14} className="text-muted" />
              <span>
                <Trans>Embed badge</Trans>
              </span>
            </Button>
          </HeroActions>
        </HeroRow>
      </Hero>

      <SectionHeading>
        <Trans>Apps by {pubName}</Trans>
      </SectionHeading>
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
        badgePath={`/badges/publishers/${pub.slug}.svg`}
      />

      {hasMultipleApps ? (
        <Dialog open={installAllOpen} onOpenChange={setInstallAllOpen}>
          <DialogHeader>
            <div className="flex items-center gap-2.5 min-w-0">
              <Terminal size={18} className="shrink-0 text-coral-600 dark:text-coral-400" />
              <DialogTitle>
                <Trans>
                  Install all {appsCount} apps by {pubName}
                </Trans>
              </DialogTitle>
            </div>
            <DialogClose
              aria-label={t`Close`}
              render={<Button variant="ghost" size="iconSm" shape="rounded" />}
            >
              <X size={18} />
            </DialogClose>
          </DialogHeader>

          <DialogBody>
            <div className="space-y-4">
              <DialogDescription>
                <Trans>
                  Run this single command in your terminal to install all {appsCount} apps by {pubName} from Flatport.
                </Trans>
              </DialogDescription>

              <CopyCommand
                command={installAllCommand}
                label={<Trans>Install command ({appsCount} apps)</Trans>}
              />

              <ToggleRow>
                <label htmlFor={toggleId} className="cursor-pointer min-w-0">
                  <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    <Trans>Current user only (--user)</Trans>
                  </div>
                  <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    <Trans>Install for your account without administrator privileges.</Trans>
                  </div>
                </label>
                <Switch
                  id={toggleId}
                  checked={userOnly}
                  onCheckedChange={(checked) => setUserOnly(checked)}
                />
              </ToggleRow>

              <DrawerCard>
                <CollapsibleRoot
                  open={remoteDrawerOpen}
                  onOpenChange={setRemoteDrawerOpen}
                >
                  <DrawerTrigger>
                    <span>
                      <Trans>First time? Add Flatport remote</Trans>
                    </span>
                    {remoteDrawerOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </DrawerTrigger>

                  <CollapsiblePanel>
                    <div className="mt-3 space-y-3 pt-3 border-t border-stone-100 dark:border-zinc-800">
                      <CopyCommand command={remoteAddCommand} />
                      <div className="flex justify-end">
                        <Link
                          to="/setup"
                          onClick={() => setInstallAllOpen(false)}
                          className="text-xs font-medium text-coral-600 hover:text-coral-700 dark:text-coral-400 dark:hover:text-coral-300 transition-colors"
                        >
                          <Trans>Setup Guide</Trans> →
                        </Link>
                      </div>
                    </div>
                  </CollapsiblePanel>
                </CollapsibleRoot>
              </DrawerCard>
            </div>
          </DialogBody>

          <DialogFooter>
            <DialogClose>
              <Trans>Close</Trans>
            </DialogClose>
          </DialogFooter>
        </Dialog>
      ) : null}
    </Page>
  );
}
