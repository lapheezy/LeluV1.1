#!/usr/bin/env bash
# ==========================================================
# LÉLU — run /opt/lelu-main as a service that loads /etc/lelu/lelu.env,
# and prove it answers. Runs ON THE VPS as root, after inject-env.sh;
# started by: scripts/push-provider-env.sh --runtime
#
#   • installs lelu-main.service: server.ts on 127.0.0.1:4174, run by the
#     checkout's owner (never root). Nothing is opened to the internet.
#   • the Vite server on 5173, lelu.service and /opt/lelu are not touched;
#   • the build runs with an empty environment, so no key can enter it;
#   • a failure puts the previous build and unit state back.
# Prints names, states and HTTP codes only, never a value.
# ==========================================================
set -euo pipefail
umask 022
APP=${LELU_MAIN_DIR:-/opt/lelu-main}
ENV=${LELU_ENV_DIR:-/etc/lelu}/lelu.env
UNIT=${LELU_UNIT_DIR:-/etc/systemd/system}/lelu-main.service
PORT=4174; H=http://127.0.0.1:$PORT
ok() { echo "PASS  $*"; }; info() { echo "INFO  $*"; }
WORK=$(mktemp -d); chmod 700 "$WORK"
SWAPPED=0; STARTED=0; DONE=0
finish() {
  if [ "$DONE" = 0 ]; then
    if [ "$STARTED" = 1 ]; then
      if [ -f "$WORK/unit.prev" ]; then cp "$WORK/unit.prev" "$UNIT"; else systemctl disable --now lelu-main >/dev/null 2>&1 || true; rm -f "$UNIT"; fi
    fi
    if [ "$SWAPPED" = 1 ]; then
      rm -rf "$APP/dist"; [ -d "$APP/dist.prev" ] && mv "$APP/dist.prev" "$APP/dist"
    fi
    systemctl daemon-reload || true
    [ "$STARTED" = 1 ] && [ -f "$WORK/unit.prev" ] && { systemctl restart lelu-main || true; }
    echo "INFO  previous state restored; the server on 5173 was never touched"
  fi
  rm -rf "$WORK"
}
trap finish EXIT
die() { echo "FAIL  $*"; exit 1; }
[ "$(id -u)" = 0 ] || die "run as root"

echo "== runtime 1. checkout"
[ -f "$APP/server.ts" ] || die "$APP/server.ts is missing"
[ -f "$ENV" ] || die "$ENV is missing (inject the keys first)"
grep -qE '^[[:space:]]*LELU_ACCESS_EMAILS=.' "$ENV" && die "email sign-in is configured, which this script cannot pass to check the APIs; nothing was changed"
OWNER=$(stat -c %U "$APP")
[ "$OWNER" != root ] || die "$APP belongs to root; the service must not run as root"
OHOME=$(getent passwd "$OWNER" | cut -d: -f6)
BUN=""
for b in "$OHOME/.bun/bin/bun" /usr/local/bin/bun /opt/lelu/.bun/bin/bun; do
  runuser -u "$OWNER" -- test -x "$b" && { BUN=$b; break; }
done
[ -n "$BUN" ] || die "bun was not found for $OWNER"
as_owner() { runuser -u "$OWNER" -- env -i HOME="$OHOME" PATH="$(dirname "$BUN"):/usr/local/bin:/usr/bin:/bin" "$@"; }
ok "$APP at $(as_owner git -C "$APP" rev-parse --short HEAD 2>/dev/null || echo "an unknown commit") runs as $OWNER, bun $(as_owner "$BUN" --version)"

echo "== runtime 2. build (no environment, so no key can enter it)"
as_owner bash -c 'cd "$1" && "$2" --bun node_modules/vite/bin/vite.js build --outDir dist.next --emptyOutDir' _ "$APP" "$BUN" > "$WORK/build.log" 2>&1 \
  || die "the build failed; nothing was changed (run it on the VPS to see why)"
[ -f "$APP/dist.next/index.html" ] || die "the build produced no index.html"
rm -rf "$APP/dist.prev"; [ -d "$APP/dist" ] && mv "$APP/dist" "$APP/dist.prev"
mv "$APP/dist.next" "$APP/dist"; SWAPPED=1
ok "built"

echo "== runtime 3. lelu-main.service"
[ -f "$UNIT" ] && cp "$UNIT" "$WORK/unit.prev"
# EnvironmentFile wins over Environment=, so the two policy lines are only
# defaults. NoNewPrivileges keeps sudo out of the app's reach.
cat > "$WORK/unit" <<UNITFILE
[Unit]
Description=LÉLU runtime from $APP (server.ts: built app + APIs)
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=600
StartLimitBurst=10

[Service]
Type=simple
User=$OWNER
WorkingDirectory=$APP
Environment=DEFAULT_PROVIDER=groq
Environment=LELU_ENABLE_ANTHROPIC=false
EnvironmentFile=$ENV
ExecStart=/usr/bin/env HOST=127.0.0.1 PORT=$PORT NODE_ENV=production $BUN run server.ts
Restart=always
RestartSec=3
KillSignal=SIGTERM
TimeoutStopSec=20
MemoryHigh=2G
MemoryMax=3G
TasksMax=512
LimitNOFILE=65536
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=read-only
ReadWritePaths=$APP
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
SyslogIdentifier=lelu-main

