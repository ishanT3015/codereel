#!/usr/bin/env bash
# One-time worker setup inside a Vercel Sandbox (Ubuntu). The result is saved as a snapshot.
set -e
export DEBIAN_FRONTEND=noninteractive
sudo apt-get update -qq >/dev/null
sudo apt-get install -y -qq ffmpeg fonts-liberation libnss3 libatk1.0-0t64 libatk-bridge2.0-0t64 libcups2t64 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2t64 libpango-1.0-0 libcairo2 libgtk-3-0t64 >/dev/null
cd "$(dirname "$0")/.."
npm install --omit=dev --no-audit --no-fund >/dev/null 2>&1
npm install --no-save --no-audit --no-fund hyperframes@0.10.46 >/dev/null 2>&1
HYPERFRAMES_TELEMETRY=0 npx hyperframes browser ensure >/dev/null
echo "worker ready: $(node -v), $(ffmpeg -version | head -1 | cut -c1-30)"
