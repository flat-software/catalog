import {lingui} from "@lingui/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import {tanstackStart} from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import {defineConfig, type Plugin} from "vite";
import {syncCatalogAssets} from "./src/server/catalog.ts";

function flatportCatalogPlugin(): Plugin {
  let synced = false;
  const runSync = () => {
    if (synced) return;
    synced = true;
    syncCatalogAssets();
  };
  return {
    name: "flatport-catalog-assets",
    buildStart() {
      runSync();
    },
    configureServer() {
      runSync();
    },
  };
}

export default defineConfig({
  server: {
    allowedHosts: [".trycloudflare.com"],
  },
  plugins: [
    flatportCatalogPlugin(),
    lingui({macroTransform: true}),
    tanstackStart({
      pages: [
        {
          path: "/404",
          prerender: {
            enabled: true,
            outputPath: "/404.html",
            crawlLinks: false,
          },
          sitemap: {
            exclude: true,
          },
        },
      ],
      prerender: {
        enabled: true,
        autoSubfolderIndex: true,
        autoStaticPathsDiscovery: true,
        crawlLinks: true,
        concurrency: 12,
        failOnError: true,
        filter: ({path}) =>
          !path.includes("?") &&
          !path.endsWith(".flatpakrepo") &&
          !path.endsWith(".flatpakref") &&
          !path.endsWith(".json") &&
          !path.endsWith(".svg") &&
          !path.endsWith(".xml") &&
          !path.endsWith(".txt"),
      },
      sitemap: {
        enabled: true,
        host: "https://flatport.org",
      },
    }),
    tailwindcss(),
    viteReact(),
  ],
});
