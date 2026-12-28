import {createFileRoute, Link} from "@tanstack/react-router";
import {ArrowRight, CheckCircle2, ShieldAlert} from "lucide-react";
import tiwi from "tiwi";
import {TierBadge} from "../components/TierBadge";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/tiers")({
  loader: () => getCatalogIndex(),
  head: () => ({
    meta: [
      {title: "Validation Tiers — FlatPort"},
      {
        name: "description",
        content:
          "How FlatPort's Gold, Silver, and Compatible trust tiers work so you know what to expect before installing.",
      },
    ],
  }),
  component: TiersPage,
});

const Page = tiwi.div`
  mx-auto
  max-w-4xl
  px-4
  pt-12
  sm:px-6
`;

const Title = tiwi.h1`
  text-3xl
  sm:text-4xl
  font-bold
  tracking-tight
  text-zinc-950
`;

const Lead = tiwi.p`
  mt-3
  text-base
  sm:text-lg
  leading-relaxed
  text-zinc-600
`;

const TierGrid = tiwi.div`
  mt-10
  space-y-5
`;

const TierCard = tiwi.section`
  rounded-2xl
  border
  bg-white
  p-6
  sm:p-7
  shadow-2xs
  ${{
    tier: {
      gold: `border-amber-300/70`,
      silver: `border-stone-200`,
      compatible: `border-sky-200`,
    },
  }}
`;

const TierTop = tiwi.div`
  flex
  flex-wrap
  items-center
  justify-between
  gap-3
`;

const CountPill = tiwi.span`
  text-xs
  font-medium
  text-zinc-500
`;

const TierDesc = tiwi.p`
  mt-3
  text-sm
  leading-relaxed
  text-zinc-700
`;

const BulletList = tiwi.ul`
  mt-4
  space-y-2
  text-sm
  text-zinc-600
`;

const GuaranteeBox = tiwi.section`
  mt-10
  rounded-2xl
  border
  border-stone-200
  bg-zinc-950
  p-6
  sm:p-8
  text-zinc-100
`;

function TiersPage() {
  const {stats} = Route.useLoaderData();

  return (
    <Page>
      <Title>Validation Tiers</Title>
      <Lead>
        Every app on FlatPort is packaged, verified on real Linux hardware, and
        assigned a simple tier so you know at a glance how cleanly it runs and
        what permissions it asks for.
      </Lead>

      <TierGrid>
        <TierCard $tier="gold">
          <TierTop>
            <TierBadge tier="gold" size="md" />
            <CountPill>{stats.gold} apps currently Gold</CountPill>
          </TierTop>
          <TierDesc>
            <strong>Works seamlessly out of the box with our tightest privacy sandbox.</strong>{" "}
            Gold apps run natively on modern Linux desktops with crisp HiDPI scaling
            and require no extra host folder, keychain, or raw device permissions.
          </TierDesc>
          <BulletList>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-amber-500" />
              <span>Hardware-tested on native Wayland with smooth scaling and desktop integration.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-amber-500" />
              <span>Strict sandbox: files are accessed only through system file pickers you approve.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-amber-500" />
              <span>Clean automated updates via Flatpak with upstream auto-updaters disabled.</span>
            </li>
          </BulletList>
        </TierCard>

        <TierCard $tier="silver">
          <TierTop>
            <TierBadge tier="silver" size="md" />
            <CountPill>{stats.silver} apps currently Silver</CountPill>
          </TierTop>
          <TierDesc>
            <strong>Works great natively, with specific reviewed system permissions.</strong>{" "}
            Silver apps run natively just like Gold, but need one or more narrow
            permissions—such as saving login tokens in your system keychain, reading
            a dedicated Documents or Pictures folder, or accessing your webcam directly.
          </TierDesc>
          <BulletList>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-zinc-500" />
              <span>Hardware-tested on native Wayland.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-zinc-500" />
              <span>Every extra permission is audited by FlatPort and explained in plain English on the app page.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-zinc-500" />
              <span>Upgraded to Gold automatically whenever upstream adopts stricter portals.</span>
            </li>
          </BulletList>
        </TierCard>

        <TierCard $tier="compatible">
          <TierTop>
            <TierBadge tier="compatible" size="md" />
            <CountPill>{stats.compatible} apps currently Compatible</CountPill>
          </TierTop>
          <TierDesc>
            <strong>Tested and works reliably using compatibility mode.</strong>{" "}
            Compatible apps rely on legacy display compatibility (XWayland) or
            specialized hardware access because upstream does not yet offer native
            Wayland support.
          </TierDesc>
          <BulletList>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-sky-600" />
              <span>Packaged and verified to install and launch cleanly through Flatpak.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-sky-600" />
              <span>Minor quirks like fractional HiDPI scaling or clipboard sharing may differ from native apps.</span>
            </li>
          </BulletList>
        </TierCard>
      </TierGrid>

      <GuaranteeBox>
        <div className="flex items-center gap-2 text-coral-500 text-xs font-semibold uppercase tracking-wider">
          <ShieldAlert size={15} />
          <span>Baseline Safety Guarantee (All Tiers)</span>
        </div>
        <h2 className="mt-2 text-xl font-semibold text-white">
          Even before a tier is assigned, every FlatPort app passes strict automated rules.
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 text-sm text-zinc-300">
          <li>• No host command escapes (<code className="text-zinc-100">flatpak-spawn --host</code>)</li>
          <li>• No broad <code className="text-zinc-100">--filesystem=host</code> or <code className="text-zinc-100">--filesystem=home</code> grants</li>
          <li>• No first-launch stub installers—real installs & checksum verification</li>
          <li>• Dual-key RSA-4096 GPG signatures on every OSTree commit and summary</li>
        </ul>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-stone-100 transition-colors"
          >
            <span>Browse all {stats.total} apps</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </GuaranteeBox>
    </Page>
  );
}
