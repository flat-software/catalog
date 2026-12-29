# `flatport-release-notify` Worker (`notify.flatport.org`)

Secretless upstream release notification endpoint for Flatport. Upstream developers can notify Flatport when they publish a new GitHub release using a single `curl` command in CI — **with zero tokens or secrets**.

## How It Works

1. Upstream CI posts `{ "app_id", "repo", "tag" }` to `POST https://notify.flatport.org/v1/notify`.
2. The Worker checks `app_id` against a cached copy of `https://flatport.org/catalog.json` (5-minute TTL) and verifies `repo` strictly matches the app's registered official `github_repo`.
3. Per-app request throttling, per-`(app_id, tag)` deduplication, and dispatch cooldown prevent spam or dispatch storms (in-memory plus optional Cloudflare KV).
4. The Worker independently queries GitHub's public API (`GET /repos/<owner>/<repo>/releases/tags/<tag>`) to confirm the release exists, is non-draft, and is newer than the currently listed catalog version.
5. Only after all checks pass does the Worker dispatch `.github/workflows/upstream-release-check.yml` on `flatport/catalog` using Flatport's own Worker secret `GITHUB_DISPATCH_TOKEN`.

## Local Verification

```bash
cd workers/release-notify
npm test
npm run typecheck
```

## Cloudflare Deployment

1. Create a fine-grained GitHub Personal Access Token scoped **only** to `flatport/catalog` with permission **Actions: Read and write** (no repository contents write required).
2. Configure the Worker secret:

```bash
cd workers/release-notify
npx wrangler secret put GITHUB_DISPATCH_TOKEN
```

3. (Optional) Create a Cloudflare KV namespace for cross-isolate dedupe/cooldown persistence and uncomment `kv_namespaces` in `wrangler.jsonc`:

```bash
npx wrangler kv namespace create RELEASE_NOTIFY_KV
```

4. Deploy:

```bash
npx wrangler deploy
```

## Environment Variables & Secrets

| Name | Type | Default | Purpose |
| --- | --- | --- | --- |
| `GITHUB_DISPATCH_TOKEN` | Secret (required) | — | Fine-grained GitHub PAT with `actions: write` on `flatport/catalog` |
| `GITHUB_API_TOKEN` | Secret (optional) | Falls back to `GITHUB_DISPATCH_TOKEN` | Raises GitHub Releases read API rate limit from 60/hr to 5,000/hr |
| `CATALOG_URL` | Var | `https://flatport.org/catalog.json` | Catalog JSON used as strict `(app_id, github_repo)` allowlist |
| `DISPATCH_REPO` | Var | `flatport/catalog` | Target catalog repository for `workflow_dispatch` |
| `DISPATCH_WORKFLOW` | Var | `upstream-release-check.yml` | Workflow filename to dispatch |
| `DISPATCH_REF` | Var | `main` | Git ref for workflow dispatch |
| `COOLDOWN_SECONDS` | Var | `300` | Minimum seconds between dispatches for the same `app_id` |
| `DEDUPE_SECONDS` | Var | `3600` | Deduplication window for identical `(app_id, tag)` notifications |
| `RELEASE_NOTIFY_KV` | KV Binding (optional) | — | Persists dedupe/cooldown markers across Worker isolates |
