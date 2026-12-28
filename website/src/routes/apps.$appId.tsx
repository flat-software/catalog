import {createFileRoute, Link, notFound} from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  Cpu,
  Download,
  ExternalLink,
  Info,
  Lock,
  Monitor,
  Package,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import tiwi from "tiwi";
import {AppCard} from "../components/AppCard";
import {AppIcon} from "../components/AppIcon";
import {CopyCommand} from "../components/CopyCommand";
import {ScreenshotGallery} from "../components/ScreenshotGallery";
import {TierBadge} from "../components/TierBadge";
import {getPrimaryCategory} from "../data/types";
import {useLocale} from "../lib/i18n";
import {getCatalogApp} from "../server/catalogFns";

export const Route = createFileRoute("/apps/$appId")({
  loader: async ({params}) => {
    const result = await getCatalogApp({data: params.appId});
    if (!result) {
      throw notFound();
    }
    return result;
  },
  head: ({loaderData}) => ({
    meta: [
      {
        title: loaderData
          ? `${loaderData.app.name} — Flatport`
          : "App Not Found — Flatport",
      },
      {
        name: "description",
        content: loaderData?.app.summary ?? "Flatport verified Flatpak app",
      },
    ],
  }),
  component: AppDetailPage,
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

const HeaderCard = tiwi.section`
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

const HeaderTop = tiwi.div`
  flex
  flex-col
  gap-6
  lg:flex-row
  lg:items-start
  lg:justify-between
`;

const AppIdentity = tiwi.div`
  flex
  items-start
  gap-5
  min-w-0
`;

const AppName = tiwi.h1`
  text-2xl
  sm:text-4xl
  font-bold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
`;

const AppSummary = tiwi.p`
  mt-2
  max-w-2xl
  text-base
  text-zinc-600
  dark:text-zinc-300
  leading-relaxed
`;

const BadgesRow = tiwi.div`
  mt-3.5
  flex
  flex-wrap
  items-center
  gap-2
`;

const MetaChip = tiwi.span`
  inline-flex
  items-center
  gap-1
  rounded-full
  bg-stone-100
  px-2.5
  py-0.5
  text-xs
  font-medium
  text-zinc-700
  dark:bg-zinc-800
  dark:text-zinc-300
`;

const OfflineChip = tiwi.span`
  inline-flex
  items-center
  gap-1
  rounded-full
  bg-emerald-50
  px-2.5
  py-0.5
  text-xs
  font-medium
  text-emerald-800
  ring-1
  ring-inset
  ring-emerald-600/20
  dark:bg-emerald-500/15
  dark:text-emerald-300
  dark:ring-emerald-400/30
`;

const InstallSection = tiwi.div`
  mt-6
  pt-6
  border-t
  border-stone-100
  dark:border-zinc-800
  space-y-2
`;

const InstallLabel = tiwi.div`
  text-xs
  font-medium
  text-zinc-500
  dark:text-zinc-400
`;

const InstallRow = tiwi.div`
  grid
  gap-3
  lg:grid-cols-[minmax(0,1fr)_auto]
  lg:items-center
`;

const InstallActions = tiwi.div`
  flex
  flex-wrap
  items-center
  gap-2.5
`;

const PrimaryActionBtn = tiwi.a`
  inline-flex
  h-11
  items-center
  justify-center
  gap-1.5
  rounded-xl
  border
  border-coral-700/70
  bg-coral-600
  px-4
  text-sm
  font-medium
  text-white
  hover:bg-coral-700
  dark:border-coral-400/50
  dark:bg-coral-600
  dark:hover:bg-coral-500
  transition-colors
  whitespace-nowrap
`;

const SecondaryActionLink = tiwi(Link)`
  inline-flex
  h-11
  items-center
  justify-center
  gap-1.5
  rounded-xl
  border
  border-stone-300/90
  bg-stone-50
  px-4
  text-sm
  font-medium
  text-zinc-800
  hover:bg-stone-100
  dark:border-zinc-700
  dark:bg-zinc-800/80
  dark:text-zinc-100
  dark:hover:bg-zinc-800
  transition-colors
  whitespace-nowrap
`;

const MainLayout = tiwi.div`
  mt-8
  grid
  gap-8
  lg:grid-cols-[minmax(0,1fr)_340px]
  lg:items-start
`;

const SectionCard = tiwi.section`
  rounded-2xl
  border
  border-stone-200/90
  bg-white
  p-6
  shadow-2xs
  dark:border-zinc-800/90
  dark:bg-zinc-900/80
`;

const SectionTitle = tiwi.h2`
  text-base
  font-semibold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
`;

const TrustItem = tiwi.li`
  flex
  items-start
  gap-2.5
  text-sm
  text-zinc-700
  dark:text-zinc-300
`;

const TrustIcon = tiwi.span`
  mt-0.5
  shrink-0
  ${{
    tone: {
      good: `text-emerald-600 dark:text-emerald-400`,
      note: `text-amber-600 dark:text-amber-400`,
      info: `text-sky-600 dark:text-sky-400`,
    },
  }}
`;

const DisclosureBox = tiwi.div`
  mt-4
  rounded-xl
  border
  border-stone-200
  bg-stone-50
  p-3.5
  dark:border-zinc-800
  dark:bg-zinc-950/60
`;

const DetailList = tiwi.dl`
  mt-4
  divide-y
  divide-stone-100
  dark:divide-zinc-800
  text-sm
`;

const DetailRow = tiwi.div`
  flex
  items-center
  justify-between
  gap-4
  py-2.5
`;

const DetailTerm = tiwi.dt`
  text-zinc-500
  dark:text-zinc-400
`;

const DetailVal = tiwi.dd`
  font-medium
  text-zinc-900
  dark:text-zinc-100
  text-right
  truncate
`;

const ExtLinkBtn = tiwi.a`
  inline-flex
  items-center
  justify-between
  w-full
  rounded-xl
  border
  border-stone-200
  px-3.5
  py-2.5
  text-sm
  font-medium
  text-zinc-800
  hover:bg-stone-50
  dark:border-zinc-800
  dark:text-zinc-200
  dark:hover:bg-zinc-800/70
  transition-colors
`;

function AppDetailPage() {
  const {app, publisherSlug, siblingApps} = Route.useLoaderData();
  const {locale, t} = useLocale();

  const activeSummary = app.summaries[locale] ?? app.summary;
  const activeDescription = app.descriptions[locale] ?? app.description;
  const categoryKey = getPrimaryCategory(app.categories);
  const localizedCategory = t.categories[categoryKey] ?? categoryKey;
  const localizedTierSummary = t.tiers[app.validation.badge]?.summary ?? app.validation.tier_summary;
  const localizedDisclosures = (app.validation.disclosures ?? []).map(
    (code, idx) =>
      t.disclosures[code] ??
      app.validation.disclosure_notes[idx] ??
      code.replaceAll("-", " ")
  );

  return (
    <Page>
      <BackLink to="/">
        <ArrowLeft size={15} />
        <span>{t.app.backToCatalog}</span>
      </BackLink>

      <HeaderCard>
        <HeaderTop>
          <AppIdentity>
            <AppIcon src={app.icon_path} name={app.name} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <AppName>{app.name}</AppName>
                <TierBadge tier={app.validation.badge} size="md" />
              </div>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                {t.app.by}{" "}
                <Link
                  to="/publishers/$slug"
                  params={{slug: publisherSlug}}
                  className="font-medium text-zinc-800 hover:text-coral-600 underline decoration-stone-300 underline-offset-3 dark:text-zinc-200 dark:decoration-zinc-700 dark:hover:text-coral-400 transition-colors"
                >
                  {app.developer || app.id}
                </Link>
                {app.latest_release?.version ? (
                  <>
                    {" · "}
                    <span className="font-mono text-xs">v{app.latest_release.version}</span>
                  </>
                ) : null}
              </p>
              <AppSummary>{activeSummary}</AppSummary>
              <BadgesRow>
                <MetaChip>{localizedCategory}</MetaChip>
                {!app.network_access ? (
                  <OfflineChip>
                    <WifiOff size={12} />
                    <span>{t.app.worksOffline}</span>
                  </OfflineChip>
                ) : null}
                {app.arches.map((arch) => (
                  <MetaChip key={arch}>
                    <Cpu size={12} />
                    <span>{arch === "aarch64" ? "ARM64" : arch}</span>
                  </MetaChip>
                ))}
                {app.license ? <MetaChip>{app.license}</MetaChip> : null}
              </BadgesRow>
            </div>
          </AppIdentity>
        </HeaderTop>

        <InstallSection>
          <InstallLabel>{t.app.installLabel}</InstallLabel>
          <InstallRow>
            <CopyCommand command={`flatpak install flatport ${app.id}`} />
            <InstallActions>
              <PrimaryActionBtn href="/repo.flatpakrepo" download="flatport.flatpakrepo">
                <Download size={15} />
                <span>{t.app.addRepoBtn}</span>
              </PrimaryActionBtn>
              <SecondaryActionLink to="/setup">
                <span>{t.app.setupGuideBtn}</span>
              </SecondaryActionLink>
            </InstallActions>
          </InstallRow>
        </InstallSection>
      </HeaderCard>

      <MainLayout>
        <div className="space-y-6 min-w-0">
          <ScreenshotGallery appName={app.name} screenshots={app.screenshots} />

          <SectionCard>
            <SectionTitle>{t.app.about(app.name)}</SectionTitle>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              {activeDescription.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          </SectionCard>

          {app.releases.length > 0 ? (
            <SectionCard>
              <SectionTitle>{t.app.releaseNotes}</SectionTitle>
              <div className="mt-4 divide-y divide-stone-100 dark:divide-zinc-800">
                {app.releases.slice(0, 5).map((rel) => (
                  <div key={`${rel.version}-${rel.date}`} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                        v{rel.version}
                      </span>
                      {rel.date ? (
                        <span className="text-xs text-zinc-500 dark:text-zinc-400">{rel.date}</span>
                      ) : null}
                    </div>
                    {rel.notes.length > 0 ? (
                      <ul className="mt-2 space-y-1.5 text-sm text-zinc-600 dark:text-zinc-300">
                        {rel.notes.map((line, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {line}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ))}
              </div>
            </SectionCard>
          ) : null}
        </div>

        <aside className="space-y-6">
          <SectionCard>
            <div className="flex items-center justify-between gap-2">
              <SectionTitle>{t.app.trustTitle}</SectionTitle>
              <TierBadge tier={app.validation.badge} size="sm" />
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
              {localizedTierSummary}
            </p>

            <ul className="mt-4 space-y-2.5">
              <TrustItem>
                <TrustIcon $tone="good">
                  <ShieldCheck size={16} />
                </TrustIcon>
                <span>
                  {t.app.hardwareTested}
                  {app.validation.tested?.date ? ` (${app.validation.tested.date})` : ""}
                </span>
              </TrustItem>

              <TrustItem>
                <TrustIcon $tone={app.validation.wayland === "native" ? "good" : "info"}>
                  <Monitor size={16} />
                </TrustIcon>
                <span>
                  {app.validation.wayland === "native" ? t.app.nativeWayland : t.app.x11Compat}
                </span>
              </TrustItem>

              <TrustItem>
                <TrustIcon $tone={app.validation.sandbox === "strict" ? "good" : "note"}>
                  <Lock size={16} />
                </TrustIcon>
                <span>
                  {app.validation.sandbox === "strict"
                    ? t.app.strictSandbox
                    : t.app.disclosedSandbox}
                </span>
              </TrustItem>

              {!app.network_access ? (
                <TrustItem>
                  <TrustIcon $tone="good">
                    <WifiOff size={16} />
                  </TrustIcon>
                  <span>{t.app.worksOfflineTrust}</span>
                </TrustItem>
              ) : null}

              <TrustItem>
                <TrustIcon $tone="good">
                  <Package size={16} />
                </TrustIcon>
                <span>{t.app.provenanceTrust[app.provenance]}</span>
              </TrustItem>
            </ul>

            {localizedDisclosures.length > 0 ? (
              <DisclosureBox>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  <Info size={13} className="text-zinc-500 dark:text-zinc-400" />
                  <span>{t.app.reviewedPermissions}</span>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {localizedDisclosures.map((note) => (
                    <li
                      key={note}
                      className="flex items-start gap-2 text-xs text-zinc-600 dark:text-zinc-300"
                    >
                      <Check size={13} className="mt-0.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              </DisclosureBox>
            ) : null}

            <div className="mt-4 pt-3 border-t border-stone-100 dark:border-zinc-800">
              <Link
                to="/tiers"
                className="text-xs font-medium text-coral-600 hover:text-coral-700 dark:text-coral-400 dark:hover:text-coral-300"
              >
                {t.app.learnTiers}
              </Link>
            </div>
          </SectionCard>

          <SectionCard>
            <SectionTitle>{t.app.packageDetails}</SectionTitle>
            <DetailList>
              <DetailRow>
                <DetailTerm>{t.app.appId}</DetailTerm>
                <DetailVal className="font-mono text-xs">{app.id}</DetailVal>
              </DetailRow>
              <DetailRow>
                <DetailTerm>{t.app.packaging}</DetailTerm>
                <DetailVal>
                  {app.packaging === "extra-data" ? t.app.packagingVendor : t.app.packagingHosted}
                </DetailVal>
              </DetailRow>
              <DetailRow>
                <DetailTerm>{t.app.provenance}</DetailTerm>
                <DetailVal title={t.app.provenanceTrust[app.provenance]}>
                  {t.app.provenanceLabel[app.provenance]}
                </DetailVal>
              </DetailRow>
              <DetailRow>
                <DetailTerm>{t.app.autoUpdaters}</DetailTerm>
                <DetailVal title={t.app.autoUpdatersValue}>
                  {t.app.autoUpdatersValue}
                </DetailVal>
              </DetailRow>
              <DetailRow>
                <DetailTerm>{t.app.architectures}</DetailTerm>
                <DetailVal>
                  {app.arches.map((a) => (a === "aarch64" ? "ARM64" : a)).join(", ")}
                </DetailVal>
              </DetailRow>
              <DetailRow>
                <DetailTerm>{t.app.runtime}</DetailTerm>
                <DetailVal className="font-mono text-xs">{app.runtime}</DetailVal>
              </DetailRow>
              {app.license ? (
                <DetailRow>
                  <DetailTerm>{t.app.license}</DetailTerm>
                  <DetailVal>{app.license}</DetailVal>
                </DetailRow>
              ) : null}
            </DetailList>

            <div className="mt-5 space-y-2">
              {app.urls.homepage ? (
                <ExtLinkBtn href={app.urls.homepage} target="_blank" rel="noreferrer">
                  <span>{t.app.projectWebsite}</span>
                  <ExternalLink size={14} className="text-zinc-400" />
                </ExtLinkBtn>
              ) : null}
              {app.urls.bugtracker ? (
                <ExtLinkBtn href={app.urls.bugtracker} target="_blank" rel="noreferrer">
                  <span>{t.app.reportIssue}</span>
                  <ExternalLink size={14} className="text-zinc-400" />
                </ExtLinkBtn>
              ) : null}
              <ExtLinkBtn
                href={`https://github.com/flatport/catalog/tree/main/apps/${app.id}`}
                target="_blank"
                rel="noreferrer"
              >
                <span>{t.app.viewManifest}</span>
                <ExternalLink size={14} className="text-zinc-400" />
              </ExtLinkBtn>
              <ExtLinkBtn
                href="https://github.com/flatport/catalog/actions/workflows/build.yml"
                target="_blank"
                rel="noreferrer"
              >
                <span>{t.app.buildProvenanceCi}</span>
                <ExternalLink size={14} className="text-zinc-400" />
              </ExtLinkBtn>
            </div>
          </SectionCard>
        </aside>
      </MainLayout>

      {siblingApps.length > 0 ? (
        <section className="mt-12">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              {t.app.moreBy(app.developer || app.id)}
            </h2>
            <Link
              to="/publishers/$slug"
              params={{slug: publisherSlug}}
              className="text-xs font-medium text-coral-600 hover:text-coral-700 dark:text-coral-400 dark:hover:text-coral-300"
            >
              {t.app.viewAllBy}
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {siblingApps.map((other) => (
              <AppCard key={other.id} app={other} />
            ))}
          </div>
        </section>
      ) : null}
    </Page>
  );
}
