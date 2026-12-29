/**
 * Flatport Secretless Upstream Release Trigger Worker (`notify.flatport.org`).
 *
 * Allows upstream app developers to notify Flatport of new GitHub releases from
 * CI with zero tokens or secrets:
 *
 *   POST /v1/notify
 *   { "app_id": "com.example.App", "repo": "owner/repo", "tag": "v1.2.3" }
 *
 * Security & anti-abuse pipeline:
 * 1. Strict catalog allowlist: fetches cached `https://flatport.org/catalog.json`
 *    (5-minute TTL) and verifies `app_id` exists and `repo` matches the app's
 *    registered official `github_repo`.
 * 2. Per-app request throttling, tag deduplication, and dispatch cooldown
 *    (in-memory plus optional Cloudflare KV).
 * 3. Independent GitHub verification: queries GitHub's public Releases API for
 *    `<owner>/<repo>` + `<tag>`, verifying the release exists, is non-draft, and
 *    represents a newer version than the currently listed catalog version.
 * 4. Dispatches `.github/workflows/upstream-release-check.yml` on
 *    `flatport/catalog` using Flatport's own Worker secret `GITHUB_DISPATCH_TOKEN`.
 */

export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface Env {
  GITHUB_DISPATCH_TOKEN?: string;
  GITHUB_API_TOKEN?: string;
  CATALOG_URL?: string;
  DISPATCH_REPO?: string;
  DISPATCH_WORKFLOW?: string;
  DISPATCH_REF?: string;
  COOLDOWN_SECONDS?: string;
  DEDUPE_SECONDS?: string;
  MAX_REQUESTS_PER_WINDOW?: string;
  REQUEST_WINDOW_SECONDS?: string;
  RELEASE_NOTIFY_KV?: KVNamespaceLike;
}

export interface CatalogAppEntry {
  id: string;
  github_repo?: string | null;
  latest_release?: {
    version?: string | null;
    date?: string | null;
  } | null;
  releases?: Array<{
    version?: string | null;
    date?: string | null;
  }> | null;
}

export interface CatalogDocument {
  generated_at?: string;
  apps?: CatalogAppEntry[];
}

export interface NotifyPayload {
  app_id: string;
  repo: string;
  tag: string;
}

export interface GitHubReleaseResponse {
  tag_name?: string;
  draft?: boolean;
  prerelease?: boolean;
  html_url?: string;
  published_at?: string;
}

export interface HandlerDeps {
  fetch?: typeof fetch;
  now?: () => number;
}

const DEFAULT_CATALOG_URL = "https://flatport.org/catalog.json";
const DEFAULT_DISPATCH_REPO = "flatport/catalog";
const DEFAULT_DISPATCH_WORKFLOW = "upstream-release-check.yml";
const DEFAULT_DISPATCH_REF = "main";
const DEFAULT_COOLDOWN_SECONDS = 300; // 5 minutes between dispatches per app
const DEFAULT_DEDUPE_SECONDS = 3600; // 1 hour per (app_id, tag)
const DEFAULT_MAX_REQUESTS_PER_WINDOW = 6;
const DEFAULT_REQUEST_WINDOW_SECONDS = 300;
const MAX_BODY_BYTES = 8192;

const CATALOG_TTL_MS = 5 * 60 * 1000;
const CATALOG_NEGATIVE_TTL_MS = 30 * 1000;

