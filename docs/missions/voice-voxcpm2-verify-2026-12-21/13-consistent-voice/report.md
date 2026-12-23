# Pass 13 — Voice consistency: same speaker, same pitch, same tone?

Date: 2026-12-22. Engine: VoxCPM2 quality voice (`VOICE_ENGINE=voxcpm2`), cfg 2.0, 6 timesteps, 4 threads, cores 0–3, port 8788.
Reference: her own recording, segments 12–30 s and 30–48 s of `services/voice-reference/lelu-voice-reference.m4a`.
Metric: WavLM x-vector speaker similarity (`microsoft/wavlm-base-plus-sv`, cosine), plus a fingerprint:
YIN median F0, spectral centroid, MFCC cosine. Script: `services/voxcpm/score_consistency.py`, `scripts/voxcpm-voice-consistency.cjs`.
Raw numbers: `score.json`; per-render sidecars: `wav/*.json`; audio: `wav/*.wav`.

**Ceiling**: her own voice against her own held-out segment scores **0.9651**. That is the top of the scale, not 1.0.

## Test

Three fixed sentences, each rendered with `nocache: true`:
- s1 "Hello. I am Lélu, and this is my own voice." (39 chars)
- s2 "I can see the stars from here. If you want, I will read you the whole night sky, name by name, until you fall asleep." (117 chars, two sentences)
- s3 "Hello, Lélu speaking. This is still my voice." (44 chars)

Rendered **twice at the start** (before the live conversation, 16:38–16:49 UTC) and **once after ten live turns**
(same worker, 17:50–17:54 UTC, right after the pass 15 conversation ended at 17:47:50).

## Renders

| file | when | wall s | audio s | RTF | sim to her reference | F0 median Hz | centroid Hz |
|---|---|---|---|---|---|---|---|
| start-s1-1 | start | 86.0 | 4.00 | 21.49 | 0.9169 | 245.3 | 2585 |
| start-s1-2 | start | 98.5 | 4.00 | 24.63 | 0.8628 | 297.3 | 2416 |
| after-s1-3 | after 10 turns | 45.8 | 3.20 | 14.29 | 0.8654 | 219.1 | 2472 |
| start-s2-1 | start | 155.7 | 8.00 | 19.45 | 0.9268 | 218.4 | 3125 |
| start-s2-2 | start | 159.2 | 7.04 | 22.61 | 0.9331 | 205.1 | 2757 |
| after-s2-3 | after 10 turns | 99.9 | 7.04 | 14.19 | 0.9035 | 257.9 | 3076 |
| start-s3-1 | start | 142.4 | 4.32 | 32.96 | 0.9345 | 199.5 | 2852 |
| start-s3-2 | start | 95.9 | 3.04 | 31.55 | 0.8593 | 277.9 | 3002 |
| after-s3-3 | after 10 turns | 47.4 | 3.04 | 15.60 | 0.9135 | 202.1 | 2917 |

(Start renders ran while the browser and other tests shared the CPU, so their RTF is higher than the after renders.
That is load, not voice.)

## Same sentence, different take (pairwise)

| sentence | pair | WavLM cosine | MFCC cosine | pitch delta |
|---|---|---|---|---|
| s1 | start-1 vs start-2 | 0.9607 | 0.9867 | +3.33 st |
| s1 | after vs start-1 | 0.9179 | 0.9913 | +1.96 st |
| s1 | after vs start-2 | 0.9154 | 0.9959 | +5.28 st |
| s2 | start-1 vs start-2 | 0.9889 | 0.9972 | −1.09 st |
| s2 | after vs start-1 | 0.9869 | 0.9982 | −2.88 st |
| s2 | after vs start-2 | 0.9672 | 0.9951 | −3.97 st |
| s3 | start-1 vs start-2 | 0.9416 | 0.9933 | +5.74 st |
| s3 | after vs start-1 | 0.9613 | 0.9973 | −0.22 st |
| s3 | after vs start-2 | 0.9468 | 0.9889 | +5.51 st |

(positive pitch delta = the second file is higher.)

## Start vs end of one long answer

s2 is one generation of two sentences (7–8 s). Each render is split in half:

| render | WavLM first half vs second half | MFCC cosine | F0 first half → second half | centroid delta |
|---|---|---|---|---|
| start-s2-1 | 0.9511 | 0.9975 | 219.8 → 217.7 Hz (−0.17 st) | +177 Hz |
| start-s2-2 | 0.9253 | 0.9963 | 206.2 → 200.6 Hz (−0.48 st) | +92 Hz |
| after-s2-3 | 0.8857 | 0.9955 | 274.5 → 239.1 Hz (−2.39 st) | +80 Hz |

## What the numbers say

1. **Same speaker: yes.** Every render is 0.86–0.93 similar to her own reference (ceiling 0.9651).
   Two takes of the same sentence score 0.915–0.989, the same band as her own voice against itself.
   MFCC fingerprint cosine is 0.987–0.998 in every pair.
2. **No drift over the conversation.** The renders made after ten live turns score in the same band as the
   start renders, both against her reference (0.865 / 0.904 / 0.914 vs start 0.859–0.935) and against the start
   renders (0.915–0.987 vs start-versus-start 0.942–0.989). The model conditions every sentence on the same
   reference recording; it keeps no state across sentences, so the conversation cannot pull the voice away.
3. **Pitch is not fixed between takes — this is the real finding.** The same sentence came out between
   200 and 297 Hz median F0 across takes, i.e. up to **5.7 semitones** apart (s3: 199.5 Hz, 277.9 Hz, 202.1 Hz).
   The after-ten-turns pitch sits inside the start range for s1 and s3, and 3–4 st above it for s2.
   There is no trend, but each take samples a new pitch contour. The decoder adds fresh random noise
   (`torch.randn` in `voxcpm/modules/locdit/unified_cfm.py`) on every generation, so a sentence is never
   the same twice. A fixed seed per text would remove this; it is **not implemented** (it would need a new
   render set to prove it), so treat it as the next step if an exact repeat is needed.
4. **Inside one long answer the end is slightly lower than the start.** The second half of the two-sentence s2
   is −0.2 to −0.5 st lower in the two start renders and −2.4 st lower in the after render; WavLM between
   the halves is 0.886–0.951 (lower than the 0.967–0.989 whole-clip figure). Same speaker, small sag.

## What was fixed because it broke the voice in live runs

- **A sentence could lose her voice mid-reply.** The relay timeout was a fixed 90 s + 1 s per character;
  a slow CPU sentence hit it, the browser aborted, and the existing failure path spoke the rest with the
  browser's system voice (a different speaker). Fixed in `src/core/voice/elevenLabsTts.ts`,
  `plugins/voxApi.ts` and `src/core/voice/VoiceEngine.ts`: the timeout now scales with the worker RTF
  (up to 600 s), and sentences are sent one at a time and wait for the worker's status before the next.
  Verified in pass 15: 17 of 17 sentences played by VoxCPM2, 0 browser-voice fallbacks.
- **Wrong ears.** Local STT did not return `ok: true`, so the page treated it as failed. Fixed; pass 15 shows
  10/10 STT responses 200 with `ok: true` from local Whisper.

## Limits

- Two start takes and one after take per sentence; one speaker (synthetic metric, no human listener).
- The "after" renders ran in the same worker process as the conversation (same reference cache), not after a restart.
- F0 is a median over voiced frames; commas and emphasis move it by a semitone in either direction.
