import {createFileRoute, Link, notFound} from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  ExternalLink,
  Info,
  Lock,
  Monitor,
  Package,
  Scale,
  ShieldCheck,
  WifiOff,
  X,
} from "lucide-react";
import {useEffect, useState} from "react";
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

const LicenseChipBtn = tiwi.button`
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
  hover:bg-stone-200/80
  hover:text-zinc-950
  dark:bg-zinc-800
  dark:text-zinc-300
  dark:hover:bg-zinc-700
  dark:hover:text-zinc-100
  focus-visible:outline-2
  focus-visible:outline-offset-2
  focus-visible:outline-coral-500
  transition-colors
  cursor-pointer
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

const OlderReleasesToggle = tiwi.button`
  inline-flex
  items-center
  gap-1.5
  rounded-md
  text-sm
  font-medium
  text-coral-600
  hover:text-coral-700
  dark:text-coral-400
  dark:hover:text-coral-300
  focus-visible:outline-2
  focus-visible:outline-offset-2
  focus-visible:outline-coral-500
  transition-colors
  cursor-pointer
`;

const LicenseDetailBtn = tiwi.button`
  inline-flex
  max-w-full
  items-center
  gap-1.5
  rounded-sm
  font-medium
  text-coral-600
  hover:text-coral-700
  underline
  decoration-coral-600/35
  underline-offset-3
  dark:text-coral-400
  dark:hover:text-coral-300
  dark:decoration-coral-400/35
  focus-visible:outline-2
  focus-visible:outline-offset-2
  focus-visible:outline-coral-500
  transition-colors
  cursor-pointer
`;

const ModalCard = tiwi.div`
  rounded-xl
  border
  border-stone-200
  bg-white
  p-4
  dark:border-zinc-800
  dark:bg-zinc-900
`;

const ModalExternalBtn = tiwi.a`
  inline-flex
  items-center
  gap-1.5
  rounded-xl
  border
  border-coral-700/70
  bg-coral-600
  px-4
  py-2
  text-sm
  font-medium
  text-white
  hover:bg-coral-700
  dark:border-coral-400/50
  dark:bg-coral-600
  dark:hover:bg-coral-500
  transition-colors
