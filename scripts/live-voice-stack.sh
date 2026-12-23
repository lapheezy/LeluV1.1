#!/usr/bin/env bash
# ==========================================================
# LÉLU — detached supervisor for the live voice stack
#
# One-line restart (survives the end of the terminal / agent turn):
#
#   setsid nohup bash scripts/live-voice-stack.sh > /tmp/lelu-live-voice/stack.log 2>&1 & echo $!
#
# The supervisor runs in its own session (setsid) and keeps, in that same
# detached group: MOSS-TTS-Nano (cores 2-3, port 8789), local Whisper STT
# (4 threads, port 8790), the app (cores 0-1, port 4173, VOXCPM_BASE_URL=MOSS,
# STT_BASE_URL=STT) and a Pinggy HTTPS tunnel. It restarts a dead worker, app
# or tunnel, writes the public URL to $RUN_DIR/public-url.txt (served by
# GET /api/public-link) and writes PIDs to $RUN_DIR/pids. No Docker, no Neko,
# no paid API, no sign-in.
# ==========================================================
set -uo pipefail
cd "$(dirname "$0")/.."

PORT="${PORT:-4173}"
MOSS_PORT="${MOSS_PORT:-8789}"
# Which speech worker the app speaks through:
#   moss (default)  MOSS-TTS-Nano on 8789, fast live voice
#   voxcpm2         VoxCPM2 quality voice on 8788 (one fixed speaker, slow on CPU)
VOICE_ENGINE="${VOICE_ENGINE:-moss}"
VOXCPM_PORT="${VOXCPM_PORT:-8788}"
VOXCPM_TIMESTEPS="${VOXCPM_TIMESTEPS:-6}"
STT_PORT="${STT_PORT:-8790}"
if [ "$VOICE_ENGINE" = "voxcpm2" ]; then TTS_PORT="$VOXCPM_PORT"; else TTS_PORT="$MOSS_PORT"; fi
RUN_DIR="${LELU_RUN_DIR:-/tmp/lelu-live-voice}"
STT_SERVER_MODEL="${STT_MODEL:-distil-small.en}"
URLFILE="$RUN_DIR/public-url.txt"
PIDFILE="$RUN_DIR/pids"
mkdir -p "$RUN_DIR"
export PATH="$HOME/.bun/bin:$HOME/.local/bin:/tmp/vtools:$PATH"

