import {Plural, Trans, useLingui} from "@lingui/react/macro";
import {createFileRoute, Link, notFound} from "@tanstack/react-router";
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Cpu,
  Download,
  ExternalLink,
  FileCheck2,
  Info,
  Languages,
  Layers,
  Lock,
  Monitor,
  Package,
  Scale,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  WifiOff,
  X,
} from "lucide-react";
import {useState} from "react";
import tiwi from "tiwi";
import {AppCard} from "../components/AppCard";
import {AppIcon} from "../components/AppIcon";
import {BuildReportModal} from "../components/BuildReportModal";
import {EmbedBadgeModal} from "../components/EmbedBadgeModal";
import {InstallSplitButton} from "../components/InstallSplitButton";
import {ScreenshotGallery} from "../components/ScreenshotGallery";
import {TierBadge} from "../components/TierBadge";
import {Button, ButtonBase} from "../components/ui/Button";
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
  describeOarsAttributes,
  formatAgeBracket,
  getAgeBracketSummary,
  toAgeBracket,
} from "../lib/contentRating";
import {useLocalCurrency} from "../lib/currency";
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
  PROVENANCE_LABELS,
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
  md:flex-row
  md:items-center
  md:justify-between
`;

const HeaderActions = tiwi.div`
  shrink-0
  md:pl-4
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
  shrink-0
  items-center
  gap-1
  whitespace-nowrap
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

const LicenseChipBtn = tiwi(ButtonBase)`
  shrink-0
  gap-1
  whitespace-nowrap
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
`;

const OfflineChip = tiwi.span`
  inline-flex
  shrink-0
  items-center
  gap-1
  whitespace-nowrap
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

const BundleChipLink = tiwi.a`
  inline-flex
  shrink-0
  items-center
  gap-1
  whitespace-nowrap
  rounded-full
  bg-indigo-50
  px-2.5
  py-0.5
  text-xs
  font-medium
  text-indigo-800
  ring-1
  ring-inset
  ring-indigo-600/20
  hover:bg-indigo-100/80
  dark:bg-indigo-500/15
  dark:text-indigo-300
  dark:ring-indigo-400/30
  dark:hover:bg-indigo-500/25
  transition-colors
`;

const PricingChipLink = tiwi.a`
  inline-flex
  shrink-0
  items-center
  gap-1
  whitespace-nowrap
  rounded-full
  bg-amber-50
  px-2.5
  py-0.5
  text-xs
  font-medium
  text-amber-800
  ring-1
  ring-inset
  ring-amber-600/20
  hover:bg-amber-100/80
  dark:bg-amber-500/15
  dark:text-amber-300
  dark:ring-amber-400/30
  dark:hover:bg-amber-500/25
  transition-colors
  ${{
    paid: `bg-rose-50 text-rose-800 ring-rose-600/20 hover:bg-rose-100/80 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/30 dark:hover:bg-rose-500/25`,
  }}
`;

const StarChipLink = tiwi.a`
  inline-flex
  shrink-0
  items-center
  gap-1
  whitespace-nowrap
  rounded-full
  bg-amber-50
  px-2.5
  py-0.5
  text-xs
  font-medium
  text-amber-900
  ring-1
  ring-inset
  ring-amber-600/20
  hover:bg-amber-100/80
  dark:bg-amber-500/15
  dark:text-amber-200
  dark:ring-amber-400/30
  dark:hover:bg-amber-500/25
  transition-colors
`;

const LanguageGrid = tiwi.div`
  grid
  grid-cols-1
  gap-2
  sm:grid-cols-2
`;

const LanguageTile = tiwi.div`
  flex
  items-center
  justify-between
  gap-3
  rounded-xl
  border
  px-3.5
  py-2.5
  ${{
    active: `border-coral-500/40 bg-coral-50/60 dark:border-coral-400/35 dark:bg-coral-500/10`,
    inactive: `border-stone-200 bg-white dark:border-zinc-800 dark:bg-zinc-900`,
  }}
