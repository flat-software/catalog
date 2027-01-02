import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import test from "node:test";
import type { AnyD1Database } from "drizzle-orm/d1";
import worker, {
  buildDailyStatsDocument,
  buildTotalsDocument,
  buildTotalsFromDailyDocs,
  cacheControlForPath,
  computeDaysToRollup,
  decodeOstreeDeltaB64ToHex,
  encodeHexToOstreeDeltaB64,
  parseByteRangeHeader,
  parseOstreeTelemetryPath,
  refreshTotalsInR2,
  resetCommitMapCache,
  type Env,
  type IncomingRequest,
  type R2BucketLike,
  type R2ObjectBodyLike,
  type R2ObjectLike,
  type R2RangeSpec,
} from "./index.ts";

// Commit hex containing bytes that produce `/` (mapped to `_`) and `+` in base64
const COMMIT_A = "ffefdfcfbfaf9f8f7f6f5f4f3f2f1f0fefdfcfbfaf9f8f7f6f5f4f3f2f1f0fef";
const COMMIT_B = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";

test("OSTree modified base64 round-trip handles `_` for `/` and `+`", () => {
  const b64A = encodeHexToOstreeDeltaB64(COMMIT_A);
  if (!b64A) assert.fail("expected non-null encoded COMMIT_A");
  assert.equal(b64A.length, 43);
  assert.ok(!b64A.includes("/"), "OSTree delta base64 must replace `/` with `_`");
  assert.ok(!b64A.includes("="), "OSTree delta base64 must strip `=` padding");
  assert.ok(b64A.includes("_"), "test vector should exercise `_` substitution");
  assert.equal(decodeOstreeDeltaB64ToHex(b64A), COMMIT_A);

  const b64B = encodeHexToOstreeDeltaB64(COMMIT_B);
  if (!b64B) assert.fail("expected non-null encoded COMMIT_B");
  assert.equal(decodeOstreeDeltaB64ToHex(b64B), COMMIT_B);

  // Reject invalid lengths / characters
  assert.equal(decodeOstreeDeltaB64ToHex("short"), null);
  assert.equal(decodeOstreeDeltaB64ToHex(b64A.replace("_", "/")), null);
});

test("parseOstreeTelemetryPath detects install, update, and fallback commit pulls", () => {
  const b64From = encodeHexToOstreeDeltaB64(COMMIT_B)!;
  const b64To = encodeHexToOstreeDeltaB64(COMMIT_A)!;

  // Fresh install delta: /repo/deltas/<2chars>/<41chars>/superblock
  const installPath = `/repo/deltas/${b64To.slice(0, 2)}/${b64To.slice(2)}/superblock`;
  assert.deepEqual(parseOstreeTelemetryPath(installPath), {
    kind: "install",
    commit: COMMIT_A,
  });

  // Update delta: /repo/deltas/<2chars>/<41chars_from>-<43chars_to>/superblock
  const updatePath = `/repo/deltas/${b64From.slice(0, 2)}/${b64From.slice(2)}-${b64To}/superblock`;
  assert.deepEqual(parseOstreeTelemetryPath(updatePath), {
    kind: "update",
    commit: COMMIT_A,
  });

  // Fallback commit object: /repo/objects/<2hex>/<62hex>.commit
  const commitPath = `/repo/objects/${COMMIT_A.slice(0, 2)}/${COMMIT_A.slice(2)}.commit`;
  assert.deepEqual(parseOstreeTelemetryPath(commitPath), {
    kind: "commit",
    commit: COMMIT_A,
  });

  // Non-telemetry paths must be ignored
  assert.equal(
    parseOstreeTelemetryPath(`/repo/objects/${COMMIT_A.slice(0, 2)}/${COMMIT_A.slice(2)}.commitmeta`),
    null,
  );
  assert.equal(
    parseOstreeTelemetryPath(`/repo/deltas/${b64To.slice(0, 2)}/${b64To.slice(2)}/0`),
    null,
  );
  assert.equal(parseOstreeTelemetryPath("/repo/summary"), null);
});

