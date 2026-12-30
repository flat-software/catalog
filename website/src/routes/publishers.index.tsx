import {Plural, Trans, useLingui} from "@lingui/react/macro";
import {createFileRoute, Link} from "@tanstack/react-router";
import {Cpu} from "lucide-react";
import tiwi from "tiwi";
import {AppIcon} from "../components/AppIcon";
import {GuideHeader} from "../components/GuideHeader";
import {Page} from "../components/Page";
import {SITE_ORIGIN} from "../data/types";
import {CATEGORY_LABELS, TIER_LABELS} from "../lib/i18n";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {getCatalogPublishers} from "../server/catalogFns";

export const Route = createFileRoute("/publishers/")({
  loader: () => getCatalogPublishers(),
  head: () => ({
    meta: buildOgMeta({
      title: "Publishers — Flatport",
      description:
        "Browse all publishers and developers distributing hardware-verified Flatpak apps on Flatport.",
      url: `${SITE_ORIGIN}/publishers`,
      imageUrl: getSiteOgImageUrl(),
      imageAlt: "Flatport Publishers",
    }),
  }),
  component: PublishersPage,
});

const Title = tiwi.h1`
  display-title
`;

const Lead = tiwi.p`
  page-lead
`;

const Grid = tiwi.section`
  app-grid
  mt-5
`;

const Card = tiwi.article`
  product-card
  flex
  flex-col
  justify-between
`;

const Top = tiwi.div`
  flex
  items-center
  justify-between
  gap-3
`;

const AvatarStack = tiwi.div`
  flex
  items-center
  -space-x-2.5
`;

const AppCount = tiwi.span`
  text-[13px]
  font-medium
  text-muted
`;

const PubName = tiwi.h2`
  mt-4
  text-lg
  font-semibold
  tracking-tight
`;

const FooterRow = tiwi.div`
  mt-3 pt-1
  flex
  flex-wrap
  items-center
  gap-x-3
  gap-y-2
  text-xs
  text-muted
`;

function PublishersPage() {
  const publishers = Route.useLoaderData();
  const {i18n} = useLingui();

  return (
    <Page layout="directory">
      <GuideHeader illustration="shop">
        <Title>
          <Trans>Publishers</Trans>
        </Title>
        <Lead>
          <Trans>
            Browse the independent developers, open-source teams, and companies behind the apps in Flatport.
          </Trans>
        </Lead>
      </GuideHeader>

      <Grid>
        {publishers.map((pub) => (
          <Link
            key={pub.slug}
            to="/publishers/$slug"
            params={{slug: pub.slug}}
            className="block h-full min-w-0 rounded-[10px]"
          >
            <Card>
              <div>
                <Top>
                  <AvatarStack>
                    {pub.icons.map((icon, idx) => (
                      <AppIcon
                        key={icon}
                        src={icon}
                        darkSrc={pub.darkIcons?.[idx]}
                        name={pub.name}
                        size="sm"
                        className={idx > 0 ? "relative" : undefined}
                      />
                    ))}
                  </AvatarStack>
                  <AppCount>
                    <Plural value={pub.appCount} one="# app" other="# apps" />
                  </AppCount>
                </Top>

                <PubName>{pub.name}</PubName>
                <p className="mt-1 text-sm text-muted">
                  {pub.categories
                    .map((c) => (CATEGORY_LABELS[c] ? i18n._(CATEGORY_LABELS[c]) : c))
                    .join(" · ")}
                </p>
              </div>

              <FooterRow>
                {pub.goldCount > 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <span className="size-1.5 rounded-full bg-[#c69232]" />
                    {pub.goldCount} {i18n._(TIER_LABELS.gold)}
                  </span>
                ) : null}
                {pub.silverCount > 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <span className="size-1.5 rounded-full bg-zinc-400" />
                    {pub.silverCount} {i18n._(TIER_LABELS.silver)}
                  </span>
                ) : null}
                {pub.compatibleCount > 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <span className="size-1.5 rounded-full bg-[#7391ab]" />
                    {pub.compatibleCount} {i18n._(TIER_LABELS.compatible)}
                  </span>
                ) : null}
                {pub.arm64Count > 0 ? (
                  <span className="ml-auto inline-flex items-center gap-1 text-muted">
                    <Cpu size={12} />
                    ARM64
                  </span>
                ) : null}
              </FooterRow>
            </Card>
          </Link>
        ))}
      </Grid>
    </Page>
  );
}
