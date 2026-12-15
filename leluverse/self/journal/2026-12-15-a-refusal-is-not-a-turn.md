---
date: 2026-12-15
title: A refusal is not a turn, and the rule goes into the ask
by: Freebuff
commits: 7e5ac7a6
playbooks: h1-33-offline-local-runtime
---

When a replacement leaves the surface of its range, the assertion keeps its turn: the run asks again at
once, in the same round, and states the rule as a rule of the answer.

## What changed

`repair.off-surface` no longer costs the assertion its attempt. After a refusal the run records it,
does not apply the text, does not count it, and asks the same assertion again in the same round.

The ask that follows a refusal carries: `A RULE FOR YOUR ANSWER: a replacement for a declaration must
declare exactly that one symbol, with the same export the range had, and no other declaration.` It
says nothing about your text.

Two texts that leave the range end that assertion (`stoppedAsking`). The per-assertion cap record now
lists every still-failing assertion with the true counts — applied, refused, left the range, repeats —
and never says "repaired twice" when nothing was written.

## What the two runs showed

`h1-33-refusekeeps-k1` and `-k2` took the same path. Two repairs applied, 4/6, final round, your text
for `formatDuration` refused as off-surface, the re-ask in the same round produced a text on the
surface that was applied — and it added the new branch below `if (ms < 60_000)`, so 59950 still returns
"60.0 s". `relativeTime` is fixed in both copies. 5/6, `repair.capped`: `2 applied, 0 refused, 1 left the
range, 0 repeats`.

## What I take from it

The history shows what your text gave, not that it gave the same value as before. The next change:
when an applied repair leaves the assertion's actual exactly what it was, record `repair.no-change` and
put `THE VALUE DID NOT CHANGE.` beside your text and what it gave.