[Install]
WantedBy=multi-user.target
UNITFILE
STARTED=1
SINCE=$(date '+%Y-%m-%d %H:%M:%S')
install -o root -g root -m 0644 "$WORK/unit" "$UNIT"
systemctl daemon-reload
systemctl enable lelu-main >/dev/null 2>&1

wait_healthy() {
  for _ in $(seq 1 45); do grep -q '"ok":true' <<<"$(curl -fsS -m 2 $H/healthz 2>/dev/null)" && return 0; sleep 1; done
  return 1
}
# The access gate, when a passphrase is set, wants a session: sign in on
# loopback with the passphrase read from the root-only file, through stdin.
JAR="$WORK/jar"; : > "$JAR"
value() { sed -nE "s/^[[:space:]]*(export[[:space:]]+)?$1=//p" "$ENV" | tail -1 | sed -E "s/^'(.*)'\$/\1/; s/^\"(.*)\"\$/\1/"; }
sign_in() {
  [ -n "$(value LELU_ACCESS_PASSWORD)" ] || return 0
  value LELU_ACCESS_PASSWORD | tr -d '\n' | curl -s -m 10 -o /dev/null -c "$JAR" -H "Origin: $H" --data-urlencode password@- $H/auth/login
}
society() { curl -s -m 10 -b "$JAR" $H/api/society/state | grep -oE "\"$1\":\"?[A-Za-z0-9]+" | head -1 | sed -E 's/.*:"?//'; }

echo "== runtime 4. start and check"
systemctl restart lelu-main
wait_healthy || die "/healthz is not ok after 45 s (journalctl -u lelu-main)"
ok "/healthz ok"
PID=$(systemctl show lelu-main -p MainPID --value)
tr '\0' '\n' < "/proc/$PID/environ" | cut -d= -f1 | sort -u > "$WORK/names"
miss=""
for k in $(grep -oE '^[A-Za-z_][A-Za-z0-9_]*_(API_KEY(_?[0-9]+)?|API_KEYS|ACCESS_TOKEN|API_TOKEN|SECRET_KEY)=.' "$ENV" | sed 's/=.*//' | sort -u); do
  grep -qx "$k" "$WORK/names" || miss="$miss $k"
done
[ -z "$miss" ] && ok "the process loaded every provider name in the environment file" || die "the process lacks:$miss"
sign_in
STATUS=$(curl -s -m 10 -b "$JAR" $H/api/model/status)
info "providers: $(grep -oE '"[A-Za-z]+":\{"state":"[A-Z_]+"' <<<"$STATUS" | sed -E 's/"([A-Za-z]+)":\{"state":"([A-Z_]+)"/\1=\2/' | tr '\n' ' ')"
anth=$(value LELU_ENABLE_ANTHROPIC | tr A-Z a-z)
case "$anth" in 1|true|yes|on) die "Anthropic is enabled" ;; *) ok "Anthropic is disabled" ;; esac
[ "$(society mode)" = leader ] && ok "the society is running (leader)" || die "the society is not running: mode '$(society mode)'"

echo "== runtime 5. a real answer"
code=$(curl -s -m 40 -b "$JAR" -o "$WORK/reply" -w '%{http_code}' -H "Origin: $H" -H 'content-type: application/json' $H/api/model/groq/chat/completions \
  -d '{"model":"openai/gpt-oss-120b","max_tokens":300,"messages":[{"role":"user","content":"Reply with exactly: ok"}]}')
[ "$code" = 200 ] && grep -qE '"content":"[^"]' "$WORK/reply" && ok "Groq answered a real request through the backend" || die "Groq request returned HTTP $code"
code=$(curl -s -m 10 -b "$JAR" -o "$WORK/page" -w '%{http_code}' $H/)
[ "$code" = 200 ] && grep -q '<div id="root"' "$WORK/page" && ok "the backend serves the app page" || die "the app page is not served"

echo "== runtime 6. restart and persistence"
born=$(society createdAt); boots=$(society boots)
systemctl restart lelu-main
wait_healthy || die "not healthy after a restart"
sign_in
[ "$(systemctl show lelu-main -p MainPID --value)" != "$PID" ] || die "the restart kept the old process"
[ -n "$born" ] && [ "$(society createdAt)" = "$born" ] && [ "$(society boots)" -gt "$boots" ] && ok "the society kept its state across a restart" || die "the society lost its state across a restart"

echo "== runtime 7. no key in the build, the page or the log"
# Values go to a root-only file for grep -f; matches are never printed.
( umask 077
  for k in $(grep -oE '^[A-Za-z_][A-Za-z0-9_]*_(API_KEY(_?[0-9]+)?|API_KEYS|ACCESS_TOKEN|API_TOKEN|SECRET_KEY)=.' "$ENV" | sed 's/=.*//' | sort -u); do value "$k"; done |
    awk 'length($0) >= 12' > "$WORK/values" )
journalctl -u lelu-main --since "$SINCE" --no-pager > "$WORK/journal" 2>/dev/null || true
[ -s "$WORK/values" ] || die "no provider value to look for"
grep -rqFf "$WORK/values" "$APP/dist" && die "a provider key is in the build"
grep -qFf "$WORK/values" "$WORK/page" && die "a provider key is in the page"
grep -qFf "$WORK/values" "$WORK/journal" && die "a provider key is in the service log"
ok "no provider key in the build, the page or the service log"
DONE=1
[ -n "$(value LELU_ACCESS_PASSWORD)" ] || info "LELU_ACCESS_PASSWORD is empty: keep this service on loopback until it is set"
ok "lelu-main is live on $H"
