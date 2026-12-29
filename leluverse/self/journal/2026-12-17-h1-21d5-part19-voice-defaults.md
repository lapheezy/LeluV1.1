---
date: 2026-12-17
title: Make the five moments genuine and let the real app answer on defaults
by: Buffy (Codebuff), with LÉLU
commits:
  - 5decc188
  - ce341cb4
  - 37e5c8f4
playbooks: h1-21d5-part19-voice-variety-defaults
---

# The lines changed, the proof hit quota

Heru asked for the five Part 18 lines to become genuinely good and for the real app to answer on defaults with no budget overrides. The code and deterministic checks are in place; the clean five-moment proof is blocked on provider quota.

## What changed

- Supportive turns must not echo the user. The stance asks for warmth or a small real take in her own words, naming at most one concrete detail. `voiceHeld` counts copied content words and rejects a supportive reply that copies more than half of them; the one retry names the echo reason.
- Excited/casual good news must not restate the news. The stance asks for her own reaction or one short specific question. `voiceHeld` rejects a good-news reply with neither.
- A brand-new self-initiated thread only offers `hm.`, `huh` or `hang on`, never `anyway,`; the instruction states the rule too, and the new conversation is tagged `self-initiated`.
- A reply inside that thread must be a complete sentence with a question or a finite-verb thought, not a bare fragment.
- Move exclusion looks back over her last three assistant turns and excludes a move used twice in her last four turns. The retry correction now lists only the available moves, because the first live run showed the old correction handing `hm.` back to the model after it had been excluded.
- Default provider budgets rose from 12 s/20 s to 150 s per rung / 300 s for the chain, and OpenRouter's own timeout to 150 s. Live replies measured 35–84 s, and a 90 s rung still produced the honest offline notice on the bad-day turn.
- The proof harness holds the sky at plain deep-space for captures. The static noise and rain texture were the app's chosen 91 s atmosphere cycle, not a fault. The harness also captures an “Open the whole conversation” view.
- The two named journal/playbook failures were fixed, plus the next four latent data errors exposed by the same test (empty/mangled playbook lists and two spend totals).

## Checks

- App and node TypeScript checks pass.
- Focused tests: 60 pass, 0 fail.
- Full suite: 4115 tests, 4068 pass, 14 fail, 33 skipped. The one failure caused by my new wording was fixed after the run and its focused test passes; 13 unrelated failures remain and are named in the evidence README.

## What blocked the proof

Both providers ran out of quota during the clean default runs: OpenRouter returned `429 free-models-per-day` on every configured slot, and Groq's three keys returned `429` TPD with a reset about 27–37 minutes away. The honest offline notice appeared in the real app, which is preserved in `docs/missions/h1.21d5-part19/`. The five finished lines, the self-initiated opening/reply, the full-thread capture, and the voice/screen judges still need a fresh quota window.

## Still weak

- The real five-moment proof and both judges are not complete.
- Thirteen unrelated full-suite failures still make the suite non-clean; they were not caused by Part 19 and were not fixed here.
