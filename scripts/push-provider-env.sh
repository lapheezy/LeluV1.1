#!/usr/bin/env bash
# ==========================================================
# LÉLU — send the provider keys held in THIS shell's environment to the
# Contabo VPS and merge them into /etc/lelu/lelu.env there.
#
#   bash scripts/push-provider-env.sh --dry-run          # names only, no connection
#   LELU_VPS=user@host bash scripts/push-provider-env.sh --check       # read-only: login, sudo, server state
#   LELU_VPS=user@host bash scripts/push-provider-env.sh [--replace]
#   LELU_VPS=user@host bash scripts/push-provider-env.sh --runtime     # sends no key: starts /opt/lelu-main with the file
#
# LELU_VPS has no default: a missing target stops the run instead of sending
# keys to whichever server this file last remembered.
#
# Run it where BOTH are true: the keys are environment variables, and
# `ssh $LELU_VPS` works (key login as root, or a user with passwordless sudo).
#
# Which names travel (extensible: a new provider needs no edit here)
#   • any *_API_KEY, *_API_KEY_<n>, *_API_KEYS, *_ACCESS_TOKEN, *_API_TOKEN, *_SECRET_KEY;
#   • the bare names in plugins/bareSecretAliases.ts (e.g. Elevenlabs, Elevenlabs2);
#   • anything listed in LELU_PUSH_EXTRA="NAME1 NAME2".
# Never: VITE_*, anything containing ANTHROPIC, CLAUDE_*, and ambient
# platform credentials (GITHUB_TOKEN, AWS_*, CLOUDSDK_*, GOOGLE_APPLICATION_*).
#
# Values are written with the shell builtin printf into ssh's stdin, so they
# never appear in a command line, a URL, a file on this machine or the output.
# ==========================================================
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
VPS=${LELU_VPS:-}
RETIRED="157.173.116.95"   # the previous VPS: never send keys there again
DRY=0; CHECK=0; RUNTIME=0; FLAGS=()
for a in "$@"; do
  case "$a" in
    --dry-run) DRY=1 ;;
    --check) CHECK=1 ;;
    --runtime) RUNTIME=1 ;;
    --replace|--no-restart|--no-journal) FLAGS+=("$a") ;;
    *) echo "unknown option: $a" >&2; exit 2 ;;
  esac
done

SUDO=""; [[ $VPS == root@* ]] || SUDO="sudo -n"
SSH=(ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15)
require_target() {
  [ -n "$VPS" ] || { echo "FAIL  LELU_VPS is not set (expected user@host)" >&2; exit 1; }
  [[ $VPS =~ ^[a-z_][a-z0-9_-]*@[A-Za-z0-9][A-Za-z0-9.-]*$ ]] || { echo "FAIL  LELU_VPS is not user@host" >&2; exit 1; }
  [ "${VPS#*@}" != "$RETIRED" ] || { echo "FAIL  LELU_VPS names the retired VPS" >&2; exit 1; }
}

# Read-only: proves the login and the exact sudo right the receiver needs, then
# reports server state. Sends no key, writes nothing, prints names and states.
if [ "$CHECK" = 1 ]; then
  require_target
  echo "== check $VPS (read-only)"
  "${SSH[@]}" "$VPS" true </dev/null || { echo "FAIL  ssh login (host key, key or user refused; see the line above)"; exit 1; }
  echo "PASS  ssh login with a pinned host key"
  [ "$("${SSH[@]}" "$VPS" "$SUDO bash -c 'id -u'" </dev/null 2>/dev/null)" = 0 ] ||
    { echo "FAIL  ${VPS%@*} cannot run bash as root without a password (the receiver needs it)"; exit 1; }
  echo "PASS  ${VPS%@*} can run the receiver as root without a password"
  "${SSH[@]}" "$VPS" "$SUDO bash -s" <<'STATE'
F=0; ENV=${LELU_ENV_DIR:-/etc/lelu}/lelu.env
if [ -f "$ENV" ]; then
  st=$(stat -c '%U:%G %a' "$ENV"); n=$(grep -cE '^[A-Za-z_][A-Za-z0-9_]*=' "$ENV")
  [ "$st" = "root:root 600" ] && echo "PASS  lelu.env $st, $n variables" || echo "INFO  lelu.env $st, $n variables (injection sets root:root 600)"