`;

interface SpdxLicenseMeta {
  name: string;
  spdxId: string;
  category: string;
  summary: string;
  points: string[];
}

const SPDX_LICENSE_SUMMARIES: Record<string, SpdxLicenseMeta> = {
  MIT: {
    name: "MIT License",
    spdxId: "MIT",
    category: "Permissive Open Source",
    summary: "A short, permissive open-source license with minimal restrictions.",
    points: [
      "Free to use, inspect source code, modify, and redistribute for personal or commercial use.",
      "Can be integrated into other projects as long as the copyright and license notice are preserved.",
      "Provided as-is, without warranty.",
    ],
  },
  "Apache-2.0": {
    name: "Apache License 2.0",
    spdxId: "Apache-2.0",
    category: "Permissive Open Source",
    summary: "A permissive open-source license that includes an explicit patent grant.",
    points: [
      "Free to use, inspect source code, modify, and redistribute for personal or commercial use.",
      "Includes an express grant of patent rights from contributors to users.",
      "Requires preserving copyright notices, license text, and noting significant changes.",
    ],
  },
  "BSD-3-Clause": {
    name: "BSD 3-Clause License",
    spdxId: "BSD-3-Clause",
    category: "Permissive Open Source",
    summary: "A permissive open-source license similar to MIT, with a non-endorsement clause.",
    points: [
      "Free to use, inspect source code, modify, and redistribute in source or binary form.",
      "Requires retaining the original copyright notice and license text.",
      "Prohibits using the project or contributors' names to endorse derived products without permission.",
    ],
  },
  "MPL-2.0": {
    name: "Mozilla Public License 2.0",
    spdxId: "MPL-2.0",
    category: "Weak Copyleft",
    summary: "A file-level weak copyleft open-source license.",
    points: [
      "Free to use, inspect source code, modify, and redistribute for personal or commercial use.",
      "Modifications to MPL-licensed source files must be shared under the MPL-2.0.",
      "Can be combined with files under other licenses in a larger work.",
    ],
  },
  "GPL-2.0": {
    name: "GNU General Public License v2.0",
    spdxId: "GPL-2.0-only",
    category: "Strong Copyleft",
    summary: "A strong copyleft license ensuring the software and its derivatives stay open-source.",
    points: [
      "Free to run, inspect source code, modify, and share the software.",
      "Distributed modifications or derivative works must also be licensed under GPL-2.0 with source code available.",
      "Provided as-is, without warranty.",
    ],
  },
  "GPL-2.0-only": {
    name: "GNU General Public License v2.0",
    spdxId: "GPL-2.0-only",
    category: "Strong Copyleft",
    summary: "A strong copyleft license ensuring the software and its derivatives stay open-source.",
    points: [
      "Free to run, inspect source code, modify, and share the software.",
      "Distributed modifications or derivative works must also be licensed under GPL-2.0 with source code available.",
      "Provided as-is, without warranty.",
    ],
  },
  "GPL-3.0-only": {
    name: "GNU General Public License v3.0",
    spdxId: "GPL-3.0-only",
    category: "Strong Copyleft",
    summary: "A strong copyleft license with explicit patent protection and user-freedom safeguards.",
    points: [
      "Free to run, inspect source code, modify, and share the software.",
      "Distributed modifications or derivative works must be shared under GPL-3.0 with full source code.",
      "Includes an explicit patent grant and protects users' ability to run modified versions.",
    ],
  },
  "AGPL-3.0-only": {
    name: "GNU Affero General Public License v3.0",
    spdxId: "AGPL-3.0-only",
    category: "Network Copyleft",
    summary: "A strong copyleft license based on GPLv3 that also applies when run as a network service.",
    points: [
      "Free to run, inspect source code, modify, and share the software.",
      "Distributed derivatives—and modified versions hosted over a network—must provide full source code under AGPLv3.",
      "Includes an explicit patent grant and is provided without warranty.",
    ],
  },
  "AGPL-3.0-or-later": {
    name: "GNU Affero General Public License v3.0 or later",
    spdxId: "AGPL-3.0-or-later",
    category: "Network Copyleft",
    summary: "A strong network copyleft license allowing compliance with AGPLv3 or any future version.",
    points: [
      "Free to run, inspect source code, modify, and share the software.",
      "Distributed derivatives—and modified versions hosted over a network—must provide full source code under AGPLv3+.",
      "Includes an explicit patent grant and is provided without warranty.",
    ],
  },
};

const ModalBackdrop = tiwi.div`
  fixed
  inset-0
  z-50
  flex
  items-center
  justify-center
  bg-black/60
  p-4
  sm:p-6
  backdrop-blur-xs
`;

const ModalPanel = tiwi.div`
  flex
  max-h-[85vh]
  w-full
  max-w-2xl
  flex-col
  overflow-hidden
  rounded-2xl
  border
  border-stone-200
  bg-white
  shadow-2xl
  dark:border-zinc-800
  dark:bg-zinc-900
`;

const ModalHeader = tiwi.div`
  flex
  items-center
  justify-between
  gap-4
  border-b
  border-stone-200
  px-5
  py-4
  dark:border-zinc-800
`;

const ModalBody = tiwi.div`
  flex-1
  overflow-y-auto
  bg-stone-50/60
  px-5
  py-4
  dark:bg-zinc-950/40
`;

const ModalFooter = tiwi.div`
  flex
  justify-end
  border-t
  border-stone-200
  px-5
  py-3
  dark:border-zinc-800
