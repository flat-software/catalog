#!/usr/bin/env node
/**
 * Real-browser i18n layout, overflow, and line-wrapping audit for Flatport.
 *
 * Serves `dist/client` on an ephemeral localhost port, iterates through every
 * locale in `SUPPORTED_LOCALES` (parsed from `src/lib/i18n.tsx`), visits
 * representative routes across desktop/tablet/mobile viewports, opens key
 * interactive menus & modals, and fails if any unexpected overflow, clipping,
 * header wrap, or 2-line control wrap is detected.
 *
 * Usage:
 *   yarn build && yarn audit:i18n
 *   node scripts/audit-i18n-layout.mjs --locale de,fr --route /
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEBSITE_DIR = path.resolve(__dirname, "..");
const DIST_CLIENT_DIR = path.join(WEBSITE_DIR, "dist", "client");
const I18N_FILE = path.join(WEBSITE_DIR, "src", "lib", "i18n.tsx");
const STORAGE_KEY = "flatport-locale";

const DEFAULT_ROUTES = [
  "/",
  "/apps/org.libreoffice.libreoffice",
  "/apps/com.onepassword.onepassword",
  "/publishers",
  "/publishers/storytold",
  "/tiers",
  "/setup",
];

const DEFAULT_VIEWPORTS = [
  {name: "desktop-1280", width: 1280, height: 800},
  {name: "laptop-1024", width: 1024, height: 800},
  {name: "tablet-768", width: 768, height: 1024},
  {name: "mobile-375", width: 375, height: 812},
];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".flatpakrepo": "text/plain; charset=utf-8",
  ".flatpakref": "text/plain; charset=utf-8",
};

function parseSupportedLocales() {
  const src = fs.readFileSync(I18N_FILE, "utf-8");
  const match = src.match(/export\s+const\s+SUPPORTED_LOCALES\s*=\s*\[([^\]]+)\]/);
  if (!match) {
    throw new Error(`Could not parse SUPPORTED_LOCALES from ${I18N_FILE}`);
  }
  const locales = [...match[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
  if (locales.length === 0) {
    throw new Error(`No locales found in SUPPORTED_LOCALES in ${I18N_FILE}`);
  }
  return locales;
}

function parseArgs(argv, allLocales) {
  let locales = allLocales;
  let routes = DEFAULT_ROUTES;
  let viewports = DEFAULT_VIEWPORTS;
  let jsonOut = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--locale" && argv[i + 1]) {
      locales = argv[++i].split(",").map((s) => s.trim()).filter(Boolean);
    } else if (arg === "--route" && argv[i + 1]) {
      routes = argv[++i].split(",").map((s) => s.trim()).filter(Boolean);
    } else if (arg === "--viewport" && argv[i + 1]) {
      const wanted = new Set(argv[++i].split(",").map((s) => s.trim()));
      viewports = DEFAULT_VIEWPORTS.filter(
        (v) => wanted.has(v.name) || wanted.has(`${v.width}x${v.height}`) || wanted.has(String(v.width))
      );
    } else if (arg === "--json") {
      jsonOut = true;
    }
  }

  return {locales, routes, viewports, jsonOut};
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
      let pathname = decodeURIComponent(reqUrl.pathname);
      if (pathname.includes("..")) {
        res.writeHead(400);
        res.end("Bad request");
        return;
      }

      const candidates = [];
      if (pathname === "/") {
        candidates.push(path.join(rootDir, "index.html"));
      } else {
        const clean = pathname.replace(/^\/+/, "");
        const direct = path.join(rootDir, clean);
        candidates.push(direct);
        candidates.push(path.join(direct, "index.html"));
        candidates.push(`${direct}.html`);
      }
      candidates.push(path.join(rootDir, "index.html"));

      let filePath = null;
      for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          filePath = candidate;
          break;
        }
      }

      if (!filePath) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";
      res.writeHead(200, {"Content-Type": contentType});
      fs.createReadStream(filePath).pipe(res);
    });

    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({server, baseUrl: `http://127.0.0.1:${addr.port}`});
    });
  });
}

/**
 * In-page DOM layout audit evaluated inside Playwright.
 * Returns an array of issue objects `{kind, selector, text, detail}`.
 */
