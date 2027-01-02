import {Plural, Trans, useLingui} from "@lingui/react/macro";
import {createFileRoute, Link, notFound} from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  Banknote,
  Bug,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Code2,
  Cpu,
  Download,
  ExternalLink,
  FileCheck2,
  FileCode2,
  Flag,
  Gamepad2,
  Globe,
  Heart,
  Info,
  Keyboard,
  Languages,
  Layers,
  Lock,
  MessageSquareWarning,
  Monitor,
  Mouse,
  Package,
  PenTool,
  Scale,
  ShieldCheck,
  Star,
  Swords,
  Tag,
  Users,
  WifiOff,
  Wine,
  X,
} from "lucide-react";
import {useEffect, useRef, useState} from "react";
import tiwi from "tiwi";
import {AppCard} from "../components/AppCard";
import {AppIcon} from "../components/AppIcon";
import {BuildReportModal} from "../components/BuildReportModal";
import {EmbedBadgeModal} from "../components/EmbedBadgeModal";
import {InstallSplitButton} from "../components/InstallSplitButton";
import {NotFoundView} from "../components/NotFoundView";
import {Page} from "../components/Page";
import {ScreenshotGallery} from "../components/ScreenshotGallery";
import {TierBadge} from "../components/TierBadge";
import {Button, ButtonBase} from "../components/ui/Button";
import {CollapsiblePanel, CollapsibleRoot, CollapsibleTrigger} from "../components/ui/Collapsible";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../components/ui/Dialog";
import {
  appSupportsLocale,
  type CatalogApp,
  type CatalogAppSummary,
  type CatalogPricing,
  type CatalogPricingPlan,
  formatByteSize,
  formatInstallCount,
  formatLanguageDisplay,
  formatStarCount,
  getPrimaryCategory,
  hasDisplayableInstalls,
  type PricingModel,
  type PricingPeriod,
  SITE_ORIGIN,
} from "../data/types";
import {isCatalogTier, toCategorySlug} from "../lib/catalogRoutes";
import {
  AGE_BRACKET_TONES,
  buildOarsCategoryBreakdown,
  describeOarsAttributes,
  formatAgeBracket,
  formatAgeRatingHeading,
  getAgeBracketSummary,
  OARS_INTENSITY_DOT,
  OARS_LEVEL_LABELS,
  OARS_LEVEL_TONES,
  type OarsCategoryId,
  toAgeBracket,
} from "../lib/contentRating";
import {useLocalCurrency} from "../lib/currency";
import {useSystemReqPlatform} from "../lib/requirementsPreference";
import {
  formatMaintenanceDetail,
  formatMaintenanceLines,
  MAINTENANCE_LABELS,
  MAINTENANCE_TONES,
} from "../lib/maintenance";
import {
  formatPlanPrimaryPrice,
  getPricingTagLabel,
  resolveActivePlanCurrency,
} from "../lib/pricing";
import {formatShortVersion} from "../lib/version";
import {
  CATEGORY_LABELS,
  DISCLOSURE_DETAILS,
  LOCALE_LABELS,
  PROVENANCE_TRUST,
  TIER_SUMMARIES,
  useLocale,
} from "../lib/i18n";
import {buildOgMeta, getAppOgImageUrl, getSiteOgImageUrl} from "../lib/og";
import {getCatalogApp} from "../server/catalogFns";

export const Route = createFileRoute("/apps/$appId")({
  loader: async ({params}) => {
    const result = await getCatalogApp({data: params.appId});
    if (!result) {
      throw notFound();
    }
    return result;
  },
  head: ({loaderData}) => {
    const app = loaderData?.app;
    const title = app ? `${app.name} — Flatport` : "App Not Found — Flatport";
    const description = app?.summary || "Flatport verified Flatpak app";
    const url = app ? `${SITE_ORIGIN}/apps/${app.slug}` : SITE_ORIGIN;
    const imageUrl = app ? getAppOgImageUrl(app.slug) : getSiteOgImageUrl();
    return {
      meta: buildOgMeta({
        title,
        description,
        url,
        imageUrl,
        imageAlt: app ? `${app.name} on Flatport` : "Flatport",
      }),
    };
  },
  component: AppDetailPage,
  notFoundComponent: () => <NotFoundView kind="app" />,
});

const BackLink = tiwi(Link)`
  inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink transition-colors
`;

const HeaderTop = tiwi.div`
  flex flex-col gap-4 p-4 sm:p-6 md:flex-row md:items-center md:justify-between
`;

const AppIdentity = tiwi.div`
  grid min-w-0 grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 sm:flex sm:gap-5
`;

const AppName = tiwi.h1`
  text-[clamp(1.25rem,6vw,1.625rem)] font-semibold tracking-[-0.03em] leading-tight sm:text-[2rem]
`;

const AppSummary = tiwi.p`
  col-span-full mt-1 max-w-2xl text-sm sm:mt-1.5 sm:text-[15px] text-zinc-600 dark:text-zinc-300 leading-relaxed
`;

const MetaBar = tiwi.div`
  flex flex-wrap items-center gap-2 rounded-b-[10px] bg-(--well)/75 px-4 py-3 sm:px-6
  text-xs font-medium select-none
  [&>*]:inline-flex [&>*]:items-center [&>*]:gap-1.5 [&>*]:rounded-[6px]
  [&>*]:bg-panel/95 [&>*]:dark:bg-white/[0.07] [&>*]:px-2.5 [&>*]:py-1
  [&>*]:text-zinc-700 [&>*]:dark:text-zinc-200
  [&>*]:shadow-[0_1px_1px_rgb(20_18_15/5%)] [&>*]:dark:shadow-[inset_0_1px_rgb(255_255_255/7%)]
  [&>*>svg]:shrink-0
  [&_a]:transition-colors [&_a:hover]:bg-panel [&_a:hover]:dark:bg-white/[0.12] [&_a:hover]:text-accent
  [&_button]:transition-colors [&_button:hover]:bg-panel [&_button:hover]:dark:bg-white/[0.12] [&_button:hover]:text-accent
`;

const LanguageGrid = tiwi.div`
  grid grid-cols-1 gap-2 sm:grid-cols-2
`;

const LanguageTile = tiwi.div`
  well flex min-w-0 items-center justify-between gap-2 px-3 py-2.5
  ${{
    active: `bg-coral-50/90 dark:bg-coral-500/12 [&_span]:text-accent`,
  }}
`;

const DeveloperApprovedLink = tiwi.a`
  inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink transition-colors
`;

const WhyFlatport = tiwi.section`
  warm-stage p-4 sm:p-5
`;

const MainLayout = tiwi.div`
  mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_20.5rem]
`;

const Section = tiwi.section`
  surface min-w-0 p-4 sm:p-5
`;

const SectionTitle = tiwi.h2`
  section-title
`;

const IncludedAppsHeader = tiwi.div`
  flex
  items-center
  gap-2
`;

const IncludedAppsCount = tiwi.span`
  text-base
  font-medium
  text-muted
`;

const IncludedAppsSubtitle = tiwi.p`
  mt-1.5
  text-sm
  text-zinc-600
  dark:text-zinc-400
`;

const IncludedAppsGrid = tiwi.div`
  mt-5
  grid
  grid-cols-1
  gap-3
  sm:grid-cols-2
`;

const IncludedAppTile = tiwi.div`
  well p-4
  flex
  items-start
  gap-3.5
`;

const IncludedAppName = tiwi.h3`
  text-[15px]
  font-semibold
  tracking-tight
`;

const IncludedAppSummary = tiwi.p`
  mt-1
  text-[13px]
  leading-relaxed
  text-muted
`;

const PricingHeaderRow = tiwi.div`
  flex
  flex-wrap
  items-center
  justify-between
  gap-2
`;

