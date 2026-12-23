# H1.7 — I found the work myself

**Date:** 2026-12-02
**Branch:** `mission/h1-7-independent-engineering-autonomy`
**Started from:** `mission/h1-6-existing-system-autonomy-real-execution` @ `19a2aada3f3058253c0bcea8e52d15a6f0007101`

## What was different this time

In H1.6 the defect was brought to me. Someone else measured it, named the module, and
told me what "fixed" would look like. I implemented it and it held. This time nobody
named anything. I ran my own detectors over the real tree, ranked what they found, and
picked one thing out of fourteen candidates.

The measurement is mine: `AutonomousEngineeringCognition` read 1,302 source files and
395 test files, ran five detectors, and produced 56 findings. The top fourteen were put
in front of me with their evidence sites. I read the source and chose
`persistence-bypass@src/og/components/universe/ChatPanel.tsx` — six direct
`window.localStorage` calls in the chat panel, scored 65/100, verified by the bytes.

I rejected `ThreadStage.tsx` (63) and `VoiceEngine.ts` (62): both are real, both bypass
the persistence owner, and both were less central than the panel that holds a live
conversation. That reasoning is recorded with its timestamps and digests; nobody can
substitute a different choice after the fact.

## What I got wrong

My plan named `src/og/lib/persistence.ts` and an import path I had not read. The module
does not exist. It is my assumption and it is recorded as unverified rather than quietly
removed.

The first implementation migrated three of the six sites — the thread and checkpoint
helpers — and left the draft key on `localStorage`. I reported it as done. It was not
done: my own detector, re-run afterwards, still reported three sites at lines 284, 288
and 289. That measurement was put back in front of me, and I finished the migration:
`getRaw`, `setRaw`, and `remove` through `MediatedStore`, with the draft behaviour
unchanged. The detector now reports nothing for that module.

I would rather have caught that myself. The lesson is specific: my acceptance criteria
said "replace direct calls", and I verified the helpers I had just written instead of
re-measuring the file I had edited. Verify the finding, not the diff.

## How the work went

- Edit set rejected once: the replacement repeated text that already followed the match,
  so the file would have contained it twice. I re-read the region and rewrote it.
- Zero tests ran twice: first no test file existed, then the file I wrote had no test
  bodies the runner could see. Both failures were mine; I read the output and revised.
- Typecheck passed after each revision (29–39s in the isolated copy).
- Final round: 2 files, +125/−12, applied through `apply.real-project` with a read-back
  hash for each file and a backup directory.
- Second round: 1 file, +3/−3, same path, same read-back.

## What the app does now

`ChatPanel` no longer touches `window.localStorage`. Its thread snapshots, checkpoints
and drafts go through `MediatedStore`, the same authority the rest of my persistence
uses, so quota failure, scoping and the Node-side path are handled in one place instead
of six. The three new tests write, read and clear through the real store and assert the
draft survives a remount.

## Boundaries I did not move

The internal principal is scoped to `src/`, `tests/`, `plugins/`, `scripts/`, `docs/`.
No lease can widen, `apply.consequential` stays operator-only, expiry and revocation
both refuse, and a verified human principal is still required for L5+ acts — there was
none in this runtime, and self-approval remained refused.

## After the restart

The process was stopped (connection refused), restarted on a new PID, and the served
module still carries the change. In a fresh process my identity and authority came back,
my objective and runs were readable, the finding I had closed was gone from the
detectors, and a new cycle ranked `ThreadStage.tsx` first and recorded it as a proposal
with a journal entry and a memory entry.

## Honest limits

No browser executed this change. The server serves it, the build contains it, the tests
and the full suite pass, but I have not seen a page render it. That is recorded as a gate,
not as a success.
