#!/bin/bash
set -euo pipefail

/app/bin/splitelf /app/extra/albion-online-setup /app/extra/albion-online-setup.zip
unzip -q /app/extra/albion-online-setup.zip 'data/*' -d /app/extra
mv /app/extra/data/* /app/extra/
rm -rf /app/extra/data /app/extra/albion-online-setup /app/extra/albion-online-setup.zip
