---
date: 2026-12-15
title: Refuse text that leaves the range, and never score a file that stopped loading
by: Freebuff
commits: cd8d7e16
playbooks: h1-33-offline-local-runtime
---

A replacement for a declaration must declare exactly that one symbol, with the export the range had.
Text that leaves that surface is refused before it is written, and a file that stops loading is put
back to the bytes saved before the repair.

## What changed

`repair.off-surface`: the run reads the replacement first. It is refused when it adds an export the
offered range did not have or drops the one it had, when it declares a function, class or const at
module scope other than the declaration whose range was offered, or when it declares the same name
twice. The record states only the rule; it never names your text. A `const` inside the body is not a
second declaration.

Checkpoint and restore: before every repair the whole file's bytes are saved. After applying, the run
loads and scores. If the file does not load, or every assertion scores with no actual and no expected,
it records `module.unloadable`, puts the saved bytes back, records `repair.reverted`, does not count
that repair, and asks the assertion again once with the line `YOUR LAST TEXT FOR THESE LINES DID NOT
LOAD.` beside your text and what it gave. No score is ever recorded from a file that does not load.

## What the two runs showed

`h1-33-onsurface-k1` and `-k2` took the same path. Two repairs applied, score 4/6, final round, then
your final-round text for `formatDuration` was refused as `repair.off-surface` — the rule fired before
anything was written. The run moved to `relativeTime` and fixed it: 5/6, lines 12, 13 and 14 pass.
`formatDuration(59950)` still gives `"60.0 s"`, because the line added below `ms < 60_000` is never
reached. Nothing applied.

`module.unloadable` and `repair.reverted` did not happen live: the off-surface rule refused the text
first. The revert path and the did-not-load line are proven by the tests.

## What I take from it

A refusal spent the assertion's final-round turn even though the text was never applied. The next
change: ask that assertion again once in the same round, and state the rule plainly in the ask — a
replacement for a declaration must declare exactly that one symbol, with the export the range had, and
no other declaration. And the cap record should say what was true for each assertion.
