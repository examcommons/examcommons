#!/usr/bin/env bash
# Installs dependencies if needed, builds the web app, and starts the server.
set -euo pipefail
cd "$(dirname "$0")"
if [ ! -d node_modules ]; then
  # Dependency install scripts never run, matching the Dockerfile and CI.
  if [ -f package-lock.json ]; then npm ci --ignore-scripts; else npm install --ignore-scripts; fi
fi
npm run build
exec npm start
