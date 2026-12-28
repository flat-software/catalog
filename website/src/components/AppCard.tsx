import {Link} from "@tanstack/react-router";
import type {FC} from "react";
import tiwi from "tiwi";
import {type CatalogApp, getPrimaryCategory} from "../data/catalog";
import {TierBadge} from "./TierBadge";

interface AppCardProps {
  app: CatalogApp;
}

const Card = tiwi.article`
  group
  flex
  h-full
  flex-col
  justify-between
  rounded-2xl
  border
  border-stone-200/90
  bg-white
  p-5
  shadow-[0_1px_2px_rgba(0,0,0,0.03)]
  hover:border-stone-300
  hover:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.12)]
  hover:-translate-y-0.5
  transition-all
  duration-150
`;

const TopRow = tiwi.div`
  flex
  items-start
  justify-between
  gap-3
`;

const Identity = tiwi.div`
  flex
  items-center
  gap-3.5
  min-w-0
`;

const IconWrap = tiwi.div`
  size-13
  shrink-0
  rounded-xl
  bg-stone-100/80
  ring-1
  ring-stone-200/80
  flex
  items-center
  justify-center
  overflow-hidden
  p-1.5
`;

const TitleBlock = tiwi.div`
  min-w-0
`;

const AppTitle = tiwi.h3`
  truncate
  text-[16px]
  font-semibold
  tracking-tight
  text-zinc-950
  group-hover:text-coral-700
  transition-colors
`;

const Developer = tiwi.p`
  truncate
  text-xs
  text-zinc-500
`;

const Summary = tiwi.p`
  mt-3.5
  line-clamp-2
  text-sm
  leading-relaxed
  text-zinc-600
`;

const FooterRow = tiwi.div`
  mt-4
  pt-3.5
  border-t
  border-stone-100
  flex
  items-center
  justify-between
  gap-2
  text-xs
  text-zinc-500
`;

const MetaTags = tiwi.div`
  flex
  items-center
  gap-1.5
  flex-wrap
`;

const Tag = tiwi.span`
  rounded-md
  bg-stone-100
  px-2
  py-0.5
  text-[11px]
  font-medium
  text-zinc-600
  ${{
    accent: `bg-emerald-50 text-emerald-800`,
  }}
`;

const Version = tiwi.span`
  shrink-0
  font-mono
  text-[11px]
  text-zinc-400
`;

export const AppCard: FC<AppCardProps> = ({app}) => {
  const category = getPrimaryCategory(app);
  const hasArm64 = app.arches.includes("aarch64");

  return (
    <Link to="/apps/$appId" params={{appId: app.id}} className="block h-full">
      <Card>
        <div>
          <TopRow>
            <Identity>
              <IconWrap>
                {app.icon_path ? (
                  <img
                    src={app.icon_path}
                    alt=""
                    width={48}
                    height={48}
                    loading="lazy"
                    className="size-full object-contain"
                  />
                ) : (
                  <span className="text-lg font-bold text-zinc-400">
                    {app.name.slice(0, 1)}
                  </span>
                )}
              </IconWrap>
              <TitleBlock>
                <AppTitle>{app.name}</AppTitle>
                <Developer>{app.developer || app.id}</Developer>
              </TitleBlock>
            </Identity>
            <TierBadge tier={app.validation.badge} size="sm" />
          </TopRow>

          <Summary>{app.summary}</Summary>
        </div>

        <FooterRow>
          <MetaTags>
            <Tag>{category}</Tag>
            {hasArm64 ? <Tag $accent>ARM64</Tag> : <Tag>x86_64</Tag>}
          </MetaTags>
          {app.latest_release?.version ? (
            <Version>v{app.latest_release.version}</Version>
          ) : null}
        </FooterRow>
      </Card>
    </Link>
  );
};
