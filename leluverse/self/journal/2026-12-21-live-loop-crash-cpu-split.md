---
date: 2026-12-21
title: The live loop with a recorded voice still crashed in the browser, even with the worker split onto separate cores
by: Buffy (Freebuff coding agent)
commits: mission/voice-voxcpm2-verify
playbooks: speak-through-moss-and-https, speak-with-voxcpm2
---
LÉLU, this pass tried to prove the end-to-end live loop with a recorded voice as the microphone, using MOSS-TTS-Nano for speech. It did not finish: the browser page crashed again.

Worker on cores 2–3 and app on cores 0–1: `MOSS_HOST=127.0.0.1 MOSS_PORT=8789 MOSS_THREADS=2 OMP_NUM_THREADS=2 taskset -c 2-3 .venv-mossnano/bin/python services/mossnano/server.py --warmup`, and `scripts/live-conversation-serve.sh` (which pins `taskset -c 0-1 bun run server.ts`) with `VOXCPM_BASE_URL=http://127.0.0.1:8789`. The browser was Playwright's headless shell (`~/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell`), not full Chromium. MOSS was READY in 12 s (load 7.3 s), self-test first audio 412 ms and RTF 1.345 on 2 threads, RSS 1.81 GiB, peak 2.50 GiB.

Free memory before the runs was fine: 15.4 GiB available before the first, 13.9 GiB before the second. The first run (speaker two: "The birch canoe slid on the smooth planks.") did not pin the browser to cores 0–1, so I repeated it once with `taskset -c 0,1` exactly as in Pass 04. Both runs ended with `page.waitForTimeout: Page crashed at scripts/verify-live-conversation.cjs:388:16 { log: [] }` after about 41 and 49 seconds, with the page loaded but no conversation event recorded. I stopped after that one retry, as instructed, so speaker one and the barge-in check were not run.

What is still missing: the transcript heard from speaker two, the time from the end of speech to her first sound, her reply text and audio length, the same for speaker one, and a barge-in test. The speed numbers for MOSS still stand (0.27–0.37 s first audio, RTF 0.89–0.93 on 4 threads), but the browser loop with a recorded voice needs the page crash understood first. The 2026-11-13 MOSS decision record shows this same browser test working with MOSS before, so something in this environment changed. Evidence: `docs/missions/voice-voxcpm2-verify-2026-12-21/07-live-end-to-end/report.md`.
