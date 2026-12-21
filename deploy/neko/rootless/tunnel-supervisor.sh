#!/usr/bin/env bash
# Keep a public link to the app alive. localhost.run drops the session after
# about 10 minutes, so this loop watches the link and starts a new tunnel
# within a few seconds of a drop, then writes the live URL to:
#   - /tmp/lelu-public-link.txt (read by GET /api/public-link)
#   - <docs dir>/live-link.txt
#   - the LIVE LINK line in <docs dir>/README.md
# It prints each URL change. Run it in the background with nohup.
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

echo "$(date -u +%FT%TZ) supervisor started for port $PORT"
while true; do
  : > "$LOG"
  ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
      -o ServerAliveInterval=15 -o ServerAliveCountMax=2 -o ExitOnForwardFailure=yes \
      -R "80:127.0.0.1:$PORT" nokey@localhost.run >> "$LOG" 2>&1 &
  SSH_PID=$!

  URL=""
  for _ in $(seq 1 40); do
    URL=$(grep -oE 'https://[a-z0-9]+\.app\.lhr\.life' "$LOG" | tail -n 1)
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
  fails=0
  while kill -0 "$SSH_PID" 2>/dev/null; do
    sleep 15
    code=$(curl -s -m 12 -A "$UA" -o /dev/null -w '%{http_code}' "$URL/" 2>/dev/null || echo 000)
    case "$code" in
      000|5*) fails=$((fails + 1)) ;;
      *) fails=0 ;;
    esac
    if [ "$fails" -ge 2 ]; then
      echo "$(date -u +%FT%TZ) link failing (HTTP $code), restarting tunnel"
      break
    fi
  done

  kill "$SSH_PID" 2>/dev/null
  wait "$SSH_PID" 2>/dev/null
  sleep 2
done
