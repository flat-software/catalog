import ogManifestRaw from "../data/og-manifest.json";
import {SITE_ORIGIN} from "../data/types";

interface OgManifest {
  site: string;
  apps: Record<string, string>;
  publishers: Record<string, string>;
}

const ogManifest = ogManifestRaw as OgManifest;

export const OG_IMAGE_WIDTH = "1200";
export const OG_IMAGE_HEIGHT = "630";

export function getSiteOgImageUrl(): string {
  return `${SITE_ORIGIN}${ogManifest.site}`;
}

export function getAppOgImageUrl(slug: string): string {
  const path = ogManifest.apps[slug.toLowerCase()] ?? ogManifest.site;
  return `${SITE_ORIGIN}${path}`;
}

export function getPublisherOgImageUrl(slug: string): string {
  const path = ogManifest.publishers[slug.toLowerCase()] ?? ogManifest.site;
  return `${SITE_ORIGIN}${path}`;
}

interface OgMetaInput {
  title: string;
  description: string;
  url: string;
  imageUrl: string;
  imageAlt?: string;
}

export function buildOgMeta({
  title,
  description,
  url,
  imageUrl,
  imageAlt,
}: OgMetaInput) {
  const alt = imageAlt ?? title;
  return [
    {title},
    {name: "description", content: description},
    {property: "og:site_name", content: "Flatport"},
    {property: "og:type", content: "website"},
    {property: "og:title", content: title},
    {property: "og:description", content: description},
    {property: "og:url", content: url},
    {property: "og:image", content: imageUrl},
    {property: "og:image:width", content: OG_IMAGE_WIDTH},
    {property: "og:image:height", content: OG_IMAGE_HEIGHT},
    {property: "og:image:alt", content: alt},
    {name: "twitter:card", content: "summary_large_image"},
    {name: "twitter:title", content: title},
    {name: "twitter:description", content: description},
    {name: "twitter:image", content: imageUrl},
    {name: "twitter:image:alt", content: alt},
  ];
}
