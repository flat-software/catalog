import {createFileRoute, useLoaderData} from "@tanstack/react-router";
import {ArrowUpRight, Search} from "lucide-react";
import {useState} from "react";
import {Page} from "../components/Page";
import ogManifest from "../data/og-manifest.json";

export const Route = createFileRoute("/og-preview")({
  head: () => ({
    meta: [
      {title: "Share previews — Flatport"},
      {name: "robots", content: "noindex, nofollow"},
    ],
  }),
  component: OgPreviewPage,
});

const FEATURED_APPS = [
  "org.libreoffice.libreoffice",
  "com.sublimehq.sublimetext",
  "com.discordapp.discord",
  "dev.vencord.vesktop",
  "com.spotify.client",
  "com.onepassword.onepassword",
  "com.visualstudio.code",
  "com.blackmagicdesign.resolvestudio",
  "com.canva.affinity",
  "com.gaijinent.warthunder",
  "com.arenanet.guildwars2",
  "com.mojang.minecraft",
];
const FEATURED_PUBLISHERS = [
  "storytold",
  "brave-software",
  "carmine-paolino",
  "the-document-foundation",
  "blackmagic-design",
  "discord-inc",
];
const TIER_LABELS: Record<string, string> = {
  gold: "Gold",
  silver: "Silver",
  compatible: "Compatible",
};
const PLATFORMS = ["Original", "X / Twitter", "Discord", "iMessage", "Slack"] as const;
type Platform = (typeof PLATFORMS)[number];

interface Card {
  slug: string;
  name: string;
  src: string;
  detail: string;
  description: string;
}

const home: Card = {
  slug: "",
  name: "Homepage",
  src: ogManifest.site,
  detail: "flatport.org",
  description:
    "Trusted, hardware-tested Linux desktop apps that are ready to install, stay up to date automatically, and come with clear privacy safeguards.",
};

function Unfurl({card, platform}: {card: Card; platform: Platform}) {
  const title = card === home ? "Flatport — Verified Linux Desktop Apps" : `${card.name} — Flatport`;
  const image = (
    <img src={card.src} width={1200} height={630} className="w-full" alt={title} />
  );
  switch (platform) {
    case "Original":
      return image;
    case "X / Twitter":
      return (
        <div className="w-full max-w-80">
          <div className="@container relative overflow-hidden rounded-2xl border border-rule">
            {image}
            <span className="absolute bottom-[4%] left-[3%] w-fit max-w-[94%] truncate rounded bg-black/75 px-1.5 py-0.5 text-[3.5cqw] leading-tight text-white">
              {title}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">From flatport.org</p>
        </div>
      );
    case "iMessage":
      return (
        <div className="w-full max-w-80 overflow-hidden rounded-[18px] bg-[#e9e9eb] text-black">
          {image}
          <div className="px-3.5 py-2.5">
            <p className="text-sm font-semibold">{title}</p>
            <p className="text-xs text-black/60">flatport.org</p>
          </div>
        </div>
      );
    case "Discord":
    case "Slack": {
      const discord = platform === "Discord";
      return (
        <div className={`w-full max-w-80 space-y-1.5 rounded-md border-l-4 p-3.5 ${
          discord
            ? "border-coral-600 bg-[#2b2d31] text-[#dbdee1]"
            : "border-zinc-300 bg-white text-zinc-800"
        }`}>
          <div className="flex items-center gap-1 text-xs font-medium">
            {!discord && <img src="/repo.svg" width={16} height={16} alt="" />}
            Flatport
          </div>
          <p className={`text-sm font-semibold ${discord ? "text-[#45baf9]" : "text-[#1264a3]"}`}>
            {title}
          </p>
          <p className="text-[13px] leading-snug">{card.description}</p>
          <div className="mt-3 overflow-hidden rounded-md">{image}</div>
        </div>
      );
    }
  }
}

