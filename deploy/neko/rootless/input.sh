#!/usr/bin/env bash
# Start the XTest input bridge inside the Neko rootfs. The Neko v3 web client
# uses its WebRTC data channel for input, so with WebRTC unavailable the phone
# sends taps, drags, scrolls and keys to /api/neko/input; this bridge turns
# them into real X events on Neko's display (:99.0).
set -euo pipefail

ROOT="${NEKO_ROOT:-$HOME/neko-root}"
PROOT_BIN="${PROOT_BIN:-$HOME/proot}"
DIR="${NEKO_FRAME_DIR:-/tmp/neko-frames}"
SOCKET="${NEKO_INPUT_SOCKET:-/tmp/neko-input.sock}"
REPO="$(cd "$(dirname "$0")/../../.." && pwd)"
mkdir -p "$DIR"

if pgrep -f '^/usr/bin/python3 .*neko-input-daemon.py$' >/dev/null 2>&1; then
  echo "input bridge already running"
  exit 0
fi
rm -f "$SOCKET"
nohup env DISPLAY=:99.0 NEKO_INPUT_SOCKET="$SOCKET" "$PROOT_BIN" -0 -r "$ROOT" \
  -b /dev:/dev -b /proc:/proc -b /sys:/sys -b /tmp:/tmp -b "$REPO":"$REPO" -w / /usr/bin/python3 \
  "$REPO/deploy/neko/rootless/neko-input-daemon.py" > "$DIR/input.log" 2>&1 &
echo "started input bridge pid $!"

for i in $(seq 1 20); do
  if [ -S "$SOCKET" ]; then
    echo "input bridge is up: $SOCKET"
    exit 0
  fi
  sleep 0.5
done
echo "input bridge did not open $SOCKET; see $DIR/input.log" >&2
exit 1
