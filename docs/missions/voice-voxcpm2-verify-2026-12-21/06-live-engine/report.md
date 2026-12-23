# Pass 06 — Live engine switched to MOSS-TTS-Nano (5-minute clock: 21:33:21–21:38 UTC)

**Top line:** live engine **MOSS-TTS-Nano (ONNX, ~100 M parameters)**; warm first audio **0.37 s** (0.27 s reported by the worker header); **RTF 0.89–0.93**; target met. **Can a person talk with it: yes by the measured speed — but the live loop with the two recorded voices did not complete inside the clock (browser page crash, then timeout), so the end-to-end recorded-voice conversation is not yet proven this pass.**

## Part 1 — MOSS behind the live route, warm at boot

- Installed with the repo's own script: `bash services/mossnano/install.sh` (anonymous, no token, no account) — exit 0 in **8 s** (warm caches), giving `.venv-mossnano/` and `.mossnano/` (code `OpenMOSS/MOSS-TTS-Nano@8b7bcc9`, weights `OpenMOSS-Team/MOSS-TTS-Nano-100M-ONNX` + `MOSS-Audio-Tokenizer-Nano-ONNX`).
- **Parameter count:** ~100 million (the model name `MOSS-TTS-Nano-100M-ONNX`; the worker's `/health` does not report a tensor count, so this is the model's published size).
- **Warm at boot:** `services/mossnano/server.py --warmup` loads the model, encodes the 12 s reference and runs a self-test before READY. Measured: **load 7.4 s, READY 10 s after process start**. `/health`: RSS **1.83–1.93 GiB**, peak **2.52 GiB** (VoxCPM2 was 6.6–7.0 GiB, peak 11.1 GiB).
- Worker self-test: "Hello, I'm ready." first audio **246 ms**, 1.71 s audio, RTF **1.144**.
- **Route:** same contract as VoxCPM2 (`/health`, `/v1/audio/speech`, WAV or PCM stream, 48 kHz, `X-Lelu-Engine`). The app was served with `VOXCPM_BASE_URL=http://127.0.0.1:8789`; `/api/voice/status` then reported `provider: "speech-worker"`, `voiceId: "worker:lelu-reference"`, `workerRtf: 0.888`. Quality voice stays on VoxCPM2 at port 8788. The flag that picks the worker is `VOXCPM_BASE_URL` (live = 8789, quality = 8788); no app code was changed this pass.

## Part 2 — Warm live-path numbers (direct to the worker on 8789)

10-word sentence: "Paris is the capital of France and it is beautiful."

| Measure | Run 1 (stream PCM) | Run 2 (WAV) |
|---|---|---|
| First audio | **0.366 s** (first PCM chunk) | **0.270 s** (`X-Lelu-First-Audio-Ms: 270`) |
| Total time | **2.972 s** | 3.697 s |
| Audio produced | 3.21 s | 4.16 s |
| RTF | **0.926** | **0.888** |
| Engine header | `X-Lelu-Engine: moss-tts-nano` | `X-Lelu-Engine: moss-tts-nano`, `X-Lelu-Voice: lelu-reference` |
| Cached | — | `X-Lelu-Cached: 0` (generated) |

Worker run on 4 threads, cores 0–3, already warm. Target (first audio under 2.5 s, RTF under 1.0): **met on both counts**. Raw: `moss-live-speed.json`; sample: `moss-10words.wav`.

## Part 3 — Other engines / sweep

| Engine | One-line result |
|---|---|
| **MOSS-TTS-Nano (ONNX, CPU)** | **Accepted for live.** First audio 0.27–0.37 s, RTF 0.89–0.93, ~1.9 GiB RSS on this 4-core CPU. |
| VoxCPM2 (CPU) | Rejected for live; kept as quality voice. First audio 8.22 s, RTF 12.4–14.4 at 6 steps on the same host (Pass 05). |
| Piper (`local-piper` path) | Not installed on this machine; not evaluated this pass (no ONNX voice present). |
| ElevenLabs | Paid voice, forbidden for this pass; never used. |
| Browser Web Speech voice | Not her voice (generic device voice); never used for replies. |

## Part 4 — Live loop with recorded voices as the microphone

Attempted, **not completed** before the clock stopped:

- Speaker two (`OSR_us_000_0010_8k.wav`, Open Speech Repository, sentence "The birch canoe slid on the smooth planks.") and speaker one (`services/voice-reference/lelu-voice-reference.m4a`, first 6 s) were prepared as microphone files (`mic-speaker2.wav`, `mic-speaker1.wav`: 8 s silence, clip, 12 s silence, clip again, 28 s silence). The repeat gives the headless browser's Web Speech fallback a lead-in voice, as in Pass 04.
- Run 1 (`live-speaker2`, 21:34:34–21:35:17): the app loaded (`moss-speaker2-01-loaded.jpg`), then the browser **crashed** ("page.waitForTimeout: Page crashed") while the MOSS worker was still pinned to cores 0–3 together with the app and browser. No transcript, no reply.
- Run 2 (`live-speaker1`, 21:35:17–21:36:00): same page crash.
- Fix tried: worker moved to cores 2–3 with 2 threads (`moss-worker-2c.log`), then speaker two was re-run; that command hit the 5-minute stop and was killed before it wrote a result. I did not see it finish.

So for this pass there is **no** recorded-voice live-run text, no first-audio timestamp after the voice stopped, and no reply text from the loop. Those fields are missing, not zero. From the measured engine speed a person could hold a conversation (RTF below 1, first sound about 0.3 s after the reply text starts), but the browser loop with the recorded voices must still be re-run with the worker on separate cores (cores 2–3) and the browser/app on cores 0–1 to prove it end to end.

**Why the earlier crash is likely a resource problem, not the engine:** in Pass 04 the same browser was stable for 350 s when the worker ran on cores 2–3 and the browser on cores 0–1. Here the first attempt put MOSS, the app and the browser on the same cores. This is a hypothesis; it is not yet verified because the retry ran out of clock.

## Part 5 — Flag and playbooks

- Same route (`/api/voice/tts`, 48 kHz PCM stream or WAV). The worker is selected with `VOXCPM_BASE_URL`: `http://127.0.0.1:8789` = MOSS live, `http://127.0.0.1:8788` = VoxCPM2 quality. Both can run at boot from `services/mossnano/workerctl.env` and `services/voxcpm/workerctl.py` (not installed as system services here — no root).
- Playbooks unchanged: `speak-through-moss-and-https` covers the MOSS worker; `speak-with-voxcpm2` covers the quality voice.
- No paid API, no sign-in was used.

## Clock and slowest step

Start 21:33:21 UTC; stop at 21:38 UTC (5 min). Slowest step: the browser live loop. Each attempt cost ~43 s until the page crash, and the post-crash attempt with the worker split onto cores 2–3 ran past the clock. Everything before the live loop (install, boot, warm numbers) took about 2 minutes in total.

## Files

- `moss-live-speed.json`, `moss-10words.wav` — warm live-path numbers and sample
- `mic-speaker1.wav`, `mic-speaker2.wav`, `mic-s1/q.wav`, `mic-s2/q.wav` — recorded voices used as microphone input
- `live-speaker1/`, `live-speaker2/` — partial first browser attempts (loaded page screenshot, no conversation)
- `live-speaker1.log`, `live-speaker2.log` — crash traces
- Worker logs: `/tmp/vlogs/moss-worker.log` (4 threads), `/tmp/vlogs/moss-worker-2c.log` (2 threads, cores 2–3), `/tmp/vlogs/moss-install.log`
