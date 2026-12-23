#!/usr/bin/env bash
# ==========================================================
# LÉLU — start the live voice stack with a public HTTPS link (Pinggy)
#
#   bash scripts/live-voice-serve.sh
#
# Starts, in one command:
#   1. MOSS-TTS-Nano speech worker, warm, cores 2-3 (VOXCPM_BASE_URL target)
#   2. the built app (bun run server.ts), cores 0-1, VOXCPM_BASE_URL=http://127.0.0.1:8789
#   3. a Pinggy HTTPS tunnel to the app on port 4173
# Then prints the public link and checks (from outside, X-Pinggy-No-Screen):
#   /, /api/voice/status, /api/neko/status
# The worker, app and tunnel keep running in the background after the script exits.
# No Docker, no Neko, no paid API, no sign-in.
# ==========================================================
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PORT:-4173}"
MOSS_PORT="${MOSS_PORT:-8789}"
RUN_DIR="${LELU_RUN_DIR:-/tmp/lelu-live-voice}"
mkdir -p "$RUN_DIR"
# missing .venv-stt is reported below; the app/worker still start
export PATH="$HOME/.bun/bin:$HOME/.local/bin:/tmp/vtools:$PATH"

# Keys: only the ones the app allowlist passes (Groq/Cerebras); never print them.
if [ -f .env.local ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env.local
  set +a
fi
if [ -z "${GROQ_API_KEY:-}" ] && [ -n "${GROQ_API_KEY_1:-}" ]; then
  export GROQ_API_KEY="$GROQ_API_KEY_1"
fi

# 1. MOSS worker, warm, cores 2-3 -----------------------------------------
if [ "$(curl -s --max-time 2 "http://127.0.0.1:${MOSS_PORT}/health" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("state"))' 2>/dev/null || true)" != "READY" ]; then
  echo "[live-voice] starting MOSS-TTS-Nano worker on cores 2-3 (port ${MOSS_PORT})…"
  MOSS_HOST=127.0.0.1 MOSS_PORT="$MOSS_PORT" MOSS_THREADS=2 OMP_NUM_THREADS=2 \
    nohup taskset -c 2-3 .venv-mossnano/bin/python services/mossnano/server.py --warmup \
    > "$RUN_DIR/moss-worker.log" 2>&1 &
  for _ in $(seq 1 60); do
    [ "$(curl -s --max-time 2 "http://127.0.0.1:${MOSS_PORT}/health" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("state"))' 2>/dev/null || true)" = "READY" ] && break
    sleep 1
  done
fi
if [ "$(curl -s --max-time 2 "http://127.0.0.1:${MOSS_PORT}/health" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("state"))' 2>/dev/null || true)" != "READY" ]; then
  echo "[live-voice] ERROR: MOSS worker is not READY. See $RUN_DIR/moss-worker.log" >&2
  tail -n 5 "$RUN_DIR/moss-worker.log" >&2 || true
  exit 1
fi
echo "[live-voice] MOSS worker READY on 127.0.0.1:${MOSS_PORT}"

# 1b. Local Whisper STT worker, warm, cores 2-3 ---------------------------
STT_PORT="${STT_PORT:-8790}"
STT_SERVER_MODEL="${STT_MODEL:-${STT_SERVER_MODEL:-distil-small.en}}"
export STT_BASE_URL="http://127.0.0.1:${STT_PORT}"
export STT_MODEL="$STT_SERVER_MODEL"
export STT_MODEL_ID="faster-whisper-${STT_SERVER_MODEL}"
if [ "$(curl -s --max-time 2 "http://127.0.0.1:${STT_PORT}/health" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("state"))' 2>/dev/null || true)" != "READY" ]; then
  echo "[live-voice] starting local Whisper STT (${STT_SERVER_MODEL}) on all 4 cores, 4 threads (port ${STT_PORT})…"
  STT_HOST=127.0.0.1 STT_PORT="$STT_PORT" STT_THREADS=4 OMP_NUM_THREADS=4 STT_MODEL="$STT_SERVER_MODEL" HF_HUB_DISABLE_IMPLICIT_TOKEN=1 \
    nohup taskset -c 0-3 .venv-stt/bin/python services/stt/server.py --warmup \
    > "$RUN_DIR/stt-worker.log" 2>&1 &
  for _ in $(seq 1 45); do
    [ "$(curl -s --max-time 2 "http://127.0.0.1:${STT_PORT}/health" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("state"))' 2>/dev/null || true)" = "READY" ] && break
    sleep 1
  done
fi
if [ "$(curl -s --max-time 2 "http://127.0.0.1:${STT_PORT}/health" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("state"))' 2>/dev/null || true)" != "READY" ]; then
  echo "[live-voice] ERROR: local STT is not READY. See $RUN_DIR/stt-worker.log" >&2
  tail -n 5 "$RUN_DIR/stt-worker.log" >&2 || true
  exit 1
fi
if [ ! -x .venv-stt/bin/python ]; then
  echo "[live-voice] NOTE: .venv-stt is missing; run: uv venv .venv-stt --python 3.12 && uv pip install --python .venv-stt/bin/python faster-whisper imageio-ffmpeg" >&2
fi
echo "[live-voice] local Whisper STT READY on 127.0.0.1:${STT_PORT} (model ${STT_SERVER_MODEL}, public route /api/voice/stt)"

# 2. App, cores 0-1, pointing at MOSS -------------------------------------
if [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "http://127.0.0.1:${PORT}/" || true)" != "200" ]; then
  echo "[live-voice] starting the app on cores 0-1 (port ${PORT}, VOXCPM_BASE_URL=http://127.0.0.1:${MOSS_PORT})…"
  PORT="$PORT" VOXCPM_BASE_URL="http://127.0.0.1:${MOSS_PORT}" \
    nohup bash scripts/live-conversation-serve.sh "$RUN_DIR/app.log" >/dev/null 2>&1 &
  for _ in $(seq 1 45); do
    [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "http://127.0.0.1:${PORT}/" || true)" = "200" ] && break
    sleep 1
  done
fi
if [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "http://127.0.0.1:${PORT}/" || true)" != "200" ]; then
  echo "[live-voice] ERROR: the app is not answering on port ${PORT}. See $RUN_DIR/app.log" >&2
  tail -n 5 "$RUN_DIR/app.log" >&2 || true
  exit 1
fi
echo "[live-voice] app is up on http://127.0.0.1:${PORT}"

# 3. Pinggy HTTPS tunnel ---------------------------------------------------
TUNNEL_LOG="$RUN_DIR/pinggy.log"
URL_RE='https://[A-Za-z0-9.-]+\.(run\.pinggy-free\.link|free\.pinggy\.net|pinggy\.link|pinggy\.online|free\.pinggy\.link)'
if ! grep -Eqo "$URL_RE" "$TUNNEL_LOG" 2>/dev/null || ! pgrep -f "[s]sh .*a\.pinggy\.io" >/dev/null 2>&1; then
  echo "[live-voice] opening the Pinggy HTTPS tunnel…"
  : > "$TUNNEL_LOG"
  nohup ssh -p 443 -T -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
    -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes \
    -R0:localhost:"$PORT" a.pinggy.io > "$TUNNEL_LOG" 2>&1 &
fi
URL=""
for _ in $(seq 1 30); do
  URL="$(grep -Eo "$URL_RE" "$TUNNEL_LOG" 2>/dev/null | head -n 1 || true)"
  [ -n "$URL" ] && break
  sleep 1
done
if [ -z "$URL" ]; then
  echo "[live-voice] ERROR: no Pinggy URL was printed. See $TUNNEL_LOG" >&2
  tail -n 8 "$TUNNEL_LOG" >&2 || true
  exit 1
fi
echo "[live-voice] public link: ${URL}/"

# 4. Checks from outside (Pinggy screen-free header) ----------------------
echo "[live-voice] outside checks (X-Pinggy-No-Screen: true):"
for path in / /api/voice/status /api/neko/status; do
  out="$(curl -sS -H 'X-Pinggy-No-Screen: true' --max-time 25 -o "$RUN_DIR/check$(echo "$path" | tr '/' '_').body" -w '%{http_code} %{size_download}' "${URL}${path}" 2>"$RUN_DIR/check.err" || echo "FAIL $(cat "$RUN_DIR/check.err" 2>/dev/null)")"
  echo "[live-voice]   ${path}: HTTP/bytes = ${out}"
  head -c 220 "$RUN_DIR/check$(echo "$path" | tr '/' '_').body" 2>/dev/null; echo
done
# Local STT through the public link: POST a short WAV (services/stt/sample.wav)
STT_SAMPLE="${STT_SAMPLE:-services/stt/sample.wav}"
if [ -f "$STT_SAMPLE" ]; then
  out="$(curl -sS -H 'X-Pinggy-No-Screen: true' -H 'Content-Type: audio/wav' --data-binary "@${STT_SAMPLE}" --max-time 40 -o "$RUN_DIR/check_stt.body" -w '%{http_code} %{size_download}' "${URL}/api/voice/stt" 2>"$RUN_DIR/check.err" || echo "FAIL $(cat "$RUN_DIR/check.err" 2>/dev/null)")"
  echo "[live-voice]   POST /api/voice/stt: HTTP/bytes = ${out}"
  head -c 260 "$RUN_DIR/check_stt.body" 2>/dev/null; echo
else
  echo "[live-voice]   POST /api/voice/stt: skipped (no sample at $STT_SAMPLE)"
fi
echo "[live-voice] worker log: $RUN_DIR/moss-worker.log · stt log: $RUN_DIR/stt-worker.log · app log: $RUN_DIR/app.log · tunnel log: $TUNNEL_LOG"
