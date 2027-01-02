#!/usr/bin/env bash
# LÉLU — on one machine, her ears come first.
#
# Speech-to-text, the page and the app stay at 0. What can wait a moment steps
# back: the local language model, then the browser that reads pages for her.
# (The voice engine does this itself: services/voxcpm/server_gguf.py.)
#
# Linux shares the cores between sessions and ignores `nice` across them; the
# value that counts is the session's own, in /proc/<pid>/autogroup. Run again
# after one of them was restarted. Only your own processes are touched.
set -u
step_back() { # <pattern> <value 0-19>
  local pid
  for pid in $(pgrep -u "$(id -u)" -f "$1"); do
    for _ in 1 2 3 4 5; do
      [ "$(awk '{print $3}' "/proc/$pid/autogroup" 2>/dev/null)" = "$2" ] && break
      (echo "$2" > "/proc/$pid/autogroup") 2>/dev/null && break
      sleep 0.15 # one change per moment is allowed
    done
  done
}
step_back "${LLM_PATTERN:-llama-server.*(qwen|instruct)}" 8
step_back "${BROWSER_PATTERN:-^/usr/lib/chromium/}" 10
for name in "stt/server.py" "VoxCPM2-Q8" "${LLM_PATTERN:-llama-server.*(qwen|instruct)}" "${BROWSER_PATTERN:-^/usr/lib/chromium/}"; do
  pid="$(pgrep -u "$(id -u)" -f "$name" | head -1)"
  [ -n "$pid" ] && echo "$name: $(cat "/proc/$pid/autogroup" 2>/dev/null)"
done
exit 0
