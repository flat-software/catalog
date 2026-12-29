# Secretless Upstream Release Trigger & Developer Approved Status

Upstream app developers can notify Flatport the moment a new GitHub release is published — **without storing any API keys, tokens, or GitHub secrets**.

---

## Quick Start: 5-Line GitHub Actions Step

Add this step to your repository's release workflow (for example, `.github/workflows/release.yml` triggered on `release: types: [published]`):

```yaml
- name: Notify Flatport
  if: github.event.release.draft == false
  run: |
    curl -fsS -X POST https://notify.flatport.org/v1/notify \
      -H "Content-Type: application/json" \
      -d "{\"app_id\":\"com.example.App\",\"repo\":\"${{ github.repository }}\",\"tag\":\"${{ github.event.release.tag_name }}\"}"
```

Replace `com.example.App` with your Flatpak App ID in the Flatport catalog. No secrets, personal access tokens, or repository permissions are required.

> [!TIP]
> If your release workflow uploads Linux archives (`x86_64` / `aarch64`) in a separate job after creating the release, place the **Notify Flatport** step **after** all Linux release assets are uploaded so `flatpak-external-data-checker` sees every asset immediately.

---

## How Secretless Verification Works

Because the notification endpoint is public and unauthenticated, Flatport never trusts the incoming payload blindly. Every request passes through four automated checks before any workflow runs:

1. **Strict catalog allowlist:** The notification Worker loads a cached copy of `https://flatport.org/catalog.json` (5-minute TTL) and verifies that `app_id` exists in the catalog **and** that `repo` matches the app's registered official `github_repo`. Arbitrary repositories and spoofed payloads are rejected immediately (`403` / `404`).
2. **Independent GitHub API verification:** The Worker queries GitHub's public Releases API directly (`GET https://api.github.com/repos/<owner>/<repo>/releases/tags/<tag>`) to confirm that the release actually exists, is published (`draft: false`), and represents a version **newer** than the version currently listed on Flatport.
3. **Rate limiting & deduplication:** Duplicate notifications for the same `(app_id, tag)` return `200 OK` idempotently without re-running CI, and per-app cooldowns prevent dispatch storms.
4. **Automated update PR:** Once verified, the Worker dispatches `.github/workflows/upstream-release-check.yml` on `flatport/catalog`, which runs `flatpak-external-data-checker` to open or update an `update/<app-id>` pull request (or opens a tracked `upstream-release` issue if a manual checksum bump is required).

---

## Endpoint Reference

**`POST https://notify.flatport.org/v1/notify`**

Request body (`Content-Type: application/json`):

```json
{
  "app_id": "com.example.App",
  "repo": "owner/repo",
  "tag": "v1.2.3"
}
```

| HTTP Status | `status` field | Meaning |
| --- | --- | --- |
| `202 Accepted` | `dispatched` | Release verified against GitHub and Flatport update workflow dispatched. |
| `200 OK` | `already_dispatched` | This `(app_id, tag)` was already dispatched recently (safe to ignore on retries). |
| `200 OK` | `not_newer` | Release exists on GitHub, but is not newer than the version already listed on Flatport. |
| `400 Bad Request` | `invalid_payload` | Malformed JSON or invalid `app_id`, `repo`, or `tag`. |
| `403 Forbidden` | `repo_mismatch` | `repo` does not match the registered official `github_repo` for `app_id`. |
| `404 Not Found` | `unknown_app` / `release_not_found` | App is not in the catalog, or the tag does not exist as a GitHub release. |
| `409 Conflict` | `draft_release` | Draft releases are ignored until published. |
| `429 Too Many Requests` | `rate_limited` | Cooldown or per-app request limit reached; see `Retry-After` header. |

---

## Requesting Developer Approved Status

Apps whose Flatport package is officially endorsed by the upstream developer can display a **Developer Approved** indicator backed by a verifiable public link in `apps/<app-id>/flatsoftware.json`:

```json
"validation": {
  "badge": "gold",
  "wayland": "native",
  "sandbox": "strict",
  "disclosures": [],
  "developer_approved": {
    "proof_url": "https://github.com/owner/repo/blob/main/README.md",
    "date": "2026-12-29"
  }
}
```

### How to qualify

Provide any verifiable `https://` `proof_url` showing endorsement from an official maintainer:

- A link to your Flatport app page in your project's `README.md`, website, or downloads page.
- A commit or workflow file in your official repository containing the **Notify Flatport** step above.
- A confirmation comment from a verified upstream maintainer account on a `flatport/catalog` issue or pull request.

Once you have a public `proof_url`, open a short issue or PR on `flatport/catalog` adding `validation.developer_approved` to `apps/<app-id>/flatsoftware.json`. `tools/validate.py` automatically checks that `proof_url` is a valid `https://` URL and that `date` (when provided) uses `YYYY-MM-DD`.
