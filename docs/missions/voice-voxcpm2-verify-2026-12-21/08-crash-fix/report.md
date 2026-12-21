# Pass 08 — Crash diagnosed and fixed; live loop with recorded voices completed (5-minute clock: 21:40:39–21:45:39 UTC)

**A. Crash cause in one line:** the browser ran with Chromium's default shared-memory path (`/dev/shm` is only 2.0 GiB in this container) and without `--disable-dev-shm-usage`; with the added launch flags the renderer never crashed again (3 runs, 3 exits 0, and `DEBUG=pw:browser` shows no crash message).

**B. Live run completed: YES.** Speaker two, speaker one and a third barge-in attempt all completed and wrote full JSON.

## Launch arguments — the fix

Edit in `scripts/verify-live-conversation.cjs` (one line): the harness now passes
`["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--disable-dev-shm-usage", "--disable-gpu", "--disable-software-rasterizer"]`
plus the fake-audio flags (`--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`, `--use-file-for-fake-audio-capture=<mic.wav>%noloop`).

Full launch line printed by `DEBUG=pw:browser` (first line of `browser-pw.log`):
Playwright launches `/workspace/homes/08b9446b23915c387202776a/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell` with Playwright's defaults, then `--no-sandbox --no-sandbox --autoplay-policy=no-user-gesture-required --disable-dev-shm-usage --disable-gpu --disable-software-rasterizer --use-fake-ui-for-media-stream --use-fake-device-for-media-stream --use-file-for-fake-audio-capture=.../06-live-engine/mic-speaker2.wav%noloop --user-data-dir=/tmp/playwright_chromiumdev_profile-... --remote-debugging-pipe --no-startup-window`.

`/dev/shm` before the run:
```
Filesystem      Size  Used Avail Use% Mounted on
shm             2.0G     0  2.0G   0% /dev/shm
```
Free memory before the run: 15,988 MiB total, 528 used, 15,459 available (`free-before.txt`).

## Browser stderr

Captured with `DEBUG=pw:browser`. The last 100 lines of each run are saved as `browser-stderr-last100.txt` (speaker two), `browser-stderr-speaker1-last100.txt`, `browser-stderr-bargein-last100.txt`. The only stderr errors at start are three harmless D-Bus messages (`Failed to connect to the bus: ... /run/dbus/system_bus_socket`); the rest is Playwright protocol traffic. **No crash line, no shared-memory error, no audio-device error, no wasm error** in any of the three runs. `grep -c "Page crashed"` = 0 in all three logs. Exit code 0 each time.

## Setup (unchanged core split, no paid API, no sign-in)

- Worker, cores 2–3: `MOSS_HOST=127.0.0.1 MOSS_PORT=8789 MOSS_THREADS=2 OMP_NUM_THREADS=2 taskset -c 2-3 .venv-mossnano/bin/python services/mossnano/server.py --warmup` (READY 21:40:58; `/api/voice/status`: `speech-worker`, `workerRtf: 1.089`).
- App, cores 0–1: `bash scripts/live-conversation-serve.sh` (runs `taskset -c 0-1 bun run server.ts`) with `VOXCPM_BASE_URL=http://127.0.0.1:8789` (app 200 at 21:40:59). VoxCPM2 stays the quality voice on 8788.
- Browser, cores 0–1: `DEBUG=pw:browser taskset -c 0,1 node scripts/verify-live-conversation.cjs --mic <wav> --out <dir> --label <name> --mobile --duration 46`, `PW_CHROMIUM` unset → Playwright headless shell only (no need for the Neko/namespace Chromium fallback).
- Microphone files: `../06-live-engine/mic-speaker2.wav` (Open Speech "The birch canoe slid on the smooth planks." + the cut start of the next sentence "Glue the sheet…"), `../06-live-engine/mic-speaker1.wav` (her reference clip, first 6 s, twice), `mic-barge-in.wav` (speaker two again at 34.5–39.5 s).

## Run 1 — speaker two (21:41:03–21:42:05, exit 0, 62 s)

- **Transcript heard:** "Birch Canoe Slid on the Smooth Planks. Glue the sheet." (Whisper; the mic clip contains the whole first sentence and the cut beginning of the next one — "Glue the sheet." is real audio in the clip, so this is faithful, not an error).
- **First sound of her reply after the audio ended:** clip 2 played 25.0–30.0 s; her first audio chunk was scheduled at **33.53 s** → **3.53 s after speech end**. Whisper returned at 31.00 s; reply text at 33.02 s; first audio latency from text 2.53 s (first audible 2.56 s).
- **Reply text:** "Alright, let's get that sheet glued. Do you have the adhesive and the sheet on hand, or should I walk you through picking the right glue?"
- **Reply audio length:** played 33.53 → 46.66 s = **13.1 s** (two clauses generated one after the other; worker RTF ~1.1 on 2 threads).
- Engine: MOSS-TTS-Nano (`speech-worker`), states Listening → Hearing you… → Transcribing → Generating her voice… → Speaking → ended; one mic tap at 0.08 s.

