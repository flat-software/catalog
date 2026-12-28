import {defineConfig} from "cf/config";

export default defineConfig({
  worker: {
    name: "flatport",
    compatibilityDate: "2026-12-28",
    domains: ["flatport.org"],
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
    },
  },
});
