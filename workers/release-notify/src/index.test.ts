import assert from "node:assert/strict";
import test from "node:test";
import {
  compareVersions,
  extractVersionFromTag,
  handleRequest,
  resetWorkerState,
  validateNotifyPayload,
  type CatalogDocument,
  type Env,
  type KVNamespaceLike,
} from "./index.ts";

const SAMPLE_CATALOG: CatalogDocument = {
  generated_at: "2026-12-29T00:00:00Z",
  apps: [
    {
      id: "dev.ardia.Ardia",
      github_repo: "ardia-browser/ardia",
      latest_release: { version: "0.2.53", date: "2026-12-28" },
    },
    {
      id: "app.zen_browser.zen",
      github_repo: "zen-browser/desktop",
      latest_release: { version: "1.28b", date: "2026-12-27" },
    },
    {
      id: "com.bitwarden.desktop",
      github_repo: "bitwarden/clients",
      latest_release: { version: "2026.11.2", date: "2026-12-26" },
    },
    {
      id: "org.libreoffice.LibreOffice",
      github_repo: null,
      latest_release: { version: "26.8.4", date: "2026-12-26" },
    },
  ],
};

function makeNotifyRequest(body: unknown, method = "POST", path = "/v1/notify"): Request {
  return new Request(`https://notify.flatport.org${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: method === "POST" ? JSON.stringify(body) : undefined,
  });
}

function createMockKV(): KVNamespaceLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
  };
}

test("extractVersionFromTag strips standard tag prefixes cleanly", () => {
  assert.equal(extractVersionFromTag("v0.2.54"), "0.2.54");
  assert.equal(extractVersionFromTag("V1.101.69"), "1.101.69");
  assert.equal(extractVersionFromTag("0.2.54"), "0.2.54");
  assert.equal(extractVersionFromTag("1.29b"), "1.29b");
  assert.equal(extractVersionFromTag("desktop-v2026.12.0"), "2026.12.0");
  assert.equal(extractVersionFromTag("release-1.5.0"), "1.5.0");
});

test("compareVersions handles semver, calver, letter suffixes, and prereleases", () => {
  assert.ok(compareVersions("0.2.54", "0.2.53") > 0);
  assert.ok(compareVersions("0.2.53", "0.2.53") === 0);
  assert.ok(compareVersions("0.2.52", "0.2.53") < 0);
  assert.ok(compareVersions("1.10.0", "1.2.9") > 0);
  assert.ok(compareVersions("1.2.0", "1.2") === 0);
  assert.ok(compareVersions("1.29b", "1.28b") > 0);
  assert.ok(compareVersions("1.28c", "1.28b") > 0);
  assert.ok(compareVersions("1.28", "1.28b") > 0);
  assert.ok(compareVersions("2026.12.0", "2026.11.2") > 0);
  assert.ok(compareVersions("1.2.0", "1.2.0-rc.1") > 0);
  assert.ok(compareVersions("1.2.0-rc.2", "1.2.0-rc.1") > 0);
});

test("validateNotifyPayload enforces strict app_id, repo, and tag shapes", () => {
  assert.equal(
    validateNotifyPayload({
      app_id: "dev.ardia.Ardia",
      repo: "ardia-browser/ardia",
      tag: "v0.2.54",
    }).ok,
    true,
  );
  assert.equal(
    validateNotifyPayload({ app_id: "invalid", repo: "a/b", tag: "v1.0.0" }).ok,
    false,
  );
  assert.equal(
    validateNotifyPayload({ app_id: "dev.ardia.Ardia", repo: "not-a-repo", tag: "v1.0.0" }).ok,
    false,
  );
  assert.equal(
    validateNotifyPayload({ app_id: "dev.ardia.Ardia", repo: "a/b", tag: "v1.0.0?foo=1" }).ok,
    false,
  );
  assert.equal(
    validateNotifyPayload({ app_id: "dev.ardia.Ardia", repo: "a/b", tag: "../etc" }).ok,
    false,
  );
});

test("happy path verifies catalog allowlist, GitHub release, and dispatches workflow", async () => {
  resetWorkerState();
  const calls: Array<{ url: string; method: string; body?: string; auth?: string | null }> = [];
  const kv = createMockKV();

  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = init?.method ?? "GET";
    const headers = new Headers(init?.headers);
    const body = typeof init?.body === "string" ? init.body : undefined;
    calls.push({ url, method, body, auth: headers.get("authorization") });

    if (url === "https://flatport.org/catalog.json") {
      return new Response(JSON.stringify(SAMPLE_CATALOG), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url === "https://api.github.com/repos/ardia-browser/ardia/releases/tags/v0.2.54") {
      return new Response(
        JSON.stringify({ tag_name: "v0.2.54", draft: false, prerelease: false }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (
      url ===
      "https://api.github.com/repos/flatport/catalog/actions/workflows/upstream-release-check.yml/dispatches"
    ) {
      return new Response(null, { status: 204 });
    }
    return new Response("unexpected url", { status: 500 });
  };

  const env: Env = {
    GITHUB_DISPATCH_TOKEN: "ghp_flatport_secret",
    RELEASE_NOTIFY_KV: kv,
  };

  const now = 1_700_000_000_000;
  const res = await handleRequest(
    makeNotifyRequest({
      app_id: "dev.ardia.Ardia",
      repo: "Ardia-Browser/Ardia", // case-insensitive match against allowlist
      tag: "v0.2.54",
    }),
    env,
    { fetch: mockFetch, now: () => now },
  );

  assert.equal(res.status, 202);
  const data = (await res.json()) as Record<string, unknown>;
  assert.equal(data.ok, true);
  assert.equal(data.status, "dispatched");
  assert.equal(data.app_id, "dev.ardia.Ardia");
  assert.equal(data.repo, "ardia-browser/ardia");
  assert.equal(data.tag, "v0.2.54");
  assert.equal(data.current_version, "0.2.53");
  assert.equal(data.candidate_version, "0.2.54");

  const dispatchCall = calls.find((c) => c.method === "POST");
  assert.ok(dispatchCall, "expected GitHub workflow dispatch POST");
  assert.equal(dispatchCall.auth, "Bearer ghp_flatport_secret");
  assert.deepEqual(JSON.parse(dispatchCall.body!), {
    ref: "main",
    inputs: {
      app_id: "dev.ardia.Ardia",
      tag: "v0.2.54",
    },
  });

  // Re-submitting the exact same tag is deduplicated idempotently without another GitHub call
  const dupRes = await handleRequest(
    makeNotifyRequest({
      app_id: "dev.ardia.Ardia",
      repo: "ardia-browser/ardia",
      tag: "v0.2.54",
    }),
    env,
    { fetch: mockFetch, now: () => now + 5_000 },
  );
  assert.equal(dupRes.status, 200);
  assert.equal(((await dupRes.json()) as Record<string, unknown>).status, "already_dispatched");
  assert.equal(calls.length, 3);

  // Submitting a different tag within cooldown is rate-limited (429)
  const cooldownRes = await handleRequest(
    makeNotifyRequest({
      app_id: "dev.ardia.Ardia",
      repo: "ardia-browser/ardia",
      tag: "v0.2.55",
    }),
    env,
    { fetch: mockFetch, now: () => now + 10_000 },
  );
  assert.equal(cooldownRes.status, 429);
  assert.ok(Number(cooldownRes.headers.get("retry-after")) > 0);
});

test("rejects unknown apps, mismatched repos, drafts, and non-newer versions", async () => {
  resetWorkerState();
  let dispatchCount = 0;

  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (init?.method === "POST") {
      dispatchCount++;
      return new Response(null, { status: 204 });
    }
    if (url === "https://flatport.org/catalog.json") {
      return new Response(JSON.stringify(SAMPLE_CATALOG), { status: 200 });
    }
    if (url.endsWith("/releases/tags/v0.2.53")) {
      return new Response(JSON.stringify({ tag_name: "v0.2.53", draft: false }), { status: 200 });
    }
    if (url.endsWith("/releases/tags/v0.2.54-draft")) {
      return new Response(JSON.stringify({ tag_name: "v0.2.54-draft", draft: true }), {
        status: 200,
      });
    }
    if (url.endsWith("/releases/tags/v9.9.9")) {
      return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
    }
    return new Response("not found", { status: 404 });
  };

  const env: Env = { GITHUB_DISPATCH_TOKEN: "ghp_secret" };

  // 1. Unknown app -> 404
  const unknownRes = await handleRequest(
    makeNotifyRequest({ app_id: "com.evil.FakeApp", repo: "evil/repo", tag: "v1.0.0" }),
    env,
    { fetch: mockFetch },
  );
  assert.equal(unknownRes.status, 404);

  // 2. Spoofed repo for real app -> 403
  const spoofRes = await handleRequest(
    makeNotifyRequest({ app_id: "dev.ardia.Ardia", repo: "attacker/ardia", tag: "v9.9.9" }),
    env,
    { fetch: mockFetch },
  );
  assert.equal(spoofRes.status, 403);

  // 3. App without registered github_repo -> 403
  const noRepoRes = await handleRequest(
    makeNotifyRequest({
      app_id: "org.libreoffice.LibreOffice",
      repo: "LibreOffice/core",
      tag: "v26.8.5",
    }),
    env,
    { fetch: mockFetch },
  );
  assert.equal(noRepoRes.status, 403);

  // 4. Non-existent release tag on GitHub -> 404
  const missingTagRes = await handleRequest(
    makeNotifyRequest({ app_id: "dev.ardia.Ardia", repo: "ardia-browser/ardia", tag: "v9.9.9" }),
    env,
    { fetch: mockFetch },
  );
  assert.equal(missingTagRes.status, 404);

  // 5. Draft release -> 409
  const draftRes = await handleRequest(
    makeNotifyRequest({
      app_id: "dev.ardia.Ardia",
      repo: "ardia-browser/ardia",
      tag: "v0.2.54-draft",
    }),
    env,
    { fetch: mockFetch },
  );
  assert.equal(draftRes.status, 409);

  // 6. Same version as catalog -> 200 not_newer (no dispatch)
  const sameVerRes = await handleRequest(
    makeNotifyRequest({ app_id: "dev.ardia.Ardia", repo: "ardia-browser/ardia", tag: "v0.2.53" }),
    env,
    { fetch: mockFetch },
  );
  assert.equal(sameVerRes.status, 200);
  assert.equal(((await sameVerRes.json()) as Record<string, unknown>).status, "not_newer");

  assert.equal(dispatchCount, 0, "no invalid or non-newer request may dispatch a workflow");
});

test("catalog is cached across calls within 5-minute TTL and per-app request throttle kicks in", async () => {
  resetWorkerState();
  let catalogFetches = 0;

  const mockFetch: typeof fetch = async (input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url === "https://flatport.org/catalog.json") {
      catalogFetches++;
      return new Response(JSON.stringify(SAMPLE_CATALOG), { status: 200 });
    }
    return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
  };

  const env: Env = {
    GITHUB_DISPATCH_TOKEN: "ghp_secret",
    MAX_REQUESTS_PER_WINDOW: "2",
    REQUEST_WINDOW_SECONDS: "60",
  };
  const now = 1_700_000_000_000;

  const r1 = await handleRequest(
    makeNotifyRequest({ app_id: "app.zen_browser.zen", repo: "zen-browser/desktop", tag: "1.99b" }),
    env,
    { fetch: mockFetch, now: () => now },
  );
  const r2 = await handleRequest(
    makeNotifyRequest({ app_id: "app.zen_browser.zen", repo: "zen-browser/desktop", tag: "1.98b" }),
    env,
    { fetch: mockFetch, now: () => now + 1000 },
  );
  const r3 = await handleRequest(
    makeNotifyRequest({ app_id: "app.zen_browser.zen", repo: "zen-browser/desktop", tag: "1.97b" }),
    env,
    { fetch: mockFetch, now: () => now + 2000 },
  );

  assert.equal(r1.status, 404);
  assert.equal(r2.status, 404);
  assert.equal(r3.status, 429);
  assert.equal(catalogFetches, 1, "catalog.json should be cached within the 5-minute TTL");
});

test("health endpoint and HTTP method checks behave cleanly", async () => {
  resetWorkerState();
  const health = await handleRequest(new Request("https://notify.flatport.org/health"), {});
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true, service: "flatport-release-notify" });

  const wrongMethod = await handleRequest(makeNotifyRequest(null, "GET"), {});
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.get("allow"), "POST");

  const notFound = await handleRequest(new Request("https://notify.flatport.org/v1/other"), {});
  assert.equal(notFound.status, 404);
});
