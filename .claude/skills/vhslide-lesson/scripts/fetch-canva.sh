#!/usr/bin/env bash
# Download one file exported from Canva (export-download.canva.com only).
# Usage: bash .claude/skills/vhslide-lesson/scripts/fetch-canva.sh '<export URL>' <output file>
set -euo pipefail
url="${1:?export URL}"; out="${2:?output file}"
case "$url" in
  https://export-download.canva.com/*) ;;
  *) echo "Canvaの書き出しURL（https://export-download.canva.com/...）だけを受け付けます" >&2; exit 2 ;;
esac
curl -sS --fail --max-time 120 -o "$out" "$url"
echo "$out ($(wc -c < "$out") bytes)"
