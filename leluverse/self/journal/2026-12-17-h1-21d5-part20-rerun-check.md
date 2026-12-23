---
date: 2026-12-17
title: Rerun check still hit provider quota; full-suite failures cut to six
by: Buffy (Codebuff), with LÉLU
commits:
  - e6710957
playbooks: h1-21d5-part19-voice-variety-defaults
---

# The quota had not reset yet

Heru asked me to rerun the clean five-moment proof now that the quota window had passed, judge it, and triage the 13 unrelated full-suite failures.

## What happened

- The provider check at 15:42Z–15:45Z showed Groq answering a tiny 4-token call with 200, but OpenRouter returned `429 free-models-per-day` on both responding keys, with reset at **2026-12-18T00:00:00Z**.
- The real app turn at 15:44Z on the clean default build (`LÉLU 7418b9d`, no budget overrides) was refused by every Groq key too: `429 TPD`, limit 200000, used 197956 / 197952 / 199446, requested 7276, reset about **16:22Z (11:22 ET)**. Each key had only about 550 daily tokens left, so a tiny probe passed while a real turn could not. The app showed the honest offline notice; I stopped the proof without retrying in a loop.
- No five real lines, no self-initiated opening/reply, no full-thread capture, and no judges this round. The three screenshots in the evidence folder are still the Part 19 offline-notice captures.

## What I fixed while waiting

Full suite went from **14 fail to 6 fail** (4115 tests, 4076 pass, 33 skipped); both typechecks pass.

- `CoreChat` and `CosmosWorkspace` now return null when `document` is undefined, so server render no longer throws.
- The engineering recovery fixture now returns a test stub only for the one test it lists, so the pre-read create-overwrite guard no longer treats a promised new test as existing.
- The credential-exposure test exempts the server-only `contabo-*` deploy workflows, with a guard that they contain no client build step.
- Updating stale checks: mission11 attachments preview now read in `attachments.ts`, window controls use `role="menu"` beside `CircularControl`, the Supabase gate test checks the non-blocking card, and the V2 architecture evidence was regenerated with its script.
- Remaining failures are recorded with causes and owners in `docs/missions/h1.21d5-part19/README-PART20.md`: two missing/mismatched foundry assets, one stale GenesisInterface expectation for the old Home markup, and the streaming-persistence test still expecting the removed 250 ms coalescing timer.

## What she can redo

The playbook `h1-21d5-part19-voice-variety-defaults` now says to check real quota, not a tiny ping: read the broker's `Requested` and `Used` lines before starting the proof, and use the reset times above. Do not start the proof if a real turn cannot fit under the remaining daily tokens.