`;

const DeveloperApprovedLink = tiwi.a`
  inline-flex
  items-center
  gap-1.5
  rounded-full
  bg-blue-50
  px-3
  py-1
  text-sm
  font-semibold
  tracking-tight
  text-blue-700
  ring-1
  ring-inset
  ring-blue-500/30
  hover:bg-blue-100/80
  dark:bg-blue-500/15
  dark:text-blue-300
  dark:ring-blue-400/35
  dark:hover:bg-blue-500/25
  transition-colors
  whitespace-nowrap
`;

const WhyFlatportCard = tiwi.section`
  rounded-2xl
  border
  border-coral-500/20
  bg-coral-50/55
  p-5
  sm:p-6
  dark:border-coral-400/20
  dark:bg-coral-500/[0.07]
`;

const MainLayout = tiwi.div`
  mt-8
  grid
  grid-cols-1
  gap-8
  lg:grid-cols-[minmax(0,1fr)_340px]
  lg:items-start
`;

const SectionCard = tiwi.section`
  min-w-0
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

const IncludedAppsHeader = tiwi.div`
  flex
  items-center
  gap-2
`;

const IncludedAppsCount = tiwi.span`
  inline-flex
  items-center
  justify-center
  rounded-full
  bg-indigo-50
  px-2
  py-0.5
  font-mono
  text-xs
  font-semibold
  text-indigo-700
  ring-1
  ring-inset
  ring-indigo-600/15
  dark:bg-indigo-500/15
  dark:text-indigo-300
  dark:ring-indigo-400/25
`;

const IncludedAppsSubtitle = tiwi.p`
  mt-1.5
  text-sm
  text-zinc-600
  dark:text-zinc-400
`;

const IncludedAppsGrid = tiwi.div`
  mt-4
  grid
  grid-cols-1
  gap-3
  sm:grid-cols-2
`;

const IncludedAppTile = tiwi.div`
  flex
  items-start
  gap-3.5
  rounded-xl
  border
  border-stone-200/85
  bg-stone-50/70
  p-3.5
  dark:border-zinc-800/90
  dark:bg-zinc-950/50
`;

const IncludedAppName = tiwi.h3`
  truncate
  text-sm
  font-semibold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
`;

const IncludedAppSummary = tiwi.p`
  mt-0.5
  line-clamp-2
  text-xs
  leading-relaxed
  text-zinc-600
  dark:text-zinc-400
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

const PricingModelPill = tiwi.span`
  inline-flex
  items-center
  rounded-full
  bg-amber-50
  px-2.5
  py-0.5
  text-xs
  font-medium
  text-amber-800
  ring-1
  ring-inset
  ring-amber-600/20
  dark:bg-amber-500/15
  dark:text-amber-300
  dark:ring-amber-400/30
  ${{
    paid: `bg-rose-50 text-rose-800 ring-rose-600/20 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/30`,
  }}
`;

const PricingGrid = tiwi.div`
  mt-4
  grid
  grid-cols-1
  gap-3
  ${{
    one: `sm:max-w-xs`,
    two: `sm:grid-cols-2`,
    three: `sm:grid-cols-3`,
  }}
`;

const PricingPlanTile = tiwi.div`
  flex
  h-full
  flex-col
  rounded-xl
  border
  border-stone-200/90
  bg-stone-50/70
  p-4
  dark:border-zinc-800/90
  dark:bg-zinc-950/50
`;

const PricingPlanName = tiwi.h3`
  text-sm
  font-semibold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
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
  text-zinc-500
  dark:text-zinc-400
`;

const PricingAmountValue = tiwi.span`
  font-mono
  text-2xl
  font-bold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
`;

const PricingAmountSuffix = tiwi.span`
  text-xs
  font-medium
  text-zinc-500
  dark:text-zinc-400
`;

const PricingDivider = tiwi.div`
  my-3
  border-t
  border-stone-200/80
  dark:border-zinc-800/80
