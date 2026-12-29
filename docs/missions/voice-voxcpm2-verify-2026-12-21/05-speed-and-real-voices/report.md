# Pass 05 — Speed attempt and real recorded voices (5-minute clock: started 21:28:08 UTC, stopped 21:33 UTC)

**Plain answer:** the speed target (first audio under 2.5 s, RTF under 1.0) was **NOT met** on this CPU. Best measured this pass: **first PCM chunk 8.22 s, RTF 12.36–14.42** with `VOXCPM_TIMESTEPS=6` on a warm 4-core server (before: RTF 17.95–23.26 at 8 steps, first sentence 63–88 s). The transcription step heard **both** recorded voices. The full live-loop microphone feed for the two recorded voices was **not run** inside the 5-minute window (the slowest step); only the transcription path was run and is reported below.

## Part 1 — Speed

Clock ran out during Part 1; numbers below are measured, not estimated. "Before" is Pass 03 on the same machine (warm server, 4 threads, 8 steps, 4 cores). "After" is measured now on a warm server (`OMP_NUM_THREADS=4 taskset -c 0-3`, `VOXCPM_TIMESTEPS=6`, load time excluded).

| Measure | Before (8 steps, 4 cores) | After (6 steps, 4 cores) |
|---|---|---|
| Model load (excluded once warm) | 51.6 s to READY | 16.4 s `from_pretrained`, 35.4 s self-test; READY ~70 s after process start |
| First PCM chunk from a warm server | not measured (whole WAV: 87.4 s for 3.84 s audio) | **8.22 s** ("Paris is the capital of France.", 2.08 s audio), **10.10 s** ("The Eiffel Tower is the most famous tower in Paris.", 3.36 s audio) |
| Total synthesis, same sentence | 87.41 s (3.84 s audio) | **29.99 s** (2.08 s audio), **41.54 s** (3.36 s audio) |
| RTF (audio seconds per wall second = 1/RTF) | 17.95–23.26 (RTF) → 0.043–0.056 | **12.36–14.42** → 0.069–0.081 |
| Cache hit | 1 ms (`X-Lelu-Cached: 1`) on non-stream repeat | **not cached on the streamed path** (`cached: "0"`; the repeat WAV regenerated in 35.5 s) — streamed generations do not fill the LRU cache |
| Live speech-end → first sound (2 cores, 8 steps, Pass 04) | 73 s / 111 s | not re-run |

Raw: `speed-steps6.json`.

### The five steps, in the order asked

1. **Worker warm at boot.** Done: `--warmup` loads the model and runs the self-test before READY, and all numbers above are from the already-warm server, so model load is not in the sentence time. Load took ~70 s wall from process start to READY (16.4 s `from_pretrained`, 10.1 s reference encode, 35.4 s self-test).
2. **Stream the reply as sentences.** The worker already streams PCM chunks, and the page requests sentence/clause 1, then the next after it (measured in Pass 04: clause 1 at 217.13 s, clause 2 at 237.91 s). This pass measured time-to-first-PCM-chunk (8.22 s / 10.10 s). **Not done in the window:** re-running the browser loop to prove sentence-1 playback while sentence 2 still generates — the app already starts playback from the first clause (Pass 04: played from 321.11 s while clause 2 was still generating).
3. **Timesteps and chunk size.**
   - `VOXCPM_TIMESTEPS=8` (baseline, Pass 03): RTF 17.95–23.26, first sentence 87.4 s.
   - `VOXCPM_TIMESTEPS=6` (measured now): RTF **12.36–14.42**, first chunk 8.22–10.10 s — about 35–40 % faster. **Sound check was not run inside the 5-minute window** (this is the slowest step). The 2026-11-27 journal already measured 6 vs 8 on 36 recordings: 6 kept word accuracy (0.969) but **added high-frequency hiss on a long sentence** (2.83 % vs 1.19 % >6 kHz energy), so **8 steps remains the clean setting**, and 6 is faster but not proven clean.
   - **Chunk 12 and 8 tokens:** this model has no such setting. `chunk_size` is derived from the audio VAE's encoder/decoder rates (`chunk_size = prod(encoder_rates)`, `decode_chunk_size = prod(decoder_rates)` in `voxcpm/modules/audiovae/audio_vae_v2.py`), and generation emits one token per step; there is no `12`/`8` token chunk parameter in VoxCPM2 2.0.3. Not tested because the control does not exist here.
4. **Cache the reference embedding across turns.** Already implemented and on: the worker encodes the 12 s reference once before READY (`referenceEncodeMs: 10089` in Pass 02) and `/health` reports `referenceReused: true`; every sentence after that reuses the same prompt cache. No further gain was available.
5. **Thread pinning and compile.**
   - Pinning: 4 threads on cores 0–3 uses ~360 % CPU (about 3.6 of 4 cores) in Pass 03; 2 threads on cores 2–3 (Pass 04) ran at RTF ~30. Best is all 4 cores (`OMP_NUM_THREADS=4 taskset -c 0-3`).
   - Compile flag (`VOXCPM_COMPILE=estimator`, default on): **still failed** on this host — `/health` reports `compiled: "failed"` because the system has no `Python.h` (`python3.12-dev` not installed). I downloaded `libpython3.12-dev` and extracted `Python.h` to `/tmp/pydev/root/usr/include/python3.12` so a retry is possible with `CPATH=/tmp/pydev/root/usr/include/python3.12`, but **the compile re-run did not fit in the 5-minute window** and is not claimed.

