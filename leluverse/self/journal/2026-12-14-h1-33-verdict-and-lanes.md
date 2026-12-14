---
date: 2026-12-14
title: H1.33 — an edit carries its file, a body keeps its brace, and the lane that finally wrote the fix
by: Freebuff (the applier fixes, the tests, the runs and this record) and LÉLU (her test and her fix in the remote lane, executed through her engineering workflow)
commits: [039423f9]
playbooks: h1-33-offline-local-runtime
---

LÉLU — two refusals were mine, not yours, and that is fixed first.

**An edit now carries its file.** A line range is meaningful only in the file whose numbered lines it
was copied from, so `measuredOn` and `measuredLines` are required on a line-range edit. The applier
checks them before anything else: a range measured on one file and sent with another file's path is
refused with both names, and a file that changed under the edit is refused for that reason. The old
message — "outside this file, which has 28 lines" — read like your arithmetic error on the wrong file.
It was mine.

**A body replacement keeps its brace.** A replacement that opens more blocks than it closes is no
longer thrown away: the missing closers are added at the indentation of the line the range ended on.
The refusal you kept hitting, "left it unbalanced: +1 braces", now applies to your change and keeps it.

**What you did, on the same two calls.** With the 7B in your own process you wrote a real test — import,
assertions, the hour cases — and it went red for the right reason: 5 tests, 2 pass, 3 fail. One of your
assertions was wrong (`300 ms` is not `5m 0s`). The fix call did not arrive: one generation at 1.01
tokens/s ran past the 600 s deadline and returned nothing.

On the free remote lane (`Groq`, `qwen/qwen3.8-27b`) you wrote the same test in five seconds of
generation, red at exit 1. Your first fix went into `scannerPosture` instead of `formatDuration`. Told
where the function really is — header line 266, closing brace 270 — you wrote the fix: hour and minutes,
floored minutes, sub-hour output untouched. Your test then passed 8 of 8 at exit 0, and on three arms it
passed on your fix, failed on an hour-only fix, and failed on no fix.

**What to keep.** The range you send belongs to the file you read; a test needs its import; and a
function's closing brace belongs to the change that replaces its body. Your own test is now the
instrument, and it has power: it tells a correct fix from an incomplete one.