const APP_ID_RE = /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+){2,}$/;
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const TAG_RE = /^[^\s?#\\]{1,128}$/;

interface CatalogCacheState {
  url: string;
  appsById: Map<string, CatalogAppEntry>;
  expiresAt: number;
}

let catalogCache: CatalogCacheState | null = null;
let catalogInFlight: Promise<Map<string, CatalogAppEntry>> | null = null;

// In-isolate anti-abuse state (backed by optional KV for cross-isolate persistence)
const dedupeMap = new Map<string, number>();
const cooldownMap = new Map<string, number>();
const requestWindowMap = new Map<string, number[]>();

export function resetWorkerState(): void {
  catalogCache = null;
  catalogInFlight = null;
  dedupeMap.clear();
  cooldownMap.clear();
  requestWindowMap.clear();
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function validateNotifyPayload(
  raw: unknown,
): { ok: true; value: NotifyPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }
  const obj = raw as Record<string, unknown>;
  const appId = typeof obj.app_id === "string" ? obj.app_id.trim() : "";
  const repo = typeof obj.repo === "string" ? obj.repo.trim() : "";
  const tag = typeof obj.tag === "string" ? obj.tag.trim() : "";

  if (!appId || appId.length > 128 || !APP_ID_RE.test(appId)) {
    return {
      ok: false,
      error: "Field 'app_id' must be a valid reverse-DNS Flatpak ID (e.g. com.example.App).",
    };
  }
  if (!repo || repo.length > 200 || !REPO_RE.test(repo) || repo.includes("..")) {
    return {
      ok: false,
      error: "Field 'repo' must be in 'owner/repo' format.",
    };
  }
  if (!tag || !TAG_RE.test(tag) || tag.includes("..")) {
    return {
      ok: false,
      error: "Field 'tag' must be a valid non-empty Git tag.",
    };
  }

  return { ok: true, value: { app_id: appId, repo, tag } };
}

/**
 * Extract a comparable version string from a Git release tag.
 *
 * Examples:
 * - "v0.2.54" -> "0.2.54"
 * - "desktop-v2026.12.0" -> "2026.12.0"
 * - "release-1.5.0" -> "1.5.0"
 * - "1.29b" -> "1.29b"
 */
export function extractVersionFromTag(tag: string): string {
  const trimmed = tag.trim();
  const prefixed = /^(?:[A-Za-z][A-Za-z0-9._-]*[-_/])?[vV]?(\d+(?:\.\d+)*(?:[A-Za-z0-9._+-]*)?)$/.exec(
    trimmed,
  );
  if (prefixed) {
    return prefixed[1];
  }
  return trimmed.replace(/^[vV](?=\d)/, "");
}

interface ParsedVersion {
  core: number[];
  inlineSuffix: string;
  prerelease: string | null;
}

function parseVersion(raw: string): ParsedVersion | null {
  const cleaned = extractVersionFromTag(raw).split("+", 1)[0].trim();
  const match = /^(\d+(?:\.\d+)*)([A-Za-z][A-Za-z0-9.]*)?(?:-([A-Za-z0-9.-]+))?$/.exec(
    cleaned,
  );
  if (!match) {
    return null;
  }
  const core = match[1].split(".").map((n) => Number.parseInt(n, 10));
  if (core.some((n) => !Number.isFinite(n))) {
    return null;
  }
  return {
    core,
    inlineSuffix: (match[2] ?? "").toLowerCase(),
    prerelease: match[3] ? match[3].toLowerCase() : null,
  };
}

function compareNaturalTokens(a: string, b: string): number {
  const aParts = a.split(/(\d+|[.-])/).filter((s) => s && s !== "." && s !== "-");
  const bParts = b.split(/(\d+|[.-])/).filter((s) => s && s !== "." && s !== "-");
  const len = Math.max(aParts.length, bParts.length);
  for (let i = 0; i < len; i++) {
    const ap = aParts[i];
    const bp = bParts[i];
    if (ap === undefined && bp === undefined) return 0;
    if (ap === undefined) return -1;
    if (bp === undefined) return 1;
    const aNum = /^\d+$/.test(ap) ? Number.parseInt(ap, 10) : null;
    const bNum = /^\d+$/.test(bp) ? Number.parseInt(bp, 10) : null;
    if (aNum !== null && bNum !== null) {
      if (aNum !== bNum) return aNum > bNum ? 1 : -1;
    } else if (ap !== bp) {
      return ap > bp ? 1 : -1;
    }
  }
  return 0;
}

/**
 * Compare two version strings.
 * Returns > 0 if `candidate` is newer than `current`, 0 if equal, < 0 if older.
 */
export function compareVersions(candidate: string, current: string): number {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  if (!a || !b) {
    const normA = extractVersionFromTag(candidate).toLowerCase();
    const normB = extractVersionFromTag(current).toLowerCase();
    if (normA === normB) return 0;
    return normA > normB ? 1 : -1;
  }

  const maxCore = Math.max(a.core.length, b.core.length);
  for (let i = 0; i < maxCore; i++) {
    const av = a.core[i] ?? 0;
    const bv = b.core[i] ?? 0;
    if (av !== bv) {
      return av > bv ? 1 : -1;
    }
  }

  if (a.inlineSuffix !== b.inlineSuffix) {
    if (!a.inlineSuffix && b.inlineSuffix) return 1;
    if (a.inlineSuffix && !b.inlineSuffix) return -1;
    return compareNaturalTokens(a.inlineSuffix, b.inlineSuffix);
  }

  if (a.prerelease !== b.prerelease) {
    if (a.prerelease === null && b.prerelease !== null) return 1;
    if (a.prerelease !== null && b.prerelease === null) return -1;
    return compareNaturalTokens(a.prerelease!, b.prerelease!);
  }

  return 0;
}

export function getCatalogCurrentVersion(app: CatalogAppEntry): string | null {
  const latest = app.latest_release?.version?.trim();
  if (latest) return latest;
  const firstRelease = app.releases?.[0]?.version?.trim();
  return firstRelease || null;
}

async function loadCatalog(
  catalogUrl: string,
  fetchFn: typeof fetch,
  nowMs: number,
): Promise<Map<string, CatalogAppEntry>> {
  if (catalogCache && catalogCache.url === catalogUrl && nowMs < catalogCache.expiresAt) {
    return catalogCache.appsById;
  }
  if (catalogInFlight) {
    return catalogInFlight;
  }

  catalogInFlight = (async () => {
    try {
      const resp = await fetchFn(catalogUrl, {
        headers: {
          Accept: "application/json",
          "User-Agent": "flatport-release-notify/1.0",
        },
      });
      if (!resp.ok) {
        throw new Error(`Catalog fetch failed with HTTP ${resp.status}`);
      }
      const doc = (await resp.json()) as CatalogDocument;
      const map = new Map<string, CatalogAppEntry>();
      if (Array.isArray(doc.apps)) {
        for (const app of doc.apps) {
          if (app && typeof app.id === "string" && app.id.trim()) {
            map.set(app.id.trim(), app);
          }
        }
      }
      catalogCache = {
        url: catalogUrl,
        appsById: map,
        expiresAt: nowMs + CATALOG_TTL_MS,
      };
      return map;
    } catch (err) {
      if (catalogCache && catalogCache.url === catalogUrl) {
        catalogCache = {
          url: catalogUrl,
          appsById: catalogCache.appsById,
          expiresAt: nowMs + CATALOG_NEGATIVE_TTL_MS,
        };
        return catalogCache.appsById;
      }
      throw err;
    } finally {
      catalogInFlight = null;
    }
  })();

  return catalogInFlight;
}

function checkRequestThrottle(
  appId: string,
  nowMs: number,
  maxRequests: number,
  windowSeconds: number,
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const windowMs = windowSeconds * 1000;
  const cutoff = nowMs - windowMs;
  const existing = (requestWindowMap.get(appId) ?? []).filter((ts) => ts > cutoff);
  if (existing.length >= maxRequests) {
    requestWindowMap.set(appId, existing);
    const oldest = existing[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    return { allowed: false, retryAfterSeconds };
  }
  existing.push(nowMs);
  requestWindowMap.set(appId, existing);
  return { allowed: true };
}

async function isKeyActive(
  memoryMap: Map<string, number>,
  kv: KVNamespaceLike | undefined,
  key: string,
  nowMs: number,
): Promise<{ active: boolean; retryAfterSeconds: number }> {
  const memExpiry = memoryMap.get(key);
  if (memExpiry !== undefined) {
    if (memExpiry > nowMs) {
      return {
        active: true,
        retryAfterSeconds: Math.max(1, Math.ceil((memExpiry - nowMs) / 1000)),
      };
    }
    memoryMap.delete(key);
  }
  if (kv) {
    try {
      const val = await kv.get(key);
      if (val) {
        const parsedExpiry = Number.parseInt(val, 10);
        if (Number.isFinite(parsedExpiry) && parsedExpiry > nowMs) {
          memoryMap.set(key, parsedExpiry);
          return {
            active: true,
            retryAfterSeconds: Math.max(1, Math.ceil((parsedExpiry - nowMs) / 1000)),
          };
        }
        return { active: true, retryAfterSeconds: 60 };
      }
    } catch {
      // Fall back to in-memory state if KV is unavailable
    }
  }
  return { active: false, retryAfterSeconds: 0 };
}

async function markKeyActive(
  memoryMap: Map<string, number>,
  kv: KVNamespaceLike | undefined,
  key: string,
  ttlSeconds: number,
  nowMs: number,
): Promise<void> {
  const expiresAt = nowMs + ttlSeconds * 1000;
  memoryMap.set(key, expiresAt);
  if (kv) {
    try {
      await kv.put(key, String(expiresAt), {
        expirationTtl: Math.max(60, ttlSeconds),
      });
    } catch {
      // Do not fail dispatch if KV write fails
    }
  }
}

export async function handleRequest(
  request: Request,
  env: Env,
  deps: HandlerDeps = {},
): Promise<Response> {
  const fetchFn = deps.fetch ?? fetch;
  const nowMs = (deps.now ?? Date.now)();
  const url = new URL(request.url);

  if (url.pathname === "/" || url.pathname === "/health") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse({ ok: false, error: "method_not_allowed" }, 405, {
        Allow: "GET, HEAD",
      });
    }
    return jsonResponse({ ok: true, service: "flatport-release-notify" }, 200);
  }

  if (url.pathname !== "/v1/notify") {
    return jsonResponse({ ok: false, error: "not_found" }, 404);
  }

  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "method_not_allowed" }, 405, {
      Allow: "POST",
    });
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return jsonResponse({ ok: false, error: "invalid_body" }, 400);
  }
  if (rawText.length > MAX_BODY_BYTES) {
    return jsonResponse(
      { ok: false, error: "payload_too_large", message: "Request body exceeds 8 KiB limit." },
      413,
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    return jsonResponse(
      { ok: false, error: "invalid_json", message: "Request body must be valid JSON." },
      400,
    );
  }

  const validation = validateNotifyPayload(parsedJson);
  if (!validation.ok) {
    return jsonResponse({ ok: false, error: "invalid_payload", message: validation.error }, 400);
  }
  const { app_id: appId, repo, tag } = validation.value;

  // 1. Strict allowlist verification against cached flatport.org/catalog.json
  const catalogUrl = env.CATALOG_URL?.trim() || DEFAULT_CATALOG_URL;
  let catalogApps: Map<string, CatalogAppEntry>;
  try {
    catalogApps = await loadCatalog(catalogUrl, fetchFn, nowMs);
  } catch {
    return jsonResponse(
      {
        ok: false,
        status: "catalog_unavailable",
        error: "Unable to load Flatport catalog allowlist.",
      },
      502,
    );
  }

  const catalogApp = catalogApps.get(appId);
  if (!catalogApp) {
    return jsonResponse(
      {
        ok: false,
        status: "unknown_app",
        error: `App '${appId}' is not listed in the Flatport catalog.`,
      },
      404,
    );
  }

  const registeredRepo = catalogApp.github_repo?.trim() || "";
  if (!registeredRepo || registeredRepo.toLowerCase() !== repo.toLowerCase()) {
    return jsonResponse(
      {
        ok: false,
        status: "repo_mismatch",
        error: "Repository does not match the registered upstream GitHub repository for this app.",
      },
      403,
    );
  }

  // 2. Per-app dedupe & rate limiting (prevents dispatch storms and GitHub API quota abuse)
  const cooldownSeconds = parsePositiveInt(env.COOLDOWN_SECONDS, DEFAULT_COOLDOWN_SECONDS);
  const dedupeSeconds = parsePositiveInt(env.DEDUPE_SECONDS, DEFAULT_DEDUPE_SECONDS);
  const maxRequests = parsePositiveInt(
    env.MAX_REQUESTS_PER_WINDOW,
    DEFAULT_MAX_REQUESTS_PER_WINDOW,
  );
  const requestWindowSeconds = parsePositiveInt(
    env.REQUEST_WINDOW_SECONDS,
    DEFAULT_REQUEST_WINDOW_SECONDS,
  );

  const dedupeKey = `dedupe:${appId}:${tag}`;
  const dedupeState = await isKeyActive(dedupeMap, env.RELEASE_NOTIFY_KV, dedupeKey, nowMs);
  if (dedupeState.active) {
    return jsonResponse(
      {
        ok: true,
        status: "already_dispatched",
        app_id: appId,
        repo: registeredRepo,
        tag,
        message: "This release tag was already verified and dispatched recently.",
      },
      200,
    );
  }

  const cooldownKey = `cooldown:${appId}`;
  const cooldownState = await isKeyActive(cooldownMap, env.RELEASE_NOTIFY_KV, cooldownKey, nowMs);
  if (cooldownState.active) {
    return jsonResponse(
      {
        ok: false,
        status: "rate_limited",
        app_id: appId,
        error: "An update check for this app was already dispatched recently.",
        retry_after_seconds: cooldownState.retryAfterSeconds,
      },
      429,
      { "Retry-After": String(cooldownState.retryAfterSeconds) },
    );
  }

  const throttle = checkRequestThrottle(appId, nowMs, maxRequests, requestWindowSeconds);
  if (!throttle.allowed) {
    return jsonResponse(
      {
        ok: false,
        status: "rate_limited",
        app_id: appId,
        error: "Too many notifications for this app in a short period.",
        retry_after_seconds: throttle.retryAfterSeconds,
      },
      429,
      { "Retry-After": String(throttle.retryAfterSeconds) },
    );
  }

  // 3. Independently verify the release against GitHub's public API
  const [owner, repoName] = registeredRepo.split("/");
  const releaseApiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/releases/tags/${encodeURIComponent(tag)}`;
  const ghReadHeaders: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "flatport-release-notify/1.0",
  };
  const ghReadToken = env.GITHUB_API_TOKEN?.trim() || env.GITHUB_DISPATCH_TOKEN?.trim();
  if (ghReadToken) {
    ghReadHeaders.Authorization = `Bearer ${ghReadToken}`;
  }

  let releaseResp: Response;
  try {
    releaseResp = await fetchFn(releaseApiUrl, { headers: ghReadHeaders });
  } catch {
    return jsonResponse(
      {
        ok: false,
        status: "upstream_error",
        error: "Failed to contact GitHub API to verify release.",
      },
      502,
    );
  }

  if (releaseResp.status === 404) {
    return jsonResponse(
      {
        ok: false,
        status: "release_not_found",
        app_id: appId,
        repo: registeredRepo,
        tag,
        error: "GitHub release for the specified tag was not found.",
      },
      404,
    );
  }

  if (!releaseResp.ok) {
    return jsonResponse(
      {
        ok: false,
        status: "upstream_error",
        error: `GitHub release lookup failed with HTTP ${releaseResp.status}.`,
      },
      502,
    );
  }

  let releaseData: GitHubReleaseResponse;
  try {
    releaseData = (await releaseResp.json()) as GitHubReleaseResponse;
  } catch {
    return jsonResponse(
      { ok: false, status: "upstream_error", error: "Invalid JSON from GitHub release API." },
      502,
    );
  }

  if (releaseData.draft === true) {
    return jsonResponse(
      {
        ok: false,
        status: "draft_release",
        app_id: appId,
        repo: registeredRepo,
        tag,
        error: "Draft releases are ignored; publish the release first.",
      },
      409,
    );
  }

  const verifiedTag = releaseData.tag_name?.trim() || tag;
  const candidateVersion = extractVersionFromTag(verifiedTag);
  const currentVersion = getCatalogCurrentVersion(catalogApp);

  if (currentVersion && compareVersions(candidateVersion, currentVersion) <= 0) {
    return jsonResponse(
      {
        ok: true,
        status: "not_newer",
        app_id: appId,
        repo: registeredRepo,
        tag: verifiedTag,
        current_version: currentVersion,
        candidate_version: candidateVersion,
        message: "Release is not newer than the currently listed Flatport catalog version.",
      },
      200,
    );
  }

  // 4. Dispatch upstream-release-check.yml on flatport/catalog using Flatport's secret token
  const dispatchToken = env.GITHUB_DISPATCH_TOKEN?.trim();
  if (!dispatchToken) {
    return jsonResponse(
      {
        ok: false,
        status: "dispatch_unconfigured",
        error: "GITHUB_DISPATCH_TOKEN is not configured on the Worker.",
      },
      503,
    );
  }

  const dispatchRepo = env.DISPATCH_REPO?.trim() || DEFAULT_DISPATCH_REPO;
  const dispatchWorkflow = env.DISPATCH_WORKFLOW?.trim() || DEFAULT_DISPATCH_WORKFLOW;
  const dispatchRef = env.DISPATCH_REF?.trim() || DEFAULT_DISPATCH_REF;
  const [dispatchOwner, dispatchRepoName] = dispatchRepo.split("/");
  const dispatchUrl = `https://api.github.com/repos/${encodeURIComponent(dispatchOwner)}/${encodeURIComponent(dispatchRepoName)}/actions/workflows/${encodeURIComponent(dispatchWorkflow)}/dispatches`;

  let dispatchResp: Response;
  try {
    dispatchResp = await fetchFn(dispatchUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${dispatchToken}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "flatport-release-notify/1.0",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ref: dispatchRef,
        inputs: {
          app_id: appId,
          tag: verifiedTag,
        },
      }),
    });
  } catch {
    return jsonResponse(
      {
        ok: false,
        status: "dispatch_failed",
        error: "Network error while dispatching Flatport update workflow.",
      },
      502,
    );
  }

  if (!dispatchResp.ok) {
    return jsonResponse(
      {
        ok: false,
        status: "dispatch_failed",
        error: `GitHub workflow dispatch failed with HTTP ${dispatchResp.status}.`,
      },
      502,
    );
  }

  await Promise.all([
    markKeyActive(dedupeMap, env.RELEASE_NOTIFY_KV, dedupeKey, dedupeSeconds, nowMs),
    markKeyActive(cooldownMap, env.RELEASE_NOTIFY_KV, cooldownKey, cooldownSeconds, nowMs),
  ]);

  return jsonResponse(
    {
      ok: true,
      status: "dispatched",
      app_id: appId,
      repo: registeredRepo,
      tag: verifiedTag,
      current_version: currentVersion,
      candidate_version: candidateVersion,
    },
    202,
  );
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env);
  },
};

export default worker;