## Run 2 — speaker one, her reference clip first 6 s (21:42:12–21:43:15, exit 0, 63 s)

- **Transcript heard:** "…to bring them tribute from the temple to guide them here. My only wish is to…" (the 6 s excerpt cuts the sentence; Whisper heard the words inside it).
- **First sound of her reply after the audio ended:** clip 2 played 26.0–32.0 s; first audio chunk at **36.71 s** → **4.71 s after speech end**. Reply text at 36.33 s; first audio latency from text 3.51 s.
- **Reply text:** "Here's a possible ending: 'My only wish is to see them reach the sanctuary unharmed, the temple's tribute lighting their way and the gods' blessing guiding each step.'" (she continued her own reference story rather than answering a question, because the clip is a story excerpt).
- **Reply audio length:** played 36.71 → 47.75 s = **11.0 s**.

## Run 3 — barge-in attempt (21:43:41–21:44:49, exit 0, 68 s)

- Speaker two asked first (heard as "Birch Canoe Slid on the Smooth Planks. Glue the sheet."). The same clip was fed again at 34.5–39.5 s, planned to land while her reply was playing.
- **Result: the interruption arrived before her audio started.** Her first turn outcome is `superseded` (not `cancelled`), `bargeIns: 0`, and the recording has no playback chunk for turn 1. The page was in "Transcribing" at 35.88 s, so she had not reached "Speaking" yet. Her answer to the first question was never heard.
- **She answered the new input:** transcript "The Birch Canoe Slid on the Smooth Planks. Glue the sheet." at 38.99–41.71 s; reply text at 43.22 s: "Right — so I'm gluing the sheet now. The canoe's already on the smooth planks, and the adhesive is applied; it'll set as soon as the glue cures."; audio played **43.74 → 49.17 s = 5.4 s**.
- So "playback stops within 0.5 s" was **not tested** in this run — there was no audible playback at the moment of interruption. It is not a failure of the stop logic; the timing missed it.

## Can a person hold a conversation?

Yes on this evidence: with MOSS-TTS-Nano the reply text appears about 2–3 s after speech ends, the first sound about **3.5–4.7 s** after speech ends on 2 worker cores, and the reply plays at about real time. The worst wait a person feels is the **~4.7 s gap** from the end of their sentence to the first sound of her voice (plus about 3 s of that is Whisper + chat reply time). That is usable, turn-by-turn, though slower than a human pause. With 4 worker cores the engine part is faster (Pass 06: first audio 0.27–0.37 s, RTF 0.89–0.93).

**Honest limits:** the microphone is a synthetic WAV file, not a person speaking into a phone; the viewport is iPhone 13 emulation, not a phone. The barge-in-while-audible case still needs a run where the second clip starts while the playback is measured as playing (about 33.5–34.5 s here would have hit only the first clause's start; this attempt came at 34.5 s while the reply was still in generation under the 2-thread worker). Still to test on a real phone: microphone permission prompt and denial, iOS tap gesture, live echo, and network latency.

## Clock and slowest step

Start 21:40:39 UTC; the runs finished at 21:44:49. Slowest step: the browser live loop (62–68 s per run, mostly the fixed 46–48 s session duration), followed by diagnosing and adding the launch flags (about 2 minutes including worker/app boot). At 5 minutes (21:45:39) I stopped new work; the barge-in timing miss above is reported as measured, with no retry.

## Files

`dev-shm-before.txt`, `free-before.txt`, `browser-pw.log` (+ `-speaker1`, `-bargein`), `browser-stderr-last100.txt`, `browser-stderr-speaker1-last100.txt`, `browser-stderr-bargein-last100.txt`, `live-speaker2/`, `live-speaker1/`, `live-bargein/`, `mic-barge-in.wav`, `mic-barge/`, `summary.txt` (report script failed on directory args, see below), and code change `scripts/verify-live-conversation.cjs` (launch flags only).

Note: `scripts/live-conversation-report.cjs` exited 1 with `EISDIR` when given output directories; the JSON files themselves were complete and were read directly for this report.