else echo "INFO  lelu.env does not exist yet (injection creates it)"; fi
# The last definition wins, as it does for systemd.
v=$(grep -E '^[[:space:]]*(export[[:space:]]+)?LELU_ENABLE_ANTHROPIC=' "$ENV" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d "\"' \t\r" | tr A-Z a-z)
case "$v" in 1|true|yes|on) echo "FAIL  Anthropic is ENABLED on this server"; F=1 ;; *) echo "PASS  Anthropic is not enabled" ;; esac
A=${LELU_MAIN_DIR:-/opt/lelu-main}
if [ -f "$A/server.ts" ]; then
  g() { git -c safe.directory="$A" -C "$A" "$@" 2>/dev/null; }
  echo "PASS  $A at $(g rev-parse --short HEAD), owner $(stat -c %U "$A"), $(g status --porcelain | wc -l) local changes"
else echo "FAIL  $A/server.ts is missing"; F=1; fi
for p in 80 443 4173 4174 5173; do echo "INFO  port $p: $(ss -tlnpH "sport = :$p" 2>/dev/null | awk '{print $4, $6}' | sed -E 's/users:\(\("([^"]+)".*/\1/' | head -1)"; done
for u in lelu lelu-main nginx caddy; do echo "INFO  $u: $(systemctl is-active $u 2>/dev/null)"; done
echo "INFO  backend /healthz $(curl -s -m 5 -o /dev/null -w '%{http_code}' http://127.0.0.1:4173/healthz)"
echo "INFO  port 80 /healthz $(curl -s -m 5 -o /dev/null -w '%{http_code}' http://127.0.0.1/healthz)"
exit $F
STATE
  exit
fi

if [ "$RUNTIME" = 1 ]; then
  require_target
  echo "== runtime on $VPS"
  "${SSH[@]}" -o ServerAliveInterval=20 "$VPS" \
    "f=\$(mktemp) && echo $(base64 -w0 "$ROOT/deploy/contabo/runtime-main.sh") | base64 -d > \$f && $SUDO bash \$f; rc=\$?; rm -f \$f; exit \$rc" </dev/null
  exit
fi

BARE=$(grep -oE 'bare: "[A-Za-z0-9_]+"' "$ROOT/plugins/bareSecretAliases.ts" 2>/dev/null | cut -d'"' -f2 | tr '\n' ' ' || true)
eligible() {
  local k=$1
  case "$k" in VITE_*|CLAUDE_*|GITHUB_TOKEN|AWS_*|CLOUDSDK_*|GOOGLE_APPLICATION_*) return 1 ;; esac
  [[ ${k^^} == *ANTHROPIC* ]] && return 1
  [[ $k =~ _(API_KEY(_?[0-9]+)?|API_KEYS|ACCESS_TOKEN|API_TOKEN|SECRET_KEY)$ ]] && return 0
  [[ " $BARE ${LELU_PUSH_EXTRA:-} " == *" $k "* ]] && return 0
  return 1
}

NAMES=()
while IFS= read -r k; do
  eligible "$k" && [ -n "${!k:-}" ] && NAMES+=("$k")
done < <(compgen -e | sort)
[ ${#NAMES[@]} -gt 0 ] || { echo "no eligible provider variables in this environment" >&2; exit 1; }

echo "== ${#NAMES[@]} variables selected (names only)"
printf '  %s\n' "${NAMES[@]}"
EXCL=$(compgen -e | while read -r k; do [[ ${k^^} == *ANTHROPIC* || $k == VITE_* ]] && echo "$k"; done | tr '\n' ' ' || true)
echo "== excluded on purpose: ${EXCL:-none}"
[ "$DRY" = 1 ] && { echo "== dry run: nothing sent"; exit 0; }

require_target
# The receiver travels base64-encoded in the remote command (it holds no
# secrets); the values travel on stdin only.
RECV=$(base64 -w0 "$ROOT/deploy/contabo/inject-env.sh")
echo "== sending to $VPS"
for k in "${NAMES[@]}"; do printf '%s=%s\n' "$k" "${!k}"; done |
  "${SSH[@]}" "$VPS" \
    "f=\$(mktemp) && echo $RECV | base64 -d > \$f && $SUDO bash \$f ${FLAGS[*]:-}; rc=\$?; rm -f \$f; exit \$rc"
