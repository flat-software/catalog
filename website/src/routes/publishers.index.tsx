import {createFileRoute, Link} from "@tanstack/react-router";
import {Cpu} from "lucide-react";
import tiwi from "tiwi";
import {useLocale} from "../lib/i18n";
import {getCatalogPublishers} from "../server/catalogFns";

export const Route = createFileRoute("/publishers/")({
  loader: () => getCatalogPublishers(),
  head: () => ({
    meta: [
      {title: "Publishers — Flatport"},
      {
        name: "description",
        content:
          "Browse all publishers and developers distributing hardware-verified Flatpak apps on Flatport.",
      },
    ],
  }),
  component: PublishersPage,
});

const Page = tiwi.div`
  mx-auto
  max-w-6xl
  px-4
  pt-10
  sm:px-6
  sm:pt-12
`;

const HeaderBlock = tiwi.header`
  max-w-2xl
`;

const Title = tiwi.h1`
  text-3xl
  sm:text-4xl
  font-bold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
`;

const Lead = tiwi.p`
  mt-3
  text-base
  sm:text-lg
  leading-relaxed
  text-zinc-600
  dark:text-zinc-300
`;

const Grid = tiwi.section`
  mt-8
  grid
  grid-cols-1
  gap-4
  sm:grid-cols-2
  lg:grid-cols-3
`;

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
  dark:border-zinc-800/90
  dark:bg-zinc-900/90
  dark:hover:border-zinc-700
  dark:hover:bg-zinc-900
  transition-all
  duration-150
`;

const Top = tiwi.div`
  flex
  items-start
  justify-between
  gap-3
`;

const AvatarStack = tiwi.div`
  flex
  items-center
  -space-x-2
`;

const MiniIcon = tiwi.div`
  size-10
  rounded-xl
  bg-stone-100
  ring-2
  ring-white
  border
  border-stone-200/80
  dark:bg-zinc-800
  dark:ring-zinc-900
  dark:border-zinc-700/80
  p-1.5
  flex
  items-center
  justify-center
  overflow-hidden
`;

const CountBadge = tiwi.span`
  rounded-full
  px-2.5
  py-0.5
  text-xs
  font-semibold
  ${{
    multi: `bg-coral-50 text-coral-700 ring-1 ring-coral-500/20 dark:bg-coral-500/15 dark:text-coral-400 dark:ring-coral-500/30`,
    single: `bg-stone-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400`,
  }}
`;

const PubName = tiwi.h2`
  mt-4
  text-base
  font-semibold
  tracking-tight
  text-zinc-950
  group-hover:text-coral-700
  dark:text-zinc-50
  dark:group-hover:text-coral-400
  transition-colors
`;

const FooterRow = tiwi.div`
  mt-4
  pt-3.5
  border-t
  border-stone-100
  dark:border-zinc-800
  flex
  flex-wrap
  items-center
  gap-x-3
  gap-y-1.5
  text-xs
  text-zinc-500
  dark:text-zinc-400
`;

function PublishersPage() {
  const publishers = Route.useLoaderData();
  const {t} = useLocale();

  return (
    <Page>
      <HeaderBlock>
        <Title>{t.publishersPage.title}</Title>
        <Lead>{t.publishersPage.lead}</Lead>
      </HeaderBlock>

      <Grid>
        {publishers.map((pub) => (
          <Link
            key={pub.slug}
            to="/publishers/$slug"
            params={{slug: pub.slug}}
            className="block h-full"
          >
            <Card>
              <div>
                <Top>
                  <AvatarStack>
                    {pub.icons.map((icon) => (
                      <MiniIcon key={icon}>
                        <img
                          src={icon}
                          alt=""
                          width={32}
                          height={32}
                          loading="lazy"
                          className="size-full object-contain"
                        />
                      </MiniIcon>
                    ))}
                  </AvatarStack>
                  <CountBadge $multi={pub.appCount > 1} $single={pub.appCount === 1}>
                    {t.publishersPage.appCount(pub.appCount)}
                  </CountBadge>
                </Top>

                <PubName>{pub.name}</PubName>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {pub.categories.map((c) => t.categories[c] ?? c).join(" · ")}
                </p>
              </div>

              <FooterRow>
                {pub.goldCount > 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <span className="size-1.5 rounded-full bg-amber-400" />
                    {pub.goldCount} {t.tiers.gold.label}
                  </span>
                ) : null}
                {pub.silverCount > 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <span className="size-1.5 rounded-full bg-zinc-400" />
                    {pub.silverCount} {t.tiers.silver.label}
                  </span>
                ) : null}
                {pub.compatibleCount > 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <span className="size-1.5 rounded-full bg-sky-500" />
                    {pub.compatibleCount} {t.tiers.compatible.label}
                  </span>
                ) : null}
                {pub.arm64Count > 0 ? (
                  <span className="ml-auto inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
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