const PricingTitleGroup = tiwi.div`
  flex
  flex-wrap
  items-center
  gap-2
`;

const PricingModel = tiwi.span`
  text-[13px]
  font-medium
  text-muted
`;

const PricingGrid = tiwi.div`
  mt-4
  grid
  grid-cols-1
  gap-3
  ${{
    one: `sm:grid-cols-2`,
    two: `sm:grid-cols-2`,
    three: `sm:grid-cols-3`,
  }}
`;

const PricingPlanTile = tiwi.div`
  well min-w-0 p-4
`;

const PricingPlanName = tiwi.h3`
  text-[15px]
  font-semibold
  tracking-tight
`;

const PricingAmountBlock = tiwi.div`
  mt-2.5
`;

const PricingAmountRow = tiwi.div`
  flex
  flex-wrap
  items-baseline
  gap-1
`;

const PricingAmountPrefix = tiwi.span`
  text-xs
  font-medium
  text-zinc-600
  dark:text-zinc-300
`;

const PricingAmountValue = tiwi.span`
  text-2xl
  font-semibold
  tracking-tight
  text-ink
  [overflow-wrap:anywhere]
`;

const PricingAmountSuffix = tiwi.span`
  text-xs
  font-medium
  text-zinc-600
  dark:text-zinc-300
`;

const PricingPlanSummary = tiwi.p`
  mt-2
  text-[13px]
  leading-relaxed
  text-pretty
  text-zinc-600
  dark:text-zinc-300
`;

const SpecsGrid = tiwi.div`
  mt-4
  grid
  grid-cols-1
  gap-3
  sm:grid-cols-2
  sm:gap-y-4
`;

const SpecCard = tiwi.div`
  well min-w-0 p-4
  only:col-span-full
  sm:grid
  sm:grid-rows-subgrid
`;

const SpecCardTitle = tiwi.h3`
  border-b
  border-rule
  pb-3
  text-base
  font-semibold
  tracking-tight
`;

const SpecList = tiwi.dl`
  mt-4
  grid
  gap-y-4
  sm:mt-0
  sm:grid-rows-subgrid
`;

const SpecItem = tiwi.div`
  space-y-0.5
`;

const SpecLabel = tiwi.dt`
  text-xs
  font-medium
  text-muted
`;

const SpecValue = tiwi.dd`
  text-sm
  leading-relaxed
  text-pretty
`;

function renderSpecValue(text: string) {
  const match = text.match(/^(.*\S)\s+(\([^()]+\))$/);
  if (!match) return text;
  const [, head, tail] = match;
  return (
    <>
      {head}{" "}
      <span className="inline-block">{tail}</span>
    </>
  );
}

const TrustItem = tiwi.li`
  flex
  items-start
  gap-3
  text-[13px]
  leading-[1.6]
  text-zinc-700
  dark:text-zinc-300
`;

const TrustIcon = tiwi.span`
  mt-0.5
  shrink-0
  ${{
    tone: {
      good: `text-[#44806a] dark:text-[#86bda8]`,
      note: `text-amber-600 dark:text-amber-400`,
      info: `text-muted`,
      approved: `text-muted`,
    },
  }}
`;

const DisclosureBox = tiwi.div`
  mt-5
  well
  p-4
`;

const DetailList = tiwi.dl`
  mt-2.5
  divide-y
  divide-rule
  text-[13px]
`;

const DetailRow = tiwi.div`
  flex
  items-baseline
  justify-between
  gap-3
  py-2.5
  last:pb-0
`;

const DetailTerm = tiwi.dt`
  max-w-[48%]
  shrink-0
  text-muted
`;

const DetailVal = tiwi.dd`
  min-w-0
  font-medium
  text-ink
  text-right
`;

const ExtLinkBtn = tiwi.a`
  group
  inline-flex
  items-center
  justify-start
  gap-2.5
  w-full
  rounded-md
  py-2
  text-[13px]
  font-medium
  hover:text-accent
  transition-colors
  [&_svg]:shrink-0
  [&_svg]:transition-colors
`;

const ActionLinkBtn = tiwi(ButtonBase)`
  justify-start!
  gap-2.5
  w-full
  rounded-md
  py-2
  text-[13px]
  font-medium
  hover:text-accent
  [&_svg]:shrink-0
  [&_svg]:text-zinc-400
  hover:[&_svg]:text-accent
  [&_svg]:transition-colors
`;

const LicenseDetailBtn = tiwi(ButtonBase)`
  max-w-full
  gap-1
  rounded-sm
  font-medium
  hover:text-accent
  underline
  decoration-dotted
  decoration-zinc-400
  dark:decoration-zinc-500
  hover:decoration-accent
  underline-offset-4
`;

const InputIconChip = tiwi.span`
  group/input
  relative
  inline-flex
  size-7
  items-center
  justify-center
  rounded-md
  bg-black/[0.045]
  text-zinc-700
  transition-colors
  hover:bg-black/[0.08]
  focus-visible:outline-2
  focus-visible:outline-offset-2
  focus-visible:outline-accent
  dark:bg-white/[0.07]
  dark:text-zinc-200
  dark:hover:bg-white/[0.12]
`;

const InputIconTooltip = tiwi.span`
  pointer-events-none
  invisible
  absolute
  right-0
  bottom-full
  z-40
  mb-1.5
  whitespace-nowrap
  rounded-md
  bg-zinc-900
  px-2
  py-1
  text-[11px]
  font-medium
  text-white
  opacity-0
  shadow-md
  transition-[opacity,visibility]
  duration-150
  group-hover/input:visible
  group-hover/input:opacity-100
  group-focus-visible/input:visible
  group-focus-visible/input:opacity-100
  dark:bg-zinc-100
  dark:text-zinc-950
`;

const ModalCard = tiwi.div`
  well p-4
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
    summary:
      "A strong copyleft license ensuring the software and its derivatives stay open-source.",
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
    summary:
      "A strong copyleft license ensuring the software and its derivatives stay open-source.",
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
    summary:
      "A strong copyleft license with explicit patent protection and user-freedom safeguards.",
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
    summary:
      "A strong copyleft license based on GPLv3 that also applies when run as a network service.",
    points: [
      "Free to run, inspect source code, modify, and share the software.",
      "Distributed derivatives, and modified versions hosted over a network, must provide full source code under AGPLv3.",
      "Includes an explicit patent grant and is provided without warranty.",
    ],
  },
  "AGPL-3.0-or-later": {
    name: "GNU Affero General Public License v3.0 or later",
    spdxId: "AGPL-3.0-or-later",
    category: "Network Copyleft",
    summary:
      "A strong network copyleft license allowing compliance with AGPLv3 or any future version.",
    points: [
      "Free to run, inspect source code, modify, and share the software.",
      "Distributed derivatives, and modified versions hosted over a network, must provide full source code under AGPLv3+.",
      "Includes an explicit patent grant and is provided without warranty.",
    ],
  },
};

function ReleaseNotes({notes}: {notes: readonly string[]}) {
  if (notes.length === 0) return null;

  return (
    <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-700 marker:text-zinc-400 dark:text-zinc-300">
      {notes.map((line, index) => (
        // Some upstream feeds already include a bullet in each line.
        <li key={index}>{line.replace(/^•\s*/, "")}</li>
      ))}
    </ul>
  );
}

interface AppDetailContentProps {
  readonly app: CatalogApp;
  readonly publisherSlug: string;
  readonly siblingApps: CatalogAppSummary[];
  readonly similarApps: CatalogAppSummary[];
}

function AppDetailPage() {
  const data = Route.useLoaderData();
  return <AppDetailContent key={data.app.id} {...data} />;
}

