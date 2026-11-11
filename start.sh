#!/usr/bin/env bash
# Installs dependencies if needed, builds the web app, and starts the server.
set -euo pipefail
cd "$(dirname "$0")"
[ -d node_modules ] || npm install
npm run build
exec npm start
