#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
width=${1:-1080}
height=${2:-1920}
output=${3:-fuji-silent.mp4}
{
  node video/render.mjs "$width" "$height" 0 120
  node video/render.mjs "$width" "$height" 120 480
} | ffmpeg -nostdin -v error -n -f rawvideo -s "${width}x${height}" -pixel_format rgba -framerate 24 -i - \
  -vf "vflip,scale=out_color_matrix=bt709,format=yuv420p" -c:v libx264 -preset fast -crf 17 \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart "$output"
