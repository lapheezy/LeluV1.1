#!/usr/bin/env bash
# Keep a stable public link to the app alive under the Pinggy free tunnel.
# Pinggy free tunnels last 60 minutes; this loop starts a tunnel, publishes its
# URL, checks it every 15 s, and restarts it when it drops or nears expiry.
# Writes the live URL to:
#   - /tmp/lelu-public-link.txt (read by GET /api/public-link)
#   - <docs dir>/live-link.txt
#   - the LIVE LINK line in <docs dir>/README.md
# Run in the background with nohup.
set -uo pipefail

PORT="${PORT:-3002}"
LINK_FILE="${LELU_PUBLIC_LINK_FILE:-/tmp/lelu-public-link.txt}"
DOC_DIR="${LELU_LINK_DOC_DIR:-docs/missions/h1-59/evidence/phone-ui-neko-2026-12-21}"
LOG="${LELU_TUNNEL_LOG:-/tmp/lelu-tunnel.log}"
UA="Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1"

mkdir -p "$DOC_DIR"

publish() {
  local url="$1"
  printf '%s\n' "$url" > "$LINK_FILE"
  printf '%s\n' "$url" > "$DOC_DIR/live-link.txt"
  if [ -f "$DOC_DIR/README.md" ]; then
    if grep -q '^LIVE LINK:' "$DOC_DIR/README.md"; then
      sed -i "s#^LIVE LINK:.*#LIVE LINK: $url#" "$DOC_DIR/README.md"
    else
      printf '\nLIVE LINK: %s\n' "$url" >> "$DOC_DIR/README.md"
    fi
  fi
  echo "$(date -u +%FT%TZ) LIVE $url"
}

echo "$(date -u +%FT%TZ) supervisor started (pinggy) for port $PORT"
while true; do
  : > "$LOG"
  ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
      -o ServerAliveInterval=20 -o ServerAliveCountMax=2 -o ExitOnForwardFailure=yes \
      -o BatchMode=yes -p 443 -R0:127.0.0.1:$PORT free.pinggy.io >> "$LOG" 2>&1 &
  SSH_PID=$!

  URL=""
  for _ in $(seq 1 40); do
    URL=$(grep -oE 'https://[a-z0-9-]+\.run\.pinggy-free\.link' "$LOG" | head -n 1)
    [ -z "$URL" ] && URL=$(grep -oE 'https://[a-z0-9-]+\.free\.pinggy\.net' "$LOG" | head -n 1)
    [ -n "$URL" ] && break
    kill -0 "$SSH_PID" 2>/dev/null || break
    sleep 0.5
  done

  if [ -z "$URL" ]; then
    echo "$(date -u +%FT%TZ) tunnel gave no URL, retrying"
    kill "$SSH_PID" 2>/dev/null
    wait "$SSH_PID" 2>/dev/null
    sleep 3
    continue
  fi

  publish "$URL"
  started=$(date +%s)
  fails=0
  while kill -0 "$SSH_PID" 2>/dev/null; do
    sleep 15
    code=$(curl -s -m 12 -A "$UA" -H 'X-Pinggy-No-Screen: 1' -o /dev/null -w '%{http_code}' "$URL/" 2>/dev/null || echo 000)
    case "$code" in
      000|5*) fails=$((fails + 1)) ;;
      *) fails=0 ;;
    esac
    now=$(date +%s)
    if [ "$fails" -ge 2 ] || [ $((now - started)) -ge 3540 ]; then
      echo "$(date -u +%FT%TZ) link failing (HTTP $code) or near expiry, restarting tunnel"
      break
    fi
  done

  kill "$SSH_PID" 2>/dev/null
  wait "$SSH_PID" 2>/dev/null
  sleep 2
done
