import {Plural, useLingui} from "@lingui/react/macro";
import {Link} from "@tanstack/react-router";
import {BadgeCheck, Download, Layers, Star, Tag as TagIcon} from "lucide-react";
import type {CSSProperties, FC} from "react";
import tiwi from "tiwi";
import {
  type CatalogAppSummary,
  formatInstallCount,
  formatStarCount,
  hasDisplayableInstalls,
} from "../data/types";
import {CATEGORY_LABELS, useLocale} from "../lib/i18n";
import {
  formatMaintenanceTooltip,
  MAINTENANCE_LABELS,
  MAINTENANCE_TONES,
} from "../lib/maintenance";
import {getPricingTagLabel} from "../lib/pricing";
import {formatShortVersion} from "../lib/version";
import {AppIcon} from "./AppIcon";
import {TierBadge} from "./TierBadge";

interface AppCardProps {
  app: CatalogAppSummary;
  recent?: boolean;
}

const Card = tiwi.article`
  product-card flex flex-col gap-2.5
`;

const Identity = tiwi.div`
  flex items-center gap-3 min-w-0
`;

const AppTitle = tiwi.h3`
  text-[15px] font-semibold leading-snug tracking-[-0.02em]
`;

const DeveloperRow = tiwi.div`
  mt-0.5 flex items-center gap-1 text-xs text-muted
`;

const Summary = tiwi.p`
  line-clamp-2 text-[13px] leading-[1.48] text-zinc-600 dark:text-zinc-300
`;

const FooterRow = tiwi.div`
  mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[11.5px] text-muted
`;

const PricingPill = tiwi.span`
  inline-flex items-center gap-1 rounded-[5px] bg-coral-50 px-1.5 py-0.5 text-[11px] font-medium
  text-coral-700 dark:bg-coral-500/15 dark:text-coral-300
`;

const StarMetric = tiwi.span`
  inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-200
`;

export const AppCard: FC<AppCardProps> = ({app, recent = false}) => {
  const {locale} = useLocale();
  const {i18n, t} = useLingui();
  const localizedName = app.names?.[locale] ?? app.name;
  const localizedSummary = app.summaries[locale] ?? app.summary;
  const localizedCategory = CATEGORY_LABELS[app.category]
    ? i18n._(CATEGORY_LABELS[app.category])
    : app.category;

  const cardStyle = app.icon_accent
    ? ({"--glow-rgb": app.icon_accent} as CSSProperties)
    : undefined;

  return (
    <Link to="/apps/$appId" params={{appId: app.slug}} className="block h-full min-w-0 rounded-[10px]">
      <Card style={cardStyle}>
        <Identity>
          <AppIcon src={app.icon_path} name={localizedName} size="md" />
          <div className="min-w-0">
            <AppTitle>{localizedName}</AppTitle>
            <DeveloperRow>
              <span className="truncate">{app.developer || app.id}</span>
              {app.developer_approved ? (
                <span
                  className="shrink-0"
                  title={t`Developer Approved`}
                  aria-label={t`Developer Approved`}
                >
                  <BadgeCheck size={14} />
                </span>
              ) : null}
            </DeveloperRow>
            {!recent && (
              <p className="truncate text-xs text-muted" title={localizedCategory}>
                {localizedCategory}
              </p>
            )}
          </div>
        </Identity>
        <Summary title={localizedSummary}>{localizedSummary}</Summary>
        <FooterRow>
          <TierBadge tier={app.badge} />
          {!recent && <AppMetrics app={app} />}
          {app.latest_version ? (
            <span
              className={`inline-flex items-center gap-1.5 ${recent ? "md:max-[74rem]:ml-auto" : "ml-auto [overflow-wrap:anywhere]"}`}
              title={
                app.maintenance
                  ? `v${app.latest_version} · ${formatMaintenanceTooltip(i18n, app.maintenance)}`
                  : `v${app.latest_version}`
              }
            >
              {app.maintenance ? (
                <span
                  aria-hidden="true"
                  className={`size-1.5 shrink-0 rounded-full ${MAINTENANCE_TONES[app.maintenance.tier].dot}`}
                />
              ) : null}
              <span>v{formatShortVersion(app.latest_version)}</span>
            </span>
          ) : null}
          {recent && (
            <time className="ml-auto md:max-[74rem]:w-full">{app.latest_release_date}</time>
          )}
        </FooterRow>
      </Card>
    </Link>
  );
};

const Metric = tiwi.span`
  inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-300
`;

function AppMetrics({app}: {app: CatalogAppSummary}) {
  const {i18n, t} = useLingui();
  const hasArm64 = app.arches.includes("aarch64");
  const installsFormatted = hasDisplayableInstalls(app.installs_30d)
    ? app.installs_30d.toLocaleString()
    : null;

  const pricingLabel = app.pricing ? getPricingTagLabel(i18n, app.pricing) : null;

  return (
    <>
      <span>{hasArm64 ? "ARM64" : "x86_64"}</span>

      {app.included_apps_count > 0 ? (
        <Metric>
          <Layers size={12} />
          <Plural value={app.included_apps_count} one="# app" other="# apps" />
        </Metric>
      ) : null}
      {pricingLabel ? (
        <PricingPill title={pricingLabel}>
          <TagIcon size={11} />
          <span>{pricingLabel}</span>
        </PricingPill>
      ) : null}
      {installsFormatted && app.installs_30d != null ? (
        <Metric title={t`${installsFormatted} installs in the last 30 days`}>
          <Download size={12} />
          <span>{formatInstallCount(app.installs_30d)}</span>
        </Metric>
      ) : null}
      {app.github_stars !== null ? (
        <StarMetric title={`${app.github_stars.toLocaleString()} GitHub stars`}>
          <Star size={12} className="text-amber-500 fill-amber-400/30 dark:text-amber-400 dark:fill-amber-400/25" />
          <span>{formatStarCount(app.github_stars)}</span>
        </StarMetric>
      ) : null}
      {app.maintenance &&
      (app.maintenance.tier === "infrequent" || app.maintenance.tier === "inactive") ? (
        <span
          className={`inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[11px] font-medium ${MAINTENANCE_TONES[app.maintenance.tier].pill}`}
          title={formatMaintenanceTooltip(i18n, app.maintenance)}
        >
          {i18n._(MAINTENANCE_LABELS[app.maintenance.tier])}
        </span>
      ) : null}
    </>
  );
}
