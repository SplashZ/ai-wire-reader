#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo ""
echo "========================================"
echo " ai-wire-reader  One-Click Launcher"
echo "========================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js 20+ is required but was not found in PATH."
  echo "Download from: https://nodejs.org/"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "[1/3] Installing dependencies (first launch only)..."
  npm install
fi

NEED_BUILD=0
if [ ! -f "dist/index.html" ]; then
  NEED_BUILD=1
fi
for arg in "$@"; do
  if [ "$arg" = "--rebuild" ]; then
    NEED_BUILD=1
  fi
done

if [ "$NEED_BUILD" -eq 1 ]; then
  echo "[2/3] Building production bundle..."
  npm run build
fi

echo "[3/3] Starting ai-wire-reader and opening browser..."
exec ./node_modules/.bin/tsx server/prodServer.ts --open "$@"