`;

const PricingPlanSummary = tiwi.p`
  text-xs
  leading-relaxed
  text-zinc-600
  dark:text-zinc-400
`;

const SpecsGrid = tiwi.div`
  mt-4
  grid
  grid-cols-1
  gap-3
  sm:grid-cols-2
`;

const SpecCard = tiwi.div`
  flex
  h-full
  flex-col
  rounded-xl
  border
  border-stone-200/90
  bg-stone-50/70
  p-4
  dark:border-zinc-800/90
  dark:bg-zinc-950/50
`;

const SpecCardTitle = tiwi.h3`
  text-sm
  font-semibold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
`;

const SpecList = tiwi.dl`
  mt-3
  space-y-2.5
  border-t
  border-stone-200/80
  pt-3
  dark:border-zinc-800/80
`;

const SpecItem = tiwi.div`
  space-y-0.5
`;

const SpecLabel = tiwi.dt`
  text-[11px]
  font-medium
  uppercase
  tracking-wider
  text-zinc-500
  dark:text-zinc-400
`;

const SpecValue = tiwi.dd`
  text-xs
  leading-relaxed
  text-zinc-800
  dark:text-zinc-200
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
      approved: `text-blue-600 dark:text-blue-400`,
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
  shrink-0
  text-zinc-500
  dark:text-zinc-400
`;

const DetailVal = tiwi.dd`
  min-w-0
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
  gap-2
  w-full
  whitespace-nowrap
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
  [&_svg]:shrink-0
`;

const ActionLinkBtn = tiwi(ButtonBase)`
  justify-between
  gap-2
  w-full
  whitespace-nowrap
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
  [&_svg]:shrink-0
`;

const LicenseDetailBtn = tiwi(ButtonBase)`
  max-w-full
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

