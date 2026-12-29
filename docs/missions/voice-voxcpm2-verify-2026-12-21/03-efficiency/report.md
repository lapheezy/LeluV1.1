# Pass 03 — Is it efficient enough?

Worker: `OMP_NUM_THREADS=4 taskset -c 0-3 .venv-voxcpm/bin/python services/voxcpm/server.py --port 8788 --warmup` (all 4 cores). Run by `bench.py` over HTTP.

## Numbers

| Measure | Result |
|---|---|
| Model load time | **51.6 s** `from_pretrained` in Pass 02 worker; **~90 s** wall from process start to READY including self-test (38.6 s) and reference encode (10.1 s) |
| First sentence (40 chars: "Hello. I am Lélu, and this is my own voice.") | wall **87.41 s**, synthesis 87.41 s, audio 3.84 s, RTF **22.76** |
| Next sentence 1 (55 chars) | wall **63.20 s**, audio 3.52 s, RTF **17.95** |
| Next sentence 2 (56 chars) | wall **81.88 s**, audio 3.52 s, RTF **23.26** |
| Next sentence 3 (56 chars) | wall **65.46 s**, audio 3.52 s, RTF **18.60** |
| Real time factor (audio seconds per wall second) | **0.043–0.056** (RTF 18–23) |
| Cache hit (same first sentence repeated) | wall **1 ms**, `X-Lelu-Cached: 1`, `X-Lelu-Synthesis-Ms: 0`, identical 368684 bytes |
| Memory | peak RSS **11.12 GiB** during load/self-test; steady RSS **6.7–7.0 GiB**; ~8 GiB available after load |
| Cores used | **~360 % CPU** during generation = about **3.6 of 4 cores** (OMP_NUM_THREADS=4) |
| Compiled estimator | **unavailable** — `torch.compile` fails at first use because `Python.h` is missing; server uses the uncompiled estimator (measured here) |
| Queue bound | 5 concurrent requests against `max_queue=4`: **1 got HTTP 503** `busy: the generation queue is full` (`queueDepth: 4, maxQueue: 4`); the other 4 got 200 and were generated one at a time in arrival order (synthesis 34.0 / 34.9 / 41.4 / 36.8 s; wall 110 / 76 / 41 / 147 s including waiting) |

Raw data: `bench.json` (includes `/health` before and after). Worker log: `worker-pass3.log`.

## Verdict on speed

**Slower than real time on this machine — about 18–23× slower.** One second of her speech costs 18–23 s of generation. A 3.5 s sentence takes 63–88 s. This is not fast enough for conversation.

Why it is slower than the earlier journal (RTF 2.3 on the earlier 4-core machine):
1. `torch.compile` of the diffusion estimator cannot run here (`Python.h` from `python3.12-dev` is not installed), so the worker fell back to the uncompiled estimator. The journal measured compile as ~11–15 % of the speed-up, not all of it.
2. This VM's CPU is much slower on this workload: ~2.3–3.6 s per generation step here vs ~0.65 s per step in the 2026-11-27 journal. The model is memory-bandwidth bound (2.29 B parameters, bfloat16, ~8 GB read per step), so a slower/shared host slows each step proportionally.