test("cacheControlForPath applies immutable vs short TTL policies", () => {
  assert.equal(
    cacheControlForPath("/repo/objects/ab/1234.filez"),
    "public, max-age=31536000, immutable",
  );
  assert.equal(
    cacheControlForPath("/repo/objects/ab/1234.commitmeta"),
    "public, max-age=600",
  );
  assert.equal(
    cacheControlForPath("/repo/deltas/ab/xyz/superblock"),
    "public, max-age=600",
  );
  assert.equal(
    cacheControlForPath("/repo/deltas/ab/xyz/0"),
    "public, max-age=31536000, immutable",
  );
  assert.equal(
    cacheControlForPath("/provenance/commits/abcd.json"),
    "public, max-age=31536000, immutable",
  );
  assert.equal(
    cacheControlForPath("/media/org.test.App/trailers/abcdef1234/master.m3u8"),
    "public, max-age=31536000, immutable",
  );
  assert.equal(cacheControlForPath("/repo/summary"), "public, max-age=60");
  assert.equal(cacheControlForPath("/repo/summary.idx.sig"), "public, max-age=60");
  assert.equal(cacheControlForPath("/repo/refs/heads/app/org.test.App/x86_64/stable"), "public, max-age=300");
  assert.equal(cacheControlForPath("/stats/totals.json"), "public, max-age=300");
});

test("parseByteRangeHeader parses standard HTTP Range headers", () => {
  assert.deepEqual(parseByteRangeHeader(null), { kind: "none" });
  assert.deepEqual(parseByteRangeHeader("bytes=0-99"), {
    kind: "range",
    spec: { offset: 0, length: 100 },
  });
  assert.deepEqual(parseByteRangeHeader("bytes=100-"), {
    kind: "range",
    spec: { offset: 100 },
  });
  assert.deepEqual(parseByteRangeHeader("bytes=-64"), {
    kind: "range",
    spec: { suffix: 64 },
  });
  assert.deepEqual(parseByteRangeHeader("bytes=50-10"), { kind: "unsatisfiable" });
});

test("buildTotalsDocument aggregates installs/updates and falls back to commits only when no deltas", () => {
  const doc = buildTotalsDocument(
    [
      { app_id: "org.flatport.Alpha", kind: "install", total: "12" },
      { app_id: "org.flatport.Alpha", kind: "update", total: 5 },
      { app_id: "org.flatport.Alpha", kind: "commit", total: 17 },
      { app_id: "org.flatport.NoDelta", kind: "commit", total: 4 },
    ],
    [
      { app_id: "org.flatport.Alpha", kind: "install", total: 100 },
      { app_id: "org.flatport.Alpha", kind: "update", total: 40 },
      { app_id: "org.flatport.NoDelta", kind: "commit", total: 9 },
    ],
    "2026-12-28T15:00:00Z",
  );

  assert.deepEqual(doc, {
    generated_at: "2026-12-28T15:00:00Z",
    window_days: 30,
    apps: {
      "org.flatport.Alpha": {
        installs_30d: 12,
        updates_30d: 5,
        installs_total: 100,
        updates_total: 40,
      },
      "org.flatport.NoDelta": {
        installs_30d: 4,
        updates_30d: 0,
        installs_total: 9,
        updates_total: 0,
      },
    },
  });
});