function AppDetailContent({
  app,
  publisherSlug,
  siblingApps,
  similarApps,
}: AppDetailContentProps) {
  const {locale} = useLocale();
  const {i18n, t} = useLingui();
  const localCurrency = useLocalCurrency(locale);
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
  const localizedDisclosures = (app.validation.disclosures ?? []).map(
    (code, idx) => {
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
    }
  );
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
  const isGameApp = categoryKey === "Games";
  const showHeaderAgeChip = Boolean(ageBracketLabel && (isGameApp || ageBracket >= 12));

  return (
    <Page>
      <BackLink to="/">
        <ArrowLeft size={15} />
        <span>
          <Trans>Back to Catalog</Trans>
        </span>
      </BackLink>

      <HeaderCard>
        <HeaderTop>
          <AppIdentity>
            <AppIcon src={app.icon_path} name={app.name} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <AppName>{app.name}</AppName>
                {isCatalogTier(app.validation.badge) ? (
                  <Link
                    to="/tiers/$tier"
                    params={{tier: app.validation.badge}}
                    className="inline-flex rounded-full hover:opacity-85 transition-opacity"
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
                    <span className="font-mono text-xs" title={`v${app.latest_release.version}`}>
                      v{formatShortVersion(app.latest_release.version)}
                    </span>
                  </>
                ) : null}
              </p>
              <AppSummary>{activeSummary}</AppSummary>
              <BadgesRow>
                <Link
                  to="/categories/$category"
                  params={{category: toCategorySlug(categoryKey)}}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 hover:bg-stone-200/80 hover:text-zinc-950 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-100 transition-colors"
                >
                  {localizedCategory}
                </Link>
                {includedCount > 0 ? (
                  <BundleChipLink href="#included-apps">
                    <Layers size={12} />
                    <span>
                      <Plural
                        value={includedCount}
                        one="Includes # app"
                        other="Includes # apps"
                      />
                    </span>
                  </BundleChipLink>
                ) : null}
                {app.pricing ? (
                  <PricingChipLink href="#pricing" $paid={!app.pricing.free_tier}>
                    <Tag size={12} />
                    <span>{getPricingTagLabel(i18n, app.pricing)}</span>
                  </PricingChipLink>
                ) : null}
                {showHeaderAgeChip && ageBracketLabel ? (
                  <button
                    type="button"
                    onClick={() => setAgeRatingModalOpen(true)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-stone-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-zinc-700 hover:bg-stone-200/80 hover:text-zinc-950 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-100 transition-colors"
                    title={t`View age rating details`}
                  >
                    {ageBracketLabel}
                  </button>
                ) : null}
                {locale !== "en" && appSupportsLocale(app.languages, locale) ? (
                  <OfflineChip>
                    <Languages size={12} />
                    <span>
                      <Trans>Supports {currentLangName}</Trans>
                    </span>
                  </OfflineChip>
                ) : null}
                {!app.network_access ? (
                  <OfflineChip>
                    <WifiOff size={12} />
                    <span>
                      <Trans>Works offline</Trans>
                    </span>
                  </OfflineChip>
                ) : null}
                {app.arches.map((arch) => (
                  <MetaChip key={arch}>
                    <Cpu size={12} />
                    <span>{arch === "aarch64" ? "ARM64" : arch}</span>
                  </MetaChip>
                ))}
                {installsCompact && installsFormatted ? (
                  <MetaChip title={t`${installsFormatted} installs in the last 30 days`}>
                    <Download size={12} />
                    <span className="font-mono">
                      <Trans>{installsCompact} installs / 30d</Trans>
                    </span>
                  </MetaChip>
                ) : null}
                {app.github_stars !== null && app.github_repo ? (
                  <StarChipLink
                    href={`https://github.com/${app.github_repo}`}
                    target="_blank"
                    rel="noreferrer"
                    title={`${app.github_repo} · ${app.github_stars.toLocaleString()} GitHub stars`}
                  >
                    <Star size={12} className="fill-amber-400 text-amber-500 dark:text-amber-400" />
                    <span className="font-mono">{formatStarCount(app.github_stars)}</span>
                  </StarChipLink>
                ) : null}
                {licenseLabel ? (
                  <LicenseChipBtn
                    type="button"
                    onClick={() => setLicenseModalOpen(true)}
                    title={t`View license`}
                  >
                    <Scale size={12} />
                    <span>{licenseLabel}</span>
                  </LicenseChipBtn>
                ) : null}
              </BadgesRow>
            </div>
          </AppIdentity>

          <HeaderActions>
            <InstallSplitButton app={app} />
          </HeaderActions>
        </HeaderTop>
      </HeaderCard>

      <MainLayout>
        <div className="space-y-6 min-w-0">
          <ScreenshotGallery
            key={app.id}
            appId={app.id}
            appName={app.name}
            screenshots={app.screenshots}
            videos={app.videos}
          />

          {app.why_flatport ? (
            <WhyFlatportCard>
              <div className="flex items-center gap-2">
                <Sparkles size={15} className="shrink-0 text-coral-600 dark:text-coral-400" />
                <h2 className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                  <Trans>Why Flatport</Trans>
                </h2>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
                {app.why_flatport_i18n?.[locale] ?? app.why_flatport}
              </p>
            </WhyFlatportCard>
          ) : null}

          {includedCount > 0 ? (
            <SectionCard id="included-apps" className="scroll-mt-24">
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
                        name={subName}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <IncludedAppName>{subName}</IncludedAppName>
                        {subSummary ? (
                          <IncludedAppSummary>{subSummary}</IncludedAppSummary>
                        ) : null}
                      </div>
                    </IncludedAppTile>
                  );
                })}
              </IncludedAppsGrid>
            </SectionCard>
          ) : null}

          {app.pricing && app.pricing.plans.length > 0 ? (() => {
            const planCount = app.pricing.plans.length;
            const activeCurrency = resolveActivePlanCurrency(
              app.pricing.plans,
              localCurrency,
            );
            return (
            <SectionCard id="pricing" className="scroll-mt-24">
              <PricingHeaderRow>
                <PricingTitleGroup>
                  <SectionTitle>
                    <Trans>Pricing</Trans>
                  </SectionTitle>
                  <PricingModelPill $paid={!app.pricing.free_tier}>
                    {getPricingTagLabel(i18n, app.pricing)}
                  </PricingModelPill>
                </PricingTitleGroup>
                {app.pricing.url ? (
                  <a
                    href={app.pricing.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-coral-600 hover:text-coral-700 dark:text-coral-400 dark:hover:text-coral-300 transition-colors"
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
                          <PricingDivider />
                          <PricingPlanSummary>{planSummary}</PricingPlanSummary>
                        </>
                      ) : null}
                    </PricingPlanTile>
                  );
                })}
              </PricingGrid>

              <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                <Trans>
                  Official listed pricing; final price may vary by region or tax.
                </Trans>
              </p>
            </SectionCard>
            );
          })() : null}

          <SectionCard>
            <SectionTitle>
              <Trans>About {appName}</Trans>
            </SectionTitle>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              {activeDescription.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          </SectionCard>

          {app.system_requirements &&
          (app.system_requirements.minimum || app.system_requirements.recommended) ? (() => {
            const sysReq = app.system_requirements;
            const sysReqNote = sysReq.note_i18n?.[locale] ?? sysReq.note;
            const tiers = [
              ...(sysReq.minimum ? [{key: "minimum" as const, data: sysReq.minimum}] : []),
              ...(sysReq.recommended
                ? [{key: "recommended" as const, data: sysReq.recommended}]
                : []),
            ];
            return (
              <SectionCard id="system-requirements" className="scroll-mt-24">
                <SectionTitle>
                  <Trans>System Requirements</Trans>
                </SectionTitle>
                <SpecsGrid>
                  {tiers.map(({key, data}) => (
                    <SpecCard key={key}>
                      <SpecCardTitle>
                        {key === "minimum" ? (
                          <Trans>Minimum</Trans>
                        ) : (
                          <Trans>Recommended</Trans>
                        )}
                      </SpecCardTitle>
                      <SpecList>
                        {data.cpu ? (
                          <SpecItem>
                            <SpecLabel>
                              <Trans>Processor</Trans>
                            </SpecLabel>
                            <SpecValue>{data.cpu}</SpecValue>
                          </SpecItem>
                        ) : null}
                        {data.ram ? (
                          <SpecItem>
                            <SpecLabel>
                              <Trans>Memory</Trans>
                            </SpecLabel>
                            <SpecValue>{data.ram}</SpecValue>
                          </SpecItem>
                        ) : null}
                        {data.gpu ? (
                          <SpecItem>
                            <SpecLabel>
                              <Trans>Graphics</Trans>
                            </SpecLabel>
                            <SpecValue>{data.gpu}</SpecValue>
                          </SpecItem>
                        ) : null}
                        {data.storage ? (
                          <SpecItem>
                            <SpecLabel>
                              <Trans>Storage</Trans>
                            </SpecLabel>
                            <SpecValue>{data.storage}</SpecValue>
                          </SpecItem>
                        ) : null}
                      </SpecList>
                    </SpecCard>
                  ))}
                </SpecsGrid>
                {sysReqNote ? (
                  <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                    {sysReqNote}
                  </p>
                ) : null}
              </SectionCard>
            );
          })() : null}

          {latestRelease ? (() => {
            const latestNotes =
              latestRelease.notes_i18n?.[locale]?.length
                ? latestRelease.notes_i18n[locale]
                : latestRelease.notes;
            return (
            <SectionCard>
              <SectionTitle>
                <Trans>Release Notes</Trans>
              </SectionTitle>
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
                {latestNotes.length > 0 ? (
                  <ul className="mt-2 space-y-1.5 text-sm text-zinc-600 dark:text-zinc-300">
                    {latestNotes.map((line, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {line}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              {olderReleases.length > 0 ? (
                <CollapsibleRoot
                  open={showOlderReleases}
                  onOpenChange={setShowOlderReleases}
                >
                  <CollapsiblePanel>
                    <div className="mt-4 pt-4 border-t border-stone-100 dark:border-zinc-800 divide-y divide-stone-100 dark:divide-zinc-800">
                      {olderReleases.map((rel, relIdx) => {
                        const relNotes =
                          rel.notes_i18n?.[locale]?.length
                            ? rel.notes_i18n[locale]
                            : rel.notes;
                        return (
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
                          {relNotes.length > 0 ? (
                            <ul className="mt-2 space-y-1.5 text-sm text-zinc-600 dark:text-zinc-300">
                              {relNotes.map((line, idx) => (
                                <li key={idx} className="leading-relaxed">
                                  {line}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                        );
                      })}
                    </div>
                  </CollapsiblePanel>

                  <div className="mt-4 pt-3 border-t border-stone-100 dark:border-zinc-800">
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
                      {showOlderReleases ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </CollapsibleTrigger>
                  </div>
                </CollapsibleRoot>
              ) : null}
            </SectionCard>
            );
          })() : null}
        </div>

        <aside className="space-y-6 min-w-0">
          <SectionCard>
            <div className="flex items-center justify-between gap-2">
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
                    <Trans>Strongest privacy protection—only accesses files you choose to open</Trans>
                  ) : (
                    <Trans>Isolated sandbox, plus direct access to the specific items listed below</Trans>
                  )}
                </span>
              </TrustItem>

              {!app.network_access ? (
                <TrustItem>
                  <TrustIcon $tone="good">
                    <WifiOff size={16} />
                  </TrustIcon>
                  <span>
                    <Trans>Works offline—no internet access required or granted</Trans>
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
                      className="font-medium text-blue-600 hover:text-blue-700 underline decoration-blue-500/35 underline-offset-2 dark:text-blue-400 dark:hover:text-blue-300"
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
            </ul>

            {localizedDisclosures.length > 0 ? (
              <DisclosureBox>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  <Info size={13} className="text-zinc-500 dark:text-zinc-400" />
                  <span>
                    {localizedDisclosures.every((item) => item.code === "proprietary-extra-data") ? (
                      <Trans>Install Notes</Trans>
                    ) : (
                      <Trans>Reviewed Permissions &amp; Notes</Trans>
                    )}
                  </span>
                </div>
                <ul className="mt-3 divide-y divide-stone-200/70 dark:divide-zinc-800/90">
                  {localizedDisclosures.map((item) => (
                    <li
                      key={item.code}
                      className="py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {item.title}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {item.reason}
                      </p>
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
                <Trans>Learn how Gold, Silver &amp; Compatible tiers work →</Trans>
              </Link>
            </div>
          </SectionCard>

          {isGameApp && ageRating && ageBracketLabel ? (
            <SectionCard>
              <div className="flex items-center justify-between gap-2">
                <SectionTitle>
                  <Trans>Age rating</Trans>
                </SectionTitle>
                {ageDescriptors.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setAgeRatingModalOpen(true)}
                    className="cursor-pointer text-xs font-medium text-coral-600 hover:text-coral-700 dark:text-coral-400 dark:hover:text-coral-300 transition-colors"
                  >
                    <Trans>Details</Trans>
                  </button>
                ) : null}
              </div>
              <div className="mt-3 flex items-center gap-3.5">
                <span className="inline-flex h-12 min-w-14 shrink-0 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 px-2.5 font-mono text-lg font-bold tracking-tight text-zinc-950 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50">
                  {ageBracketLabel}
                </span>
                <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {getAgeBracketSummary(i18n, ageRating.age)}
                </p>
              </div>
              {ageDescriptors.length > 0 ? (
                <p className="mt-3 border-t border-stone-100 pt-2.5 text-xs leading-relaxed text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  {ageDescriptors.map((d) => d.label).join(" · ")}
                </p>
              ) : null}
            </SectionCard>
          ) : null}

          <SectionCard>
            <SectionTitle>
              <Trans>Package Details</Trans>
            </SectionTitle>
            <DetailList>
              <DetailRow>
                <DetailTerm>
                  <Trans>App ID</Trans>
                </DetailTerm>
                <DetailVal className="font-mono text-xs">{app.id}</DetailVal>
              </DetailRow>
              <DetailRow>
                <DetailTerm>
                  <Trans>Packaging</Trans>
                </DetailTerm>
                <DetailVal>
                  {app.packaging === "extra-data" ? (
                    <Trans>Verified Vendor Download</Trans>
                  ) : (
                    <Trans>Flatport Hosted</Trans>
                  )}
                </DetailVal>
              </DetailRow>
              <DetailRow>
                <DetailTerm>
                  <Trans>Provenance</Trans>
                </DetailTerm>
                <DetailVal title={i18n._(PROVENANCE_TRUST[app.provenance])}>
                  {i18n._(PROVENANCE_LABELS[app.provenance])}
                </DetailVal>
              </DetailRow>
              <DetailRow>
                <DetailTerm>
                  <Trans>Architectures</Trans>
                </DetailTerm>
                <DetailVal>
                  {app.arches.map((a) => (a === "aarch64" ? "ARM64" : a)).join(", ")}
                </DetailVal>
              </DetailRow>
              <DetailRow>
                <DetailTerm>
                  <Trans>Runtime</Trans>
                </DetailTerm>
                <DetailVal className="font-mono text-xs">{app.runtime}</DetailVal>
              </DetailRow>
              {installSizeFormatted ? (
                <DetailRow>
                  <DetailTerm>
                    <Trans>Install size</Trans>
                  </DetailTerm>
                  <DetailVal className="font-mono text-xs" title={installSizeTitle}>
                    {installSizeFormatted}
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
                          <Plural
                            value={languagesCount}
                            one="# language"
                            other="# languages"
                          />
                        )}
                      </span>
                    </LicenseDetailBtn>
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
            </DetailList>

            <div className="mt-5 space-y-2">
              {app.urls.homepage ? (
                <ExtLinkBtn href={app.urls.homepage} target="_blank" rel="noreferrer">
                  <span>
                    <Trans>Project Website</Trans>
                  </span>
                  <ExternalLink size={14} className="text-zinc-400" />
                </ExtLinkBtn>
              ) : null}
              {app.urls.bugtracker ? (
                <ExtLinkBtn href={app.urls.bugtracker} target="_blank" rel="noreferrer">
                  <span>
                    <Trans>Report an Issue</Trans>
                  </span>
                  <ExternalLink size={14} className="text-zinc-400" />
                </ExtLinkBtn>
              ) : null}
              <ExtLinkBtn
                href={`https://github.com/flatport/catalog/tree/main/apps/${app.id}`}
                target="_blank"
                rel="noreferrer"
              >
                <span>
                  <Trans>View Manifest on GitHub</Trans>
                </span>
                <ExternalLink size={14} className="text-zinc-400" />
              </ExtLinkBtn>
              <ExtLinkBtn
                href={`https://github.com/flatport/catalog/issues/new?title=${encodeURIComponent(`[${app.id}] `)}&labels=packaging`}
                target="_blank"
                rel="noreferrer"
              >
                <span>
                  <Trans>Report packaging issue</Trans>
                </span>
                <ExternalLink size={14} className="text-zinc-400" />
              </ExtLinkBtn>
              <ActionLinkBtn
                type="button"
                data-testid="build-report-trigger"
                onClick={() => setBuildReportOpen(true)}
              >
                <span>
                  <Trans>Build &amp; security report</Trans>
                </span>
                <FileCheck2 size={14} className="text-zinc-400" />
              </ActionLinkBtn>
              <ActionLinkBtn
                type="button"
                onClick={() => setBadgeModalOpen(true)}
              >
                <span>
                  <Trans>Embed badge</Trans>
                </span>
                <Code2 size={14} className="text-zinc-400" />
              </ActionLinkBtn>
            </div>
          </SectionCard>
        </aside>
      </MainLayout>

      {siblingApps.length > 0 ? (
        <section className="mt-12">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              <Trans>More by {developerName}</Trans>
            </h2>
            <Link
              to="/publishers/$slug"
              params={{slug: publisherSlug}}
              className="text-xs font-medium text-coral-600 hover:text-coral-700 dark:text-coral-400 dark:hover:text-coral-300"
            >
              <Trans>View publisher page →</Trans>
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {siblingApps.slice(0, 3).map((other) => (
              <AppCard key={other.id} app={other} />
            ))}
          </div>
        </section>
      ) : null}

      {similarApps.length > 0 ? (
        <section className="mt-12">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              <Trans>Similar apps</Trans>
            </h2>
            <Link
              to="/"
              className="text-xs font-medium text-coral-600 hover:text-coral-700 dark:text-coral-400 dark:hover:text-coral-300"
            >
              <Trans>Browse full catalog →</Trans>
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {similarApps.map((other) => (
              <AppCard key={other.id} app={other} />
            ))}
          </div>
        </section>
      ) : null}

      <BuildReportModal
        app={app}
        open={buildReportOpen}
        onOpenChange={setBuildReportOpen}
      />

      <EmbedBadgeModal
        open={badgeModalOpen}
        onOpenChange={setBadgeModalOpen}
        targetUrl={`${SITE_ORIGIN}/apps/${app.slug.toLowerCase()}`}
        targetName={app.name}
      />

      {languagesCount > 0 ? (
        <Dialog open={languagesModalOpen} onOpenChange={setLanguagesModalOpen}>
          <DialogHeader>
            <div className="flex items-center gap-2.5 min-w-0">
              <Languages size={18} className="shrink-0 text-coral-600 dark:text-coral-400" />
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
                <Trans>
                  App interface languages included in this install ({languagesCount}).
                </Trans>
              </DialogDescription>
              <LanguageGrid>
                {app.languages.map((code) => {
                  const {localized, native} = formatLanguageDisplay(code, locale);
                  const isCurrentLocale = appSupportsLocale([code], locale);
                  const showNative =
                    native.toLowerCase() !== localized.toLowerCase() && native !== code;
                  return (
                    <LanguageTile
                      key={code}
                      $active={isCurrentLocale}
                      $inactive={!isCurrentLocale}
                    >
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
              <ShieldCheck size={18} className="shrink-0 text-coral-600 dark:text-coral-400" />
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
              <ModalCard>
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 min-w-12 items-center justify-center rounded-xl border border-stone-200 bg-white px-2.5 font-mono text-base font-bold text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50">
                    {ageBracketLabel}
                  </span>
                  <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                    {getAgeBracketSummary(i18n, ageRating.age)}
                  </p>
                </div>
              </ModalCard>

              {ageDescriptors.length > 0 ? (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <Trans>Content advisories</Trans>
                  </h3>
                  <ul className="space-y-2">
                    {ageDescriptors.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-stone-200/90 bg-white px-3.5 py-2.5 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                      >
                        <span>{item.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  <Trans>No violence, mature themes, online chat, or in-app purchases declared.</Trans>
                </p>
              )}

              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                <Trans>
                  Based on standard OARS 1.1 metadata used by Linux parental controls.
                </Trans>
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
        <Dialog
          open={licenseModalOpen}
          onOpenChange={setLicenseModalOpen}
        >
          <DialogHeader>
            <div className="flex items-center gap-2.5 min-w-0">
              <Scale size={18} className="shrink-0 text-coral-600 dark:text-coral-400" />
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
                      This application is proprietary software distributed under the vendor&apos;s official terms and license agreement. Source code is not publicly licensed for modification or redistribution.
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
