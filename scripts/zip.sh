#!/usr/bin/env bash
# Packs the extension into dist/image-grabber-<version>.zip (for the Chrome Web Store or sharing).
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./manifest.json').version")
mkdir -p dist
rm -f "dist/image-grabber-$version.zip"
zip -qr "dist/image-grabber-$version.zip" manifest.json src icons LICENSE -x 'icons/icon.svg'
echo "dist/image-grabber-$version.zip"
