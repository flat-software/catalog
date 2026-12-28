import {createFileRoute, Link, notFound} from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  Cpu,
  Download,
  ExternalLink,
  Globe,
  Info,
  Lock,
  Monitor,
  Package,
  ShieldCheck,
} from "lucide-react";
import {useState} from "react";
import tiwi from "tiwi";
import {CopyCommand} from "../components/CopyCommand";
import {ScreenshotGallery} from "../components/ScreenshotGallery";
import {TierBadge} from "../components/TierBadge";
import {getPrimaryCategory, LANG_LABELS} from "../data/types";
import {getCatalogApp} from "../server/catalogFns";

export const Route = createFileRoute("/apps/$appId")({
  loader: async ({params}) => {
    const app = await getCatalogApp({data: params.appId});
    if (!app) {
      throw notFound();
    }
    return app;
  },
  head: ({loaderData}) => ({
    meta: [
      {
        title: loaderData
          ? `${loaderData.name} — FlatPort`
          : "App Not Found — FlatPort",
      },
      {
        name: "description",
        content: loaderData?.summary ?? "FlatPort verified Flatpak app",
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

const BigIcon = tiwi.div`
  size-20
  sm:size-24
  shrink-0
  rounded-2xl
  bg-stone-100/80
  ring-1
  ring-stone-200
  p-2.5
  flex
  items-center
  justify-center
  overflow-hidden
`;

const AppName = tiwi.h1`
  text-2xl
  sm:text-4xl
  font-bold
  tracking-tight
  text-zinc-950
`;

const AppSummary = tiwi.p`
  mt-2
  max-w-2xl
  text-base
  text-zinc-600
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
`;

const InstallBox = tiwi.div`
  mt-6
  pt-6
  border-t
  border-stone-100
  grid
  gap-3
  lg:grid-cols-[1fr_auto]
  lg:items-end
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
`;

const SectionTitle = tiwi.h2`
  text-base
  font-semibold
  tracking-tight
  text-zinc-950
`;

const LangRow = tiwi.div`
  flex
  flex-wrap
  items-center
  gap-1.5
`;

const LangButton = tiwi.button`
  rounded-lg
  px-2.5
  py-1
  text-xs
  font-medium
  cursor-pointer
  transition-colors
  ${{
    active: `bg-zinc-950 text-white`,
    inactive: `bg-stone-100 text-zinc-600 hover:bg-stone-200`,
  }}
`;

const TrustItem = tiwi.li`
  flex
  items-start
  gap-2.5
  text-sm
  text-zinc-700
`;

const TrustIcon = tiwi.span`
  mt-0.5
  shrink-0
  ${{
    tone: {
      good: `text-emerald-600`,
      note: `text-amber-600`,
      info: `text-sky-600`,
    },
  }}
`;

const DetailList = tiwi.dl`
  mt-4
  divide-y
  divide-stone-100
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
`;

const DetailVal = tiwi.dd`
  font-medium
  text-zinc-900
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
  transition-colors
`;

function AppDetailPage() {
  const app = Route.useLoaderData();
  const availableLangs = Object.keys(app.descriptions).filter(
    (code) => (app.descriptions[code]?.length ?? 0) > 0
  );
  const [lang, setLang] = useState("en");

  const activeSummary = app.summaries[lang] ?? app.summary;
  const activeDescription = app.descriptions[lang] ?? app.description;
  const category = getPrimaryCategory(app.categories);

  return (
    <Page>
      <BackLink to="/">
        <ArrowLeft size={15} />
        <span>Back to Catalog</span>
      </BackLink>

      <HeaderCard>
        <HeaderTop>
          <AppIdentity>
            <BigIcon>
              {app.icon_path ? (
                <img
                  src={app.icon_path}
                  alt={app.name}
                  width={80}
                  height={80}
                  className="size-full object-contain"
                />
              ) : (
                <span className="text-3xl font-bold text-zinc-400">
                  {app.name.slice(0, 1)}
                </span>
              )}
            </BigIcon>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <AppName>{app.name}</AppName>
                <TierBadge tier={app.validation.badge} size="md" />
              </div>
              <p className="mt-1 text-sm text-zinc-500">
                by <span className="font-medium text-zinc-800">{app.developer || app.id}</span>
                {app.latest_release?.version ? (
                  <>
                    {" · "}
                    <span className="font-mono text-xs">v{app.latest_release.version}</span>
                  </>
                ) : null}
              </p>
              <AppSummary>{activeSummary}</AppSummary>
              <BadgesRow>
                <MetaChip>{category}</MetaChip>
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

        <InstallBox>
          <CopyCommand
            label="Install with Flatpak (after adding the FlatPort remote)"
            command={`flatpak install flatport ${app.id}`}
          />
          <div className="flex flex-wrap gap-2">
            <a
              href="/repo.flatpakrepo"
              download="flatport.flatpakrepo"
              className="inline-flex items-center gap-1.5 rounded-xl bg-coral-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-coral-700 transition-colors"
            >
              <Download size={15} />
              <span>Add FlatPort Repo</span>
            </a>
            <Link
              to="/setup"
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-zinc-800 hover:bg-stone-100 transition-colors"
            >
              <span>Setup Guide</span>
            </Link>
          </div>
        </InstallBox>
      </HeaderCard>

      <MainLayout>
        <div className="space-y-6 min-w-0">
          <ScreenshotGallery
            appName={app.name}
            screenshots={app.screenshots}
            lang={lang}
          />

          <SectionCard>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SectionTitle>About {app.name}</SectionTitle>
              {availableLangs.length > 1 ? (
                <LangRow aria-label="Description language">
                  <Globe size={14} className="text-zinc-400 mr-0.5" />
                  {availableLangs.map((code) => (
                    <LangButton
                      key={code}
                      type="button"
                      onClick={() => setLang(code)}
                      $active={lang === code}
                      $inactive={lang !== code}
                    >
                      {LANG_LABELS[code] ?? code}
                    </LangButton>
                  ))}
                </LangRow>
              ) : null}
            </div>

            <div className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-700">
              {activeDescription.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          </SectionCard>

          {app.releases.length > 0 ? (
            <SectionCard>
              <SectionTitle>Release Notes</SectionTitle>
              <div className="mt-4 divide-y divide-stone-100">
                {app.releases.slice(0, 5).map((rel) => (
                  <div key={`${rel.version}-${rel.date}`} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-zinc-950">
                        v{rel.version}
                      </span>
                      {rel.date ? (
                        <span className="text-xs text-zinc-500">{rel.date}</span>
                      ) : null}
                    </div>
                    {rel.notes.length > 0 ? (
                      <ul className="mt-2 space-y-1.5 text-sm text-zinc-600">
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
              <SectionTitle>Trust & Verification</SectionTitle>
              <TierBadge tier={app.validation.badge} size="sm" />
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-zinc-600">
              {app.validation.tier_summary}
            </p>

            <ul className="mt-4 space-y-2.5">
              <TrustItem>
                <TrustIcon $tone="good">
                  <ShieldCheck size={16} />
                </TrustIcon>
                <span>
                  Hardware-tested by FlatPort
                  {app.validation.tested?.date ? ` (${app.validation.tested.date})` : ""}
                </span>
              </TrustItem>

              <TrustItem>
                <TrustIcon $tone={app.validation.wayland === "native" ? "good" : "info"}>
                  <Monitor size={16} />
                </TrustIcon>
                <span>
                  {app.validation.wayland === "native"
                    ? "Native desktop display support (Wayland)"
                    : "Runs via X11 compatibility mode"}
                </span>
              </TrustItem>

              <TrustItem>
                <TrustIcon $tone={app.validation.sandbox === "strict" ? "good" : "note"}>
                  <Lock size={16} />
                </TrustIcon>
                <span>
                  {app.validation.sandbox === "strict"
                    ? "Tightest privacy sandbox (no extra host permissions)"
                    : "Reviewed sandbox with specific permissions below"}
                </span>
              </TrustItem>

              <TrustItem>
                <TrustIcon $tone="good">
                  <Package size={16} />
                </TrustIcon>
                <span>
                  {app.packaging === "extra-data"
                    ? "Official vendor installer verified by SHA-256 at install time"
                    : "Full binaries hosted and GPG-signed by FlatPort"}
                </span>
              </TrustItem>
            </ul>

            {app.validation.disclosure_notes.length > 0 ? (
              <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                  <Info size={13} className="text-zinc-500" />
                  <span>Reviewed Permissions & Notes</span>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {app.validation.disclosure_notes.map((note) => (
                    <li key={note} className="flex items-start gap-2 text-xs text-zinc-600">
                      <Check size={13} className="mt-0.5 shrink-0 text-zinc-400" />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="mt-4 pt-3 border-t border-stone-100">
              <Link
                to="/tiers"
                className="text-xs font-medium text-coral-600 hover:text-coral-700"
              >
                Learn how Gold, Silver & Compatible tiers work →
              </Link>
            </div>
          </SectionCard>

          <SectionCard>
            <SectionTitle>Package Details</SectionTitle>
            <DetailList>
              <DetailRow>
                <DetailTerm>App ID</DetailTerm>
                <DetailVal className="font-mono text-xs">{app.id}</DetailVal>
              </DetailRow>
              <DetailRow>
                <DetailTerm>Packaging</DetailTerm>
                <DetailVal>
                  {app.packaging === "extra-data" ? "Verified Vendor Download" : "FlatPort Hosted"}
                </DetailVal>
              </DetailRow>
              <DetailRow>
                <DetailTerm>Architectures</DetailTerm>
                <DetailVal>
                  {app.arches.map((a) => (a === "aarch64" ? "ARM64" : a)).join(", ")}
                </DetailVal>
              </DetailRow>
              <DetailRow>
                <DetailTerm>Runtime</DetailTerm>
                <DetailVal className="font-mono text-xs">{app.runtime}</DetailVal>
              </DetailRow>
              {app.license ? (
                <DetailRow>
                  <DetailTerm>License</DetailTerm>
                  <DetailVal>{app.license}</DetailVal>
                </DetailRow>
              ) : null}
            </DetailList>

            <div className="mt-5 space-y-2">
              {app.urls.homepage ? (
                <ExtLinkBtn href={app.urls.homepage} target="_blank" rel="noreferrer">
                  <span>Project Website</span>
                  <ExternalLink size={14} className="text-zinc-400" />
                </ExtLinkBtn>
              ) : null}
              {app.urls.bugtracker ? (
                <ExtLinkBtn href={app.urls.bugtracker} target="_blank" rel="noreferrer">
                  <span>Report an Issue</span>
                  <ExternalLink size={14} className="text-zinc-400" />
                </ExtLinkBtn>
              ) : null}
              <ExtLinkBtn
                href={`https://github.com/flatport/catalog/tree/main/apps/${app.id}`}
                target="_blank"
                rel="noreferrer"
              >
                <span>View Manifest on GitHub</span>
                <ExternalLink size={14} className="text-zinc-400" />
              </ExtLinkBtn>
            </div>
          </SectionCard>
        </aside>
      </MainLayout>
    </Page>
  );
}
