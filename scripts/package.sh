#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

VERSION="$(node -p "JSON.parse(require('fs').readFileSync('manifest.json', 'utf8')).version")"
OUT_DIR="${1:-dist}"
ZIP_NAME="${ZIP_NAME:-volc-translate-${VERSION}.zip}"
ZIP_PATH="$OUT_DIR/$ZIP_NAME"

FILES=(
  manifest.json
  background.js
  popup.html
  popup.css
  popup.js
  options.html
  options.css
  options.js
  lib
  README.md
  DEVELOPMENT.md
  LICENSE
  assets
  icons/icon16.png
  icons/icon32.png
  icons/icon48.png
  icons/icon128.png
)

for file in "${FILES[@]}"; do
  if [ ! -e "$file" ]; then
    echo "缺少打包文件：$file" >&2
    exit 1
  fi
done

mkdir -p "$OUT_DIR"
rm -f "$ZIP_PATH"

# -X：去掉 zip 中的额外文件属性，保证不同机器上产物一致。
zip -X -q -r "$ZIP_PATH" "${FILES[@]}"

echo "已生成：$ZIP_PATH"
