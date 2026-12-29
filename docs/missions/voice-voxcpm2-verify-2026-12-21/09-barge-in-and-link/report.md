# Pass 09 — Barge-in timed during playback, and one-command HTTPS link (5-minute clock: 21:46:31–21:51:31 UTC)

**Playback stop gap: 1.02 s** (clip started 36.00 s, audio context suspended 37.02 s) — **did not meet the 0.5 s pass mark.** **Did she answer the new input: yes** (text and voice). **HTTPS link answered from outside: https://ltaiw-15-204-142-8.run.pinggy-free.link** (all three checks HTTP 200).

## 1. Barge-in timed right

Run: `live-bargein/moss-bargein.json` (exit 0, 21:46:52–21:47:57; 0 crashes).

- Setup: same as Pass 08 — MOSS on cores 2–3 (`MOSS_THREADS=2 OMP_NUM_THREADS=2 taskset -c 2-3 … services/mossnano/server.py --warmup`), app on cores 0–1 with `VOXCPM_BASE_URL=http://127.0.0.1:8789` (`workerRtf: 1.416`), Playwright headless shell on cores 0–1, 390×844 emulation, synthetic microphone WAV only, no paid API, no sign-in.
- Microphone file `mic-barge-in.wav` (66 s): `sil:8, q, sil:12, q, sil:6, q, sil:25` where `q` is speaker two's clip ("The birch canoe slid on the smooth planks. … Glue the sheet."): lead-in clip 8–13 s, question 25–30 s, second input 36–41 s.
- Why 36.0 s: in the earlier speaker-two run her first sound was scheduled at 33.53 s (and playback still running at 46.66 s), so 36.0 s is about 2.4 s into audible playback. This run's playback window for reply 1 was 33.52 s (first scheduled chunk) to 37.02 s (suspended) — the clip started inside it.

Facts from the page timeline (seconds after the single microphone tap at 0.08 s):

| Event | Time |
|---|---|
| Her reply 1 first scheduled chunk | 33.52 s (state `Speaking`, `audioPlaying: true` at 33.59 s) |
| **Second clip starts** (36–41 s in the microphone WAV) | **36.00 s** |
| Her `userSpeaking: true`, state `Hearing you…`, `held: true`, `audioPlaying: false` | 37.07 s |
| AudioContext `suspend` event (last sound moment recorded by the page) | **37.02 s** |
| **Stop gap** (clip start → playback stopped) | **1.02 s** — **fails the 0.5 s pass mark** |
| Pending TTS request aborted (`net::ERR_ABORTED`, 6.39 s after it began) | 39.92 s |
| Her first turn outcome | `spoke`, audio cut mid-reply by the hold |

- **Was the first reply cut? Yes.** Reply 1 text was "Alright, got it. Want some tips on the best glue and technique for that sheet?". Its first clause ("Alright, got it.") had played; playback was suspended at 37.02 s during the rest, and the pending TTS request was aborted at 39.92 s. `bargeIns: 1`, and the screenshot `moss-bargein-04-held-for-barge-in.jpg` shows the held state.
- **Echo handling:** while held, the echo-suppression guard dropped a duplicate "Glue the sheet." turn (`outcome: echo-suppressed`) and kept the real new input.
- **New input heard:** "The Birch Canoe slid on the smooth planks." (user message 40.00–42.05 s).
- **Her answer text:** "Right—so for the sheet, a waterproof wood glue or two-part epoxy works best. Clean both surfaces, apply a thin, even layer, press together, and clamp for at least 30 minutes (longer if you can). Keep the joint moist for epoxy, and wipe away any excess before it skins over. What material is the sheet you're bonding?"
- **Her answer audio:** first chunk 43.74 s (state `Speaking` at 43.40 s), reply text at 43.20 s; **about 5.8 s of the answer was voiced** (109 scheduled chunks, 43.35–49.16 s, sum 5.85 s) before the 48 s session ended by tap at 49.20 s, so the last clause ("Keep the joint moist…", requested at 48.88 s) was cut by the session end, not by a barge-in. Full answer audio length is therefore not the whole text; the played part is 5.8 s.
- **Why the gap is 1.02 s, not ≤0.5 s:** the page does not stop on clip start; it stops when voice-activity detection declares the user is speaking (`userSpeaking: true` at 37.07 s; audio suspended 37.02 s). With this clip the detector fired about 1.0 s after the clip began (clip leading edge + VAD onset time). The stop itself is immediate once detected (suspend at 37.02 s, state flag at 37.07 s, 0.05 s apart). Meeting 0.5 s from clip start would need a faster voice-onset trigger (shorter VAD window or an amplitude gate at the capture stream). Not changed here.

