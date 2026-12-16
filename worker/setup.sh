#!/usr/bin/env bash
# Worker setup inside a Vercel Sandbox (Ubuntu 26.04). Normally baked into a snapshot once.
set -e
export DEBIAN_FRONTEND=noninteractive
sudo apt-get update -qq >/dev/null
# ffmpeg, Chrome libraries (code styles), Blender (3D styles), Python + Pillow (kit assemblers), fonts
sudo apt-get install -y -qq --no-install-recommends ffmpeg fonts-liberation fonts-dejavu-core fonts-noto-color-emoji fontconfig \
  libnss3 libatk1.0-0t64 libatk-bridge2.0-0t64 libcups2t64 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2t64 libpango-1.0-0 libcairo2 libgtk-3-0t64 \
  blender python3 python3-pil python3-numpy >/dev/null
# Poppins (the caption font the story kits ask for)
mkdir -p ~/.fonts
for w in Bold ExtraBold Black SemiBold; do
  [ -f ~/.fonts/Poppins-$w.ttf ] || curl -fsSL -o ~/.fonts/Poppins-$w.ttf "https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-$w.ttf" || true
done
fc-cache -f >/dev/null 2>&1 || true
cd "$(dirname "$0")/.."
npm install --omit=dev --no-audit --no-fund >/dev/null 2>&1
npm install --no-save --no-audit --no-fund hyperframes@0.10.46 kokoro-js >/dev/null 2>&1
HYPERFRAMES_TELEMETRY=0 npx hyperframes browser ensure >/dev/null
# download the narration model once so jobs start fast
node -e "import('kokoro-js').then(async ({KokoroTTS}) => { await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' }); console.log('voice model ready'); })"
echo "worker ready: $(node -v), $(ffmpeg -version | head -1 | cut -c1-30), $(blender --version 2>/dev/null | head -1)"