function createMockBucket(files: Record<string, Uint8Array>): R2BucketLike {
  const makeObject = (key: string, data: Uint8Array, slice?: Uint8Array): R2ObjectBodyLike => {
    const etag = `etag-${key}`;
    const bodyBytes = slice ?? data;
    return {
      key,
      size: data.byteLength,
      etag,
      httpEtag: `"${etag}"`,
      writeHttpMetadata(headers: Headers) {
        if (key.endsWith(".json")) {
          headers.set("content-type", "application/json");
        }
      },
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(bodyBytes);
          controller.close();
        },
      }),
      async text() {
        return new TextDecoder().decode(bodyBytes);
      },
      async json<T = unknown>() {
        return JSON.parse(new TextDecoder().decode(bodyBytes)) as T;
      },
    };
  };

  return {
    async head(key: string): Promise<R2ObjectLike | null> {
      const data = files[key];
      if (!data) return null;
      const obj = makeObject(key, data);
      return {
        key: obj.key,
        size: obj.size,
        etag: obj.etag,
        httpEtag: obj.httpEtag,
        writeHttpMetadata: obj.writeHttpMetadata,
      };
    },
    async get(key: string, options?: { range?: R2RangeSpec | Headers }): Promise<R2ObjectBodyLike | null> {
      const data = files[key];
      if (!data) return null;
      const range = options?.range;
      if (range && !(range instanceof Headers)) {
        if ("suffix" in range) {
          const start = Math.max(0, data.byteLength - range.suffix);
          return makeObject(key, data, data.subarray(start));
        }
        const end =
          range.length !== undefined
            ? Math.min(data.byteLength, range.offset + range.length)
            : data.byteLength;
        return makeObject(key, data, data.subarray(range.offset, end));
      }
      return makeObject(key, data);
    },
    async put(key: string, value: string | ArrayBuffer | ReadableStream<Uint8Array>) {
      const bytes =
        typeof value === "string"
          ? new TextEncoder().encode(value)
          : value instanceof ArrayBuffer
            ? new Uint8Array(value)
            : new Uint8Array();
      files[key] = bytes;
      return makeObject(key, bytes);
    },
    async list(options?: { prefix?: string }) {
      const prefix = options?.prefix ?? "";
      const objects = Object.keys(files)
        .filter((k) => k.startsWith(prefix))
        .sort()
        .map((key) => ({ key }));
      return { objects, truncated: false };
    },
  };
}

test("worker serves R2 objects with Range support and records non-CI install telemetry", async () => {
  resetCommitMapCache();
  const b64To = encodeHexToOstreeDeltaB64(COMMIT_A)!;
  const deltaKey = `repo/deltas/${b64To.slice(0, 2)}/${b64To.slice(2)}/superblock`;
  const enc = new TextEncoder();

  const bucket = createMockBucket({
    "repo/flatport-commit-map.json": enc.encode(
      JSON.stringify({
        generated_at: "2026-12-28T15:00:00Z",
        commits: {
          [COMMIT_A]: { app_id: "org.flatport.Alpha", arch: "x86_64", branch: "stable" },
        },
      }),
    ),
    [deltaKey]: enc.encode("0123456789abcdef"),
  });

  const points: Array<{ blobs?: unknown[]; doubles?: number[]; indexes?: unknown[] }> = [];
  const env: Env = {
    R2_CATALOG: bucket,
    FLATPORT_STATS: {
      writeDataPoint(ev) {
        if (ev) points.push(ev);
      },
    },
  };

  const pending: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(p: Promise<unknown>) {
      pending.push(p);
    },
  };

  // 1. Normal residential GET -> 200 + telemetry recorded
  const req = new Request(`https://dl.flatport.org/${deltaKey}`) as IncomingRequest;
  req.cf = { asn: 7922, country: "US" };
  const res = await worker.fetch(req, env, ctx);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "public, max-age=31536000, immutable");
  assert.equal(await res.text(), "0123456789abcdef");
  await Promise.all(pending);

  assert.deepEqual(points, [
    {
      blobs: ["org.flatport.Alpha", "x86_64", "install", "US"],
      doubles: [1],
      indexes: ["org.flatport.Alpha"],
    },
  ]);

  // 2. Cloud/CI ASN GET -> 200 but skipped by telemetry
  const ciReq = new Request(`https://dl.flatport.org/${deltaKey}`) as IncomingRequest;
  ciReq.cf = { asn: 16509, country: "US" };
  const ciRes = await worker.fetch(ciReq, env, ctx);
  assert.equal(ciRes.status, 200);
  await Promise.all(pending);
  assert.equal(points.length, 1);

  // 3. HTTP Range GET -> 206 Partial Content
  const rangeReq = new Request(`https://dl.flatport.org/${deltaKey}`, {
    headers: { Range: "bytes=4-9" },
  }) as IncomingRequest;
  const rangeRes = await worker.fetch(rangeReq, env, ctx);
  assert.equal(rangeRes.status, 206);
  assert.equal(rangeRes.headers.get("content-range"), "bytes 4-9/16");
  assert.equal(rangeRes.headers.get("content-length"), "6");
  assert.equal(await rangeRes.text(), "456789");

  // 4. Missing object -> 404
  const missingReq = new Request("https://dl.flatport.org/repo/does-not-exist") as IncomingRequest;
  const missingRes = await worker.fetch(missingReq, env, ctx);
  assert.equal(missingRes.status, 404);
});

