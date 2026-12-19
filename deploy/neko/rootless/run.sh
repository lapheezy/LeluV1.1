#!/usr/bin/env bash
# Run the unpacked official Neko image with proot (no Docker, no root).
# Passwords are generated at runtime into $HOME/neko-secrets.env (mode 600)
# and are never printed, committed or put in a URL in chat.
set -euo pipefail

ROOT="${NEKO_ROOT:-$HOME/neko-root}"
PROOT_BIN="${PROOT_BIN:-$HOME/proot}"
SECRETS="${NEKO_SECRETS_FILE:-$HOME/neko-secrets.env}"
LOG="${NEKO_LOG:-$HOME/neko-proot.log}"

if [ ! -x "$PROOT_BIN" ]; then
  echo "proot not found at $PROOT_BIN; installing v5.5.0 x86_64" >&2
  curl -fsSL -o "$PROOT_BIN" https://github.com/proot-me/proot/releases/download/v5.5.0/proot
  chmod +x "$PROOT_BIN"
fi
if [ ! -x "$ROOT/usr/bin/supervisord" ]; then
  echo "Neko rootfs missing at $ROOT; run deploy/neko/rootless/unpack.sh first" >&2
  exit 1
fi
if [ ! -f "$SECRETS" ]; then
  umask 077
  {
    printf 'NEKO_MEMBER_MULTIUSER_USER_PASSWORD=%s\n' "$(openssl rand -hex 16)"
    printf 'NEKO_MEMBER_MULTIUSER_ADMIN_PASSWORD=%s\n' "$(openssl rand -hex 16)"
  } > "$SECRETS"
  chmod 600 "$SECRETS"
fi
# shellcheck disable=SC1090
set -a; . "$SECRETS"; set +a

# Neko's supervisord and Chromium expect a neko user and HOME=/home/neko.
# Keep PROOT_TMP_DIR pointing at shared /tmp so proot does not need $HOME inside rootfs.
export USER=neko LOGNAME=neko HOME=/home/neko
export PROOT_TMP_DIR=/tmp
export DISPLAY=:99.0
export NEKO_SERVER_BIND=:8080
export NEKO_PLUGINS_ENABLED=true
export NEKO_PLUGINS_DIR=/etc/neko/plugins/
export PULSE_SERVER=unix:/tmp/pulseaudio.socket
export XDG_RUNTIME_DIR=/tmp/runtime-neko
export NEKO_DESKTOP_SCREEN="${NEKO_DESKTOP_SCREEN:-1280x720@30}"
export NEKO_WEBRTC_TCPMUX="${NEKO_WEBRTC_TCPMUX:-52000}"
export NEKO_WEBRTC_UDPMUX="${NEKO_WEBRTC_UDPMUX:-52000}"
# Do not advertise 127.0.0.1: remote clients would try to send media to localhost.
# Set NEKO_WEBRTC_NAT1TO1 only when this host has a real public IP.
if [ -n "${NEKO_WEBRTC_NAT1TO1:-}" ]; then export NEKO_WEBRTC_NAT1TO1; fi
# Neko v3 reads FRONTEND/BACKEND JSON arrays; it ignores NEKO_WEBRTC_ICESERVERS_JSON.
# The public Metered OpenRelay TURN + Nextcloud STUN are the defaults for phones.
# Note: the public openrelayproject credential stopped working (Metered 400/401);
# override with real Metered TURN credentials via NEKO_WEBRTC_ICESERVERS_JSON when available.
# 443 is TLS here (turns:...), plain turn:...:443?transport=tcp is closed by the server.
DEFAULT_ICE='[{"urls":["turn:global.relay.metered.ca:80","turn:global.relay.metered.ca:80?transport=tcp","turn:global.relay.metered.ca:443","turns:global.relay.metered.ca:443?transport=tcp"],"username":"openrelayproject","credential":"openrelayproject"},{"urls":["stun:stun.nextcloud.com:3478"]}]'
ICE_JSON="${NEKO_WEBRTC_ICESERVERS_JSON:-$DEFAULT_ICE}"
export NEKO_WEBRTC_ICESERVERS_FRONTEND="${NEKO_WEBRTC_ICESERVERS_FRONTEND:-$ICE_JSON}"
export NEKO_WEBRTC_ICESERVERS_BACKEND="${NEKO_WEBRTC_ICESERVERS_BACKEND:-$ICE_JSON}"

mkdir -p /tmp/runtime-neko
if curl -fsS -m 2 -o /dev/null http://127.0.0.1:8080/ 2>/dev/null; then
  echo "Neko already answers on http://127.0.0.1:8080"
  exit 0
fi

nohup "$PROOT_BIN" -0 -r "$ROOT" \
  -b /dev:/dev -b /proc:/proc -b /sys:/sys \
  -b /etc/resolv.conf:/etc/resolv.conf -b /tmp:/tmp \
  -w / /usr/bin/supervisord -c /etc/neko/supervisord.conf \
  > "$LOG" 2>&1 &
echo "started Neko proot pid $!; log $LOG"

for i in $(seq 1 60); do
  if curl -fsS -m 2 -o /dev/null http://127.0.0.1:8080/ 2>/dev/null; then
    echo "Neko web client is up at http://127.0.0.1:8080"
    exit 0
  fi
  sleep 1
done
echo "Neko did not answer in 60s; see $LOG and $ROOT/var/log/neko/" >&2
exit 1
