#!/usr/bin/env python3
"""Pre-seed Discord settings.json to disable self-updater lockouts inside Flatpak."""

import json
import os
from pathlib import Path

xdg_config = os.environ.get("XDG_CONFIG_HOME") or os.path.join(
    os.path.expanduser("~"), ".config"
)
settings_path = Path(xdg_config) / "discord" / "settings.json"
settings_tmp = settings_path.with_suffix(".json.tmp")

try:
    settings = json.loads(settings_path.read_text(encoding="utf-8"))
    if not isinstance(settings, dict):
        settings = {}
except (OSError, json.JSONDecodeError):
    settings = {}

if not (settings.get("SKIP_HOST_UPDATE") is True and settings.get("SKIP_MODULE_UPDATE") is True):
    settings["SKIP_HOST_UPDATE"] = True
    settings["SKIP_MODULE_UPDATE"] = True
    settings_path.parent.mkdir(parents=True, exist_ok=True)
    settings_tmp.write_text(json.dumps(settings, indent=2) + "\n", encoding="utf-8")
    settings_tmp.replace(settings_path)