function auditCurrentDom({contextLabel, scopeSelector}) {
  const issues = [];
  const vw = document.documentElement.clientWidth;

  const isVisible = (el) => {
    if (!el || !(el instanceof Element)) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    if (parseFloat(style.opacity) === 0 && !el.closest("[data-popup-open]")) {
      // Allow opacity-0 hover controls (e.g. screenshot zoom/arrows) to still be checked
      // only if they aren't sr-only; skip sr-only elements.
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 1 || rect.height <= 1) return false;
    if (el.classList.contains("sr-only")) return false;
    return true;
  };

  const isInsideScrollableX = (el) => {
    let cur = el.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const st = window.getComputedStyle(cur);
      if (st.overflowX === "auto" || st.overflowX === "scroll") {
        return true;
      }
      cur = cur.parentElement;
    }
    return false;
  };

  const describeEl = (el) => {
    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute("role");
    const aria = el.getAttribute("aria-label");
    const href = el.getAttribute("href");
    const inHeader = el.closest("header") ? "header " : "";
    const inFooter = el.closest("footer") ? "footer " : "";
    const inDialog = el.closest('[role="dialog"]') ? "dialog " : "";
    const inMenu = el.closest('[role="menu"]') ? "menu " : "";
    const inListbox = el.closest('[role="listbox"]') ? "listbox " : "";
    const prefix = inMenu || inListbox || inDialog || inHeader || inFooter;
    const suffix = role ? `[role=${role}]` : href ? `[href=${href.slice(0, 32)}]` : aria ? `[aria=${aria.slice(0, 24)}]` : "";
    return `${prefix}${tag}${suffix}`.trim();
  };

  const cleanText = (el) => (el.textContent || "").replace(/\s+/g, " ").trim();

  /**
   * Measure how many distinct visual line bands exist across visible text nodes inside `el`.
   */
  const getTextLineCount = (el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        const st = window.getComputedStyle(parent);
        if (st.display === "none" || st.visibility === "hidden") return NodeFilter.FILTER_REJECT;
        if (parent.classList.contains("sr-only")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    const lineTops = [];
    const range = document.createRange();
    let node;
    while ((node = walker.nextNode())) {
      range.selectNodeContents(node);
      const rects = range.getClientRects();
      for (const r of rects) {
        if (r.width < 1 || r.height < 1) continue;
        // Cluster rects within 6px vertical tolerance onto the same line band
        const existing = lineTops.find((t) => Math.abs(t - r.top) < 6);
        if (existing === undefined) {
          lineTops.push(r.top);
        }
      }
    }
    return lineTops.length;
  };

  // 1. Document horizontal overflow (only when auditing full document)
  if (!scopeSelector) {
    const docScroll = document.documentElement.scrollWidth;
    if (docScroll > vw + 1) {
      const offenders = [];
      for (const el of document.querySelectorAll("body *")) {
        if (!isVisible(el) || isInsideScrollableX(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.right > vw + 1) {
          offenders.push(`${describeEl(el)}("${cleanText(el).slice(0, 30)}", right=${Math.round(r.right)}px)`);
          if (offenders.length >= 5) break;
        }
      }
      issues.push({
        kind: "doc-horizontal-overflow",
        context: contextLabel,
        selector: "documentElement",
        text: "",
        detail: `scrollWidth=${docScroll}px > clientWidth=${vw}px; offenders: ${offenders.join(", ") || "unknown"}`,
      });
    }
  }

  // 2. Header integrity check (full document audit)
  if (!scopeSelector) {
    const header = document.querySelector("header");
    if (header && isVisible(header)) {
      const headerRect = header.getBoundingClientRect();
      if (headerRect.height > 68) {
        issues.push({
          kind: "header-height",
          context: contextLabel,
          selector: "header",
          text: "",
          detail: `Header height ${Math.round(headerRect.height)}px exceeds single-row limit (68px)`,
        });
      }
      const headerInner = header.firstElementChild;
      if (headerInner && headerInner.scrollWidth > headerInner.clientWidth + 2) {
        issues.push({
          kind: "header-overflow",
          context: contextLabel,
          selector: "header > div",
          text: "",
          detail: `Header inner scrollWidth=${headerInner.scrollWidth}px > clientWidth=${headerInner.clientWidth}px`,
        });
      }

      // Verify all visible primary nav links sit on the exact same row and never wrap
      const navLinks = [...header.querySelectorAll("nav a")].filter(isVisible);
      if (navLinks.length > 1) {
        const firstTop = navLinks[0].getBoundingClientRect().top;
        for (const link of navLinks) {
          const r = link.getBoundingClientRect();
          if (Math.abs(r.top - firstTop) > 4) {
            issues.push({
              kind: "header-nav-multirow",
              context: contextLabel,
              selector: describeEl(link),
              text: cleanText(link),
              detail: `Nav link dropped to another row (top=${Math.round(r.top)}px vs ${Math.round(firstTop)}px)`,
            });
          }
        }
      }

      // Check every visible header control does not protrude past viewport or clip
      for (const ctrl of header.querySelectorAll("a, button")) {
        if (!isVisible(ctrl)) continue;
        const r = ctrl.getBoundingClientRect();
        if (r.right > vw + 1) {
          issues.push({
            kind: "viewport-overflow",
            context: contextLabel,
            selector: describeEl(ctrl),
            text: cleanText(ctrl),
            detail: `Header control right=${Math.round(r.right)}px > viewport=${vw}px`,
          });
        }
      }
    }
  }

  // 3. Determine root element to inspect
  const root = scopeSelector
    ? [...document.querySelectorAll(scopeSelector)].find(isVisible) || null
    : document.body;
  if (!root) {
    issues.push({
      kind: "missing-scope",
      context: contextLabel,
      selector: scopeSelector,
      text: "",
      detail: `Expected visible popup/dialog selector "${scopeSelector}" was not found`,
    });
    return issues;
  }

  // If auditing a popup/dialog/menu, verify the popup container itself fits inside viewport
  if (scopeSelector) {
    const popupRect = root.getBoundingClientRect();
    if (popupRect.right > vw + 1 || popupRect.left < -1) {
      issues.push({
        kind: "popup-viewport-overflow",
        context: contextLabel,
        selector: scopeSelector,
        text: "",
        detail: `Popup bounds [${Math.round(popupRect.left)}..${Math.round(popupRect.right)}] exceed viewport [0..${vw}]`,
      });
    }
  }

  // 4. Inspect single-line controls, nav items, buttons, menu items, selects, badges, and chips
  const candidates = new Set();
  for (const el of root.querySelectorAll(
    'button, a, [role="menuitem"], [role="option"], [role="combobox"], [role="status"]'
  )) {
    candidates.add(el);
  }
  // Also include pill/chip/badge spans and divs (TierBadge, MetaChip, OfflineChip, Eyebrow, CountBadge, Tag)
  for (const el of root.querySelectorAll("span, div")) {
    const cls = typeof el.className === "string" ? el.className : "";
    if (
      cls.includes("rounded-full") &&
      (cls.includes("inline-flex") || cls.includes("px-2.5") || cls.includes("px-3"))
    ) {
      // Skip decorative dots and large containers
      if (cleanText(el).length > 0 && el.children.length <= 4) {
        candidates.add(el);
      }
    }
  }

  for (const el of candidates) {
    if (!isVisible(el)) continue;

    // Skip card-wrapping links (AppCard, DiscoveryCard, PublisherCard)
    if (el.tagName === "A" && el.querySelector("article")) continue;

    // Skip SearchModal option rows (intentionally 2-row: title + summary); their child badges are checked separately
    if (el.getAttribute("role") === "option" && el.closest('[role="dialog"]')) {
      continue;
    }

    // Skip inline prose links inside paragraphs or list items (e.g. "flatport.flatpakrepo" in step 1 body,
    // "View verification" inside a trust list item)
    if (el.tagName === "A" && el.closest("p, li")) {
      continue;
    }

    // Skip links that are explicitly full-sentence prose links inside narrow cards if they are plain text links
    // without button/pill/border styling? Wait — let's check ALL standalone links too, and inspect any hits!

    const text = cleanText(el);
    if (!text) continue;

    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();

    // (a) Check viewport overflow for this control
    if (!isInsideScrollableX(el) && (rect.right > vw + 1 || rect.left < -1)) {
      issues.push({
        kind: "viewport-overflow",
        context: contextLabel,
        selector: describeEl(el),
        text: text.slice(0, 60),
        detail: `bounds [${Math.round(rect.left)}..${Math.round(rect.right)}] exceed viewport [0..${vw}]`,
      });
    }

    // (b) Check unexpected multi-line wrapping
    // Exception: Hero Eyebrow pill on 375px mobile is allowed to wrap ONLY if it's a long tagline?
    // Let's report everything first so we can make an informed decision!
    const lineCount = getTextLineCount(el);
    if (lineCount > 1) {
      issues.push({
        kind: "unexpected-wrap",
        context: contextLabel,
        selector: describeEl(el),
        text: text.slice(0, 80),
        detail: `Text wrapped onto ${lineCount} lines (width=${Math.round(rect.width)}px, height=${Math.round(rect.height)}px)`,
      });
    }

    // (c) Check horizontal clipping/overflow inside the control
    const isScrollableSelf = style.overflowX === "auto" || style.overflowX === "scroll";
    if (!isScrollableSelf && el.scrollWidth > el.clientWidth + 2) {
      // Allow intentional truncation on dynamic data labels like LicenseDetailBtn ("Proprietary + ...")
      // when it's inside a <dd> detail value row, unless it clips a short UI label.
      const insideDetailDd = Boolean(el.closest("dd"));
      if (!insideDetailDd) {
        issues.push({
          kind: "element-overflow",
          context: contextLabel,
          selector: describeEl(el),
          text: text.slice(0, 60),
          detail: `scrollWidth=${el.scrollWidth}px > clientWidth=${el.clientWidth}px`,
        });
      }
    }
  }

  // 5. Check Select triggers and MenuItems for inner truncated text (scrollWidth > clientWidth on child span)
  for (const el of root.querySelectorAll(
    'header button span, [role="menuitem"] span, [role="option"] > span:first-child, button[aria-haspopup] span'
  )) {
    if (!isVisible(el)) continue;
    const text = cleanText(el);
    if (!text) continue;
    if (el.scrollWidth > el.clientWidth + 2) {
      issues.push({
        kind: "label-clipped",
        context: contextLabel,
        selector: describeEl(el.parentElement || el),
        text: text.slice(0, 60),
        detail: `Inner label clipped: scrollWidth=${el.scrollWidth}px > clientWidth=${el.clientWidth}px`,
      });
    }
  }

  return issues;
}

async function waitForLocaleReady(page, locale) {
  await page.waitForFunction(
    (expected) => document.documentElement.lang === expected,
    locale,
    {timeout: 10000}
  );
  await page.evaluate(async () => {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

async function auditInteractiveOverlays(page, route, viewport, locale) {
  const issues = [];
  // Test interactive popups at desktop (1280) and mobile (375)
  if (viewport.width !== 1280 && viewport.width !== 375) {
    return issues;
  }

  const waitForVisible = async (selector) => {
    await page.locator(selector).locator("visible=true").first().waitFor({state: "visible", timeout: 5000});
  };

  if (route === "/") {
    // 1. Open SearchModal via header search button
    const searchBtn = page.locator("header button[aria-keyshortcuts]");
    if ((await searchBtn.count()) > 0 && (await searchBtn.first().isVisible())) {
      await searchBtn.first().click();
      await waitForVisible('[role="dialog"]');
      await page.waitForTimeout(180);
      const modalIssues = await page.evaluate(auditCurrentDom, {
        contextLabel: "SearchModal",
        scopeSelector: '[role="dialog"]',
      });
      issues.push(...modalIssues);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(180);
    }

    // 2. Open Language Select dropdown
    const langTrigger = page.locator('header button[aria-haspopup="listbox"]');
    if ((await langTrigger.count()) > 0 && (await langTrigger.first().isVisible())) {
      await langTrigger.first().click();
      await waitForVisible('[role="listbox"]');
      await page.waitForTimeout(180);
      const langIssues = await page.evaluate(auditCurrentDom, {
        contextLabel: "LanguageSelectPopup",
        scopeSelector: '[role="listbox"]',
      });
      issues.push(...langIssues);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(180);
    }

    // 3. Open Sort Select dropdown
    const sortTrigger = page.locator('main button[aria-haspopup="listbox"]');
    if ((await sortTrigger.count()) > 0 && (await sortTrigger.first().isVisible())) {
      await sortTrigger.first().click();
      await waitForVisible('[role="listbox"]');
      await page.waitForTimeout(180);
      const sortIssues = await page.evaluate(auditCurrentDom, {
        contextLabel: "SortSelectPopup",
        scopeSelector: '[role="listbox"]',
      });
      issues.push(...sortIssues);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(180);
    }
  }

  if (route === "/apps/org.libreoffice.libreoffice") {
    // Open InstallSplitButton dropdown menu
    const menuTrigger = page.locator('main button[aria-haspopup="menu"]');
    if ((await menuTrigger.count()) > 0 && (await menuTrigger.first().isVisible())) {
      await menuTrigger.first().click();
      await waitForVisible('[role="menu"]');
      await page.waitForTimeout(180);
      const menuIssues = await page.evaluate(auditCurrentDom, {
        contextLabel: "InstallSplitButtonMenu",
        scopeSelector: '[role="menu"]',
      });
      issues.push(...menuIssues);

      // Click the last menu item to open the Terminal Install Dialog
      const items = page.locator('[role="menu"] [role="menuitem"]');
      const count = await items.count();
      if (count > 0) {
        await items.nth(count - 1).click();
        await waitForVisible('[role="dialog"]');
        await page.waitForTimeout(180);
        const dialogIssues = await page.evaluate(auditCurrentDom, {
          contextLabel: "TerminalInstallDialog",
          scopeSelector: '[role="dialog"]',
        });
        issues.push(...dialogIssues);
        await page.keyboard.press("Escape");
        await page.waitForTimeout(180);
      }
    }
  }

  if (route === "/publishers/storytold") {
    // Open "Install all N" dialog on multi-app publisher page
    const installAllBtn = page.locator("main section").first().locator("button").first();
    if ((await installAllBtn.count()) > 0 && (await installAllBtn.isVisible())) {
      await installAllBtn.click();
      await waitForVisible('[role="dialog"]');
      await page.waitForTimeout(180);
      const dialogIssues = await page.evaluate(auditCurrentDom, {
        contextLabel: "InstallAllDialog",
        scopeSelector: '[role="dialog"]',
      });
      issues.push(...dialogIssues);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(180);
    }
  }

  if (route === "/apps/com.onepassword.onepassword") {
    // Open Languages modal and License modal from Package Details (<dl>)
    const detailBtns = page.locator("dl dd button");
    const detailCount = await detailBtns.count();
    for (let idx = 0; idx < detailCount; idx += 1) {
      const btn = detailBtns.nth(idx);
      if (await btn.isVisible()) {
        await btn.click();
        await waitForVisible('[role="dialog"]');
        await page.waitForTimeout(180);
        const dialogIssues = await page.evaluate(auditCurrentDom, {
          contextLabel: idx === 0 ? "LanguagesModal" : "LicenseModal",
          scopeSelector: '[role="dialog"]',
        });
        issues.push(...dialogIssues);
        await page.keyboard.press("Escape");
        await page.waitForTimeout(180);
      }
    }

    // Open Build & security report modal
    const buildReportBtn = page.locator('aside [data-testid="build-report-trigger"]');
    if ((await buildReportBtn.count()) > 0 && (await buildReportBtn.first().isVisible())) {
      await buildReportBtn.first().click();
      await waitForVisible('[role="dialog"]');
      await page.waitForTimeout(180);
      const reportIssues = await page.evaluate(auditCurrentDom, {
        contextLabel: "BuildReportModal",
        scopeSelector: '[role="dialog"]',
      });
      issues.push(...reportIssues);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(180);
    }

    // Open Embed Badge modal (last button inside <aside>)
    const embedBtn = page.locator("aside button").last();
    if ((await embedBtn.count()) > 0 && (await embedBtn.isVisible())) {
      await embedBtn.click();
      await waitForVisible('[role="dialog"]');
      await page.waitForTimeout(180);
      const embedIssues = await page.evaluate(auditCurrentDom, {
        contextLabel: "EmbedBadgeModal",
        scopeSelector: '[role="dialog"]',
      });
      issues.push(...embedIssues);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(180);
    }
  }

  return issues.map((issue) => ({...issue, locale, route, viewport: viewport.name}));
}

async function main() {
  if (!fs.existsSync(path.join(DIST_CLIENT_DIR, "index.html"))) {
    console.error(
      `Missing ${path.join(DIST_CLIENT_DIR, "index.html")}. Run \`yarn build\` first.`
    );
    process.exit(2);
  }

  const allLocales = parseSupportedLocales();
  const {locales, routes, viewports, jsonOut} = parseArgs(process.argv.slice(2), allLocales);

  const {server, baseUrl} = await startStaticServer(DIST_CLIENT_DIR);
  let browser;

  const allIssues = [];
  const summaryByLocale = {};

  try {
    browser = await chromium.launch({headless: true});

    for (const locale of locales) {
      summaryByLocale[locale] = {checks: 0, issues: 0};
      const context = await browser.newContext({
        viewport: {width: 1280, height: 800},
        deviceScaleFactor: 1,
      });
      await context.addInitScript(
        ({key, value}) => {
          window.localStorage.setItem(key, value);
        },
        {key: STORAGE_KEY, value: locale}
      );

      const page = await context.newPage();

      for (const route of routes) {
        const url = `${baseUrl}${route}`;
        await page.goto(url, {waitUntil: "networkidle"});
        await waitForLocaleReady(page, locale);

        for (const viewport of viewports) {
          await page.setViewportSize({width: viewport.width, height: viewport.height});
          await page.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          );

          summaryByLocale[locale].checks += 1;

          const pageIssues = await page.evaluate(auditCurrentDom, {
            contextLabel: "page",
            scopeSelector: null,
          });
          for (const issue of pageIssues) {
            allIssues.push({...issue, locale, route, viewport: viewport.name});
            summaryByLocale[locale].issues += 1;
          }

          const overlayIssues = await auditInteractiveOverlays(page, route, viewport, locale);
          for (const issue of overlayIssues) {
            allIssues.push(issue);
            summaryByLocale[locale].issues += 1;
          }
        }
      }

      await context.close();
    }
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  if (jsonOut) {
    console.log(JSON.stringify({summaryByLocale, totalIssues: allIssues.length, issues: allIssues}, null, 2));
  } else {
    console.log(`\nFlatport i18n Layout Audit (${locales.length} locales × ${routes.length} routes × ${viewports.length} viewports)\n`);
    for (const locale of locales) {
      const s = summaryByLocale[locale];
      const badge = s.issues === 0 ? "PASS" : "FAIL";
      console.log(`  [${badge}] ${locale.padEnd(8)} — ${s.checks} viewport checks, ${s.issues} issue(s)`);
    }

    if (allIssues.length > 0) {
      console.log(`\nFound ${allIssues.length} layout issue(s):\n`);
      for (const locale of locales) {
        const locIssues = allIssues.filter((i) => i.locale === locale);
        if (locIssues.length === 0) continue;
        console.log(`=== Locale: ${locale} (${locIssues.length}) ===`);
        for (const issue of locIssues) {
          const textPart = issue.text ? ` "${issue.text}"` : "";
          console.log(
            `  [${issue.kind}] ${issue.route} @ ${issue.viewport} (${issue.context}) — ${issue.selector}${textPart}: ${issue.detail}`
          );
        }
        console.log("");
      }
    } else {
      console.log("\nAll locales passed with 0 layout/wrapping/overflow issues!\n");
    }
  }

  process.exit(allIssues.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
