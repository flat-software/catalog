import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import type {ReactNode} from "react";
import {Footer} from "../components/Footer";
import {Header} from "../components/Header";
import {SITE_ORIGIN} from "../data/types";
import {LocaleProvider} from "../lib/i18n";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {THEME_INIT_SCRIPT, ThemeProvider} from "../lib/theme";
import {getCatalogIndex} from "../server/catalogFns";
import appCss from "../styles/app.css?url";

export const Route = createRootRoute({
  loader: () => getCatalogIndex(),
  head: () => ({
    meta: [
      {charSet: "utf-8"},
      {name: "viewport", content: "width=device-width, initial-scale=1"},
      ...buildOgMeta({
        title: "Flatport — Verified Linux Desktop Apps",
        description:
          "Trusted, hardware-tested Linux desktop apps that are ready to install, stay up to date automatically, and come with clear privacy safeguards.",
        url: `${SITE_ORIGIN}/`,
        imageUrl: getSiteOgImageUrl(),
        imageAlt: "Flatport — Trusted Linux desktop apps, tested on real hardware.",
      }),
    ],
    links: [
      {rel: "stylesheet", href: appCss},
      {rel: "icon", type: "image/svg+xml", href: "/repo.svg"},
      {
        rel: "alternate",
        type: "application/atom+xml",
        title: "Flatport Catalog",
        href: "/feed.xml",
      },
      {
        rel: "alternate",
        type: "application/atom+xml",
        title: "Flatport App Updates",
        href: "/updates.xml",
      },
    ],
  }),
  shellComponent: RootDocument,
  component: RootLayout,
});

function RootDocument({children}: {children: ReactNode}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{__html: THEME_INIT_SCRIPT}} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootLayout() {
  const catalog = Route.useLoaderData();

  return (
    <ThemeProvider>
      <LocaleProvider>
        <div className="isolate flex min-h-screen flex-col bg-[#faf9f7] text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
          <Header apps={catalog?.apps ?? []} />
          <main className="flex-1">
            <Outlet />
          </main>
          <Footer />
        </div>
      </LocaleProvider>
    </ThemeProvider>
  );
}
