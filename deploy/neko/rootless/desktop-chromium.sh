#!/usr/bin/env bash
# Put Neko's Chromium into a normal desktop-browser configuration.
# Writes the launch flags into the rootfs chromium.conf and reloads supervisord
# when Neko is already running. Does not bypass or change any site challenge.
set -euo pipefail

ROOT="${NEKO_ROOT:-$HOME/neko-root}"
PROOT_BIN="${PROOT_BIN:-$HOME/proot}"
CONF="$ROOT/etc/neko/supervisord/chromium.conf"

if [ ! -f "$CONF" ]; then
  echo "missing $CONF; run deploy/neko/rootless/unpack.sh first" >&2
  exit 1
fi
cp "$CONF" "$CONF.bak-$(date -u +%Y%m%d%H%M%S)"

cat > "$CONF" <<'EOF'
[program:chromium]
environment=HOME="/home/%(ENV_USER)s",USER="%(ENV_USER)s",DISPLAY="%(ENV_DISPLAY)s",TZ="America/New_York",LANG="en_US.UTF-8",LANGUAGE="en_US"
command=/usr/bin/chromium
  --no-sandbox
  --window-position=0,0
  --display=%(ENV_DISPLAY)s
  --user-data-dir=/home/neko/.config/chromium
  --user-agent="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36"
  --lang=en-US
  --accept-lang=en-US,en
  --no-first-run
  --no-default-browser-check
  --start-maximized
  --enable-gpu
  --ignore-gpu-blocklist
  --use-gl=angle
  --use-angle=swiftshader
  --enable-unsafe-swiftshader
  --enable-webgl
  --disable-dev-shm-usage
  --hide-crash-restore-bubble
  --remote-debugging-address=127.0.0.1
  --remote-debugging-port=9222
  --remote-allow-origins=*
stopsignal=INT
autorestart=true
priority=800
user=%(ENV_USER)s
stdout_logfile=/var/log/neko/chromium.log
stdout_logfile_maxbytes=100MB
stdout_logfile_backups=10
redirect_stderr=true

[program:openbox]
environment=HOME="/home/%(ENV_USER)s",USER="%(ENV_USER)s",DISPLAY="%(ENV_DISPLAY)s"
command=/usr/bin/openbox --config-file /etc/neko/openbox.xml
autorestart=true
priority=300
user=%(ENV_USER)s
stdout_logfile=/var/log/neko/openbox.log
stdout_logfile_maxbytes=100MB
stdout_logfile_backups=10
redirect_stderr=true
EOF
echo "wrote $CONF"

if pgrep -f '/usr/bin/supervisord' >/dev/null 2>&1 && [ -x "$PROOT_BIN" ]; then
  "$PROOT_BIN" -0 -r "$ROOT" \
    -b /dev:/dev -b /proc:/proc -b /sys:/sys \
    -b /etc/resolv.conf:/etc/resolv.conf -b /tmp:/tmp \
    -w / /usr/bin/supervisorctl -c /etc/neko/supervisord.conf reread
  "$PROOT_BIN" -0 -r "$ROOT" \
    -b /dev:/dev -b /proc:/proc -b /sys:/sys \
    -b /etc/resolv.conf:/etc/resolv.conf -b /tmp:/tmp \
    -w / /usr/bin/supervisorctl -c /etc/neko/supervisord.conf update chromium
fi
