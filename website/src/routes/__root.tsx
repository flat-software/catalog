import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import {type ReactNode, useEffect} from "react";
import {Footer} from "../components/Footer";
import {Header} from "../components/Header";
import {NotFoundView} from "../components/NotFoundView";
import {SITE_ORIGIN} from "../data/types";
import {LocaleProvider} from "../lib/i18n";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {SYSREQ_PLATFORM_INIT_SCRIPT} from "../lib/requirementsPreference";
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
  notFoundComponent: () => <NotFoundView />,
});

function RootDocument({children}: {children: ReactNode}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{__html: THEME_INIT_SCRIPT}} />
        <script dangerouslySetInnerHTML={{__html: SYSREQ_PLATFORM_INIT_SCRIPT}} />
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

  useEffect(() => {
    const onPreloadError = () => {
      try {
        const key = "flatport:preload-reload-ts";
        const last = Number(sessionStorage.getItem(key) || "0");
        if (Date.now() - last < 15_000) return;
        sessionStorage.setItem(key, String(Date.now()));
      } catch {
        // Ignore storage errors in restricted contexts
      }
      window.location.reload();
    };
    window.addEventListener("vite:preloadError", onPreloadError);
    return () => window.removeEventListener("vite:preloadError", onPreloadError);
  }, []);

  return (
    <ThemeProvider>
      <LocaleProvider>
        <div className="isolate flex min-h-dvh flex-col">
          <Header apps={catalog?.apps ?? []} />
          <main className="flex flex-1 flex-col">
            <Outlet />
          </main>
          <Footer />
        </div>
      </LocaleProvider>
    </ThemeProvider>
  );
}
