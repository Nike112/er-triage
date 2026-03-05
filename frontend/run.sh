#!/usr/bin/env bash
# Run the Vite dev server.
set -e
cd "$(dirname "$0")"
npm install --no-save 2>/dev/null || true
exec npx vite
