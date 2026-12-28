import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import type {ReactNode} from "react";
import {Footer} from "../components/Footer";
import {Header} from "../components/Header";
import appCss from "../styles/app.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {charSet: "utf-8"},
      {name: "viewport", content: "width=device-width, initial-scale=1"},
      {title: "FlatPort — Curated, Hardware-Verified Linux Apps"},
      {
        name: "description",
        content:
          "Curated, patched, and hardware-verified Flatpak desktop apps with strict sandboxes, Retina screenshots, ARM64 builds, and dual-key GPG signing.",
      },
    ],
    links: [
      {rel: "stylesheet", href: appCss},
      {rel: "icon", type: "image/svg+xml", href: "/repo.svg"},
    ],
  }),
  shellComponent: RootDocument,
  component: RootLayout,
});

function RootDocument({children}: {children: ReactNode}) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
