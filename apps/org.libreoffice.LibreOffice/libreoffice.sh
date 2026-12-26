#!/bin/bash
set -euo pipefail

export SAL_USE_VCLPLUGIN="${SAL_USE_VCLPLUGIN:-gtk3}"

exec /app/libreoffice/program/soffice "$@"
