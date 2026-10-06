#!/usr/bin/env bash
# Build script for Render (or any Linux host).
# Installs only what the web app needs (skips the mobile app / promo video),
# then builds the React frontend and the API server.
set -euo pipefail

export CI=true
PNPM="npx --yes pnpm@10.28.0"

# --prod=false: the frontend's build tools are devDependencies, and Render sets
# NODE_ENV=production during the build, which would otherwise skip them.
$PNPM install --frozen-lockfile --prod=false \
  --filter "@workspace/api-server..." \
  --filter "@workspace/chicken-tracker..."

NODE_ENV=production $PNPM --filter @workspace/chicken-tracker run build
$PNPM --filter @workspace/api-server run build
