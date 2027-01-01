#!/usr/bin/env node
/**
 * Assembles `.cloudflare/output/v1/` (Build Output Specification) combining:
 * - Static site assets from `dist/client`
 * - `worker.mjs` (sets 1-year `immutable` on 200s under `/assets/*` and `/media/*`,
 *   and `no-store` on non-200s so 404s are never cached).
 */
import {copyFileSync, existsSync, mkdirSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {
  cleanBuildOutputDir,
  getWorkerBundleDir,
  writeAssets,
  writeRootConfig,
  writeWorkerConfig,
} from "@cloudflare/build-output-utils";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const clientDir = path.join(root, "dist", "client");
const workerEntry = path.join(root, "worker.mjs");

if (!existsSync(clientDir)) {
  throw new Error(`Missing built static site at ${clientDir}; run \`yarn build\` first.`);
}

await cleanBuildOutputDir(root);

await writeRootConfig({
  root,
  producer: {name: "flatport-website", version: "1.0.0"},
  buildContext: {isPreview: false},
});

const bundleDir = getWorkerBundleDir(root);
mkdirSync(bundleDir, {recursive: true});
copyFileSync(workerEntry, path.join(bundleDir, "worker.mjs"));

await writeWorkerConfig({
  root,
  config: {
    name: "flatport",
    compatibilityDate: "2026-12-28",
    domains: ["flatport.org"],
    env: {
      ASSETS: {type: "assets"},
      SITE_ASSETS: {type: "r2", name: "catalog"},
    },
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
      runWorkerFirst: ["/assets/*", "/media/*", "/__tsr/*", "/badges/*"],
    },
  },
  manifest: {
    type: "complete",
    mainModule: "worker.mjs",
    modules: {
      "worker.mjs": {type: "esm"},
    },
  },
});

await writeAssets({
  root,
  sourceDirectory: clientDir,
});

console.log("Prepared Cloudflare Build Output v1 (worker.mjs + dist/client assets).");