## 2. One HTTPS link for Heru's iPhone: `scripts/live-voice-serve.sh`

Exact one-line command:

```
bash scripts/live-voice-serve.sh
```

What the script does (committed as `scripts/live-voice-serve.sh`):

1. Writes nothing secret; loads `.env.local` only to take `GROQ_API_KEY_1` as `GROQ_API_KEY` and passes the same allowlist as `scripts/live-conversation-serve.sh`.
2. Starts the MOSS worker warm: `MOSS_HOST=127.0.0.1 MOSS_PORT=8789 MOSS_THREADS=2 OMP_NUM_THREADS=2 nohup taskset -c 2-3 .venv-mossnano/bin/python services/mossnano/server.py --warmup` and waits for `state: READY` (reuses it if already ready).
3. Starts the app on cores 0–1 with `PORT=4173 VOXCPM_BASE_URL=http://127.0.0.1:8789` through `scripts/live-conversation-serve.sh` (`taskset -c 0-1 bun run server.ts`) and waits for HTTP 200.
4. Opens the Pinggy tunnel: `ssh -p 443 -T -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes -R0:localhost:4173 a.pinggy.io` in the background, reads the public URL from the log, prints it.
5. Checks the link from outside with `X-Pinggy-No-Screen: true` on `/`, `/api/voice/status` and `/api/neko/status`, printing status code, bytes and a short body for each.
6. Leaves worker, app and tunnel running; logs are in `/tmp/lelu-live-voice/{moss-worker,app,pinggy}.log`.
7. No Docker, no Neko.

Outside check output from the actual run (`link-check.log`, script exit 0):

| Path | HTTP | Bytes | Body (start) |
|---|---|---|---|
| `/` | 200 | 2097 | `<!doctype html> <html lang="en"> <head> …` |
| `/api/voice/status` | 200 | 175 | `{"configured":true,"stt":false,"voiceId":"worker:lelu-reference","modelId":"eleven_v3","sttModelId":"scribe_v1","provider":"speech-worker","localVoice":true,"workerRtf":1.459}` |
| `/api/neko/status` | 200 | 196 | `{"configured":false,"reachable":false,"service":"m1k1o/neko","httpPort":8080,…,"message":"Neko is not configured. …"}` (expected: Neko is not used) |

- **Public link:** https://ltaiw-15-204-142-8.run.pinggy-free.link （Pinggy also printed a second hostname in the SSH banner; the script picks the first `https://…` URL).
- The Pinggy banner says it is an unauthenticated tunnel that **expires in 60 minutes**. The link works only while the script's `ssh` process is alive on this machine. It is an HTTPS link with Pinggy's own certificate; no app sign-in was added.
- Run twice: the second run reused the ready worker, the app and the live tunnel, printed the same link and the same three 200 results.

**For Heru on the iPhone:** open the link in Safari over HTTPS, tap the microphone button (the tap is needed for audio on iPhone), allow the microphone when asked. Voice comes from MOSS-TTS-Nano through `/api/voice/tts`; VoxCPM2 remains the quality voice on port 8788. Not tested on a real phone: permission prompt/denial, iOS audio unlock, live echo and mobile network delay.

## Clock and slowest step

Start 21:46:31 UTC; barge-in run finished 21:47:57; tunnel script working and checked 21:49:25. Slowest step: the barge-in browser session (65 s fixed window, of which the conversation took ~49 s) and the first tunnel open (Pinggy prints the URL after a few seconds and the first script attempt failed to match its newer domains `run.pinggy-free.link` / `free.pinggy.net`; fixed, then it passed). Work needing changes stopped at 21:51; no barge-in retry was made, so the 1.02 s gap stands as measured.

## Files

- `live-bargein/` (JSON, 7 screenshots including `moss-bargein-04-held-for-barge-in.jpg`), `mic-barge-in.wav`, `mic-barge/`, `browser-pw-bargein.log`
- `link-check.log`, `outside_.body`, `outside__api_voice_status.body`, `outside__api_neko_status.body`, `curl.err`
- Logs: `/tmp/lelu-live-voice/{moss-worker,app,pinggy}.log`
- Script: `scripts/live-voice-serve.sh` (new)