test("worker serves /media/ trailer assets with immutable caching, MIME types, and CORS", async () => {
  const enc = new TextEncoder();
  const hlsKey = "media/org.flatport.Alpha/trailers/0123456789/master.m3u8";
  const segKey = "media/org.flatport.Alpha/trailers/0123456789/1080p/seg_000.m4s";
  const bucket = createMockBucket({
    [hlsKey]: enc.encode("#EXTM3U\n#EXT-X-VERSION:7\n"),
    [segKey]: enc.encode("0123456789"),
  });
  const env: Env = { R2_CATALOG: bucket };
  const ctx = { waitUntil() {} };

  const optReq = new Request(`https://dl.flatport.org/${hlsKey}`, {
    method: "OPTIONS",
  }) as IncomingRequest;
  const optRes = await worker.fetch(optReq, env, ctx);
  assert.equal(optRes.status, 204);
  assert.equal(optRes.headers.get("access-control-allow-origin"), "*");
  assert.equal(optRes.headers.get("access-control-allow-methods"), "GET, HEAD, OPTIONS");

  const hlsRes = await worker.fetch(
    new Request(`https://dl.flatport.org/${hlsKey}`) as IncomingRequest,
    env,
    ctx,
  );
  assert.equal(hlsRes.status, 200);
  assert.equal(hlsRes.headers.get("content-type"), "application/vnd.apple.mpegurl");
  assert.equal(hlsRes.headers.get("cache-control"), "public, max-age=31536000, immutable");
  assert.equal(hlsRes.headers.get("access-control-allow-origin"), "*");
  assert.equal(
    hlsRes.headers.get("access-control-expose-headers"),
    "content-length, content-range, accept-ranges",
  );

  const segRes = await worker.fetch(
    new Request(`https://dl.flatport.org/${segKey}`, {
      headers: { Range: "bytes=0-3" },
    }) as IncomingRequest,
    env,
    ctx,
  );
  assert.equal(segRes.status, 206);
  assert.equal(segRes.headers.get("content-type"), "video/mp4");
  assert.equal(segRes.headers.get("access-control-allow-origin"), "*");
  assert.equal(await segRes.text(), "0123");
});

