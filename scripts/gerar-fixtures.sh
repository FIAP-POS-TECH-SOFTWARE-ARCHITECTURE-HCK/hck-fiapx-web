#!/usr/bin/env bash
# Gera os arquivos do e2e (não versionados): 2 vídeos de 3 s e 1 texto com extensão .mp4.
set -euo pipefail
PASTA="$(cd "$(dirname "$0")/.." && pwd)/e2e/fixtures"
mkdir -p "$PASTA"
command -v ffmpeg >/dev/null || { echo "ffmpeg não encontrado" >&2; exit 1; }
for nome in video-3s video-3s-b; do
	ffmpeg -hide_banner -loglevel error -y -f lavfi -i "testsrc=duration=3:size=320x240:rate=10" -pix_fmt yuv420p "$PASTA/$nome.mp4"
done
printf 'isto não é um vídeo\n' >"$PASTA/texto-renomeado.mp4"
echo "fixtures em $PASTA"
