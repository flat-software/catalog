#!/usr/bin/env python3
"""Verify upstream cryptographic release signatures (GPG, Minisign, or Cosign).

Used by maintainers and update automation when bumping app versions from upstream
publishers that publish detached signatures alongside their release archives.
"""

from __future__ import annotations

import argparse
import hashlib
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_gpg(artifact: Path, sig: Path, keyring: Path, expected_fpr: str | None) -> int:
    gpg = shutil.which("gpg")
    if not gpg:
        print("ERROR: gpg is not installed", file=sys.stderr)
        return 2
    with tempfile.TemporaryDirectory() as gpghome:
        env = {"GNUPGHOME": gpghome, "PATH": "/usr/local/bin:/usr/bin:/bin"}
        imp = subprocess.run([gpg, "--batch", "--import", str(keyring)], env=env, capture_output=True, text=True)
        if imp.returncode != 0:
            print(f"ERROR: gpg import failed:\n{imp.stderr}", file=sys.stderr)
            return 1
        ver = subprocess.run(
            [gpg, "--batch", "--status-fd", "1", "--verify", str(sig), str(artifact)],
            env=env,
            capture_output=True,
            text=True,
        )
        if ver.returncode != 0:
            print(f"FAIL: GPG signature verification failed:\n{ver.stderr}", file=sys.stderr)
            return 1
        if expected_fpr:
            want = expected_fpr.replace(" ", "").upper()
            if f"VALIDSIG {want}" not in ver.stdout.upper() and want not in ver.stdout.upper():
                print(f"FAIL: GPG signature valid, but fingerprint {want} not matched:\n{ver.stdout}", file=sys.stderr)
                return 1
    print(f"PASS (GPG): {artifact.name} sha256={sha256_file(artifact)}")
    return 0


def verify_minisign(artifact: Path, sig: Path, pubkey: str) -> int:
    ms = shutil.which("minisign")
    if not ms:
        print("ERROR: minisign is not installed", file=sys.stderr)
        return 2
    cmd = [ms, "-Vm", str(artifact), "-x", str(sig)]
    if Path(pubkey).is_file():
        cmd += ["-p", pubkey]
    else:
        cmd += ["-P", pubkey]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"FAIL: Minisign verification failed:\n{res.stdout}{res.stderr}", file=sys.stderr)
        return 1
    print(f"PASS (Minisign): {artifact.name} sha256={sha256_file(artifact)}")
    return 0


def verify_cosign(artifact: Path, bundle: Path, identity_regexp: str, oidc_issuer: str) -> int:
    cosign = shutil.which("cosign")
    if not cosign:
        print("ERROR: cosign is not installed", file=sys.stderr)
        return 2
    cmd = [
        cosign,
        "verify-blob",
        "--bundle",
        str(bundle),
        "--certificate-identity-regexp",
        identity_regexp,
        "--certificate-oidc-issuer",
        oidc_issuer,
        str(artifact),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"FAIL: Cosign verification failed:\n{res.stdout}{res.stderr}", file=sys.stderr)
        return 1
    print(f"PASS (Cosign): {artifact.name} sha256={sha256_file(artifact)}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify upstream cryptographic signatures on downloaded release artifacts")
    sub = parser.add_subparsers(dest="mode", required=True)

    p_gpg = sub.add_parser("gpg", help="Verify detached OpenPGP signature")
    p_gpg.add_argument("--artifact", type=Path, required=True)
    p_gpg.add_argument("--sig", type=Path, required=True)
    p_gpg.add_argument("--keyring", type=Path, required=True)
    p_gpg.add_argument("--fingerprint", help="Optional expected primary/subkey fingerprint")

    p_ms = sub.add_parser("minisign", help="Verify Minisign signature")
    p_ms.add_argument("--artifact", type=Path, required=True)
    p_ms.add_argument("--sig", type=Path, required=True)
    p_ms.add_argument("--pubkey", required=True, help="Minisign public key string or path to .pub file")

    p_cs = sub.add_parser("cosign", help="Verify Sigstore Cosign bundle")
    p_cs.add_argument("--artifact", type=Path, required=True)
    p_cs.add_argument("--bundle", type=Path, required=True)
    p_cs.add_argument("--identity-regexp", required=True)
    p_cs.add_argument("--oidc-issuer", default="https://token.actions.githubusercontent.com")

    args = parser.parse_args()
    if args.mode == "gpg":
        return verify_gpg(args.artifact, args.sig, args.keyring, args.fingerprint)
    if args.mode == "minisign":
        return verify_minisign(args.artifact, args.sig, args.pubkey)
    if args.mode == "cosign":
        return verify_cosign(args.artifact, args.bundle, args.identity_regexp, args.oidc_issuer)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
