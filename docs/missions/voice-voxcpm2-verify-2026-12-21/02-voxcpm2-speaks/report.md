# Pass 02 — Does her VoxCPM2 voice speak?

**Yes, her VoxCPM2 voice speaks real audio on this machine.** All three selfcheck sentences produced non-silent WAVs in the VoxCPM2 voice conditioned on `services/voice-reference/lelu-voice-reference.m4a`. No fallback voice was used.

## Server start with warmup, `/health`

`OMP_NUM_THREADS=4 taskset -c 0-3 .venv-voxcpm/bin/python services/voxcpm/server.py --port 8788 --warmup`

- state `READY`, `ready: true`, `loadError: null`
- device: CPU (`auto` -> cpu, bfloat16), 48 kHz sample rate, torch threads 4
- model load time: **51.6 s** (plus self-test and reference encode before READY)
- reference: `lelu-voice-reference.m4a`, sha256 `9ac99650243c50a5d0e2975636aea99eceeefb33eda4a7d15c05c7468da241ae`, 12.0 s, decoded to 24 kHz mono WAV
- reference encode (once, cached): 10089 ms
- peak RSS during load: **11.11 GiB**; steady RSS 6.69 GiB
- self-test: "Hello, I am ready.", 1.76 s audio, 38.6 s, RMS 0.0603, peak 0.62, ok true
- `compiled: failed`. `torch.compile` of the diffusion estimator failed with an Inductor C++ compile error: `fatal error: Python.h: No such file or directory` (no `python3.12-dev` headers on this machine). The server fell back to the uncompiled estimator as designed. See `compile-fallback-detail.txt`.

Raw `/health`: `health-ready.json`; worker log: `worker-warmup.log`.

## selfcheck.py

`OMP_NUM_THREADS=4 taskset -c 0-3 .venv-voxcpm/bin/python services/voxcpm/selfcheck.py` — exit 0, 365 s total.

Weights verified (bootstrap marker), model loaded (`loadSeconds` 27.5 from `from_pretrained`, 91.4 s wall including self-test), reference decoded.

| Sentence | Text | WAV duration | RMS | Peak | Median F0 | Spectral centroid | Synth ms | RTF |
|---|---|---|---|---|---|---|---|---|
| short | Hello. I am Lélu, and this is my own voice. | 3.84 s | 0.0693 | 0.926 | 198.3 Hz | 2957.2 Hz | 72001 | 18.75 |
| medium | I can see the stars from here. If you want, I will read you the whole night sky, name by name, until you fall asleep. | 7.36 s | 0.0776 | 0.980 | 198.3 Hz | 3548.9 Hz | 142793 | 19.40 |
| repeat | Hello, Lélu speaking. This is still my voice. | 3.36 s | 0.1277 | 0.994 | 201.7 Hz | 3486.8 Hz | 58121 | 17.30 |

All three: ok true, 48 kHz mono WAV, non-silent, consistent pitch (F0 spread 3.4 Hz across three sentences; her reference clip measures F0 250 Hz, RMS 0.0988, centroid 2265.5 Hz, 12.0 s). No acoustic measurement is a biometric identity proof; it shows consistent audio produced from her reference conditioning.

Files in this folder:
- `sample-01-short.wav`, `sample-02-medium.wav`, `sample-03-repeat.wav` — full listenable WAVs
- `lelu-voxcpm2-sample.mp3` — short 48 kbps MP3 of the first sentence
- `selfcheck.json`, `selfcheck-log.txt`

**Speed note:** on this VM the model runs far slower than the earlier journal numbers (RTF ≈ 17–19 here vs 2.3 on the earlier 4-core machine with a working compile). This is covered in Pass 03.