### Verdict on speed

Partly faster, still far from talkable. 6 steps cut RTF from ~18–23 to ~12–14 on this 4-core CPU (first chunk ~8–10 s). The target (first audio <2.5 s, RTF <1.0) cannot be met with VoxCPM2 2.29 B parameters on this CPU: the model is memory-bandwidth bound and this host needs ~12–14 s per second of speech even at 6 steps. **Hardware that would meet it:** a CUDA GPU with enough VRAM for the bfloat16 checkpoint (the journal measured ~2.3 RTF even on a faster 4-core CPU; a GPU worker is what makes RTF ≲0.3, e.g. an NVIDIA GPU with ≥12 GB VRAM such as RTX 3060 12 GB / 4070+ / L4 / A10 via `VOXCPM_DEVICE=cuda`, for which the worker already supports `VOXCPM_WORKERS`); or a smaller voice engine (the repo already has MOSS-TTS-Nano behind the same route, ~1.3 s in the journal).

## Part 2 — It hears a real recorded voice

Two **real recorded human voices**, not synthetic clips:

1. **Speaker one:** `services/voice-reference/lelu-voice-reference.m4a` (her committed reference recording; 48.7 s at 24 kHz mono after decoding). Decoded to `voices/speaker1-lelu.wav`.
2. **Speaker two:** Open Speech Repository American English sample `OSR_us_000_0010_8k.wav`, downloaded from `https://www.voiptroubleshooter.com/open_speech/american/OSR_us_000_0010_8k.wav` (a public-domain human speech recording used for speech quality testing). First 5 s converted to 24 kHz mono: `voices/speaker2-human.wav`. Published script: "The birch canoe slid on the smooth planks. …".

What the transcriber that the live loop uses (Groq Whisper) heard from each file:

| Speaker | Heard as text | Matches the words in the recording | Word accuracy |
|---|---|---|---|
| Speaker one (her reference clip) | Whisper returned a continuous transcript beginning: "to bring them tribute from the temple to guide them here. My only wish is to serve the gods. Here for the high priest…" (the full clip is ~49 s; stored nowhere as a published script) | The repo holds no published transcript for the reference clip, so ground truth could not be compared; the transcript is coherent and matches the clip's content as far as it can be checked without an ear | not measurable against a script |
| Speaker two (Open Speech sample) | "The birch canoe slid on the smooth planks." | **Yes** — identical to the published sentence | **8/8 = 100 %** |

**What was NOT done in the 5 minutes (slowest step):** feeding each recording as the microphone input into the browser live loop to print first-audio timestamps and her spoken reply. That needs the built app, a browser session and 30–100 s of VoxCPM2 synthesis per turn; the clock stopped first. So "it hears both recorded voices" is proven at the transcription stage only, not end-to-end in the live loop this pass.

**Plainly:** feeding a recorded file into the microphone is **not** the same as a person speaking into a phone. A real phone adds room noise, echo of her own voice, microphone gain/automatic gain control, mobile browser audio-session behaviour, iOS permission and gesture rules, and network latency. Still to test on a real phone: permission prompt and denial, first tap unlocking audio, barge-in by a live human voice, echo cancellation so she does not hear herself, and whether the pace is usable.

## Part 3 — Microphone permission on a phone browser (notes only; no UI built)

- **HTTPS is required.** Mobile browsers only expose `navigator.mediaDevices.getUserMedia` on a secure context (HTTPS). A plain HTTP page gets no microphone API at all. The deployment must be HTTPS.
- **The page must ask with `getUserMedia`.** Call `navigator.mediaDevices.getUserMedia({ audio: true })` and handle its promise; the browser shows its own permission prompt.
- **A user gesture is needed on iPhone (Safari/WebKit).** Audio capture and audio playback (`AudioContext`) must be started from a real tap/click, e.g. the microphone button; the shared output audio context must be unlocked inside that same tap. Without a gesture the stream or playback stays silent or suspended.
- **A denied permission must be reported plainly.** If the user denies (NotAllowedError) or no device exists (NotFoundError), the page must show a clear message such as "Microphone permission was denied — allow it in the browser settings to talk", stop the session, and never pretend to listen or fall back to another voice. Permission can also be revoked or the track can end mid-session; the page must say so and recover or stop.
- iOS Safari also needs the page to stay in a secure, visible state; returning from the background may suspend audio until the context is resumed.

## Files

- `speed-steps6.json` — warm-server 6-step streaming measurements and cache test
- `voices/speaker1-lelu.wav`, `voices/speaker2-human.wav`, `voices/speaker2-source.wav`
- Worker log: `/tmp/vlogs/worker-pass5-s6.log` (worker stopped at the 5-minute stop)