`;

const ModalCloseBtn = tiwi.button`
  inline-flex
  size-8
  shrink-0
  items-center
  justify-center
  rounded-lg
  text-zinc-500
  hover:bg-stone-100
  hover:text-zinc-900
  dark:text-zinc-400
  dark:hover:bg-zinc-800
  dark:hover:text-zinc-100
  focus-visible:outline-2
  focus-visible:outline-offset-2
  focus-visible:outline-coral-500
  transition-colors
  cursor-pointer
`;

const ModalDoneBtn = tiwi.button`
  inline-flex
  h-9
  items-center
  justify-center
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
  dark:bg-zinc-800
  dark:text-zinc-100
  dark:hover:bg-zinc-700
  focus-visible:outline-2
  focus-visible:outline-offset-2
  focus-visible:outline-coral-500
  transition-colors
  cursor-pointer
`;

function AppDetailPage() {
  const {app, publisherSlug, siblingApps} = Route.useLoaderData();
  const {locale, t} = useLocale();
  const [showOlderReleases, setShowOlderReleases] = useState(false);
  const [licenseModalOpen, setLicenseModalOpen] = useState(false);

  useEffect(() => {
    setShowOlderReleases(false);
    setLicenseModalOpen(false);
  }, [app.id]);

  useEffect(() => {
    if (!licenseModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLicenseModalOpen(false);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [licenseModalOpen]);

  const latestRelease = app.releases[0];
  const olderReleases = app.releases.slice(1);
  const licenseInfo = app.license_info;
  const licenseLabel = licenseInfo.label
    ? licenseInfo.label.replace(/\bProprietary\b/g, t.app.proprietary)
    : "";
  const spdxLicenseIds = licenseInfo.label
    ? licenseInfo.label
        .split(/\s*\+\s*|\s+AND\s+|\s+OR\s+/i)
        .map((part) => part.replace(/^[()]+|[()]+$/g, "").trim())
        .filter((part) => part.length > 0 && part.toLowerCase() !== "proprietary")
    : [];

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
                {licenseLabel ? (
                  <LicenseChipBtn
                    type="button"
                    onClick={() => setLicenseModalOpen(true)}
                    title={t.app.viewLicense}
                  >
                    <Scale size={12} />
                    <span>{licenseLabel}</span>
                  </LicenseChipBtn>
                ) : null}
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

          {latestRelease ? (
            <SectionCard>
              <SectionTitle>{t.app.releaseNotes}</SectionTitle>
              <div className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    v{latestRelease.version}
                  </span>
                  {latestRelease.date ? (
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {latestRelease.date}
                    </span>
                  ) : null}
                </div>
                {latestRelease.notes.length > 0 ? (
                  <ul className="mt-2 space-y-1.5 text-sm text-zinc-600 dark:text-zinc-300">
                    {latestRelease.notes.map((line, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {line}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              {showOlderReleases && olderReleases.length > 0 ? (
                <div
                  id="older-releases"
                  className="mt-4 pt-4 border-t border-stone-100 dark:border-zinc-800 divide-y divide-stone-100 dark:divide-zinc-800"
                >
                  {olderReleases.map((rel, relIdx) => (
                    <div
                      key={`${rel.version}-${rel.date}-${relIdx}`}
                      className="py-4 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                          v{rel.version}
                        </span>
                        {rel.date ? (
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            {rel.date}
                          </span>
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
              ) : null}

              {olderReleases.length > 0 ? (
                <div className="mt-4 pt-3 border-t border-stone-100 dark:border-zinc-800">
                  <OlderReleasesToggle
                    type="button"
                    aria-expanded={showOlderReleases}
                    aria-controls="older-releases"
                    onClick={() => setShowOlderReleases((prev) => !prev)}
                  >
                    <span>
                      {showOlderReleases
                        ? t.app.hideOlderReleases
                        : t.app.showOlderReleases(olderReleases.length)}
                    </span>
                    {showOlderReleases ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </OlderReleasesToggle>
                </div>
              ) : null}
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
              {licenseLabel ? (
                <DetailRow>
                  <DetailTerm>{t.app.license}</DetailTerm>
                  <DetailVal>
                    <LicenseDetailBtn
                      type="button"
                      onClick={() => setLicenseModalOpen(true)}
                      title={t.app.viewLicense}
                    >
                      <Scale size={13} className="shrink-0" />
                      <span className="truncate">{licenseLabel}</span>
                    </LicenseDetailBtn>
                  </DetailVal>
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
      {licenseModalOpen && licenseLabel ? (
        <ModalBackdrop
          role="dialog"
          aria-modal="true"
          aria-labelledby="license-modal-title"
          onClick={() => setLicenseModalOpen(false)}
        >
          <ModalPanel onClick={(e) => e.stopPropagation()}>
            <ModalHeader>
              <div className="flex items-center gap-2.5 min-w-0">
                <Scale size={18} className="shrink-0 text-coral-600 dark:text-coral-400" />
                <h2
                  id="license-modal-title"
                  className="truncate text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
                >
                  {t.app.licenseModalTitle(app.name)}
                </h2>
              </div>
              <ModalCloseBtn
                type="button"
                onClick={() => setLicenseModalOpen(false)}
                aria-label={t.app.close}
              >
                <X size={18} />
              </ModalCloseBtn>
            </ModalHeader>
            <ModalBody>
              <div className="space-y-4">
                {spdxLicenseIds.map((spdxId) => {
                  const meta = SPDX_LICENSE_SUMMARIES[spdxId];
                  const spdxUrl = `https://spdx.org/licenses/${encodeURIComponent(meta?.spdxId ?? spdxId)}.html`;
                  return (
                    <ModalCard key={spdxId}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                            {meta?.name ?? spdxId}
                          </h3>
                          <span className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            {spdxId}
                          </span>
                        </div>
                        {meta ? (
                          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            {meta.category}
                          </span>
                        ) : null}
                      </div>
                      {meta ? (
                        <>
                          <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                            {meta.summary}
                          </p>
                          <ul className="mt-3 space-y-1.5">
                            {meta.points.map((point) => (
                              <li
                                key={point}
                                className="flex items-start gap-2 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300"
                              >
                                <Check
                                  size={14}
                                  className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                                />
                                <span>{point}</span>
                              </li>
                            ))}
                          </ul>
                        </>
                      ) : null}
                      <div className="mt-3.5 pt-3 border-t border-stone-100 dark:border-zinc-800">
                        <a
                          href={spdxUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-coral-600 hover:text-coral-700 dark:text-coral-400 dark:hover:text-coral-300 transition-colors"
                        >
                          <span>{t.app.spdxReference}</span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    </ModalCard>
                  );
                })}

                {licenseInfo.text ? (
                  <ModalCard>
                    <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                      {licenseInfo.text}
                    </pre>
                  </ModalCard>
                ) : licenseInfo.isProprietary ? (
                  <ModalCard>
                    <div className="flex items-center gap-2">
                      <Lock size={15} className="shrink-0 text-amber-600 dark:text-amber-400" />
                      <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                        {t.app.proprietary}
                      </h3>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                      {t.app.proprietaryNotice}
                    </p>
                    {licenseInfo.url ? (
                      <div className="mt-4">
                        <ModalExternalBtn
                          href={licenseInfo.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <span>{t.app.openVendorTerms}</span>
                          <ExternalLink size={14} />
                        </ModalExternalBtn>
                      </div>
                    ) : null}
                  </ModalCard>
                ) : null}
              </div>
            </ModalBody>
            <ModalFooter>
              <ModalDoneBtn type="button" onClick={() => setLicenseModalOpen(false)}>
                {t.app.close}
              </ModalDoneBtn>
            </ModalFooter>
          </ModalPanel>
        </ModalBackdrop>
      ) : null}
    </Page>
  );
}