function AppDetailContent({app, publisherSlug, siblingApps, similarApps}: AppDetailContentProps) {
  const {locale} = useLocale();
  const {i18n, t} = useLingui();
  const localCurrency = useLocalCurrency(locale);
  const [sysReqPlatform, setSysReqPlatform] = useSystemReqPlatform();
  const [showOlderReleases, setShowOlderReleases] = useState(false);
  const [licenseModalOpen, setLicenseModalOpen] = useState(false);
  const [languagesModalOpen, setLanguagesModalOpen] = useState(false);
  const [ageRatingModalOpen, setAgeRatingModalOpen] = useState(false);
  const [badgeModalOpen, setBadgeModalOpen] = useState(false);
  const [buildReportOpen, setBuildReportOpen] = useState(false);

  const latestRelease = app.releases[0];
  const olderReleases = app.releases.slice(1);
  const licenseInfo = app.license_info;
  const proprietaryLabel = t`Proprietary`;
  const licenseLabel = licenseInfo.label
    ? licenseInfo.label.replace(/\bProprietary\b/g, proprietaryLabel)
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
  const localizedCategory = CATEGORY_LABELS[categoryKey]
    ? i18n._(CATEGORY_LABELS[categoryKey])
    : categoryKey;
  const localizedTierSummary = TIER_SUMMARIES[app.validation.badge]
    ? i18n._(TIER_SUMMARIES[app.validation.badge])
    : app.validation.tier_summary;
  const localizedDisclosures = (app.validation.disclosures ?? []).map((code, idx) => {
    const detail = DISCLOSURE_DETAILS[code];
    if (detail) {
      return {code, title: i18n._(detail.title), reason: i18n._(detail.reason)};
    }
    const fallbackTitle = code
      .split("-")
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
      .join(" ");
    const fallbackReason = app.validation.disclosure_notes[idx] ?? fallbackTitle;
    return {code, title: fallbackTitle, reason: fallbackReason};
  });
  const developerApproved = app.validation.developer_approved ?? null;
  const currentLangName = LOCALE_LABELS[locale];
  const appName = app.name;
  const includedCount = app.included_apps.length;
  const languagesCount = app.languages.length;
  const developerName = app.developer || app.id;
  const installsCompact = hasDisplayableInstalls(app.installs_30d)
    ? formatInstallCount(app.installs_30d)
    : null;
  const installsFormatted = hasDisplayableInstalls(app.installs_30d)
    ? app.installs_30d.toLocaleString()
    : null;
  const installSizeFormatted = formatByteSize(app.installed_size ?? app.download_size);
  const downloadSizeFormatted = formatByteSize(app.download_size);
  const installSizeTitle =
    app.installed_size != null &&
    app.download_size != null &&
    downloadSizeFormatted &&
    installSizeFormatted &&
    downloadSizeFormatted !== installSizeFormatted &&
    Math.abs(app.installed_size - app.download_size) / app.installed_size > 0.05
      ? t`${downloadSizeFormatted} download`
      : undefined;

  const ageRating = app.content_rating ?? null;
  const ageBracketLabel = ageRating ? formatAgeBracket(i18n, ageRating.age) : null;
  const ageBracket = ageRating ? toAgeBracket(ageRating.age) : 0;
  const ageDescriptors = describeOarsAttributes(i18n, ageRating);
  const ageCategories = ageRating ? buildOarsCategoryBreakdown(i18n, ageRating) : [];
  const isGameApp = categoryKey === "Games";
  const showHeaderAgeChip = Boolean(ageBracketLabel && (isGameApp || ageBracket >= 12));
  const keyboardSupport = app.input_support?.keyboard ?? null;
  const pointingSupport = app.input_support?.pointing ?? null;
  const gamepadSupport = app.input_support?.gamepad ?? null;
  const tabletSupport = app.input_support?.tablet ?? null;
  const hasAnyInputSupport = Boolean(
    keyboardSupport || pointingSupport || gamepadSupport || tabletSupport,
  );
  const gamepadTitle =
    gamepadSupport === "required"
      ? t`Requires a game controller`
      : gamepadSupport === "recommended"
        ? t`Recommends a game controller`
        : t`Supports game controllers`;
  const tabletTitle =
    tabletSupport === "required"
      ? t`Requires a graphics tablet`
      : tabletSupport === "recommended"
        ? t`Recommends a graphics tablet`
        : t`Supports graphics tablets`;

  return (
    <Page layout="detail">
      <BackLink to="/browse">
        <ArrowLeft size={15} />
        <span>
          <Trans>Back to Catalog</Trans>
        </span>
      </BackLink>

      <section
        className="warm-stage mt-5"
        style={
          app.icon_accent
            ? ({"--glow-rgb": app.icon_accent} as React.CSSProperties)
            : undefined
        }
      >
        <HeaderTop>
          <AppIdentity>
            <AppIcon
              src={app.icon_path}
              darkSrc={app.icon_dark_path}
              name={app.name}
              size="lg"
            />
            <div className="min-w-0 max-sm:contents">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
                  <AppName>{app.name}</AppName>
                  {isCatalogTier(app.validation.badge) ? (
                    <Link
                      to="/tiers/$tier"
                      params={{tier: app.validation.badge}}
                      className="inline-flex hover:[&>span]:underline [&>span]:underline-offset-4"
                    >
                      <TierBadge tier={app.validation.badge} size="md" />
                    </Link>
                  ) : (
                    <TierBadge tier={app.validation.badge} size="md" />
                  )}
                  {developerApproved ? (
                    <DeveloperApprovedLink
                      href={developerApproved.proof_url}
                      target="_blank"
                      rel="noreferrer"
                      title={
                        developerApproved.date
                          ? `${t`Developer Approved`} (${developerApproved.date})`
                          : t`Developer Approved`
                      }
                    >
                      <BadgeCheck size={15} strokeWidth={2.25} />
                      <span>
                        <Trans>Developer Approved</Trans>
                      </span>
                      <ExternalLink size={12} className="opacity-70" />
                    </DeveloperApprovedLink>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                  <Trans>by</Trans>{" "}
                  <Link
                    to="/publishers/$slug"
                    params={{slug: publisherSlug}}
                    className="font-medium text-zinc-800 hover:text-coral-600 underline decoration-stone-300 underline-offset-3 dark:text-zinc-200 dark:decoration-zinc-700 dark:hover:text-coral-400 transition-colors"
                  >
                    {developerName}
                  </Link>
                  {app.latest_release?.version ? (
                    <>
                      {" · "}
                      <span className="text-[13px]" title={`v${app.latest_release.version}`}>
                        v{formatShortVersion(app.latest_release.version)}
                      </span>
                    </>
                  ) : null}
                </p>
              </div>
              <AppSummary>{activeSummary}</AppSummary>
            </div>
          </AppIdentity>

          <InstallSplitButton app={app} />
        </HeaderTop>
        <MetaBar>
          <Link
            to="/categories/$category"
            params={{category: toCategorySlug(categoryKey)}}
            className="cursor-pointer transition-colors"
          >
            {localizedCategory}
          </Link>
          {includedCount > 0 ? (
            <a href="#included-apps">
              <Layers size={12} />
              <span>
                <Plural value={includedCount} one="Includes # app" other="Includes # apps" />
              </span>
            </a>
          ) : null}
          {showHeaderAgeChip && ageBracketLabel ? (
            <button
              type="button"
              onClick={() => setAgeRatingModalOpen(true)}
              className="cursor-pointer transition-colors"
              title={t`View age rating details`}
            >
              {ageBracketLabel}
            </button>
          ) : null}
          {locale !== "en" && appSupportsLocale(app.languages, locale) ? (
            <span>
              <Languages size={12} />
              <span>
                <Trans>Supports {currentLangName}</Trans>
              </span>
            </span>
          ) : null}
          {!app.network_access ? (
            <span>
              <WifiOff size={12} />
              <span>
                <Trans>Works offline</Trans>
              </span>
            </span>
          ) : null}
          {gamepadSupport ? (
            <span title={gamepadTitle}>
              <Gamepad2 size={12} />
              <span>
                <Trans>Controller</Trans>
              </span>
            </span>
          ) : null}
          {tabletSupport ? (
            <span title={tabletTitle}>
              <PenTool size={12} />
              <span>
                <Trans>Graphics tablet</Trans>
              </span>
            </span>
          ) : null}
          {app.arches.map((arch) => (
            <span key={arch}>
              <Cpu size={12} />
              <span>{arch === "aarch64" ? "ARM64" : arch}</span>
            </span>
          ))}
          {installsCompact && installsFormatted ? (
            <span title={t`${installsFormatted} installs in the last 30 days`}>
              <Download size={12} />
              <span>
                <Trans>{installsCompact} installs / 30d</Trans>
              </span>
            </span>
          ) : null}
          {app.github_stars !== null && app.github_repo ? (
            <a
              href={`https://github.com/${app.github_repo}`}
              target="_blank"
              rel="noreferrer"
              title={`${app.github_repo} · ${app.github_stars.toLocaleString()} GitHub stars`}
            >
              <Star size={12} className="text-amber-500 fill-amber-400/30 dark:text-amber-400 dark:fill-amber-400/25" />
              <span>{formatStarCount(app.github_stars)}</span>
            </a>
          ) : null}
          {licenseLabel ? (
            <ButtonBase
              type="button"
              onClick={() => setLicenseModalOpen(true)}
              title={t`View license`}
            >
              <Scale size={12} />
              <span>{licenseLabel}</span>
            </ButtonBase>
          ) : null}
          {app.pricing ? (
            <a
              href="#pricing"
              className={
                app.pricing.free_tier
                  ? "bg-amber-300/90! text-amber-950! hover:bg-amber-400! hover:text-amber-950! shadow-[0_1px_2px_rgb(20_18_15/10%),inset_0_1px_rgb(255_255_255/45%)]! dark:bg-amber-400/18! dark:text-amber-200! dark:hover:bg-amber-400/26! dark:hover:text-amber-100! dark:shadow-[inset_0_1px_rgb(255_255_255/7%)]!"
                  : "bg-rose-200! text-rose-950! hover:bg-rose-300/80! hover:text-rose-950! shadow-[0_1px_2px_rgb(20_18_15/10%),inset_0_1px_rgb(255_255_255/45%)]! dark:bg-rose-400/18! dark:text-rose-200! dark:hover:bg-rose-400/26! dark:hover:text-rose-100! dark:shadow-[inset_0_1px_rgb(255_255_255/7%)]!"
              }
            >
              <Tag size={12} />
              <span>{getPricingTagLabel(i18n, app.pricing)}</span>
            </a>
          ) : null}
        </MetaBar>
      </section>

      <MainLayout>
        <div className="min-w-0 space-y-5">
          <ScreenshotGallery
            key={app.id}
            appId={app.id}
            appName={app.name}
            screenshots={app.screenshots}
            videos={app.videos}
          />

          {app.why_flatport ? (
            <WhyFlatport>
              <div className="flex items-center gap-2">
                <img src="/repo.svg" alt="" className="-ml-0.5 size-5" />
                <h2 className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                  <Trans>Why Flatport</Trans>
                </h2>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
                {app.why_flatport_i18n?.[locale] ?? app.why_flatport}
              </p>
            </WhyFlatport>
          ) : null}

          {includedCount > 0 ? (
            <Section id="included-apps" className="scroll-mt-24">
              <IncludedAppsHeader>
                <SectionTitle>
                  <Trans>Included in this package</Trans>
                </SectionTitle>
                <IncludedAppsCount>{includedCount}</IncludedAppsCount>
              </IncludedAppsHeader>
              <IncludedAppsSubtitle>
                {includedCount === 1 ? (
                  <Trans>Installing {appName} adds this app to your launcher.</Trans>
                ) : (
                  <Trans>
                    Installing {appName} adds these {includedCount} apps to your launcher.
                  </Trans>
                )}
              </IncludedAppsSubtitle>
              <IncludedAppsGrid>
                {app.included_apps.map((subApp) => {
                  const subName = subApp.names[locale] ?? subApp.name;
                  const subSummary = subApp.summaries[locale] ?? subApp.summary;
                  return (
                    <IncludedAppTile key={subApp.id}>
                      <AppIcon
                        src={subApp.icon_path || app.icon_path}
                        darkSrc={subApp.icon_path ? undefined : app.icon_dark_path}
                        name={subName}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <IncludedAppName>{subName}</IncludedAppName>
                        {subSummary ? <IncludedAppSummary>{subSummary}</IncludedAppSummary> : null}
                      </div>
                    </IncludedAppTile>
                  );
                })}
              </IncludedAppsGrid>
            </Section>
          ) : null}

          {app.pricing && app.pricing.plans.length > 0
            ? (() => {
                const planCount = app.pricing.plans.length;
                const activeCurrency = resolveActivePlanCurrency(app.pricing.plans, localCurrency);
                return (
                  <Section id="pricing" className="scroll-mt-24">
                    <PricingHeaderRow>
                      <PricingTitleGroup>
                        <SectionTitle>
                          <Trans>Pricing</Trans>
                        </SectionTitle>
                        <PricingModel>{getPricingTagLabel(i18n, app.pricing)}</PricingModel>
                      </PricingTitleGroup>
                      {app.pricing.url ? (
                        <a
                          href={app.pricing.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline underline-offset-4 transition-colors"
                        >
                          <span>
                            <Trans>Official pricing</Trans>
                          </span>
                          <ExternalLink size={12} />
                        </a>
                      ) : null}
                    </PricingHeaderRow>

                    <PricingGrid
                      $one={planCount === 1}
                      $two={planCount === 2 || planCount >= 4}
                      $three={planCount === 3}
                    >
                      {app.pricing.plans.map((plan, planIdx) => {
                        const planSummary = plan.summary_i18n?.[locale] ?? plan.summary;
                        const price = formatPlanPrimaryPrice(
                          i18n,
                          plan,
                          localCurrency,
                          activeCurrency,
                          locale,
                        );
                        return (
                          <PricingPlanTile key={`${plan.name}-${planIdx}`}>
                            <PricingPlanName>
                              {plan.is_free && plan.name === "Free" ? (
                                <Trans>Free</Trans>
                              ) : (
                                plan.name
                              )}
                            </PricingPlanName>
                            <PricingAmountBlock>
                              <PricingAmountRow>
                                {price.prefix ? (
                                  <PricingAmountPrefix>{price.prefix}</PricingAmountPrefix>
                                ) : null}
                                <PricingAmountValue>{price.amount}</PricingAmountValue>
                                {price.suffix ? (
                                  <PricingAmountSuffix>{price.suffix}</PricingAmountSuffix>
                                ) : null}
                              </PricingAmountRow>
                            </PricingAmountBlock>
                            {planSummary ? (
                              <>
                                <PricingPlanSummary>{planSummary}</PricingPlanSummary>
                              </>
                            ) : null}
                          </PricingPlanTile>
                        );
                      })}
                    </PricingGrid>

                    <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                      <Trans>Official listed pricing. Final price may vary by region or tax.</Trans>
                    </p>
                  </Section>
                );
              })()
            : null}

          <Section>
            <SectionTitle>
              <Trans>About {appName}</Trans>
            </SectionTitle>
            <AboutDescription key={app.id} paragraphs={activeDescription} />
          </Section>

          {app.system_requirements &&
          (app.system_requirements.minimum || app.system_requirements.recommended)
            ? (() => {
                const sysReq = app.system_requirements;
                const sysReqNote = sysReq.note_i18n?.[locale] ?? sysReq.note;
                const hasAppleSilicon = Boolean(
                  sysReq.minimum?.apple_silicon || sysReq.recommended?.apple_silicon
                );
                const activePlatform = hasAppleSilicon ? sysReqPlatform : "x86";
                const isAppleSilicon = activePlatform === "apple-silicon";
                const tiers = [
                  ...(sysReq.minimum ? [{key: "minimum" as const, data: sysReq.minimum}] : []),
                  ...(sysReq.recommended
                    ? [{key: "recommended" as const, data: sysReq.recommended}]
                    : []),
                ];
                return (
                  <Section
                    id="system-requirements"
                    className="scroll-mt-24"
                    data-sysreq-has-apple={hasAppleSilicon ? "true" : undefined}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <SectionTitle>
                        <Trans>System Requirements</Trans>
                      </SectionTitle>
                      {hasAppleSilicon ? (
                        <div
                          role="tablist"
                          aria-label={t`Platform`}
                          className="inline-flex items-center rounded-lg border border-black/[0.08] bg-zinc-100 p-0.5 dark:border-white/[0.08] dark:bg-zinc-900"
                        >
                          <button
                            type="button"
                            role="tab"
                            data-sysreq-tab="x86"
                            aria-selected={!isAppleSilicon}
                            onClick={() => setSysReqPlatform("x86")}
                            className="cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
                          >
                            Intel / AMD
                          </button>
                          <button
                            type="button"
                            role="tab"
                            data-sysreq-tab="apple-silicon"
                            aria-selected={isAppleSilicon}
                            onClick={() => setSysReqPlatform("apple-silicon")}
                            className="cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
                          >
                            Apple Silicon
                          </button>
                        </div>
                      ) : null}
                    </div>
                    <SpecsGrid>
                      {tiers.map(({key, data}) => (
                        <SpecCard key={key} data-sysreq-card="" className="sm:row-span-5">
                          <SpecCardTitle>
                            {key === "minimum" ? (
                              <Trans>Minimum</Trans>
                            ) : (
                              <Trans>Recommended</Trans>
                            )}
                          </SpecCardTitle>
                          <SpecList data-sysreq-list="" className="sm:row-span-4">
                            {data.apple_silicon ? (
                              <SpecItem data-sysreq-only="apple-silicon">
                                <SpecLabel>
                                  <Trans>Chip</Trans>
                                </SpecLabel>
                                <SpecValue>{renderSpecValue(data.apple_silicon)}</SpecValue>
                              </SpecItem>
                            ) : null}
                            {data.cpu ? (
                              <SpecItem data-sysreq-only="x86">
                                <SpecLabel>
                                  <Trans>Processor</Trans>
                                </SpecLabel>
                                <SpecValue>{renderSpecValue(data.cpu)}</SpecValue>
                              </SpecItem>
                            ) : null}
                            {data.ram ? (
                              <SpecItem>
                                <SpecLabel>
                                  <Trans>Memory</Trans>
                                </SpecLabel>
                                <SpecValue>{renderSpecValue(data.ram)}</SpecValue>
                              </SpecItem>
                            ) : null}
                            {data.gpu ? (
                              <SpecItem data-sysreq-only="x86">
                                <SpecLabel>
                                  <Trans>Graphics</Trans>
                                </SpecLabel>
                                <SpecValue>{renderSpecValue(data.gpu)}</SpecValue>
                              </SpecItem>
                            ) : null}
                            {data.storage ? (
                              <SpecItem>
                                <SpecLabel>
                                  <Trans>Storage</Trans>
                                </SpecLabel>
                                <SpecValue>{renderSpecValue(data.storage)}</SpecValue>
                              </SpecItem>
                            ) : null}
                          </SpecList>
                        </SpecCard>
                      ))}
                    </SpecsGrid>
                    {sysReqNote ? (
                      <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">{sysReqNote}</p>
                    ) : null}
                  </Section>
                );
              })()
            : null}

          {latestRelease
            ? (() => {
                const latestNotes = latestRelease.notes_i18n?.[locale]?.length
                  ? latestRelease.notes_i18n[locale]
                  : latestRelease.notes;
                return (
                  <Section>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <SectionTitle>
                        <Trans>Release Notes</Trans>
                      </SectionTitle>
                      {app.maintenance ? (
                        <span className="group/maint relative inline-flex">
                          <button
                            type="button"
                            className={`inline-flex cursor-help items-center gap-1.5 rounded-[6px] px-2 py-0.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-coral-500/40 ${MAINTENANCE_TONES[app.maintenance.tier].pill}`}
                            aria-describedby="maintenance-activity-tooltip"
                          >
                            <span
                              aria-hidden="true"
                              className={`size-1.5 rounded-full ${MAINTENANCE_TONES[app.maintenance.tier].dot}`}
                            />
                            <span>{i18n._(MAINTENANCE_LABELS[app.maintenance.tier])}</span>
                          </button>
                          <span
                            id="maintenance-activity-tooltip"
                            role="tooltip"
                            className="pointer-events-none invisible absolute right-0 bottom-full z-40 mb-2 w-max max-w-[16rem] rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-medium leading-snug text-white opacity-0 shadow-md transition-[opacity,visibility] duration-150 group-hover/maint:visible group-hover/maint:opacity-100 group-focus-within/maint:visible group-focus-within/maint:opacity-100 dark:bg-zinc-100 dark:text-zinc-950"
                          >
                            {formatMaintenanceDetail(i18n, app.maintenance)}
                          </span>
                        </span>
                      ) : null}
                    </div>
                    <div className="well mt-4 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-accent">
                        <span className="text-[15px] font-semibold tracking-tight [overflow-wrap:anywhere]">
                          v{latestRelease.version}
                        </span>
                        {latestRelease.date ? (
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            {latestRelease.date}
                          </span>
                        ) : null}
                      </div>
                      <ReleaseNotes notes={latestNotes} />
                    </div>

                    {olderReleases.length > 0 ? (
                      <CollapsibleRoot open={showOlderReleases} onOpenChange={setShowOlderReleases}>
                        <CollapsiblePanel>
                          <div className="mt-3 space-y-3">
                            {olderReleases.map((rel, relIdx) => {
                              const relNotes = rel.notes_i18n?.[locale]?.length
                                ? rel.notes_i18n[locale]
                                : rel.notes;
                              return (
                                <div
                                  key={`${rel.version}-${rel.date}-${relIdx}`}
                                  className="well p-4"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[15px] font-semibold tracking-tight [overflow-wrap:anywhere]">
                                      v{rel.version}
                                    </span>
                                    {rel.date ? (
                                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                                        {rel.date}
                                      </span>
                                    ) : null}
                                  </div>
                                  <ReleaseNotes notes={relNotes} />
                                </div>
                              );
                            })}
                          </div>
                        </CollapsiblePanel>

                        <div className="mt-4">
                          <CollapsibleTrigger>
                            <span>
                              {showOlderReleases ? (
                                <Trans>Hide older releases</Trans>
                              ) : (
                                <Plural
                                  value={olderReleases.length}
                                  one="Show # older release"
                                  other="Show # older releases"
                                />
                              )}
                            </span>
                            {showOlderReleases ? (
                              <ChevronUp size={15} />
                            ) : (
                              <ChevronDown size={15} />
                            )}
                          </CollapsibleTrigger>
                        </div>
                      </CollapsibleRoot>
                    ) : null}
                  </Section>
                );
              })()
            : null}
        </div>

        <aside className="min-w-0 space-y-5 [&_h2]:text-lg [&>section]:p-5">
          <Section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionTitle>
                <Trans>Trust &amp; Verification</Trans>
              </SectionTitle>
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
                  <Trans>Hardware-tested by Flatport</Trans>
                  {app.validation.tested?.date ? ` (${app.validation.tested.date})` : ""}
                </span>
              </TrustItem>

              <TrustItem>
                <TrustIcon $tone={app.validation.wayland === "native" ? "good" : "info"}>
                  <Monitor size={16} />
                </TrustIcon>
                <span>
                  {app.validation.wayland === "native" ? (
                    <Trans>Runs smoothly on modern Linux displays (Wayland)</Trans>
                  ) : (
                    <Trans>Runs in display compatibility mode (XWayland)</Trans>
                  )}
                </span>
              </TrustItem>

              <TrustItem>
                <TrustIcon $tone={app.validation.sandbox === "strict" ? "good" : "note"}>
                  <Lock size={16} />
                </TrustIcon>
                <span>
                  {app.validation.sandbox === "strict" ? (
                    <Trans>
                      Strongest privacy protection: only accesses files you choose to open
                    </Trans>
                  ) : (
                    <Trans>
                      Isolated sandbox, plus direct access to the specific items listed below
                    </Trans>
                  )}
                </span>
              </TrustItem>

              {!app.network_access ? (
                <TrustItem>
                  <TrustIcon $tone="good">
                    <WifiOff size={16} />
                  </TrustIcon>
                  <span>
                    <Trans>Works offline: no internet access required or granted</Trans>
                  </span>
                </TrustItem>
              ) : null}

              {developerApproved ? (
                <TrustItem>
                  <TrustIcon $tone="approved">
                    <BadgeCheck size={16} />
                  </TrustIcon>
                  <span>
                    <Trans>Approved by the app&apos;s developer</Trans>
                    {developerApproved.date ? ` (${developerApproved.date})` : ""}
                    {" · "}
                    <a
                      href={developerApproved.proof_url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium underline decoration-rule underline-offset-3 hover:text-accent"
                    >
                      <Trans>View verification</Trans>
                    </a>
                  </span>
                </TrustItem>
              ) : null}

              <TrustItem>
                <TrustIcon $tone="good">
                  <Package size={16} />
                </TrustIcon>
                <span>{i18n._(PROVENANCE_TRUST[app.provenance])}</span>
              </TrustItem>

              {app.maintenance ? (
                <TrustItem>
                  <span className={`mt-0.5 shrink-0 ${MAINTENANCE_TONES[app.maintenance.tier].icon}`}>
                    <Activity size={16} />
                  </span>
                  <span className="min-w-0">
                    <strong className={`block font-semibold ${MAINTENANCE_TONES[app.maintenance.tier].text}`}>
                      {i18n._(MAINTENANCE_LABELS[app.maintenance.tier])}
                    </strong>
                    {formatMaintenanceLines(i18n, app.maintenance).map((line, i) => (
                      <span key={i} className="mt-0.5 block text-xs leading-snug text-muted">
                        {line}
                      </span>
                    ))}
                  </span>
                </TrustItem>
              ) : null}
            </ul>

            {localizedDisclosures.length > 0 ? (
              <DisclosureBox>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  <Info size={13} className="text-amber-600 dark:text-amber-400" />
                  <span>
                    {localizedDisclosures.every(
                      (item) => item.code === "proprietary-extra-data",
                    ) ? (
                      <Trans>Install Notes</Trans>
                    ) : (
                      <Trans>Reviewed Permissions &amp; Notes</Trans>
                    )}
                  </span>
                </div>
                <ul className="mt-3 divide-y divide-black/6 dark:divide-white/8">
                  {localizedDisclosures.map((item) => (
                    <li key={item.code} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-50">
                        {item.title}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {item.reason}
                      </p>
                    </li>
                  ))}
                </ul>
              </DisclosureBox>
            ) : null}

            <p className="mt-4 border-t border-rule pt-3">
              <Link
                to="/tiers"
                className="text-xs font-medium text-accent hover:underline underline-offset-4 whitespace-nowrap"
              >
                <Trans>How Flatport tiers work →</Trans>
              </Link>
            </p>
          </Section>

          {isGameApp && ageRating && ageBracketLabel ? (
            <button
              type="button"
              onClick={() => setAgeRatingModalOpen(true)}
              aria-label={t`View age rating details`}
              className="product-card group block w-full h-auto! cursor-pointer p-4! sm:p-5! text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="section-title group-hover:text-coral-700 dark:group-hover:text-coral-400 transition-colors">
                  <Trans>Age rating</Trans>
                </span>
                <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-accent group-hover:underline underline-offset-4">
                  <span>
                    <Trans>Details</Trans>
                  </span>
                  <ChevronRight
                    size={14}
                    className="transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </span>
              <span className="mt-3 flex items-center gap-3.5">
                <span
                  className={`inline-flex shrink-0 items-center justify-center rounded-[8px] px-3 py-2 text-2xl font-semibold tracking-tight ${AGE_BRACKET_TONES[ageBracket]}`}
                >
                  {ageBracketLabel}
                </span>
                <span className="block text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {getAgeBracketSummary(i18n, ageRating.age)}
                </span>
              </span>
              {ageDescriptors.length > 0 ? (
                <span className="mt-3 flex flex-col gap-1 border-t border-stone-100 pt-2.5 text-xs leading-snug text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                  {ageDescriptors.map((d) => (
                    <span key={d.id} className="flex items-start gap-2">
                      <span
                        className={`mt-[5px] size-1.5 shrink-0 rounded-full ${OARS_INTENSITY_DOT[d.intensity]}`}
                        aria-hidden="true"
                      />
                      <span>{d.label}</span>
                    </span>
                  ))}
                </span>
              ) : (
                <span className="mt-3 block border-t border-stone-100 pt-2.5 text-xs leading-relaxed text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <Trans>No violence, mature themes, or online chat declared.</Trans>
                </span>
              )}
            </button>
          ) : null}

          <Section className="pb-4!">
            <SectionTitle>
              <Trans>Package Details</Trans>
            </SectionTitle>
            <DetailList>
              {hasAnyInputSupport ? (
                <DetailRow className="items-center! py-1.5!">
                  <DetailTerm>
                    <Trans>Input</Trans>
                  </DetailTerm>
                  <DetailVal>
                    <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      {gamepadSupport ? (
                        <InputIconChip tabIndex={0} aria-label={gamepadTitle}>
                          <Gamepad2 size={15} aria-hidden="true" />
                          <InputIconTooltip role="tooltip">
                            <Trans>Controller</Trans>
                          </InputIconTooltip>
                        </InputIconChip>
                      ) : null}
                      {tabletSupport ? (
                        <InputIconChip tabIndex={0} aria-label={tabletTitle}>
                          <PenTool size={15} aria-hidden="true" />
                          <InputIconTooltip role="tooltip">
                            <Trans>Graphics tablet</Trans>
                          </InputIconTooltip>
                        </InputIconChip>
                      ) : null}
                      {keyboardSupport ? (
                        <InputIconChip tabIndex={0} aria-label={t`Keyboard`}>
                          <Keyboard size={15} aria-hidden="true" />
                          <InputIconTooltip role="tooltip">
                            <Trans>Keyboard</Trans>
                          </InputIconTooltip>
                        </InputIconChip>
                      ) : null}
                      {pointingSupport ? (
                        <InputIconChip tabIndex={0} aria-label={t`Mouse`}>
                          <Mouse size={15} aria-hidden="true" />
                          <InputIconTooltip role="tooltip">
                            <Trans>Mouse</Trans>
                          </InputIconTooltip>
                        </InputIconChip>
                      ) : null}
                    </span>
                  </DetailVal>
                </DetailRow>
              ) : null}
              {ageBracketLabel ? (
                <DetailRow>
                  <DetailTerm>
                    <Trans>Age rating</Trans>
                  </DetailTerm>
                  <DetailVal>
                    <LicenseDetailBtn
                      type="button"
                      onClick={() => setAgeRatingModalOpen(true)}
                      title={t`View age rating details`}
                    >
                      <ShieldCheck size={13} className="shrink-0" />
                      <span className="truncate">{ageBracketLabel}</span>
                    </LicenseDetailBtn>
                  </DetailVal>
                </DetailRow>
              ) : null}
              {languagesCount > 0 ? (
                <DetailRow>
                  <DetailTerm>
                    <Trans>Languages</Trans>
                  </DetailTerm>
                  <DetailVal>
                    <LicenseDetailBtn
                      type="button"
                      onClick={() => setLanguagesModalOpen(true)}
                      title={t`View supported languages`}
                    >
                      <Languages size={13} className="shrink-0" />
                      <span className="truncate">
                        {languagesCount === 1 && app.languages[0] === "en" ? (
                          <Trans>English only</Trans>
                        ) : (
                          <Plural value={languagesCount} one="# language" other="# languages" />
                        )}
                      </span>
                    </LicenseDetailBtn>
                  </DetailVal>
                </DetailRow>
              ) : null}
              {licenseLabel ? (
                <DetailRow>
                  <DetailTerm>
                    <Trans>License</Trans>
                  </DetailTerm>
                  <DetailVal>
                    <LicenseDetailBtn
                      type="button"
                      onClick={() => setLicenseModalOpen(true)}
                      title={t`View license`}
                    >
                      <Scale size={13} className="shrink-0" />
                      <span className="truncate">{licenseLabel}</span>
                    </LicenseDetailBtn>
                  </DetailVal>
                </DetailRow>
              ) : null}
              <DetailRow>
                <DetailTerm>
                  <Trans>Architectures</Trans>
                </DetailTerm>
                <DetailVal>
                  {app.arches.map((a) => (a === "aarch64" ? "ARM64" : a)).join(", ")}
                </DetailVal>
              </DetailRow>
              {installSizeFormatted ? (
                <DetailRow>
                  <DetailTerm>
                    <Trans>Install size</Trans>
                  </DetailTerm>
                  <DetailVal title={installSizeTitle}>
                    {installSizeFormatted}
                  </DetailVal>
                </DetailRow>
              ) : null}
            </DetailList>
          </Section>

          <Section className="py-2.5!">
            <div className="divide-y divide-rule">
              {app.urls.homepage ? (
                <ExtLinkBtn href={app.urls.homepage} target="_blank" rel="noreferrer">
                  <Globe size={15} className="text-zinc-400 group-hover:text-accent" />
                  <span>
                    <Trans>Project Website</Trans>
                  </span>
                  <ExternalLink
                    size={13}
                    className="ml-auto text-zinc-300 dark:text-zinc-600 group-hover:text-zinc-400 dark:group-hover:text-zinc-400"
                  />
                </ExtLinkBtn>
              ) : null}
              {app.urls.bugtracker ? (
                <ExtLinkBtn href={app.urls.bugtracker} target="_blank" rel="noreferrer">
                  <Bug size={15} className="text-zinc-400 group-hover:text-accent" />
                  <span>
                    <Trans>Report an Issue</Trans>
                  </span>
                  <ExternalLink
                    size={13}
                    className="ml-auto text-zinc-300 dark:text-zinc-600 group-hover:text-zinc-400 dark:group-hover:text-zinc-400"
                  />
                </ExtLinkBtn>
              ) : null}
              <ExtLinkBtn
                href={`https://github.com/flatport/catalog/tree/main/apps/${app.id}`}
                target="_blank"
                rel="noreferrer"
              >
                <FileCode2 size={15} className="text-zinc-400 group-hover:text-accent" />
                <span>
                  <Trans>View Manifest on GitHub</Trans>
                </span>
                <ExternalLink
                  size={13}
                  className="ml-auto text-zinc-300 dark:text-zinc-600 group-hover:text-zinc-400 dark:group-hover:text-zinc-400"
                />
              </ExtLinkBtn>
              <ExtLinkBtn
                href={`https://github.com/flatport/catalog/issues/new?title=${encodeURIComponent(`[${app.id}] `)}&labels=packaging`}
                target="_blank"
                rel="noreferrer"
              >
                <Flag size={15} className="text-zinc-400 group-hover:text-accent" />
                <span>
                  <Trans>Report packaging issue</Trans>
                </span>
                <ExternalLink
                  size={13}
                  className="ml-auto text-zinc-300 dark:text-zinc-600 group-hover:text-zinc-400 dark:group-hover:text-zinc-400"
                />
              </ExtLinkBtn>
              <ActionLinkBtn
                type="button"
                data-testid="build-report-trigger"
                onClick={() => setBuildReportOpen(true)}
              >
                <FileCheck2 size={15} />
                <span>
                  <Trans>Build &amp; security report</Trans>
                </span>
              </ActionLinkBtn>
              <ActionLinkBtn type="button" onClick={() => setBadgeModalOpen(true)}>
                <Code2 size={15} />
                <span>
                  <Trans>Embed badge</Trans>
                </span>
              </ActionLinkBtn>
            </div>
          </Section>
        </aside>
      </MainLayout>

      {siblingApps.length > 0 ? (
        <section className="mt-12">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="section-title">
              <Trans>More by {developerName}</Trans>
            </h2>
            <Link
              to="/publishers/$slug"
              params={{slug: publisherSlug}}
              className="text-xs font-medium text-accent hover:underline underline-offset-4"
            >
              <Trans>View publisher page →</Trans>
            </Link>
          </div>
          <div className="app-grid">
            {siblingApps.slice(0, 3).map((other) => (
              <AppCard key={other.id} app={other} />
            ))}
          </div>
        </section>
      ) : null}

      {similarApps.length > 0 ? (
        <section className="mt-12">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="section-title">
              <Trans>Similar apps</Trans>
            </h2>
            <Link
              to="/browse"
              className="text-xs font-medium text-accent hover:underline underline-offset-4"
            >
              <Trans>Browse full catalog →</Trans>
            </Link>
          </div>
          <div className="app-grid">
            {similarApps.map((other) => (
              <AppCard key={other.id} app={other} />
            ))}
          </div>
        </section>
      ) : null}

      <BuildReportModal app={app} open={buildReportOpen} onOpenChange={setBuildReportOpen} />

      <EmbedBadgeModal
        open={badgeModalOpen}
        onOpenChange={setBadgeModalOpen}
        targetUrl={`${SITE_ORIGIN}/apps/${app.slug.toLowerCase()}`}
        targetName={app.name}
        badgePath={`/badges/apps/${app.slug.toLowerCase()}.svg`}
      />

      {languagesCount > 0 ? (
        <Dialog open={languagesModalOpen} onOpenChange={setLanguagesModalOpen}>
          <DialogHeader>
            <div className="flex items-center gap-2.5 min-w-0">
              <Languages size={18} className="shrink-0 text-muted" />
              <DialogTitle>
                <Trans>{appName} Languages</Trans>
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
                <Trans>App interface languages included in this install ({languagesCount}).</Trans>
              </DialogDescription>
              <LanguageGrid>
                {app.languages.map((code) => {
                  const {localized, native} = formatLanguageDisplay(code, locale);
                  const isCurrentLocale = appSupportsLocale([code], locale);
                  const showNative =
                    native.toLowerCase() !== localized.toLowerCase() && native !== code;
                  return (
                    <LanguageTile key={code} $active={isCurrentLocale}>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-zinc-950 dark:text-zinc-50">
                          {localized}
                        </div>
                        {showNative ? (
                          <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                            {native}
                          </div>
                        ) : null}
                      </div>
                      <span className="shrink-0 rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {code}
                      </span>
                    </LanguageTile>
                  );
                })}
              </LanguageGrid>
            </div>
          </DialogBody>
          <DialogFooter>
            <DialogClose>
              <Trans>Close</Trans>
            </DialogClose>
          </DialogFooter>
        </Dialog>
      ) : null}

      {ageRating && ageBracketLabel ? (
        <Dialog open={ageRatingModalOpen} onOpenChange={setAgeRatingModalOpen}>
          <DialogHeader>
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck size={18} className="shrink-0 text-muted" />
              <DialogTitle>
                <Trans>{appName} Age Rating</Trans>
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
              <div className="flex flex-col items-center text-center">
                <span
                  className={`inline-flex h-14 min-w-16 items-center justify-center rounded-2xl px-4 text-xl font-bold tracking-tight ${AGE_BRACKET_TONES[ageBracket]}`}
                >
                  {ageBracketLabel}
                </span>
                <h3 className="mt-3 text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                  {formatAgeRatingHeading(i18n, appName, ageRating.age)}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {getAgeBracketSummary(i18n, ageRating.age)}
                </p>
              </div>

              <div className="well divide-y divide-rule overflow-hidden">
                {ageCategories.map((cat) => (
                  <div key={cat.id} className="flex items-start gap-3 px-3.5 py-3">
                    <span
                      className={`mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full ${OARS_LEVEL_TONES[cat.level].icon}`}
                      aria-hidden="true"
                    >
                      <OarsCategoryIcon category={cat.id} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                          {cat.title}
                        </span>
                        {cat.level !== "none" ? (
                          <span
                            className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold leading-none ${OARS_LEVEL_TONES[cat.level].pill}`}
                          >
                            {i18n._(OARS_LEVEL_LABELS[cat.level])}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {cat.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                <Trans>Based on standard OARS 1.1 metadata used by Linux parental controls.</Trans>
              </p>
            </div>
          </DialogBody>
          <DialogFooter>
            <DialogClose>
              <Trans>Close</Trans>
            </DialogClose>
          </DialogFooter>
        </Dialog>
      ) : null}

      {licenseLabel ? (
        <Dialog open={licenseModalOpen} onOpenChange={setLicenseModalOpen}>
          <DialogHeader>
            <div className="flex items-center gap-2.5 min-w-0">
              <Scale size={18} className="shrink-0 text-muted" />
              <DialogTitle>
                <Trans>{appName} License</Trans>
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
                                className="mt-0.5 shrink-0 text-[#44806a] dark:text-[#86bda8]"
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
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline underline-offset-4 transition-colors"
                      >
                        <span>
                          <Trans>View full SPDX license text</Trans>
                        </span>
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
                      <Trans>Proprietary</Trans>
                    </h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                    <Trans>
                      This application is proprietary software distributed under the vendor&apos;s
                      official terms and license agreement. Source code is not publicly licensed for
                      modification or redistribution.
                    </Trans>
                  </p>
                  {licenseInfo.url ? (
                    <div className="mt-4">
                      <Button
                        variant="primary"
                        size="sm"
                        render={<a href={licenseInfo.url} target="_blank" rel="noreferrer" />}
                      >
                        <span>
                          <Trans>Official license &amp; terms</Trans>
                        </span>
                        <ExternalLink size={14} />
                      </Button>
                    </div>
                  ) : null}
                </ModalCard>
              ) : null}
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

function OarsCategoryIcon({category}: {category: OarsCategoryId}) {
  switch (category) {
    case "violence":
      return <Swords size={18} />;
    case "drugs":
      return <Wine size={18} />;
    case "sex":
      return <Heart size={18} />;
    case "language":
      return <MessageSquareWarning size={18} />;
    case "social":
      return <Users size={18} />;
    case "money":
      return <Banknote size={18} />;
  }
}

function estimateDescriptionCutoff(paragraphs: readonly string[]): number {
  if (paragraphs.length <= 1) return paragraphs.length;
  let totalLines = 0;
  for (let i = 0; i < paragraphs.length; i++) {
    const text = paragraphs[i];
    const hasCjk = /[\u3000-\u9fff\uac00-\ud7af]/.test(text);
    const charsPerLine = hasCjk ? 38 : 82;
    const lines = Math.max(1, Math.ceil(text.length / charsPerLine));
    totalLines += lines;
    if (totalLines > 7) {
      return i + 1;
    }
  }
  return paragraphs.length;
}

function AboutDescription({paragraphs}: {paragraphs: readonly string[]}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [cutoff, setCutoff] = useState(() => estimateDescriptionCutoff(paragraphs));

  useEffect(() => {
    setExpanded(false);
    setCutoff(estimateDescriptionCutoff(paragraphs));
  }, [paragraphs]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || paragraphs.length <= 1) return;

    const measure = () => {
      const width = container.clientWidth;
      if (width <= 0) return;

      const probe = document.createElement("div");
      probe.className = "space-y-4 text-[15px] leading-[1.75]";
      probe.style.position = "absolute";
      probe.style.visibility = "hidden";
      probe.style.pointerEvents = "none";
      probe.style.top = "0";
      probe.style.left = "0";
      probe.style.width = `${width}px`;

      for (const text of paragraphs) {
        const p = document.createElement("p");
        p.textContent = text;
        probe.appendChild(p);
      }

      container.appendChild(probe);
      let nextCutoff = paragraphs.length;
      try {
        let totalLines = 0;
        const children = Array.from(probe.children) as HTMLElement[];
        for (let i = 0; i < children.length; i++) {
          const el = children[i];
          const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 26.25;
          const lines = Math.max(1, Math.round(el.getBoundingClientRect().height / lineHeight));
          totalLines += lines;
          if (totalLines > 7) {
            nextCutoff = i + 1;
            break;
          }
        }
      } finally {
        container.removeChild(probe);
      }

      setCutoff((prev) => (prev === nextCutoff ? prev : nextCutoff));
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    let lastWidth = container.clientWidth;
    const observer = new ResizeObserver(() => {
      const nextWidth = container.clientWidth;
      if (Math.abs(nextWidth - lastWidth) > 2) {
        lastWidth = nextWidth;
        measure();
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [paragraphs]);

  const visibleParagraphs = paragraphs.slice(0, cutoff);
  const hiddenParagraphs = paragraphs.slice(cutoff);

  return (
    <div ref={containerRef} className="relative mt-4">
      <div className="space-y-4 text-[15px] leading-[1.75] text-zinc-700 dark:text-zinc-300">
        {visibleParagraphs.map((para, i) => (
          <p key={i}>{para}</p>
        ))}
      </div>

      {hiddenParagraphs.length > 0 ? (
        <CollapsibleRoot open={expanded} onOpenChange={setExpanded}>
          <CollapsiblePanel>
            <div className="mt-4 space-y-4 text-[15px] leading-[1.75] text-zinc-700 dark:text-zinc-300">
              {hiddenParagraphs.map((para, i) => (
                <p key={cutoff + i}>{para}</p>
              ))}
            </div>
          </CollapsiblePanel>

          <div className="mt-4 border-t border-rule pt-3">
            <CollapsibleTrigger>
              <span>
                {expanded ? <Trans>Show less</Trans> : <Trans>Read more</Trans>}
              </span>
              {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </CollapsibleTrigger>
          </div>
        </CollapsibleRoot>
      ) : null}
    </div>
  );
}
