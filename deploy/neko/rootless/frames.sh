#!/usr/bin/env bash
# Frame fallback for the Neko live view: capture Xvfb (:99.0) at up to 20 fps
# inside the Neko rootfs, skip unchanged screens, encode 960x540 JPEG with sharp,
# and serve it as an MJPEG stream at /neko/stream.mjpeg (plus /neko/frame.jpg).
# Also starts the XTest input bridge used by /api/neko/input.
set -euo pipefail

ROOT="${NEKO_ROOT:-$HOME/neko-root}"
PROOT_BIN="${PROOT_BIN:-$HOME/proot}"
DIR="${NEKO_FRAME_DIR:-/tmp/neko-frames}"
REPO="$(cd "$(dirname "$0")/../../.." && pwd)"
mkdir -p "$DIR"

if ! pgrep -f "^/usr/bin/python3 .*frames-capture.py$" >/dev/null 2>&1; then
  nohup env DISPLAY=:99.0 NEKO_FRAME_DIR="$DIR" "$PROOT_BIN" -0 -r "$ROOT" \
    -b /dev:/dev -b /proc:/proc -b /sys:/sys -b /tmp:/tmp -b "$REPO":"$REPO" -w / /usr/bin/python3 \
    "$REPO/deploy/neko/rootless/frames-capture.py" > "$DIR/capture.log" 2>&1 &
  echo "started capture pid $!"
fi
if ! pgrep -f "^node .*frames-publish.mjs$" >/dev/null 2>&1; then
  nohup env NEKO_FRAME_DIR="$DIR" node "$REPO/deploy/neko/rootless/frames-publish.mjs" > "$DIR/publish.log" 2>&1 &
  echo "started publish pid $!"
fi

bash "$(dirname "$0")/input.sh"

for i in $(seq 1 30); do
  if [ -s "$DIR/frame.jpg" ]; then
    echo "frame fallback is up: $DIR/frame.jpg ($(stat -c %s "$DIR/frame.jpg") bytes)"
    exit 0
  fi
  sleep 1
done
echo "frame fallback did not produce $DIR/frame.jpg in 30s; see $DIR/capture.log and $DIR/publish.log" >&2
exit 1
