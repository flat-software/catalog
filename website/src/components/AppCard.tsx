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

const Metric = tiwi.span`
  inline-flex items-center gap-1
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
              className={recent ? "md:max-[74rem]:ml-auto" : "ml-auto [overflow-wrap:anywhere]"}
              title={`v${app.latest_version}`}
            >
              v{formatShortVersion(app.latest_version)}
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
        <span title={pricingLabel} aria-label={pricingLabel}>
          <TagIcon size={13} />
        </span>
      ) : null}
      {installsFormatted && app.installs_30d != null ? (
        <Metric title={t`${installsFormatted} installs in the last 30 days`}>
          <Download size={12} />
          <span>{formatInstallCount(app.installs_30d)}</span>
        </Metric>
      ) : null}
      {app.github_stars !== null ? (
        <Metric title={`${app.github_stars.toLocaleString()} GitHub stars`}>
          <Star size={12} />
          <span>{formatStarCount(app.github_stars)}</span>
        </Metric>
      ) : null}
    </>
  );
}
