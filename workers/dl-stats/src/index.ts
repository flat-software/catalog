/**
 * Flatport Download & Privacy-Preserving Telemetry Worker (`dl.flatport.org`).
 *
 * Serves the OSTree Flatpak repository directly from R2 with proper HTTP Range,
 * conditional caching (ETag/304), and Cache-Control headers, while recording
 * aggregate install/update counts into Cloudflare Workers Analytics Engine.
 *
 * Privacy guarantee:
 * - Zero PII: never reads, logs, hashes, or stores IP addresses, User-Agents,
 *   or cookies.
 * - Analytics Engine data points contain only:
 *     blobs:   [app_id, arch, kind, country]
 *     doubles: [1]
 *     indexes: [app_id]
 */

export type TelemetryKind = "install" | "update" | "commit";

export interface ParsedTelemetryEvent {
  kind: TelemetryKind;
  commit: string;
}

export interface CommitMapEntry {
  app_id: string;
  arch: string;
  branch: string;
}

export interface CommitMapDocument {
  generated_at?: string;
  commits?: Record<string, CommitMapEntry>;
}

export interface AppTotalsEntry {
  installs_30d: number;
  updates_30d: number;
  installs_total: number;
  updates_total: number;
}

export interface StatsTotalsDocument {
  generated_at: string;
  window_days: number;
  apps: Record<string, AppTotalsEntry>;
}

export interface R2HttpMetadata {
  contentType?: string;
  contentLanguage?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
  cacheExpiry?: Date;
}

export type R2RangeSpec =
  | { offset: number; length?: number }
  | { suffix: number };

export interface R2ObjectLike {
  key: string;
  size: number;
  etag: string;
  httpEtag: string;
  uploaded?: Date;
  httpMetadata?: R2HttpMetadata;
  range?: R2RangeSpec;
  writeHttpMetadata(headers: Headers): void;
}

export interface R2ObjectBodyLike extends R2ObjectLike {
  body: ReadableStream<Uint8Array>;
  text(): Promise<string>;
  json<T = unknown>(): Promise<T>;
}

export interface R2BucketLike {
  head(key: string): Promise<R2ObjectLike | null>;
  get(
    key: string,
    options?: {
      range?: R2RangeSpec | Headers;
      onlyIf?: Headers;
    },
  ): Promise<R2ObjectBodyLike | R2ObjectLike | null>;
  put(
    key: string,
    value: string | ArrayBuffer | ReadableStream<Uint8Array>,
    options?: {
      httpMetadata?: R2HttpMetadata;
    },
  ): Promise<R2ObjectLike | null>;
}

