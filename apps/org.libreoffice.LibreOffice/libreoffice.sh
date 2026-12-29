#!/bin/bash
set -euo pipefail

export SAL_USE_VCLPLUGIN="${SAL_USE_VCLPLUGIN:-gtk3}"
export GTK_USE_PORTAL=1

exec /app/libreoffice/program/soffice "$@"
