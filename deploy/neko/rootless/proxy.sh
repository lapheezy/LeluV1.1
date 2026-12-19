#!/usr/bin/env bash
# Start LÉLU's Vite dev server with the Neko bridge and the same-origin /neko/
# reverse proxy (HTTP + websocket upgrade in plugins/nekoApi.ts). One public port
# is then enough: the app iframe joins Neko through /neko/?usr=lelu&pwd=...
set -euo pipefail

SECRETS="${NEKO_SECRETS_FILE:-$HOME/neko-secrets.env}"
if [ ! -f "$SECRETS" ]; then
  echo "missing $SECRETS; run deploy/neko/rootless/run.sh first" >&2
  exit 1
fi
# shellcheck disable=SC1090
set -a; . "$SECRETS"; set +a

export VITE_NEKO_URL="${VITE_NEKO_URL:-http://127.0.0.1:8080}"
export NEKO_URL="${NEKO_URL:-http://127.0.0.1:8080}"
export NEKO_CDP_URL="${NEKO_CDP_URL:-http://127.0.0.1:9222}"
export NEKO_PROXY_TARGET="${NEKO_PROXY_TARGET:-http://127.0.0.1:8080}"
# /neko is the path served by the proxy; loopback status still checks NEKO_URL.
export NEKO_PUBLIC_URL="${NEKO_PUBLIC_URL:-/neko}"
# Allows the iframe to auto-join as the non-admin user from the gated preview
# (Heru's phone). Set to false to require the Neko password on every remote browser.
export NEKO_ALLOW_PUBLIC_JOIN="${NEKO_ALLOW_PUBLIC_JOIN:-true}"
# Low-rate JPEG fallback (/neko/frame.jpg) shown over the Neko iframe when WebRTC is blocked.
export NEKO_FRAME_FALLBACK="${NEKO_FRAME_FALLBACK:-true}"
export NEKO_FRAME_FILE="${NEKO_FRAME_FILE:-/tmp/neko-frames/frame.jpg}"
export NEKO_PASSWORD="$NEKO_MEMBER_MULTIUSER_USER_PASSWORD"
export NEKO_ADMIN_PASSWORD="$NEKO_MEMBER_MULTIUSER_ADMIN_PASSWORD"

PORT="${PORT:-3002}"
exec npx vite --host 0.0.0.0 --strictPort --port "$PORT"