test("computeDaysToRollup picks up after last finalized day with exact UTC ranges", () => {
  const now = new Date("2026-12-29T09:30:00Z");

  // First run (no watermark): backfills 7 UTC days ending today
  const initial = computeDaysToRollup(now, null);
  assert.equal(initial.length, 7);
  assert.equal(initial[0].day, "2026-12-23");
  assert.equal(initial[0].finalized, true);
  assert.equal(initial[0].windowStart, "2026-12-23T00:00:00Z");
  assert.equal(initial[0].windowEnd, "2026-12-24T00:00:00Z");
  assert.equal(initial[6].day, "2026-12-29");
  assert.equal(initial[6].finalized, false);
  assert.equal(initial[6].windowStart, "2026-12-29T00:00:00Z");
  assert.equal(initial[6].windowEnd, "2026-12-29T09:30:00Z");

  // Subsequent run after 2026-12-27 finalized -> picks up at 2026-12-28 (finalized) + 2026-12-29 (partial)
  const resume = computeDaysToRollup(now, "2026-12-27");
  assert.deepEqual(
    resume.map((w) => [w.day, w.finalized]),
    [
      ["2026-12-28", true],
      ["2026-12-29", false],
    ],
  );

  // Within the 5-minute grace buffer right after midnight (00:02 UTC), yesterday stays unfinalized
  // so the 00:05 UTC cron catches any late-settling Analytics Engine events before locking it
  const rightAfterMidnight = computeDaysToRollup(new Date("2026-12-30T00:02:00Z"), "2026-12-28");
  assert.deepEqual(
    rightAfterMidnight.map((w) => [w.day, w.windowEnd, w.finalized]),
    [
      ["2026-12-29", "2026-12-30T00:00:00Z", false],
      ["2026-12-30", "2026-12-30T00:02:00Z", false],
    ],
  );

  const afterGrace = computeDaysToRollup(new Date("2026-12-30T00:05:00Z"), "2026-12-28");
  assert.deepEqual(
    afterGrace.map((w) => [w.day, w.windowEnd, w.finalized]),
    [
      ["2026-12-29", "2026-12-30T00:00:00Z", true],
      ["2026-12-30", "2026-12-30T00:05:00Z", false],
    ],
  );
});

function createSqliteD1Adapter(sqlite: DatabaseSync): AnyD1Database {
  const makeStmt = (query: string, params: SQLInputValue[] = []) => {
    const stmt = {
      bind(...values: SQLInputValue[]) {
        return makeStmt(query, values);
      },
      async all() {
        const rows = sqlite.prepare(query).all(...params);
        return { success: true, results: rows, meta: {} };
      },
      async first() {
        const row = sqlite.prepare(query).get(...params);
        return row ?? null;
      },
      async raw() {
        const rows = sqlite.prepare(query).all(...params) as Array<Record<string, unknown>>;
        return rows.map((r) => Object.values(r));
      },
      async run() {
        sqlite.prepare(query).run(...params);
        return { success: true, results: [], meta: {} };
      },
    };
    return stmt;
  };

  return {
    prepare(query: string) {
      return makeStmt(query);
    },
    async batch(statements: Array<{ run(): Promise<unknown> }>) {
      const results = [];
      for (const s of statements) {
        results.push(await s.run());
      }
      return results;
    },
  } as unknown as AnyD1Database;
}

