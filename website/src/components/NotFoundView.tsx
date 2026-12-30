import {Trans} from "@lingui/react/macro";
import {Link, useLocation} from "@tanstack/react-router";
import {useEffect, useState} from "react";
import {Page} from "./Page";
import {Button} from "./ui/Button";

export type NotFoundKind = "page" | "app" | "publisher" | "collection";

interface NotFoundViewProps {
  kind?: NotFoundKind;
}

function inferNotFoundKind(pathname: string): NotFoundKind {
  if (pathname.startsWith("/apps/")) return "app";
  if (pathname.startsWith("/publishers/")) return "publisher";
  if (pathname.startsWith("/categories/") || pathname.startsWith("/tiers/")) {
    return "collection";
  }
  return "page";
}

function LostParcelIllustration() {
  return (
    <svg
      viewBox="0 0 280 200"
      className="mx-auto w-full max-w-[230px] sm:max-w-[250px]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="nf-beam" x1="0" y1="0" x2="1" y2="0.35">
          <stop offset="0%" stopColor="#ffe599" stopOpacity="0.58" />
          <stop offset="55%" stopColor="#ffcf80" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#ffbf74" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="nf-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffd788" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ffb466" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Warm sunset halo */}
      <circle cx="152" cy="96" r="78" fill="#ffbf74" opacity=".22" />
      <circle cx="152" cy="96" r="58" fill="#ffb466" opacity=".32" />

      {/* Sparkles & distant gulls */}
      <path
        fill="#ed805d"
        d="m118 26 2 6 6 2-6 2-2 6-2-6-6-2 6-2Zm124 14 1.5 5 5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5Z"
      />
      <g fill="#22394c" className="dark:fill-[#ffe8ce]" opacity=".75">
        <path d="M148 47q5-1 9 2.5q3-4.5 9-5q-5 2.5-9 7.5q-4-3.5-9-5Z" />
        <path d="M174 36q3.5-.8 6.5 1.8q2-3.2 6.5-3.6q-3.5 1.8-6.5 5.4q-3-2.5-6.5-3.6Z" />
        <path d="M214 58q4-.8 7.5 2q2.5-3.6 7.5-4q-4 2-7.5 6q-3.5-2.8-7.5-4Z" />
      </g>

      {/* Lighthouse searchlight beam sweeping toward the lost parcel */}
      <path fill="url(#nf-beam)" d="M72 56 266 78 242 152 68 72Z" />

      {/* Headland rock + Flatport striped lighthouse on the left */}
      <path
        fill="#16384b"
        d="M10 156c10-16 26-26 48-26 18 0 34 7 44 18l8 8H10Z"
      />
      <path
        fill="#1e5264"
        d="M18 156c9-12 22-20 40-20 14 0 26 5 35 13l5 7H18Z"
      />
      {/* Lighthouse tower */}
      <path fill="#fff3d6" d="M48 136 55 72h18l7 64Z" />
      <path fill="#f2644c" d="M52.5 95h23l2.5 21h-28Z" />
      <path fill="#22394c" opacity=".18" d="M64 72h9l7 64h-12Z" />
      {/* Lighthouse door & window */}
      <path fill="#16384b" d="M61 136v-11a3 3 0 0 1 6 0v11Zm1.5-53h3v6h-3Z" />
      {/* Gallery deck & glowing lantern */}
      <path fill="#16384b" d="M50 70h28l-4 5H54Z" />
      <circle cx="64" cy="61" r="17" fill="url(#nf-glow)" />
      <rect x="57" y="54" width="14" height="16" rx="1.5" fill="#ffd296" />
      <path
        stroke="#16384b"
        strokeWidth="1.8"
        fill="none"
        d="M57 70V54h14v16m-7-16v16m-9 0h18"
      />
      <path fill="#f2644c" d="m53 55 11-10 11 10Z" />
      <path stroke="#16384b" strokeWidth="2" strokeLinecap="round" d="M64 45v-5" />
      <circle cx="64" cy="62" r="3" fill="#fffdf0" />

      {/* Drifting Flatpak parcel raft (gently bobbing on the sea) */}
      <g className="nf-bob">
        {/* Floating '?' speech bubble */}
        <g transform="translate(182 54)">
          <rect
            x="0"
            y="0"
            width="28"
            height="28"
            rx="14"
            fill="#fff9df"
            stroke="#f2644c"
            strokeWidth="2.4"
          />
          <path fill="#fff9df" d="M8 24 3 31 14 26Z" />
          <path
            d="M11 11.2a3.3 3.3 0 1 1 5.2 2.7c-1 .7-1.9 1.3-1.9 2.5v.4"
            fill="none"
            stroke="#f2644c"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="14.3" cy="20.6" r="1.4" fill="#f2644c" />
        </g>

        {/* Mast, cream sail & coral pennant */}
        <path
          stroke="#16384b"
          strokeWidth="2.2"
          strokeLinecap="round"
          d="M172 78v44"
        />
        <path fill="#f2644c" d="m172 79-14 3.5 14 3.5Z" />
        <path fill="#fff6d9" d="M174 84c14 8 22 20 24 34h-24Z" />
        <path fill="#ff9467" d="M170 90c-10 8-15 18-16 28h16Z" />

        {/* Little Flatpak parcel riding on the raft */}
        <g transform="translate(148 112)">
          <path fill="#1e5264" d="m0 8 20 7.5L40 8v19.5L20 35 0 27.5Z" />
          <path fill="#318e87" d="m0 8 20 7.5V35L0 27.5Z" />
          <path fill="#16384b" d="m0 8 20-7.5L40 8l-20 7.5Z" />
          <path
            fill="#f2644c"
            d="m0 8 20 7.5-7.5 6.8L-7.5 14.5Zm20 7.5L40 8l7.5 6.5-20 7.8Z"
          />
        </g>

        {/* Wooden raft hull */}
        <path
          fill="#22394c"
          d="M134 146h76l-9 10h-58Z"
        />
        <path
          stroke="#ffd296"
          strokeWidth="2"
          strokeLinecap="round"
          d="M144 150h56"
        />
      </g>

      {/* Teal harbor waves */}
      <g fill="none" strokeLinecap="round">
        <path
          stroke="#45988e"
          strokeWidth="3.5"
          d="M16 160h248"
        />
        <path
          stroke="#318e87"
          strokeWidth="3"
          d="M34 170h78m14 0h48m14 0h58"
        />
        <path
          stroke="#246b6a"
          strokeWidth="2.8"
          d="M58 180h54m16 0h88"
        />
        <path
          stroke="#fff1bd"
          strokeWidth="2.2"
          opacity=".85"
          d="M128 164h44m14 0h22m-66 10h34"
        />
      </g>
    </svg>
  );
}

