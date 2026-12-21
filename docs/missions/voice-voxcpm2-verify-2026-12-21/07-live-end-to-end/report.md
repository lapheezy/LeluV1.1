# Pass 07 — End-to-end live conversation with a recorded voice as the microphone (5-minute clock: 21:37:39–21:42 UTC)

**Result: the browser crashed again, with the exact core split requested. Per the instruction, I stopped after the one retry. No transcript, no reply, no first-audio time and no barge-in were obtained. Speaker two was run; speaker one and the barge-in check were not reached.**

## Crash line (both attempts)

```
page.waitForTimeout: Page crashed
    at /workspace/chats/08b9446b23915c387202776a/scripts/verify-live-conversation.cjs:388:16 {
  log: []
}
```

The crash happened with an empty event log (`log: []`), after the page loaded (`moss-speaker2-01-loaded.jpg` exists) and before any conversation event was recorded. No app or worker error appears in the logs at the same time.

## Setup (the commands used)

Worker (MOSS-TTS-Nano, only cores 2 and 3, 2 threads):

```
MOSS_HOST=127.0.0.1 MOSS_PORT=8789 MOSS_THREADS=2 OMP_NUM_THREADS=2 \
  taskset -c 2-3 .venv-mossnano/bin/python services/mossnano/server.py --warmup \
  > /tmp/vlogs/moss-worker-07.log 2>&1 &
```

- READY 12 s after start (load 7.3 s); self-test first audio 412 ms, 1.71 s audio, RTF 1.345 on 2 cores; RSS 1.81 GiB, peak 2.50 GiB.

App (cores 0 and 1, inside `scripts/live-conversation-serve.sh` → `taskset -c 0-1 bun run server.ts`):

```
set -a; . ./.env.local; set +a
export GROQ_API_KEY="$GROQ_API_KEY_1" PATH="$HOME/.bun/bin:$PATH" VOXCPM_BASE_URL=http://127.0.0.1:8789
bash scripts/live-conversation-serve.sh /tmp/vlogs/app-07.log &
```

- HTTP 200 at 21:37:52. `/api/voice/status`: `provider: speech-worker`, `voiceId: worker:lelu-reference`, `workerRtf: 1.345`. VoxCPM2 stays the quality voice on port 8788 (`VOXCPM_BASE_URL=http://127.0.0.1:8788`).

Browser (Playwright Chromium headless shell, cores 0 and 1):

```
export LD_LIBRARY_PATH=/tmp/lelu-browser-libs/root/usr/lib/x86_64-linux-gnu \
       FONTCONFIG_FILE=/tmp/lelu-fonts.conf
unset PW_CHROMIUM
taskset -c 0,1 node scripts/verify-live-conversation.cjs \
  --mic docs/missions/voice-voxcpm2-verify-2026-12-21/06-live-engine/mic-speaker2.wav \
  --out docs/missions/voice-voxcpm2-verify-2026-12-21/07-live-end-to-end/live-speaker2 \
  --label moss-speaker2 --mobile --duration 46
```

- **Browser binary that ran:** Playwright's headless shell — `/workspace/homes/08b9446b23915c387202776a/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell` (not full Chromium; `PW_CHROMIUM` unset, `chromium-1234` not used).

## Free memory before the runs

From `free -m`:

| When | total | used | free | buff/cache | available |
|---|---|---|---|---|---|
| Before attempt 1 (21:37:39, worker and app not yet started) | 15988 MiB | 539 MiB | 7683 MiB | 8099 MiB | **15448 MiB** |
| Before attempt 2 (21:38:48, worker + app warm: 2131 MiB used) | 15988 MiB | 2131 MiB | 6089 MiB | 8101 MiB | **13856 MiB** |

Memory was not scarce. No out-of-memory message appears in the app log; the host has no readable kernel log here for the browser process.

## Attempts

1. **Attempt 1 (21:37:57–21:38:38, 41 s, exit 1):** speaker two microphone file (`mic-speaker2.wav`: 8 s silence, "The birch canoe slid on the smooth planks.", 12 s silence, same sentence again, 28 s silence). I had not pinned the harness process itself to cores 0–1, so this run was not the requested split; the browser could use all cores. Kept in `attempt1-no-browser-pin/`.
2. **Attempt 2 (21:38:48–21:39:37, 49 s, exit 1):** the one allowed retry, with the browser pinned `taskset -c 0,1` exactly as Pass 04, worker on cores 2–3, app on cores 0–1, Playwright headless shell. Crash line identical, event log empty. Kept in `live-speaker2/`, `live-speaker2.log`.

Per the instruction ("If the browser crashes again, print the crash line, the free memory before the run, and stop. Do not retry more than once"), I stopped there. The clock still had time, but the rule was to stop.

## What is missing (not zero — not measured)

- Speaker two: transcript heard, time from end of speech to first sound of her reply, reply text, reply audio length — **not obtained** (page crash).
- Speaker one (her reference clip, first 6 s): **not run**.
- Barge-in while her reply plays: **not run**.
- Can a person hold a conversation: **not re-proven end to end this pass**. The engine numbers from Pass 06 still stand (warm first audio 0.27–0.37 s, RTF 0.89–0.93 on 4 threads; 0.41 s / RTF 1.345 on 2 threads here), but the browser loop with a recorded voice has now crashed in two passes at the same place (about 40–50 s after browser start).

## What to look at next (not done here)

- Why the headless shell that ran 350 s in Pass 04 now crashes after ~40–50 s. Same browser version, binary and library folder are in use; what changed since Pass 04 includes the MOSS worker running alongside (Pass 04 used VoxCPM2 on cores 2–3), and the page itself is unchanged. A next pass could try (a) running the harness without the pool's worker warm-up request racing, (b) capturing Chromium stderr with `DEBUG=pw:browser` and checking `dmesg`/cgroup events, or (c) the full-Chromium binary was worse before (crashed at 76–340 s) — none tried now because the instruction was to stop.
- The recorded voice loop passed in the MOSS decision record on 2026-11-13 ("Browser E2E, iPhone 13 profile, WAV as microphone: Q1 heard, cognition replied in 3.1 s, audible 1.4 s later"), so the loop itself has worked before with MOSS on this repo.

## Files

- `attempt1-no-browser-pin/`, `live-speaker2/`, `live-speaker2.log`, `free-before-run2.txt`
- `app-07.log`, `moss-worker-07.log` (copies)
- Microphone file: `../06-live-engine/mic-speaker2.wav`
