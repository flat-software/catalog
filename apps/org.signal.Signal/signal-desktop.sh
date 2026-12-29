#!/bin/bash
set -euo pipefail

# Disable core dumps so decrypted database keys are never written to disk on crash.
ulimit -c 0

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Use the sandboxed XDG Secret Portal (org.freedesktop.portal.Secret) via
# SecretPortalKeyProvider while keeping SIGNAL_PASSWORD_STORE non-basic so
# Signal's storage check recognizes encrypted storage on every desktop.
if [ -z "${SIGNAL_PASSWORD_STORE:-}" ]; then
  SIGNAL_PASSWORD_STORE="gnome-libsecret"
fi

EXTRA_ARGS=(
  "--password-store=${SIGNAL_PASSWORD_STORE}"
  "--ozone-platform-hint=auto"
  "--enable-features=WaylandWindowDecorations,WebRTCPipeWireCapturer,WebRtcPipeWireCamera,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption"
)

if [ "${SIGNAL_DISABLE_GPU:-}" = "1" ]; then
  EXTRA_ARGS+=("--disable-gpu")
fi

exec zypak-wrapper /app/Signal/signal-desktop "${EXTRA_ARGS[@]}" "$@"