if [ -f .env.local ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env.local
  set +a
fi
if [ -z "${GROQ_API_KEY:-}" ] && [ -n "${GROQ_API_KEY_1:-}" ]; then
  export GROQ_API_KEY="$GROQ_API_KEY_1"
fi
export STT_BASE_URL="http://127.0.0.1:${STT_PORT}"
export STT_MODEL="$STT_SERVER_MODEL"
export STT_MODEL_ID="faster-whisper-${STT_SERVER_MODEL}"

log() { echo "[stack $(date -u +%H:%M:%S)] $*"; }
PID_MOSS="" PID_VOX="" PID_STT="" PID_APP="" PID_TUN="" URL=""

http_code() { curl -s -o /dev/null -w '%{http_code}' --max-time "${2:-3}" "$1" 2>/dev/null || true; }
worker_state() { curl -s --max-time 2 "$1/health" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("state"))' 2>/dev/null || true; }

write_pids() {
  local pgid; pgid="$(ps -o pgid= -p $$ 2>/dev/null | tr -d ' ')"
  {
    echo "supervisor $$"
    echo "pgid ${pgid:-?}"
    echo "engine ${VOICE_ENGINE}"
    echo "moss ${PID_MOSS:-}"
    echo "voxcpm ${PID_VOX:-}"
    echo "stt ${PID_STT:-}"
    echo "app ${PID_APP:-}"
    echo "tunnel ${PID_TUN:-}"
    echo "url ${URL:-}"
    echo "updated $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  } > "$PIDFILE"
}

ensure_moss() {
  if [ "$(worker_state "http://127.0.0.1:${MOSS_PORT}")" = "READY" ]; then return; fi
  log "starting MOSS-TTS-Nano on cores 2-3 (port ${MOSS_PORT})"
  MOSS_HOST=127.0.0.1 MOSS_PORT="$MOSS_PORT" MOSS_THREADS=2 OMP_NUM_THREADS=2 \
    nohup taskset -c 2-3 .venv-mossnano/bin/python services/mossnano/server.py --warmup \
    >> "$RUN_DIR/moss-worker.log" 2>&1 &
  PID_MOSS=$!
}

ensure_voxcpm() {
  if [ "$(worker_state "http://127.0.0.1:${VOXCPM_PORT}")" = "READY" ]; then return; fi
  # VoxCPM2 is one 2.3B model: keep MOSS out of memory and give it all 4 cores.
  if [ -n "${PID_MOSS:-}" ]; then kill -TERM "$PID_MOSS" 2>/dev/null || true; PID_MOSS=""; fi
  pkill -TERM -f "^[.]venv-mossnano/bin/python services/mossnano/server[.]py" 2>/dev/null || true
  log "starting VoxCPM2 quality voice (steps ${VOXCPM_TIMESTEPS}) on 4 cores (port ${VOXCPM_PORT})"
  VOXCPM_PORT="$VOXCPM_PORT" VOXCPM_TIMESTEPS="$VOXCPM_TIMESTEPS" OMP_NUM_THREADS=4 \
    nohup taskset -c 0-3 .venv-voxcpm/bin/python services/voxcpm/server.py --port "$VOXCPM_PORT" --warmup \
    >> "$RUN_DIR/voxcpm-worker.log" 2>&1 &
  PID_VOX=$!
}

ensure_tts() {
  if [ "$VOICE_ENGINE" = "voxcpm2" ]; then ensure_voxcpm; else ensure_moss; fi
}

ensure_stt() {
  if [ "$(worker_state "http://127.0.0.1:${STT_PORT}")" = "READY" ]; then return; fi
  log "starting local Whisper STT (${STT_SERVER_MODEL}) on 4 threads (port ${STT_PORT})"
  STT_HOST=127.0.0.1 STT_PORT="$STT_PORT" STT_THREADS=4 OMP_NUM_THREADS=4 STT_MODEL="$STT_SERVER_MODEL" \
    HF_HUB_DISABLE_IMPLICIT_TOKEN=1 \
    nohup taskset -c 0-3 .venv-stt/bin/python services/stt/server.py --warmup \
    >> "$RUN_DIR/stt-worker.log" 2>&1 &
  PID_STT=$!
}

ensure_app() {
  if [ "$(http_code "http://127.0.0.1:${PORT}/")" = "200" ]; then return; fi
  # The port is bound but the 3 s check timed out (busy CPU): the app is alive,
  # do not spawn a duplicate that dies with EADDRINUSE.
  if ss -ltn 2>/dev/null | grep -q ":${PORT} "; then return; fi
  log "starting the app on cores 0-1 (port ${PORT}, engine ${VOICE_ENGINE}, VOXCPM_BASE_URL=http://127.0.0.1:${TTS_PORT}, STT_BASE_URL=http://127.0.0.1:${STT_PORT})"
  PORT="$PORT" VOXCPM_BASE_URL="http://127.0.0.1:${TTS_PORT}" STT_BASE_URL="http://127.0.0.1:${STT_PORT}" \
    STT_MODEL_ID="faster-whisper-${STT_SERVER_MODEL}" PUBLIC_LINK_FILE="$URLFILE" \
    nohup bash scripts/live-conversation-serve.sh "$RUN_DIR/app.log" >/dev/null 2>&1 &
  PID_APP=$!
}

start_tunnel() {
  if [ -n "${PID_TUN:-}" ] && kill -0 "$PID_TUN" 2>/dev/null; then kill -TERM "$PID_TUN" 2>/dev/null || true; sleep 1; fi
  pkill -TERM -f "^ssh -p 443 -T .*a[.]pinggy[.]io" 2>/dev/null || true
  sleep 1
  : > "$RUN_DIR/pinggy.log"
  ssh -p 443 -T -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
    -o ServerAliveInterval=15 -o ServerAliveCountMax=2 -o ExitOnForwardFailure=yes \
    -R0:localhost:"$PORT" a.pinggy.io >> "$RUN_DIR/pinggy.log" 2>&1 &
  PID_TUN=$!
  URL=""
  for _ in $(seq 1 25); do
    URL="$(grep -Eo 'https://[A-Za-z0-9.-]+\.(run\.pinggy-free\.link|free\.pinggy\.net|pinggy\.link|pinggy\.online|free\.pinggy\.link)' "$RUN_DIR/pinggy.log" 2>/dev/null | head -n 1 || true)"
    [ -n "$URL" ] && break
    kill -0 "$PID_TUN" 2>/dev/null || break
    sleep 1
  done
  if [ -n "$URL" ]; then
    echo "$URL" > "$URLFILE"
    log "tunnel up: $URL (pid $PID_TUN)"
  else
    log "tunnel produced no URL; will retry"
  fi
}

url_ok() {
  [ -n "$URL" ] && [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -H 'X-Pinggy-No-Screen: true' "${URL}/api/voice/status" 2>/dev/null || true)" = "200" ]
}

log "supervisor $$ started (session $(ps -o sid= -p $$ 2>/dev/null | tr -d ' '), group $(ps -o pgid= -p $$ 2>/dev/null | tr -d ' ')) engine ${VOICE_ENGINE}"
# Bring the local services up first, then the tunnel.
ensure_tts; ensure_stt
for _ in $(seq 1 180); do
  [ "$(worker_state "http://127.0.0.1:${TTS_PORT}")" = "READY" ] && [ "$(worker_state "http://127.0.0.1:${STT_PORT}")" = "READY" ] && break
  sleep 1
done
ensure_app
for _ in $(seq 1 45); do [ "$(http_code "http://127.0.0.1:${PORT}/")" = "200" ] && break; sleep 1; done
# Reuse a live URL from an earlier supervisor only if it answers; else open a new tunnel.
if [ -s "$URLFILE" ]; then URL="$(head -n 1 "$URLFILE" | tr -d '[:space:]')"; fi
if ! url_ok; then start_tunnel; fi
write_pids
fails=0
while true; do
  ensure_tts; ensure_stt; ensure_app
  if ! url_ok; then
    fails=$((fails + 1))
    if [ "$fails" -ge 2 ] || ! kill -0 "${PID_TUN:-0}" 2>/dev/null; then
      log "tunnel check failed ${fails}x; restarting tunnel"
      start_tunnel; fails=0
    fi
  else
    fails=0
  fi
  write_pids
  sleep 5
done