export interface AnalyticsEngineDatasetLike {
  writeDataPoint(event?: {
    blobs?: Array<string | ArrayBuffer | null>;
    doubles?: number[];
    indexes?: Array<string | ArrayBuffer | null>;
  }): void;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export interface WorkerScheduledEvent {
  cron: string;
  scheduledTime: number;
}

export interface IncomingCfProperties {
  asn?: number;
  country?: string;
}

export type IncomingRequest = Request & {
  cf?: IncomingCfProperties;
};

export interface Env {
  R2_CATALOG: R2BucketLike;
  FLATPORT_STATS?: AnalyticsEngineDatasetLike;
  CF_ACCOUNT_ID?: string;
  CF_ANALYTICS_API_TOKEN?: string;
}

const COMMIT_MAP_KEY = "repo/flatport-commit-map.json";
const TOTALS_KEY = "stats/totals.json";
const ANALYTICS_DATASET = "flatport_downloads";
const COMMIT_MAP_TTL_MS = 5 * 60 * 1000;
const COMMIT_MAP_NEGATIVE_TTL_MS = 30 * 1000;
const WINDOW_DAYS = 30;

/**
 * Known cloud, CI, and hosting provider ASNs excluded from download counts
 * to prevent automated mirrors, CI runners, and scrapers from skewing stats.
 */
export const EXCLUDED_CLOUD_CI_ASNS: ReadonlySet<number> = new Set([
  16509, // Amazon AWS
  14618, // Amazon AWS
  15169, // Google
  396982, // Google Cloud
  8075, // Microsoft Azure / GitHub Actions
  36459, // GitHub
  14061, // DigitalOcean
  24940, // Hetzner
  16276, // OVHcloud
  63949, // Linode / Akamai Cloud
  20473, // Vultr / Choopa
  31898, // Oracle Cloud
  13335, // Cloudflare
  54113, // Fastly
  12876, // Scaleway
  45102, // Alibaba Cloud
  37963, // Alibaba Cloud
  132203, // Tencent Cloud
  45090, // Tencent Cloud
  9009, // M247
  60781, // LeaseWeb
]);

const OSTREE_B64_RE = /^[A-Za-z0-9+_]{43}$/;
const HEX64_RE = /^[0-9a-fA-F]{64}$/;
const DELTA_SUPERBLOCK_RE = /^\/repo\/deltas\/([^/]+)\/([^/]+)\/superblock$/;
const COMMIT_OBJECT_RE = /^\/repo\/objects\/([0-9a-fA-F]{2})\/([0-9a-fA-F]{62})\.commit$/;

/**
 * Decode OSTree's modified base64 32-byte checksum (43 chars, `_` instead of `/`,
 * trailing `=` omitted) into a 64-character lowercase hex SHA-256 string.
 */
export function decodeOstreeDeltaB64ToHex(b64: string): string | null {
  if (!OSTREE_B64_RE.test(b64)) {
    return null;
  }
  const standardB64 = `${b64.replaceAll("_", "/")}=`;
  let binary: string;
  try {
    binary = atob(standardB64);
  } catch {
    return null;
  }
  if (binary.length !== 32) {
    return null;
  }
  let hex = "";
  for (let i = 0; i < 32; i++) {
    hex += binary.charCodeAt(i).toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Encode a 64-character hex SHA-256 commit checksum into OSTree's 43-character
 * modified base64 representation (`/` replaced by `_`, trailing `=` stripped).
 */
export function encodeHexToOstreeDeltaB64(hex: string): string | null {
  if (!HEX64_RE.test(hex)) {
    return null;
  }
  let binary = "";
  for (let i = 0; i < 64; i += 2) {
    binary += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
  }
  return btoa(binary).replace(/=+$/, "").replaceAll("/", "_");
}

function safeDecodeSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/**
 * Classify an OSTree HTTP pathname for download telemetry.
 *
 * - `/repo/deltas/<2chars>/<41chars>/superblock`
 *     -> fresh install static delta (`kind = "install"`, target = `<2chars><41chars>`)
 * - `/repo/deltas/<2chars>/<41chars_from>-<43chars_to>/superblock`
 *     -> incremental update static delta (`kind = "update"`, target = `<43chars_to>`)
 * - `/repo/objects/<2hex>/<62hex>.commit`
 *     -> non-delta fallback commit pull (`kind = "commit"`)
 */
export function parseOstreeTelemetryPath(pathname: string): ParsedTelemetryEvent | null {
  const deltaMatch = DELTA_SUPERBLOCK_RE.exec(pathname);
  if (deltaMatch) {
    const dir1 = safeDecodeSegment(deltaMatch[1]);
    const rest = safeDecodeSegment(deltaMatch[2]);
    if (!dir1 || !rest || dir1.length !== 2) {
      return null;
    }
    const dashIndex = rest.indexOf("-");
    if (dashIndex === -1) {
      const commit = decodeOstreeDeltaB64ToHex(`${dir1}${rest}`);
      return commit ? { kind: "install", commit } : null;
    }
    const fromPart = rest.slice(0, dashIndex);
    const toPart = rest.slice(dashIndex + 1);
    if (toPart.includes("-")) {
      return null;
    }
    const fromCommit = decodeOstreeDeltaB64ToHex(`${dir1}${fromPart}`);
    const toCommit = decodeOstreeDeltaB64ToHex(toPart);
    if (!fromCommit || !toCommit) {
      return null;
    }
    return { kind: "update", commit: toCommit };
  }

  const commitMatch = COMMIT_OBJECT_RE.exec(pathname);
  if (commitMatch) {
    return {
      kind: "commit",
      commit: `${commitMatch[1]}${commitMatch[2]}`.toLowerCase(),
    };
  }

  return null;
}

export function cacheControlForPath(pathname: string): string {
  if (
    pathname.startsWith("/repo/objects/") ||
    pathname.startsWith("/repo/deltas/") ||
    pathname.startsWith("/provenance/commits/") ||
    pathname.startsWith("/media/")
  ) {
    return "public, max-age=31536000, immutable";
  }
  if (
    pathname === "/repo/summary" ||
    pathname === "/repo/summary.sig" ||
    pathname === "/repo/summary.idx" ||
    pathname === "/repo/summary.idx.sig"
  ) {
    return "public, max-age=60";
  }
  if (
    pathname.startsWith("/repo/refs/") ||
    pathname.startsWith("/repo/summaries/") ||
    pathname === "/repo/config" ||
    pathname === "/repo/flatport-commit-map.json" ||
    pathname === "/stats/totals.json"
  ) {
    return "public, max-age=300";
  }
  return "public, max-age=300";
}

export type ParsedRangeResult =
  | { kind: "none" }
  | { kind: "unsatisfiable" }
  | { kind: "range"; spec: R2RangeSpec };

export function parseByteRangeHeader(header: string | null): ParsedRangeResult {
  if (!header) {
    return { kind: "none" };
  }
  const trimmed = header.trim();
  if (!trimmed.toLowerCase().startsWith("bytes=")) {
    return { kind: "none" };
  }
  const rangePart = trimmed.slice(6).trim();
  // Multiple ranges are not used by OSTree/Flatpak; fall back to full 200 response
  if (!rangePart || rangePart.includes(",")) {
    return { kind: "none" };
  }
  const match = /^(\d*)-(\d*)$/.exec(rangePart);
  if (!match) {
    return { kind: "unsatisfiable" };
  }
  const [, startStr, endStr] = match;
  if (!startStr && !endStr) {
    return { kind: "unsatisfiable" };
  }
  if (!startStr) {
    const suffix = Number(endStr);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) {
      return { kind: "unsatisfiable" };
    }
    return { kind: "range", spec: { suffix } };
  }
  const start = Number(startStr);
  if (!Number.isSafeInteger(start) || start < 0) {
    return { kind: "unsatisfiable" };
  }
  if (!endStr) {
    return { kind: "range", spec: { offset: start } };
  }
  const end = Number(endStr);
  if (!Number.isSafeInteger(end) || end < start) {
    return { kind: "unsatisfiable" };
  }
  return { kind: "range", spec: { offset: start, length: end - start + 1 } };
}

function resolveRangeBounds(
  spec: R2RangeSpec,
  totalSize: number,
): { start: number; end: number } | null {
  if (totalSize <= 0) {
    return null;
  }
  if ("suffix" in spec) {
    if (spec.suffix <= 0) return null;
    const start = Math.max(0, totalSize - spec.suffix);
    return { start, end: totalSize - 1 };
  }
  if (spec.offset >= totalSize) {
    return null;
  }
  const end =
    spec.length !== undefined
      ? Math.min(totalSize - 1, spec.offset + spec.length - 1)
      : totalSize - 1;
  if (end < spec.offset) {
    return null;
  }
  return { start: spec.offset, end };
}

function isR2ObjectBody(obj: R2ObjectLike | R2ObjectBodyLike): obj is R2ObjectBodyLike {
  return "body" in obj && obj.body !== undefined;
}

function sanitizeObjectKey(pathname: string): string | null {
  if (!pathname.startsWith("/")) {
    return null;
  }
  const rawKey = pathname.slice(1);
  if (!rawKey || rawKey.endsWith("/")) {
    return null;
  }
  const segments = rawKey.split("/");
  const decoded: string[] = [];
  for (const seg of segments) {
    if (!seg || seg === "." || seg === "..") {
      return null;
    }
    const dec = safeDecodeSegment(seg);
    if (!dec || dec === "." || dec === ".." || dec.includes("/") || dec.includes("\\")) {
      return null;
    }
    decoded.push(dec);
  }
  return decoded.join("/");
}

function fallbackContentType(pathname: string): string | null {
  const lower = pathname.toLowerCase();
  if (lower.endsWith(".json")) return "application/json; charset=utf-8";
  if (lower.endsWith(".m3u8")) return "application/vnd.apple.mpegurl";
  if (lower.endsWith(".m4s") || lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".webp")) return "image/webp";
  return null;
}

function applyCommonHeaders(
  headers: Headers,
  object: R2ObjectLike,
  pathname: string,
): void {
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", cacheControlForPath(pathname));
  if (!headers.has("content-type")) {
    const inferred = fallbackContentType(pathname);
    if (inferred) {
      headers.set("content-type", inferred);
    }
  }
  if (
    pathname === "/stats/totals.json" ||
    pathname === "/repo/flatport-commit-map.json" ||
    pathname.startsWith("/media/")
  ) {
    headers.set("access-control-allow-origin", "*");
  }
  if (pathname.startsWith("/media/")) {
    headers.set(
      "access-control-expose-headers",
      "content-length, content-range, accept-ranges",
    );
  }
}

interface CommitMapCacheState {
  commits: Record<string, CommitMapEntry>;
  expiresAt: number;
}

let commitMapCache: CommitMapCacheState | null = null;
let commitMapInFlight: Promise<Record<string, CommitMapEntry>> | null = null;

export function resetCommitMapCache(): void {
  commitMapCache = null;
  commitMapInFlight = null;
}

async function loadCommitMap(
  bucket: R2BucketLike,
  now = Date.now(),
): Promise<Record<string, CommitMapEntry>> {
  if (commitMapCache && now < commitMapCache.expiresAt) {
    return commitMapCache.commits;
  }
  if (commitMapInFlight) {
    return commitMapInFlight;
  }

  commitMapInFlight = (async () => {
    try {
      const obj = await bucket.get(COMMIT_MAP_KEY);
      if (!obj || !isR2ObjectBody(obj)) {
        commitMapCache = {
          commits: {},
          expiresAt: Date.now() + COMMIT_MAP_NEGATIVE_TTL_MS,
        };
        return commitMapCache.commits;
      }
      const doc = (await obj.json()) as CommitMapDocument;
      const commits =
        doc && typeof doc === "object" && doc.commits && typeof doc.commits === "object"
          ? doc.commits
          : {};
      commitMapCache = {
        commits,
        expiresAt: Date.now() + COMMIT_MAP_TTL_MS,
      };
      return commits;
    } catch {
      commitMapCache = {
        commits: commitMapCache?.commits ?? {},
        expiresAt: Date.now() + COMMIT_MAP_NEGATIVE_TTL_MS,
      };
      return commitMapCache.commits;
    } finally {
      commitMapInFlight = null;
    }
  })();

  return commitMapInFlight;
}

async function recordTelemetryEvent(
  env: Env,
  parsed: ParsedTelemetryEvent,
  country: string,
): Promise<void> {
  if (!env.FLATPORT_STATS) {
    return;
  }
  try {
    const commitMap = await loadCommitMap(env.R2_CATALOG);
    const entry = commitMap[parsed.commit];
    if (!entry || !entry.app_id || !entry.arch) {
      return;
    }
    env.FLATPORT_STATS.writeDataPoint({
      blobs: [entry.app_id, entry.arch, parsed.kind, country],
      doubles: [1],
      indexes: [entry.app_id],
    });
  } catch {
    // Telemetry must never fail or impact downloads
  }
}

interface AnalyticsSqlRow {
  app_id?: string;
  kind?: string;
  total?: number | string;
}

interface AnalyticsSqlResponse {
  data?: AnalyticsSqlRow[];
}

async function queryAnalyticsSql(
  accountId: string,
  apiToken: string,
  sql: string,
): Promise<AnalyticsSqlRow[]> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/analytics_engine/sql`;
  const resp = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "text/plain; charset=utf-8",
    },
    body: sql,
  });
  if (!resp.ok) {
    const detail = await resp.text();
    throw new Error(`Analytics Engine SQL error (${resp.status}): ${detail.slice(0, 300)}`);
  }
  const payload = (await resp.json()) as AnalyticsSqlResponse;
  return Array.isArray(payload.data) ? payload.data : [];
}

/**
 * Aggregate raw Analytics Engine rows into the public `stats/totals.json` schema.
 * Uses `install` / `update` delta superblock events primarily, falling back to
 * non-delta `.commit` events only for apps with zero delta events so apps with
 * static deltas are never double-counted.
 */
export function buildTotalsDocument(
  rows30d: AnalyticsSqlRow[],
  rowsAllTime: AnalyticsSqlRow[],
  generatedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
): StatsTotalsDocument {
  interface WindowCounters {
    install: number;
    update: number;
    commit: number;
  }

  const acc30d = new Map<string, WindowCounters>();
  const accAll = new Map<string, WindowCounters>();

  const accumulate = (rows: AnalyticsSqlRow[], target: Map<string, WindowCounters>) => {
    for (const row of rows) {
      const appId = typeof row.app_id === "string" ? row.app_id.trim() : "";
      const kind = typeof row.kind === "string" ? row.kind.trim() : "";
      const count = Math.max(0, Math.round(Number(row.total) || 0));
      if (!appId || count === 0) continue;
      let bucket = target.get(appId);
      if (!bucket) {
        bucket = { install: 0, update: 0, commit: 0 };
        target.set(appId, bucket);
      }
      if (kind === "install") {
        bucket.install += count;
      } else if (kind === "update") {
        bucket.update += count;
      } else if (kind === "commit") {
        bucket.commit += count;
      }
    }
  };

  accumulate(rows30d, acc30d);
  accumulate(rowsAllTime, accAll);

  const allAppIds = [...new Set([...acc30d.keys(), ...accAll.keys()])].sort();
  const apps: Record<string, AppTotalsEntry> = {};

  for (const appId of allAppIds) {
    const w30 = acc30d.get(appId) ?? { install: 0, update: 0, commit: 0 };
    const wAll = accAll.get(appId) ?? { install: 0, update: 0, commit: 0 };

    const installs30d =
      w30.install > 0 || w30.update > 0 ? w30.install : w30.commit;
    const updates30d = w30.update;
    const installsTotal =
      wAll.install > 0 || wAll.update > 0 ? wAll.install : wAll.commit;
    const updatesTotal = wAll.update;

    if (installs30d + updates30d + installsTotal + updatesTotal > 0) {
      apps[appId] = {
        installs_30d: installs30d,
        updates_30d: updates30d,
        installs_total: installsTotal,
        updates_total: updatesTotal,
      };
    }
  }

  return {
    generated_at: generatedAt,
    window_days: WINDOW_DAYS,
    apps,
  };
}

export async function refreshTotalsInR2(env: Env): Promise<StatsTotalsDocument | null> {
  const accountId = env.CF_ACCOUNT_ID?.trim();
  const apiToken = env.CF_ANALYTICS_API_TOKEN?.trim();
  if (!accountId || !apiToken) {
    console.warn(
      "[flatport-dl-stats] Skipping scheduled aggregation: CF_ACCOUNT_ID or CF_ANALYTICS_API_TOKEN is not configured.",
    );
    return null;
  }

  const sql30d = `
    SELECT
      blob1 AS app_id,
      blob3 AS kind,
      SUM(_sample_interval * double1) AS total
    FROM ${ANALYTICS_DATASET}
    WHERE timestamp >= NOW() - INTERVAL '${WINDOW_DAYS}' DAY
    GROUP BY app_id, kind
  `;
  const sqlAll = `
    SELECT
      blob1 AS app_id,
      blob3 AS kind,
      SUM(_sample_interval * double1) AS total
    FROM ${ANALYTICS_DATASET}
    GROUP BY app_id, kind
  `;

  const [rows30d, rowsAll] = await Promise.all([
    queryAnalyticsSql(accountId, apiToken, sql30d),
    queryAnalyticsSql(accountId, apiToken, sqlAll),
  ]);

  const doc = buildTotalsDocument(rows30d, rowsAll);
  await env.R2_CATALOG.put(TOTALS_KEY, `${JSON.stringify(doc, null, 2)}\n`, {
    httpMetadata: {
      contentType: "application/json; charset=utf-8",
      cacheControl: "public, max-age=300",
    },
  });
  return doc;
}

const worker = {
  async fetch(
    request: IncomingRequest,
    env: Env,
    ctx: WorkerExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "OPTIONS" && url.pathname.startsWith("/media/")) {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, HEAD, OPTIONS",
          "access-control-allow-headers": "Range",
          "access-control-max-age": "86400",
        },
      });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { Allow: "GET, HEAD, OPTIONS" },
      });
    }

    const key = sanitizeObjectKey(url.pathname);
    if (!key) {
      return new Response("Not Found", { status: 404 });
    }

    if (request.method === "HEAD") {
      const head = await env.R2_CATALOG.head(key);
      if (!head) {
        return new Response("Not Found", { status: 404 });
      }
      const headers = new Headers();
      applyCommonHeaders(headers, head, url.pathname);
      headers.set("content-length", String(head.size));
      return new Response(null, { status: 200, headers });
    }

    const rangeResult = parseByteRangeHeader(request.headers.get("range"));
    if (rangeResult.kind === "unsatisfiable") {
      const head = await env.R2_CATALOG.head(key);
      if (!head) {
        return new Response("Not Found", { status: 404 });
      }
      return new Response("Range Not Satisfiable", {
        status: 416,
        headers: {
          "content-range": `bytes */${head.size}`,
          "accept-ranges": "bytes",
        },
      });
    }

    const getOptions: { range?: R2RangeSpec; onlyIf?: Headers } = {
      onlyIf: request.headers,
    };
    if (rangeResult.kind === "range") {
      getOptions.range = rangeResult.spec;
    }

    const object = await env.R2_CATALOG.get(key, getOptions);
    if (!object) {
      return new Response("Not Found", { status: 404 });
    }

    const headers = new Headers();
    applyCommonHeaders(headers, object, url.pathname);

    if (!isR2ObjectBody(object)) {
      return new Response(null, { status: 304, headers });
    }

    if (rangeResult.kind === "range") {
      const bounds = resolveRangeBounds(rangeResult.spec, object.size);
      if (!bounds) {
        return new Response("Range Not Satisfiable", {
          status: 416,
          headers: {
            "content-range": `bytes */${object.size}`,
            "accept-ranges": "bytes",
          },
        });
      }
      headers.set("content-range", `bytes ${bounds.start}-${bounds.end}/${object.size}`);
      headers.set("content-length", String(bounds.end - bounds.start + 1));
      return new Response(object.body, { status: 206, headers });
    }

    headers.set("content-length", String(object.size));

    const parsedEvent = parseOstreeTelemetryPath(url.pathname);
    if (parsedEvent) {
      const asn = request.cf?.asn;
      if (typeof asn !== "number" || !EXCLUDED_CLOUD_CI_ASNS.has(asn)) {
        const rawCountry = request.cf?.country;
        const country =
          typeof rawCountry === "string" && rawCountry.length === 2
            ? rawCountry.toUpperCase()
            : "XX";
        ctx.waitUntil(recordTelemetryEvent(env, parsedEvent, country));
      }
    }

    return new Response(object.body, { status: 200, headers });
  },

  async scheduled(
    _event: WorkerScheduledEvent,
    env: Env,
    ctx: WorkerExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(refreshTotalsInR2(env));
  },
};

export default worker;
