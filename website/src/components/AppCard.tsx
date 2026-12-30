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
}

const Card = tiwi.article`
  product-card
  group
  flex
  h-full
  flex-col
  justify-between
`;

const TopRow = tiwi.div`
  flex
  items-start
  justify-between
  gap-2.5
`;

const Identity = tiwi.div`
  flex
  items-center
  gap-3
  min-w-0
`;

const TitleBlock = tiwi.div`
  min-w-0
`;

const AppTitle = tiwi.h3`
  truncate
  text-[15.5px]
  font-semibold
  leading-snug
  tracking-[-0.02em]
  text-ink
  group-hover:text-coral-700
  dark:group-hover:text-coral-400
  transition-colors
`;

const DeveloperRow = tiwi.div`
  mt-0.5
  flex
  items-center
  gap-1
  min-w-0
`;

const Developer = tiwi.p`
  truncate
  text-xs
  text-muted
`;

const Summary = tiwi.p`
  mt-3
  line-clamp-2
  text-[13.5px]
  leading-[1.52]
  text-zinc-600
  dark:text-zinc-300
`;

const FooterRow = tiwi.div`
  mt-3.5
  pt-3
  border-t
  border-rule
  flex
  flex-col
  gap-2
  sm:flex-row
  sm:items-center
  sm:justify-between
  sm:gap-2
  text-xs
  text-muted
`;

const MetaTags = tiwi.div`
  flex
  min-w-0
  items-center
  gap-1
  flex-wrap
  sm:flex-nowrap
`;

const Tag = tiwi.span`
  shrink-0
  whitespace-nowrap
  rounded-[5px]
  bg-wash/80
  px-1.5
  py-0.5
  text-[11px]
  font-medium
  text-zinc-600
  dark:bg-(--well)
  dark:text-zinc-300
  ${{
    truncate: `shrink min-w-0 truncate`,
    accent: `bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300`,
  }}
`;

const BundleTag = tiwi.span`
  inline-flex
  shrink-0
  whitespace-nowrap
  items-center
  gap-1
  rounded-[5px]
  bg-indigo-50
  px-1.5
  py-0.5
  text-[11px]
  font-medium
  text-indigo-700
  dark:bg-indigo-500/15
  dark:text-indigo-300
`;

const PricingTag = tiwi.span`
  inline-flex
  h-[20px]
  shrink-0
  items-center
  justify-center
  rounded-[5px]
  bg-amber-50
  px-1.5
  text-amber-800
  dark:bg-amber-500/15
  dark:text-amber-300
  ${{
    paid: `bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300`,
  }}
`;

const RightMeta = tiwi.div`
  flex
  shrink-0
  items-center
  gap-1.5
`;

const StatBadge = tiwi.span`
  inline-flex
  items-center
  gap-1
  font-mono
  text-[11px]
  font-medium
  text-zinc-600
  dark:text-zinc-300
`;

const Version = tiwi.span`
  shrink-0
  max-w-[5.5rem]
  truncate
  font-mono
  text-[11px]
  text-zinc-400
  dark:text-zinc-500
`;

export const AppCard: FC<AppCardProps> = ({app}) => {
  const {locale} = useLocale();
  const {i18n, t} = useLingui();
  const hasArm64 = app.arches.includes("aarch64");
  const localizedName = app.names?.[locale] ?? app.name;
  const localizedSummary = app.summaries[locale] ?? app.summary;
  const localizedCategory = CATEGORY_LABELS[app.category]
    ? i18n._(CATEGORY_LABELS[app.category])
    : app.category;
  const installsFormatted = hasDisplayableInstalls(app.installs_30d)
    ? app.installs_30d.toLocaleString()
    : null;

  const cardStyle = app.icon_accent
    ? ({"--glow-rgb": app.icon_accent} as CSSProperties)
    : undefined;

  return (
    <Link to="/apps/$appId" params={{appId: app.slug}} className="block h-full min-w-0 rounded-[10px]">
      <Card style={cardStyle}>
        <div>
          <TopRow>
            <Identity>
              <AppIcon src={app.icon_path} name={localizedName} size="md" />
              <TitleBlock>
                <AppTitle title={localizedName}>{localizedName}</AppTitle>
                <DeveloperRow>
                  <Developer>{app.developer || app.id}</Developer>
                  {app.developer_approved ? (
                    <span
                      className="inline-flex shrink-0 text-blue-600 dark:text-blue-400"
                      title={t`Developer Approved`}
                      aria-label={t`Developer Approved`}
                    >
                      <BadgeCheck size={13} />
                    </span>
                  ) : null}
                </DeveloperRow>
              </TitleBlock>
            </Identity>
            <div className="shrink-0 pt-0.5">
              <TierBadge tier={app.badge} size="sm" />
            </div>
          </TopRow>

          <Summary title={localizedSummary}>{localizedSummary}</Summary>
        </div>

        <FooterRow>
          <MetaTags>
            <Tag $truncate title={localizedCategory}>
              {localizedCategory}
            </Tag>
            {hasArm64 ? <Tag $accent>ARM64</Tag> : <Tag>x86_64</Tag>}
            {app.included_apps_count > 0 ? (
              <BundleTag>
                <Layers size={11} />
                <span>
                  <Plural value={app.included_apps_count} one="# app" other="# apps" />
                </span>
              </BundleTag>
            ) : null}
            {app.pricing ? (() => {
              const pricingLabel = getPricingTagLabel(i18n, app.pricing);
              return (
                <PricingTag
                  $paid={!app.pricing.free_tier}
                  title={pricingLabel}
                  aria-label={pricingLabel}
                >
                  <TagIcon size={11} />
                </PricingTag>
              );
            })() : null}
          </MetaTags>
          <RightMeta>
            {installsFormatted && app.installs_30d != null ? (
              <StatBadge title={t`${installsFormatted} installs in the last 30 days`}>
                <Download size={11} className="text-zinc-400 dark:text-zinc-500" />
                <span>{formatInstallCount(app.installs_30d)}</span>
              </StatBadge>
            ) : null}
            {app.github_stars !== null ? (
              <StatBadge title={`${app.github_stars.toLocaleString()} GitHub stars`}>
                <Star size={11} className="fill-amber-400 text-amber-500 dark:text-amber-400" />
                <span>{formatStarCount(app.github_stars)}</span>
              </StatBadge>
            ) : null}
            {app.latest_version ? (
              <Version title={`v${app.latest_version}`}>
                v{formatShortVersion(app.latest_version)}
              </Version>
            ) : null}
          </RightMeta>
        </FooterRow>
      </Card>
    </Link>
  );
};
