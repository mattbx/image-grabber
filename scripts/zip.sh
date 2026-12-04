#!/usr/bin/env bash
# Packs the extension.
#   bash scripts/zip.sh           -> dist/image-grabber-<version>.zip        (GitHub release: includes helper/)
#   bash scripts/zip.sh --store   -> dist/image-grabber-<version>-store.zip  (Chrome Web Store: extension only)
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./manifest.json').version")
mkdir -p dist
if [ "${1:-}" = "--store" ]; then
  out="dist/image-grabber-$version-store.zip"
  rm -f "$out"
  zip -qr "$out" manifest.json src icons LICENSE -x 'icons/icon.svg'
else
  out="dist/image-grabber-$version.zip"
  rm -f "$out"
  zip -qr "$out" manifest.json src icons helper LICENSE -x 'icons/icon.svg' -x 'helper/__pycache__/*'
fi
echo "$out"
