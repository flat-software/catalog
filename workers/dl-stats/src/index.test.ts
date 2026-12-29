import assert from "node:assert/strict";
import test from "node:test";
import worker, {
  buildTotalsDocument,
  cacheControlForPath,
  decodeOstreeDeltaB64ToHex,
  encodeHexToOstreeDeltaB64,
  parseByteRangeHeader,
  parseOstreeTelemetryPath,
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
    cacheControlForPath("/repo/deltas/ab/xyz/superblock"),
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