function applyDrizzleMigrations(sqlite: DatabaseSync): void {
  const drizzleDir = path.resolve(import.meta.dirname, "../drizzle");
  const entries = readdirSync(drizzleDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  assert.ok(entries.length > 0, "expected at least one generated Drizzle v1 migration folder");
  for (const dir of entries) {
    const sqlText = readFileSync(path.join(drizzleDir, dir, "migration.sql"), "utf8");
    for (const chunk of sqlText.split("--> statement-breakpoint")) {
      const trimmed = chunk.trim();
      if (trimmed) {
        sqlite.exec(trimmed);
      }
    }
  }
}

test("refreshTotalsInR2 writes watermarked daily rows via Drizzle to D1, daily JSON backups to R2, and durable totals to R2", async () => {
  const files: Record<string, Uint8Array> = {};
  const bucket = createMockBucket(files);

  const sqlite = new DatabaseSync(":memory:");
  applyDrizzleMigrations(sqlite);

  // Pre-seed an old day (>30 days ago) in D1 to verify true all-time durability beyond 30d/90d
  sqlite
    .prepare(
      `INSERT INTO daily_stats (day, app_id, installs, updates, window_start, window_end, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      "2026-08-01",
      "org.flatport.Alpha",
      250,
      60,
      "2026-08-01T00:00:00Z",
      "2026-08-02T00:00:00Z",
      "2026-08-02T00:00:00Z",
    );
  sqlite
    .prepare(
      `INSERT INTO rollup_watermarks (day, window_start, window_end, finalized, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(
      "2026-12-27",
      "2026-12-27T00:00:00Z",
      "2026-12-28T00:00:00Z",
      1,
      "2026-12-28T00:00:00Z",
    );

  const env: Env = {
    R2_CATALOG: bucket,
    STATS_DB: createSqliteD1Adapter(sqlite),
    CF_ACCOUNT_ID: "acct-test",
    CF_ANALYTICS_API_TOKEN: "tok-test",
  };

  const queriedSql: string[] = [];
  const totals = await refreshTotalsInR2(env, new Date("2026-12-29T09:30:00Z"), async (_a, _t, sql) => {
    queriedSql.push(sql);
    if (sql.includes("2026-12-28 00:00:00")) {
      return [
        { app_id: "org.flatport.Alpha", kind: "install", total: 15 },
        { app_id: "org.flatport.Alpha", kind: "update", total: 4 },
      ];
    }
    return [{ app_id: "org.flatport.Alpha", kind: "install", total: 7 }];
  });

  assert.equal(queriedSql.length, 2);
  assert.ok(files["stats/daily/2026-12-28.json"], "finalized daily R2 backup written");
  assert.ok(files["stats/daily/2026-12-29.json"], "in-progress daily R2 backup written");
  assert.ok(files["stats/totals.json"], "R2 totals written");

  const r2Day28 = JSON.parse(new TextDecoder().decode(files["stats/daily/2026-12-28.json"]));
  assert.equal(r2Day28.finalized, true);
  assert.equal(r2Day28.window_start, "2026-12-28T00:00:00Z");
  assert.equal(r2Day28.window_end, "2026-12-29T00:00:00Z");
  assert.deepEqual(r2Day28.apps["org.flatport.Alpha"], { installs: 15, updates: 4 });

  const wm28 = sqlite
    .prepare("SELECT finalized, window_end FROM rollup_watermarks WHERE day = ?")
    .get("2026-12-28") as { finalized: number; window_end: string };
  const wm29 = sqlite
    .prepare("SELECT finalized, window_end FROM rollup_watermarks WHERE day = ?")
    .get("2026-12-29") as { finalized: number; window_end: string };
  assert.equal(wm28.finalized, 1);
  assert.equal(wm29.finalized, 0);

  assert.deepEqual(totals?.apps["org.flatport.Alpha"], {
    installs_30d: 22,
    updates_30d: 4,
    installs_total: 272,
    updates_total: 64,
  });

  // Running again later on the same day picks up ONLY 2026-12-29 and upserts cleanly without double-counting
  const queriedSecondRun: string[] = [];
  const totals2 = await refreshTotalsInR2(env, new Date("2026-12-29T11:00:00Z"), async (_a, _t, sql) => {
    queriedSecondRun.push(sql);
    return [{ app_id: "org.flatport.Alpha", kind: "install", total: 10 }];
  });
  assert.equal(queriedSecondRun.length, 1);
  assert.deepEqual(totals2?.apps["org.flatport.Alpha"], {
    installs_30d: 25,
    updates_30d: 4,
    installs_total: 275,
    updates_total: 64,
  });

  sqlite.close();

  // Also verify buildDailyStatsDocument + buildTotalsFromDailyDocs helper directly
  const d1 = buildDailyStatsDocument("2026-10-01", "2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z", true, [
    { app_id: "org.flatport.Beta", kind: "commit", total: 10 },
  ]);
  const d2 = buildDailyStatsDocument("2026-12-29", "2026-12-29T00:00:00Z", "2026-12-29T09:30:00Z", false, [
    { app_id: "org.flatport.Beta", kind: "install", total: 3 },
  ]);
  const r2OnlyTotals = buildTotalsFromDailyDocs([d1, d2], new Date("2026-12-29T09:30:00Z"));
  assert.deepEqual(r2OnlyTotals.apps["org.flatport.Beta"], {
    installs_30d: 3,
    updates_30d: 0,
    installs_total: 13,
    updates_total: 0,
  });
});

test("in-worker caches.default serves HITs with zero R2 reads while still counting telemetry", async () => {
  resetCommitMapCache();
  const enc = new TextEncoder();
  const hexCommit = "11".repeat(32);
  const commitKey = `repo/objects/${hexCommit.slice(0, 2)}/${hexCommit.slice(2)}.commit`;
  const commitMap = {
    commits: {
      [hexCommit]: { app_id: "org.flatport.Cached", arch: "x86_64", branch: "stable" },
    },
  };
  let r2GetCalls = 0;
  const baseBucket = createMockBucket({
    "repo/flatport-commit-map.json": enc.encode(JSON.stringify(commitMap)),
    [commitKey]: enc.encode("commit-bytes"),
  });
  const countingBucket: R2BucketLike = {
    head: (k) => baseBucket.head(k),
    put: (k, v, o) => baseBucket.put(k, v, o),
    list: (o) => baseBucket.list!(o),
    async get(k, o) {
      if (k === commitKey) r2GetCalls += 1;
      return baseBucket.get(k, o);
    },
  };

  const events: Array<{ blobs?: unknown[] }> = [];
  const env: Env = {
    R2_CATALOG: countingBucket,
    FLATPORT_STATS: {
      writeDataPoint(ev) {
        if (ev) events.push(ev);
      },
    },
  };

  const store = new Map<string, { body: Uint8Array; status: number; headers: Headers }>();
  const mockCache = {
    async match(req: Request) {
      const hit = store.get(req.url);
      if (!hit) return undefined;
      return new Response(hit.body.slice(), { status: hit.status, headers: new Headers(hit.headers) });
    },
    async put(req: Request, res: Response) {
      const buf = new Uint8Array(await res.arrayBuffer());
      store.set(req.url, { body: buf, status: res.status, headers: new Headers(res.headers) });
    },
  };

  const origCaches = (globalThis as { caches?: unknown }).caches;
  (globalThis as { caches?: unknown }).caches = { default: mockCache };
  try {
    const pending: Promise<unknown>[] = [];
    const ctx = { waitUntil(p: Promise<unknown>) { pending.push(p); } };

    // 1st GET -> MISS (reads R2, populates cache, records telemetry)
    const r1 = await worker.fetch(
      new Request(`https://dl.flatport.org/${commitKey}`) as IncomingRequest,
      env,
      ctx,
    );
    await Promise.all(pending.splice(0));
    assert.equal(r1.status, 200);
    assert.equal(r1.headers.get("x-flatport-cache"), "MISS");
    assert.equal(await r1.text(), "commit-bytes");
    assert.equal(r2GetCalls, 1);
    assert.equal(events.length, 1);

    // 2nd GET -> HIT (0 additional R2 reads, STILL records telemetry!)
    const r2 = await worker.fetch(
      new Request(`https://dl.flatport.org/${commitKey}`) as IncomingRequest,
      env,
      ctx,
    );
    await Promise.all(pending.splice(0));
    assert.equal(r2.status, 200);
    assert.equal(r2.headers.get("x-flatport-cache"), "HIT");
    assert.equal(await r2.text(), "commit-bytes");
    assert.equal(r2GetCalls, 1);
    assert.equal(events.length, 2);

    // 3rd GET with matching If-None-Match -> 304 from edge cache (0 R2 reads, no duplicate telemetry)
    const r3 = await worker.fetch(
      new Request(`https://dl.flatport.org/${commitKey}`, {
        headers: { "If-None-Match": r2.headers.get("etag")! },
      }) as IncomingRequest,
      env,
      ctx,
    );
    assert.equal(r3.status, 304);
    assert.equal(r3.headers.get("x-flatport-cache"), "HIT");
    assert.equal(r2GetCalls, 1);
    assert.equal(events.length, 2);
  } finally {
    (globalThis as { caches?: unknown }).caches = origCaches;
  }
});
