#!/usr/bin/env bash
# Generate two fresh RSA-4096 OSTree repository signing keys in an ephemeral
# chmod-700 temp directory, create a single AES-256 passphrase-encrypted backup,
# upload the private bundle straight to GitHub Actions secret OSTREE_GPG_PRIVATE_KEY,
# and write ONLY the public keys into keys/ and website/public/repo.flatpakrepo.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
CAT="$(cd "$SCRIPT_DIR/.." && pwd)"
GH_REPO="${GH_REPO:-flatport/catalog}"
BACKUP_FILE="${BACKUP_FILE:-$HOME/Desktop/flatport-signing-keys-backup.tar.gpg}"

command -v gpg >/dev/null || { echo "Install gnupg first: brew install gnupg" >&2; exit 1; }
command -v gh  >/dev/null || { echo "gh CLI required" >&2; exit 1; }

TMP="$(mktemp -d)"
chmod 700 "$TMP"
cleanup() {
  gpgconf --homedir "$TMP" --kill gpg-agent >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT
printf 'allow-loopback-pinentry\n' > "$TMP/gpg-agent.conf"

gh auth status >/dev/null 2>&1 || { echo "Run 'gh auth login' first" >&2; exit 1; }

echo "1/4 Generating two fresh RSA-4096 signing keys..."
for i in 1 2; do
  cat > "$TMP/batch-$i" <<EOF
Key-Type: RSA
Key-Length: 4096
Key-Usage: sign
Name-Real: FlatPort Repository Signing Key $i
Name-Email: sign@flatport.org
Expire-Date: 0
%no-protection
%commit
EOF
  gpg --homedir "$TMP" --batch --gen-key "$TMP/batch-$i" >/dev/null 2>&1
done

FPR1=""
FPR2=""
while IFS= read -r fpr; do
  if [ -z "$FPR1" ]; then
    FPR1="$fpr"
  elif [ -z "$FPR2" ]; then
    FPR2="$fpr"
  fi
done < <(gpg --homedir "$TMP" --list-keys --with-colons | awk -F: '$1 == "fpr" { print $10 }')

[ -n "$FPR1" ] && [ -n "$FPR2" ] || { echo "Failed to generate two GPG keys" >&2; exit 1; }
echo "    Key 1: $FPR1"
echo "    Key 2: $FPR2"

echo "2/4 Creating AES-256 passphrase-encrypted backup at $BACKUP_FILE..."
PASS1=""
PASS2=""
while true; do
  read -r -s -p "    Enter backup passphrase: " PASS1
  echo
  if [ -z "$PASS1" ]; then
    echo "    Passphrase cannot be empty." >&2
    continue
  fi
  read -r -s -p "    Confirm backup passphrase: " PASS2
  echo
  if [ "$PASS1" != "$PASS2" ]; then
    echo "    Passphrases do not match. Try again." >&2
    continue
  fi
  break
done

mkdir -p "$TMP/backup" && chmod 700 "$TMP/backup"
gpg --homedir "$TMP" --armor --export-secret-keys "$FPR1" > "$TMP/backup/key1-${FPR1}.private.asc"
gpg --homedir "$TMP" --armor --export-secret-keys "$FPR2" > "$TMP/backup/key2-${FPR2}.private.asc"
printf '%s,%s\n' "$FPR1" "$FPR2" > "$TMP/backup/key-ids.txt"
tar -C "$TMP/backup" -cf - . | gpg --homedir "$TMP" --batch --yes --pinentry-mode loopback \
  --passphrase-fd 3 --symmetric --cipher-algo AES256 --output "$BACKUP_FILE" 3<<<"$PASS1"
unset PASS1 PASS2
chmod 600 "$BACKUP_FILE"

echo "3/4 Uploading private keys directly to GitHub Actions secret..."
gpg --homedir "$TMP" --export-secret-keys "$FPR1" "$FPR2" | base64 | tr -d '\n' \
  | gh secret set OSTREE_GPG_PRIVATE_KEY --repo "$GH_REPO"
gh variable set OSTREE_GPG_KEY_ID --repo "$GH_REPO" --body "${FPR1},${FPR2}"

echo "4/4 Writing ONLY public keys into $CAT..."
mkdir -p "$CAT/keys"
gpg --homedir "$TMP" --armor --export "$FPR1" > "$CAT/keys/key1.pub.asc"
gpg --homedir "$TMP" --armor --export "$FPR2" > "$CAT/keys/key2.pub.asc"
gpg --homedir "$TMP" --export "$FPR1" "$FPR2" > "$CAT/keys/signing-keys.pub.gpg"
GPG_B64="$(base64 < "$CAT/keys/signing-keys.pub.gpg" | tr -d '\n')"

cat > "$CAT/website/public/repo.flatpakrepo" <<EOF
[Flatpak Repo]
Title=Flatport
Comment=Curated, patched, and hardware-validated Linux desktop apps
Description=Curated, patched, and hardware-validated Linux desktop apps
Url=https://dl.flatport.org/repo/
CollectionID=org.flatport.Stable
Homepage=https://flatport.org/
Icon=https://flatport.org/repo.svg
GPGKey=${GPG_B64}
EOF

echo "Done! Ephemeral temp directory wiped automatically."
echo "Move $BACKUP_FILE into your password manager and delete the Desktop copy."