function Gallery({title, cards}: {title: string; cards: Card[]}) {
  if (!cards.length) return null;
  return (
    <section className="mt-7">
      <h2 className="section-title mb-3">{title}</h2>
      <div className="app-grid">
        {cards.map(card => (
          <a
            key={card.slug}
            href={card.src}
            target="_blank"
            rel="noopener"
            className="product-card group overflow-hidden p-0! hover:text-accent"
          >
            <img src={card.src} loading="lazy" width={1200} height={630} alt="" className="w-full" />
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold">{card.name}</h3>
                <p className="mt-0.5 text-xs text-muted">{card.detail}</p>
              </div>
              <ArrowUpRight size={16} className="shrink-0 text-muted group-hover:text-accent" />
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}

function OgPreviewPage() {
  const {apps} = useLoaderData({from: "__root__"});
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState<Platform>("Original");
  const [sampleSlug, setSampleSlug] = useState("com.discordapp.discord");

  // Use the same catalog as the header. Labels, tiers and bundle sizes stay
  // current when the published inventory changes.
  const appImages: Record<string, string> = ogManifest.apps;
  const publisherImages: Record<string, string> = ogManifest.publishers;
  const appCards: Card[] = [];
  const publishers = new Map<string, Card>();
  const counts = new Map<string, number>();
  for (const {publisher_slug: slug} of apps) {
    counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }
  for (const app of apps) {
    const {slug, name, developer, publisher_slug: publisherSlug} = app;
    if (appImages[slug]) {
      const tier = TIER_LABELS[app.badge];
      const bundle = app.included_apps_count ? `${app.included_apps_count} apps` : "";
      appCards.push({
        slug, name, src: appImages[slug], description: app.summary,
        detail: [tier, app.category, bundle].filter(Boolean).join(" · "),
      });
    }
    if (publisherImages[publisherSlug] && !publishers.has(publisherSlug)) {
      const count = counts.get(publisherSlug);
      publishers.set(publisherSlug, {
        slug: publisherSlug, name: developer, src: publisherImages[publisherSlug],
        detail: count === 1 ? "1 app" : `${count} apps`,
        description: "",
      });
    }
  }
  appCards.sort((a, b) => a.name.localeCompare(b.name, "en"));
  const sample = appCards.find(card => card.slug === sampleSlug) ?? appCards[0];
  const query = search.trim().toLowerCase();
  function matches(cards: Card[], featured: string[]) {
    if (query) return cards.filter(card => `${card.name} ${card.slug}`.toLowerCase().includes(query));
    return cards.filter(card => featured.includes(card.slug))
      .sort((a, b) => featured.indexOf(a.slug) - featured.indexOf(b.slug));
  }
  const shownApps = matches(appCards, FEATURED_APPS);
  const shownPublishers = matches([...publishers.values()], FEATURED_PUBLISHERS);

  return (
    <Page layout="detail">
      <header>
        <h1 className="display-title">Share previews</h1>
        <p className="page-lead">
          1200 × 630 PNGs for the homepage, {appCards.length} apps and {publishers.size} publishers.
          Open any image to inspect it at full size.
        </p>
      </header>

      <section className="warm-stage mt-6 p-4 sm:p-6" aria-label="Compare link previews">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="category-list flex flex-wrap gap-1.5 max-sm:[&>button]:px-2 max-sm:[&>button]:text-xs" role="group" aria-label="Simulated platform">
            {PLATFORMS.map(option => (
              <button
                key={option}
                type="button"
                aria-pressed={platform === option}
                className={platform === option ? "catalog-filter is-selected" : "catalog-filter"}
                onClick={() => setPlatform(option)}
              >
                {option}
              </button>
            ))}
          </div>
          {sample && (
            <label className="flex min-w-0 items-center gap-2 text-[13px] font-medium">
              App
              <select
                value={sample.slug}
                onChange={event => setSampleSlug(event.target.value)}
                className="well h-9 min-w-0 max-w-56 px-2 text-ink"
              >
                {appCards.map(card => <option key={card.slug} value={card.slug}>{card.name}</option>)}
              </select>
            </label>
          )}
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          {(sample ? [home, sample] : [home]).map(card => (
            <a
              key={card.slug}
              href={card.src}
              target="_blank"
              rel="noopener"
              className="group flex min-w-0 flex-col rounded-[8px]"
            >
              <div className={platform === "Original"
                ? "overflow-hidden rounded-[8px] ring-1 ring-rule"
                : "well flex grow items-center justify-center p-3 sm:p-5"}>
                <Unfurl card={card} platform={platform} />
              </div>
              <span className="mt-2.5 flex items-center gap-1 text-[13px] font-medium group-hover:text-accent">
                {card.name} <ArrowUpRight size={14} />
              </span>
            </a>
          ))}
        </div>
      </section>

      <div className="surface mt-8 flex items-center gap-2.5 px-4 text-muted focus-within:ring-2 focus-within:ring-coral-500">
        <Search size={17} />
        <input
          type="search"
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder="Search apps and publishers"
          aria-label="Search apps and publishers"
          className="h-11 min-w-0 flex-1 text-sm text-ink outline-none placeholder:text-muted"
        />
      </div>
      <Gallery title={query ? "Apps" : "Featured apps"} cards={shownApps} />
      <Gallery title={query ? "Publishers" : "Featured publishers"} cards={shownPublishers} />
      {!shownApps.length && !shownPublishers.length && (
        <p className="page-lead" role="status">No matching previews. Try a different name or ID.</p>
      )}
    </Page>
  );
}