export function NotFoundView({kind: explicitKind}: NotFoundViewProps) {
  const {pathname} = useLocation();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  // Keep SSR/initial render deterministic when static 404.html is served on any path,
  // then refine the message to the visited section once mounted on the client.
  const kind: NotFoundKind =
    explicitKind ?? (hydrated ? inferNotFoundKind(pathname) : "page");

  return (
    <Page layout="center">
      <section className="warm-stage relative mx-auto w-full max-w-md overflow-hidden px-6 py-10 text-center sm:px-10 sm:py-12">
          <LostParcelIllustration />

          <h1 className="mt-5 text-2xl font-semibold tracking-[-0.03em] text-ink">
            {kind === "app" ? (
              <Trans>App not found in the harbor</Trans>
            ) : kind === "publisher" ? (
              <Trans>Publisher not found</Trans>
            ) : kind === "collection" ? (
              <Trans>Category or tier not found</Trans>
            ) : (
              <Trans>Page not found</Trans>
            )}
          </h1>

          <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted">
            {kind === "app" ? (
              <Trans>We couldn&apos;t find an app matching this link.</Trans>
            ) : kind === "publisher" ? (
              <Trans>We couldn&apos;t find a publisher matching this link.</Trans>
            ) : kind === "collection" ? (
              <Trans>This category or tier doesn&apos;t exist in the catalog.</Trans>
            ) : (
              <Trans>This link drifted out of harbor.</Trans>
            )}
          </p>

          <div className="mt-6">
            <Button variant="primary" size="md" render={<Link to="/" />}>
              <Trans>Back to home</Trans>
            </Button>
          </div>
      </section>
    </Page>
  );
}
