import {bindings, defineConfig} from "cf/config";

export default defineConfig({
  worker: {
    name: "flatport",
    compatibilityDate: "2026-12-28",
    entrypoint: "./worker.mjs",
    domains: ["flatport.org"],
    env: {
      ASSETS: bindings.assets(),
      SITE_ASSETS: bindings.r2({name: "catalog"}),
    },
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
      runWorkerFirst: ["/assets/*", "/media/*", "/__tsr/*"],
    },
  },
});
