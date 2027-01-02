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

import { asc, eq, max, sql } from "drizzle-orm";
import { drizzle, type AnyD1Database } from "drizzle-orm/d1";
import { dailyStats, rollupWatermarks } from "./db/schema.ts";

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

export interface DailyAppCounts {
  installs: number;
  updates: number;
}

export interface DailyStatsDocument {
  day: string;
  window_start: string;
  window_end: string;
  finalized: boolean;
  generated_at: string;
  apps: Record<string, DailyAppCounts>;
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

export interface R2ListResultLike {
  objects: Array<{ key: string }>;
  truncated: boolean;
  cursor?: string;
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
  list?(options?: {
    prefix?: string;
    cursor?: string;
    limit?: number;
  }): Promise<R2ListResultLike>;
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
  STATS_DB?: AnyD1Database;
  CF_ACCOUNT_ID?: string;
  CF_ANALYTICS_API_TOKEN?: string;
}

const COMMIT_MAP_KEY = "repo/flatport-commit-map.json";
const TOTALS_KEY = "stats/totals.json";
const DAILY_PREFIX = "stats/daily/";
const ANALYTICS_DATASET = "flatport_downloads";
const COMMIT_MAP_TTL_MS = 5 * 60 * 1000;
const COMMIT_MAP_NEGATIVE_TTL_MS = 30 * 1000;
const WINDOW_DAYS = 30;
const DEFAULT_BACKFILL_DAYS = 7;
const MAX_ANALYTICS_RETENTION_DAYS = 89;
const FINALIZATION_GRACE_MS = 5 * 60 * 1000;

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
  // Detached GPG signatures (.commitmeta) and static-delta superblocks (which
  // embed commitmeta) change on signing-key rotation and must never be cached
  // as immutable for a year. Bulk delta part chunks (/0, /1, ...) stay immutable.
  if (pathname.endsWith(".commitmeta") || pathname.endsWith("/superblock")) {
    return "public, max-age=600";
  }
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
    pathname.startsWith("/stats/daily/") ||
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

function formatUtcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addUtcDays(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return formatUtcDay(d);
}

function toSqlTimestamp(iso: string): string {
  return iso.replace("T", " ").replace(/\.\d+Z$/, "").replace(/Z$/, "");
}

/**
 * Compute exact UTC day windows `[window_start, window_end)` that need rollup
 * from Analytics Engine, picking up cleanly right after `lastFinalizedDay`.
 */
export function computeDaysToRollup(
  now: Date,
  lastFinalizedDay: string | null,
): Array<{ day: string; windowStart: string; windowEnd: string; finalized: boolean }> {
  const today = formatUtcDay(now);
  const earliestAllowed = addUtcDays(today, -MAX_ANALYTICS_RETENTION_DAYS);

  let startDay: string;
  if (lastFinalizedDay && /^\d{4}-\d{2}-\d{2}$/.test(lastFinalizedDay)) {
    startDay = addUtcDays(lastFinalizedDay, 1);
  } else {
    startDay = addUtcDays(today, -(DEFAULT_BACKFILL_DAYS - 1));
  }
  if (startDay < earliestAllowed) {
    startDay = earliestAllowed;
  }
  if (startDay > today) {
    startDay = today;
  }

  const nowIso = now.toISOString().replace(/\.\d{3}Z$/, "Z");
  const windows: Array<{
    day: string;
    windowStart: string;
    windowEnd: string;
    finalized: boolean;
  }> = [];

  for (let d = startDay; d <= today; d = addUtcDays(d, 1)) {
    const nextDay = addUtcDays(d, 1);
    const dayEndMs = Date.parse(`${nextDay}T00:00:00Z`);
    const isPastDay = d < today;
    const finalized = isPastDay && now.getTime() >= dayEndMs + FINALIZATION_GRACE_MS;
    windows.push({
      day: d,
      windowStart: `${d}T00:00:00Z`,
      windowEnd: isPastDay ? `${nextDay}T00:00:00Z` : nowIso,
      finalized,
    });
  }
  return windows;
}

/**
 * Convert raw Analytics Engine SQL rows for a single UTC day window into a
 * normalized `DailyStatsDocument` (uses static delta events primarily, falling
 * back to `.commit` only when an app has zero delta events).
 */
export function buildDailyStatsDocument(
  day: string,
  windowStart: string,
  windowEnd: string,
  finalized: boolean,
  rows: AnalyticsSqlRow[],
  generatedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
): DailyStatsDocument {
  const acc = new Map<string, { install: number; update: number; commit: number }>();
  for (const row of rows) {
    const appId = typeof row.app_id === "string" ? row.app_id.trim() : "";
    const kind = typeof row.kind === "string" ? row.kind.trim() : "";
    const count = Math.max(0, Math.round(Number(row.total) || 0));
    if (!appId || count === 0) continue;
    let bucket = acc.get(appId);
    if (!bucket) {
      bucket = { install: 0, update: 0, commit: 0 };
      acc.set(appId, bucket);
    }
    if (kind === "install") bucket.install += count;
    else if (kind === "update") bucket.update += count;
    else if (kind === "commit") bucket.commit += count;
  }

  const apps: Record<string, DailyAppCounts> = {};
  for (const appId of [...acc.keys()].sort()) {
    const c = acc.get(appId)!;
    const installs = c.install > 0 || c.update > 0 ? c.install : c.commit;
    const updates = c.update;
    if (installs + updates > 0) {
      apps[appId] = { installs, updates };
    }
  }

  return {
    day,
    window_start: windowStart,
    window_end: windowEnd,
    finalized,
    generated_at: generatedAt,
    apps,
  };
}

/**
 * Aggregate durable daily snapshots into `stats/totals.json` (both 30-day rolling
 * and true permanent all-time totals).
 */
export function buildTotalsFromDailyDocs(
  dailyDocs: DailyStatsDocument[],
  now = new Date(),
): StatsTotalsDocument {
  const generatedAt = now.toISOString().replace(/\.\d{3}Z$/, "Z");
  const today = formatUtcDay(now);
  const cutoff30d = addUtcDays(today, -(WINDOW_DAYS - 1));
  const totals = new Map<string, AppTotalsEntry>();

  for (const doc of dailyDocs) {
    const in30d = doc.day >= cutoff30d && doc.day <= today;
    for (const [appId, counts] of Object.entries(doc.apps || {})) {
      const installs = Math.max(0, Math.round(Number(counts.installs) || 0));
      const updates = Math.max(0, Math.round(Number(counts.updates) || 0));
      if (installs + updates === 0) continue;
      let entry = totals.get(appId);
      if (!entry) {
        entry = {
          installs_30d: 0,
          updates_30d: 0,
          installs_total: 0,
          updates_total: 0,
        };
        totals.set(appId, entry);
      }
      entry.installs_total += installs;
      entry.updates_total += updates;
      if (in30d) {
        entry.installs_30d += installs;
        entry.updates_30d += updates;
      }
    }
  }

  const apps: Record<string, AppTotalsEntry> = {};
  for (const appId of [...totals.keys()].sort()) {
    apps[appId] = totals.get(appId)!;
  }

  return {
    generated_at: generatedAt,
    window_days: WINDOW_DAYS,
    apps,
  };
}

async function getLastFinalizedDay(
  env: Env,
): Promise<string | null> {
  if (env.STATS_DB) {
    const db = drizzle(env.STATS_DB);
    const [row] = await db
      .select({ lastDay: max(rollupWatermarks.day) })
      .from(rollupWatermarks)
      .where(eq(rollupWatermarks.finalized, 1));
    if (row?.lastDay) {
      return row.lastDay;
    }
  }

  if (env.R2_CATALOG.list) {
    let cursor: string | undefined;
    let latestDay: string | null = null;
    do {
      const page = await env.R2_CATALOG.list({ prefix: DAILY_PREFIX, cursor });
      for (const obj of page.objects) {
        const m = /^stats\/daily\/(\d{4}-\d{2}-\d{2})\.json$/.exec(obj.key);
        if (m && (!latestDay || m[1] > latestDay)) {
          latestDay = m[1];
        }
      }
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);

    if (latestDay) {
      const obj = await env.R2_CATALOG.get(`${DAILY_PREFIX}${latestDay}.json`);
      if (obj && isR2ObjectBody(obj)) {
        const parsed = (await obj.json()) as Partial<DailyStatsDocument>;
        if (parsed.finalized) {
          return latestDay;
        }
        return addUtcDays(latestDay, -1);
      }
    }
  }
  return null;
}

async function persistDailyToD1(
  d1: AnyD1Database,
  doc: DailyStatsDocument,
): Promise<void> {
  const db = drizzle(d1);
  type BatchQuery = Parameters<typeof db.batch>[0][number];
  const queries: BatchQuery[] = [];

  for (const [appId, counts] of Object.entries(doc.apps)) {
    queries.push(
      db
        .insert(dailyStats)
        .values({
          day: doc.day,
          appId,
          installs: counts.installs,
          updates: counts.updates,
          windowStart: doc.window_start,
          windowEnd: doc.window_end,
          updatedAt: doc.generated_at,
        })
        .onConflictDoUpdate({
          target: [dailyStats.day, dailyStats.appId],
          set: {
            installs: counts.installs,
            updates: counts.updates,
            windowStart: doc.window_start,
            windowEnd: doc.window_end,
            updatedAt: doc.generated_at,
          },
        }),
    );
  }

  queries.push(
    db
      .insert(rollupWatermarks)
      .values({
        day: doc.day,
        windowStart: doc.window_start,
        windowEnd: doc.window_end,
        finalized: doc.finalized ? 1 : 0,
        updatedAt: doc.generated_at,
      })
      .onConflictDoUpdate({
        target: rollupWatermarks.day,
        set: {
          windowStart: doc.window_start,
          windowEnd: doc.window_end,
          finalized: doc.finalized ? 1 : 0,
          updatedAt: doc.generated_at,
        },
      }),
  );

  await db.batch(queries as [BatchQuery, ...BatchQuery[]]);
}

async function queryTotalsFromD1(
  d1: AnyD1Database,
  now: Date,
): Promise<StatsTotalsDocument> {
  const generatedAt = now.toISOString().replace(/\.\d{3}Z$/, "Z");
  const today = formatUtcDay(now);
  const cutoff30d = addUtcDays(today, -(WINDOW_DAYS - 1));
  const db = drizzle(d1);

  const results = await db
    .select({
      appId: dailyStats.appId,
      installs30d: sql<number>`coalesce(sum(case when ${dailyStats.day} >= ${cutoff30d} then ${dailyStats.installs} else 0 end), 0)`,
      updates30d: sql<number>`coalesce(sum(case when ${dailyStats.day} >= ${cutoff30d} then ${dailyStats.updates} else 0 end), 0)`,
      installsTotal: sql<number>`coalesce(sum(${dailyStats.installs}), 0)`,
      updatesTotal: sql<number>`coalesce(sum(${dailyStats.updates}), 0)`,
    })
    .from(dailyStats)
    .groupBy(dailyStats.appId)
    .orderBy(asc(dailyStats.appId));

  const apps: Record<string, AppTotalsEntry> = {};
  for (const row of results) {
    const installs30d = Math.max(0, Math.round(Number(row.installs30d) || 0));
    const updates30d = Math.max(0, Math.round(Number(row.updates30d) || 0));
    const installsTotal = Math.max(0, Math.round(Number(row.installsTotal) || 0));
    const updatesTotal = Math.max(0, Math.round(Number(row.updatesTotal) || 0));
    if (installs30d + updates30d + installsTotal + updatesTotal > 0) {
      apps[row.appId] = {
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

async function loadAllDailyDocsFromR2(
  bucket: R2BucketLike,
): Promise<DailyStatsDocument[]> {
  if (!bucket.list) return [];
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix: DAILY_PREFIX, cursor });
    for (const obj of page.objects) {
      if (/^stats\/daily\/\d{4}-\d{2}-\d{2}\.json$/.test(obj.key)) {
        keys.push(obj.key);
      }
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);

  const docs: DailyStatsDocument[] = [];
  for (const key of keys.sort()) {
    const obj = await bucket.get(key);
    if (obj && isR2ObjectBody(obj)) {
      docs.push((await obj.json()) as DailyStatsDocument);
    }
  }
  return docs;
}

export async function refreshTotalsInR2(
  env: Env,
  now = new Date(),
  sqlQueryFn: (
    accountId: string,
    apiToken: string,
    sql: string,
  ) => Promise<AnalyticsSqlRow[]> = queryAnalyticsSql,
): Promise<StatsTotalsDocument | null> {
  const accountId = env.CF_ACCOUNT_ID?.trim();
  const apiToken = env.CF_ANALYTICS_API_TOKEN?.trim();
  if (!accountId || !apiToken) {
    console.warn(
      "[flatport-dl-stats] Skipping scheduled aggregation: CF_ACCOUNT_ID or CF_ANALYTICS_API_TOKEN is not configured.",
    );
    return null;
  }

  const lastFinalizedDay = await getLastFinalizedDay(env);
  const windows = computeDaysToRollup(now, lastFinalizedDay);
  const generatedAt = now.toISOString().replace(/\.\d{3}Z$/, "Z");

  for (const w of windows) {
    const sqlDay = `
      SELECT
        blob1 AS app_id,
        blob3 AS kind,
        SUM(_sample_interval * double1) AS total
      FROM ${ANALYTICS_DATASET}
      WHERE timestamp >= toDateTime('${toSqlTimestamp(w.windowStart)}')
        AND timestamp < toDateTime('${toSqlTimestamp(w.windowEnd)}')
      GROUP BY app_id, kind
    `;
    const rows = await sqlQueryFn(accountId, apiToken, sqlDay);
    const dailyDoc = buildDailyStatsDocument(
      w.day,
      w.windowStart,
      w.windowEnd,
      w.finalized,
      rows,
      generatedAt,
    );

    if (env.STATS_DB) {
      await persistDailyToD1(env.STATS_DB, dailyDoc);
    }

    await env.R2_CATALOG.put(
      `${DAILY_PREFIX}${w.day}.json`,
      `${JSON.stringify(dailyDoc, null, 2)}\n`,
      {
        httpMetadata: {
          contentType: "application/json; charset=utf-8",
          cacheControl: w.finalized
            ? "public, max-age=86400"
            : "public, max-age=300",
        },
      },
    );
  }

  let totalsDoc: StatsTotalsDocument;
  if (env.STATS_DB) {
    totalsDoc = await queryTotalsFromD1(env.STATS_DB, now);
  } else {
    const dailyDocs = await loadAllDailyDocsFromR2(env.R2_CATALOG);
    totalsDoc = buildTotalsFromDailyDocs(dailyDocs, now);
  }

  await env.R2_CATALOG.put(TOTALS_KEY, `${JSON.stringify(totalsDoc, null, 2)}\n`, {
    httpMetadata: {
      contentType: "application/json; charset=utf-8",
      cacheControl: "public, max-age=300",
    },
  });
  return totalsDoc;
}

interface EdgeCacheLike {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

function getEdgeCache(): EdgeCacheLike | null {
  const g = globalThis as { caches?: { default?: EdgeCacheLike } };
  return g.caches?.default ?? null;
}

function etagMatches(ifNoneMatch: string | null, etag: string | null): boolean {
  if (!ifNoneMatch || !etag) return false;
  const trimmed = ifNoneMatch.trim();
  if (trimmed === "*") return true;
  const normalize = (v: string) => v.trim().replace(/^W\//, "");
  const target = normalize(etag);
  return trimmed.split(",").some((part) => normalize(part) === target);
}

function maybeRecordTelemetry(
  request: IncomingRequest,
  url: URL,
  env: Env,
  ctx: WorkerExecutionContext,
): void {
  const parsedEvent = parseOstreeTelemetryPath(url.pathname);
  if (!parsedEvent) return;
  const asn = request.cf?.asn;
  if (typeof asn === "number" && EXCLUDED_CLOUD_CI_ASNS.has(asn)) return;
  const rawCountry = request.cf?.country;
  const country =
    typeof rawCountry === "string" && rawCountry.length === 2
      ? rawCountry.toUpperCase()
      : "XX";
  ctx.waitUntil(recordTelemetryEvent(env, parsedEvent, country));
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

    const edgeCache = getEdgeCache();
    // Versioned cache key for .commitmeta and /superblock invalidates pre-rotation immutable entries worldwide.
    const cacheUrl =
      url.pathname.endsWith(".commitmeta") || url.pathname.endsWith("/superblock")
        ? `${url.origin}${url.pathname}?sigver=2`
        : `${url.origin}${url.pathname}`;
    const cacheKey = new Request(cacheUrl, { method: "GET" });

    if (request.method === "HEAD") {
      if (edgeCache) {
        const cached = await edgeCache.match(cacheKey);
        if (cached) {
          const headers = new Headers(cached.headers);
          headers.set("x-flatport-cache", "HIT");
          return new Response(null, { status: 200, headers });
        }
      }
      const head = await env.R2_CATALOG.head(key);
      if (!head) {
        return new Response("Not Found", { status: 404 });
      }
      const headers = new Headers();
      applyCommonHeaders(headers, head, url.pathname);
      headers.set("content-length", String(head.size));
      headers.set("x-flatport-cache", "MISS");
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

    if (rangeResult.kind === "none" && edgeCache) {
      const cached = await edgeCache.match(cacheKey);
      if (cached) {
        const headers = new Headers(cached.headers);
        headers.set("x-flatport-cache", "HIT");
        if (etagMatches(request.headers.get("if-none-match"), headers.get("etag"))) {
          return new Response(null, { status: 304, headers });
        }
        maybeRecordTelemetry(request, url, env, ctx);
        return new Response(cached.body, { status: cached.status, headers });
      }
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
      headers.set("x-flatport-cache", "MISS");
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
      headers.set("x-flatport-cache", "BYPASS");
      return new Response(object.body, { status: 206, headers });
    }

    headers.set("content-length", String(object.size));
    headers.set("x-flatport-cache", "MISS");

    const response = new Response(object.body, { status: 200, headers });
    if (edgeCache) {
      ctx.waitUntil(edgeCache.put(cacheKey, response.clone()));
    }
    maybeRecordTelemetry(request, url, env, ctx);
    return response;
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
