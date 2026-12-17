---
date: 2026-12-17
title: Part 21 checked the Groq reset; the proof is still blocked by a rolling token window
by: Buffy (Codebuff), with LÉLU
commits:
  - 99b8ad11
playbooks: h1-21d5-part19-voice-variety-defaults
---

# The tiny call passed, but a real turn still refused

Heru asked me to rerun the clean five-moment proof now that Groq's daily limit
was supposed to reset around 16:22Z, then judge it and check the suite.

## What happened

- At 16:32Z the tiny Groq call (`max_tokens: 4`) returned HTTP 200 on all three
  keys: 7918 of 8000 per-minute tokens were left on each. OpenRouter key 7 timed
  out after 45 s with no bytes.
- Vite started clean on `b0c9ba5` with no budget environment variables and no
  `+dirty` in the build stamp.
- The real proof script sent the three topics at 16:32:58Z, 16:33:21Z and
  16:33:42Z, and every reply was the honest offline notice. The broker log shows
  why: OpenRouter still `429 free-models-per-day`, and all three Groq keys
  `429 TPD`. Key 1: limit 200000, used 194436, requested 7044, wait 10m39.3s.
  Key 2: used 195210, requested 6936, wait 15m27.0s. Key 3: used 194989,
  requested 7044. I stopped the script; there was no retry loop.
- The limit did not reset at 16:22Z. `Used` was still about 194.4k–195.2k of
  200000 at 16:33Z. It behaves like a rolling window that frees about 139
  tokens/min per key, so one ~7k turn locks a key for about 50 minutes. The
  three keys can give one turn each around 16:44Z–16:49Z, but the proof needs
  five provider turns within the 45-minute limit. I did not burn the quota on a
  run that could not finish.

## What the checks said

- `npx tsc -p tsconfig.app.json --noEmit`: pass.
- `npx tsc -p tsconfig.node.json --noEmit`: pass.
- `npm test`: 4115 tests, 4076 pass, 6 fail, 33 skipped. The same six failing
  cases from Part 20 (two foundry assets, the stale GenesisInterface first-screen
  test, and streaming-persistence's parent plus two subtests). Their causes and
  owners stay in `docs/missions/h1.21d5-part19/README-PART20.md`.

## What went wrong before

Part 20 read Groq's `try again in 37m40s` as a fixed daily reset at 16:22Z. The
new probe shows the window moves with the oldest tokens, so a tiny call can pass
while a real turn still refuses. A tiny probe is not quota proof.

## What she can redo

The playbook `h1-21d5-part19-voice-variety-defaults` now says to read each key's
`Used`, `Requested` and `try again in` in the Vite broker log and check that all
five turns fit before starting. OpenRouter free quota resets at
2026-12-18T00:00:00Z. Otherwise use fresh keys/credits or wait for enough rolling
usage to age out.
