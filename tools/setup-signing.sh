#!/usr/bin/env bash
# Generate a dedicated RSA-4096 OSTree repository signing key, export the
# public key into the catalog repo & .flatpakrepo file, and upload the private
# key as a GitHub Actions secret without printing private key material.
set -euo pipefail

KEY_NAME="${1:-flat Repository Signing Key}"
KEY_EMAIL="${2:-sign@flat.software}"
REPO_URL="${3:-https://dl.flat.software/repo/}"
HOMEPAGE_URL="${4:-https://flat.software/}"
GH_REPO="${GH_REPO:-flat-software/catalog}"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

command -v gpg >/dev/null 2>&1 || { echo "gpg is required (brew install gnupg)" >&2; exit 1; }
command -v gh >/dev/null 2>&1 || { echo "gh CLI is required" >&2; exit 1; }

TMP_GNUPG="$(mktemp -d)"
chmod 700 "$TMP_GNUPG"
trap 'rm -rf "$TMP_GNUPG"' EXIT

cat > "$TMP_GNUPG/keygen.batch" <<EOF
Key-Type: RSA
Key-Length: 4096
Key-Usage: sign
Name-Real: ${KEY_NAME}
Name-Email: ${KEY_EMAIL}
Expire-Date: 0
%no-protection
%commit
EOF

echo "Generating RSA-4096 signing key (${KEY_NAME} <${KEY_EMAIL}>)..."
gpg --homedir "$TMP_GNUPG" --batch --gen-key "$TMP_GNUPG/keygen.batch"

FPR="$(gpg --homedir "$TMP_GNUPG" --list-keys --with-colons | awk -F: '$1 == "fpr" { print $10; exit }')"
[ -n "$FPR" ] || { echo "Failed to read generated key fingerprint" >&2; exit 1; }
echo "Generated signing key fingerprint: $FPR"

# 1. Export public key (ASCII-armored + base64 single-line for .flatpakrepo)
mkdir -p "$ROOT/keys"
gpg --homedir "$TMP_GNUPG" --armor --export "$FPR" > "$ROOT/keys/signing-public.asc"
GPG_B64="$(gpg --homedir "$TMP_GNUPG" --export "$FPR" | base64 | tr -d '\n')"

# 2. Write OSTree repo.flatpakrepo
cat > "$ROOT/website/packages/home/public/repo.ostree.flatpakrepo" <<EOF
[Flatpak Repo]
Title=flat
Comment=Curated, patched, and hardware-validated Linux desktop apps
Url=${REPO_URL}
Homepage=${HOMEPAGE_URL}
Icon=${HOMEPAGE_URL}repo.svg
GPGKey=${GPG_B64}
EOF

# 3. Upload private key directly to GitHub Actions secret (never printed or written to repo)
gpg --homedir "$TMP_GNUPG" --export-secret-keys "$FPR" | base64 | tr -d '\n' | gh secret set OSTREE_GPG_PRIVATE_KEY --repo "$GH_REPO"
gh variable set OSTREE_GPG_KEY_ID --repo "$GH_REPO" --body "$FPR"

# 4. Save an encrypted/local backup outside the repo if BACKUP_DIR is set
if [ -n "${BACKUP_DIR:-}" ]; then
  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR"
  gpg --homedir "$TMP_GNUPG" --armor --export-secret-keys "$FPR" > "$BACKUP_DIR/flat-ostree-${FPR}.private.asc"
  chmod 600 "$BACKUP_DIR/flat-ostree-${FPR}.private.asc"
  echo "Backed up private key to $BACKUP_DIR/flat-ostree-${FPR}.private.asc (move to password manager and shred local copy)."
fi

echo "Done! Public key written to keys/signing-public.asc and website/packages/home/public/repo.ostree.flatpakrepo."
echo "GitHub Actions secret OSTREE_GPG_PRIVATE_KEY and variable OSTREE_GPG_KEY_ID configured on $GH_REPO."
