import {defineConfig} from "@lingui/conf";

export default defineConfig({
  sourceLocale: "en",
  locales: ["en", "fr", "de", "es", "ja", "ko", "zh-Hans"],
  catalogs: [
    {
      path: "<rootDir>/src/locales/{locale}/messages",
      include: ["src"],
    },
  ],
});
