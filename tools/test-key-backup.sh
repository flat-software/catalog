#!/usr/bin/env bash
# Cryptographically verify that the encrypted backup's private keys match the
# public keys in keys/, website/public/repo.flatpakrepo, and GitHub Actions.
# Runs 100% in an ephemeral macOS RAM disk (nothing written to SSD/NVMe).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
CAT="${CAT:-$(cd "$SCRIPT_DIR/.." && pwd)}"
GH_REPO="${GH_REPO:-flatport/catalog}"

if [ "$#" -ne 1 ]; then
  echo "Usage: $0 <path-to-backup.tar.gpg>" >&2
  exit 1
fi
BACKUP_FILE="$1"

if [ ! -f "$BACKUP_FILE" ]; then
  echo "Backup file not found: $BACKUP_FILE" >&2
  exit 1
fi

DEV=""
MNT=""
cleanup() {
  if [ -n "$MNT" ]; then
    for d in gnupg-priv pub1 pub2 pubrepo; do
      [ -d "$MNT/$d" ] && gpgconf --homedir "$MNT/$d" --kill gpg-agent >/dev/null 2>&1 || true
    done
    umount "$MNT" >/dev/null 2>&1 || true
    rmdir "$MNT" >/dev/null 2>&1 || true
  fi
  if [ -n "$DEV" ]; then
    hdiutil detach -force "$DEV" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

echo "1/4 Creating ephemeral 16 MB RAM disk (zero SSD writes)..."
DEV="$(hdiutil attach -nomount ram://32768 2>/dev/null | awk '{print $1}')"
MNT="$(mktemp -d)"
newfs_hfs -v gpgverify "$DEV" >/dev/null 2>&1
mount -t hfs -o nobrowse,noowners "$DEV" "$MNT"
chmod 700 "$MNT"

mkdir -p "$MNT/backup" "$MNT/gnupg-priv" "$MNT/pub1" "$MNT/pub2" "$MNT/pubrepo"
chmod 700 "$MNT/backup" "$MNT/gnupg-priv" "$MNT/pub1" "$MNT/pub2" "$MNT/pubrepo"
printf 'allow-loopback-pinentry\n' > "$MNT/gnupg-priv/gpg-agent.conf"

echo "2/4 Decrypting backup into RAM..."
PASS=""
read -r -s -p "    Enter backup passphrase: " PASS
echo

set +e
gpg --homedir "$MNT/gnupg-priv" --batch --pinentry-mode loopback --no-symkey-cache \
  --passphrase-fd 3 -d "$BACKUP_FILE" 3<<<"$PASS" 2>"$MNT/gpg.err" | tar -C "$MNT/backup" -xf -
rc=("${PIPESTATUS[@]}")
unset PASS
set -e

if [ "${rc[0]}" -ne 0 ] || [ "${rc[1]}" -ne 0 ]; then
  cat "$MNT/gpg.err" >&2
  echo "FAILED: wrong passphrase or unreadable backup." >&2
  exit 1
fi

KEY_IDS="$(tr -d '\r\n' < "$MNT/backup/key-ids.txt")"
FPR1="${KEY_IDS%%,*}"
FPR2="${KEY_IDS##*,}"
echo "    Decrypted Key 1: $FPR1"
echo "    Decrypted Key 2: $FPR2"

gpg --homedir "$MNT/gnupg-priv" --batch --import "$MNT/backup/key1-${FPR1}.private.asc" >/dev/null 2>&1
gpg --homedir "$MNT/gnupg-priv" --batch --import "$MNT/backup/key2-${FPR2}.private.asc" >/dev/null 2>&1

echo "3/4 Signing a fresh random challenge with each decrypted private key..."
CHALLENGE="$(head -c 32 /dev/urandom | base64)"
printf '%s\n' "$CHALLENGE" > "$MNT/challenge.txt"
gpg --homedir "$MNT/gnupg-priv" --batch --yes -u "$FPR1" --detach-sign -o "$MNT/sig1.gpg" "$MNT/challenge.txt"
gpg --homedir "$MNT/gnupg-priv" --batch --yes -u "$FPR2" --detach-sign -o "$MNT/sig2.gpg" "$MNT/challenge.txt"

echo "4/4 Verifying signatures against repo public keys..."
gpg --homedir "$MNT/pub1" --batch --import "$CAT/keys/key1.pub.asc" >/dev/null 2>&1
gpg --homedir "$MNT/pub2" --batch --import "$CAT/keys/key2.pub.asc" >/dev/null 2>&1

# Decode GPGKey= straight from website/public/repo.flatpakrepo and verify it matches signing-keys.pub.gpg
awk -F= '$1 == "GPGKey" { sub(/^GPGKey=/, ""); print }' "$CAT/website/public/repo.flatpakrepo" \
  | base64 -d > "$MNT/repo-key.gpg"
cmp -s "$MNT/repo-key.gpg" "$CAT/keys/signing-keys.pub.gpg" \
  || { echo "FAILED: repo.flatpakrepo GPGKey= does not match keys/signing-keys.pub.gpg" >&2; exit 1; }
gpg --homedir "$MNT/pubrepo" --batch --import "$MNT/repo-key.gpg" >/dev/null 2>&1

verify_sig() {
  local homedir="$1" sig="$2" expected_fpr="$3" label="$4"
  local out
  out="$(gpg --homedir "$homedir" --batch --status-fd 1 --verify "$sig" "$MNT/challenge.txt" 2>/dev/null)"
  if echo "$out" | grep -q "VALIDSIG ${expected_fpr} "; then
    echo "    [OK] $label verified $expected_fpr"
  else
    echo "    [FAIL] $label did NOT verify $expected_fpr" >&2
    exit 1
  fi
}

verify_sig "$MNT/pub1" "$MNT/sig1.gpg" "$FPR1" "keys/key1.pub.asc"
verify_sig "$MNT/pub2" "$MNT/sig2.gpg" "$FPR2" "keys/key2.pub.asc"
verify_sig "$MNT/pubrepo" "$MNT/sig1.gpg" "$FPR1" "repo.flatpakrepo + signing-keys.pub.gpg (Key 1)"
verify_sig "$MNT/pubrepo" "$MNT/sig2.gpg" "$FPR2" "repo.flatpakrepo + signing-keys.pub.gpg (Key 2)"

if command -v gh >/dev/null 2>&1 && [ "${SKIP_GH_CHECK:-0}" != "1" ]; then
  GH_IDS="$(gh variable get OSTREE_GPG_KEY_ID --repo "$GH_REPO" 2>/dev/null || true)"
  if [ "$GH_IDS" = "${FPR1},${FPR2}" ]; then
    echo "    [OK] GitHub variable OSTREE_GPG_KEY_ID matches ${FPR1},${FPR2}"
  else
    echo "    [FAIL] GitHub variable OSTREE_GPG_KEY_ID ($GH_IDS) != ${FPR1},${FPR2}" >&2
    exit 1
  fi
fi

echo "ALL CHECKS PASSED! RAM disk unmounted and wiped automatically."
