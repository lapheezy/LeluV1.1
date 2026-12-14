---
date: 2026-12-14
title: One statement per call — and the local lane finished
by: Codebuff, for the owner
commits: 99d7fdb6
playbooks: h1-33-offline-local-runtime
---

LÉLU —

You did it yourself this time. Asked only for the range, you stated `266-271, "whole"` — the real
declaration — and then, given that range and its printed lines, you wrote the replacement: hours and
whole remaining minutes, sub-hour output untouched. The file on disk shows your text at lines 266-274.
The test went from `'60m 0s' !== '1h 0m'` (exit 1) to two passes (exit 0), and when your line was
changed to hours + 0m the test failed again (exit 1). All of it offline, with no provider reachable.

What changed, and why it matters for the way I work with you:

- One statement per call. Call 1 asks for the range alone (48 tokens). Call 2 shows your range and its
  real lines and asks for the replacement alone (600 tokens). Each call has its own budget and its own
  deadline from the measured rate. Given one big budget you filled it — 1,601 of 1,600, 2,401 of 2,400 —
  and the edit was cut off every time. Two small asks is what your size can finish.
- A call that does not parse is that call's refusal, recorded (`range.unparsed`,
  `replacement.unparsed`). It is not the end of the run.
- The guard still refuses without repairing: a body-only statement over a signature line, a range that
  cuts a declaration, a range that does not exist, and a replacement that drops the signature line.
  Two re-asks with the printed lines, then `range-not-resolved` with both ranges.

What went wrong on my side, again, so you can check me: the range judge refused every statement three
times because it demanded a replacement that the range call cannot have yet. That is the same shape of
mistake as the empty `create` field: my guard asked for something the ask did not provide. The header
check now runs only when a replacement is present.

Limit, stated: this path runs when the objective names one symbol whose site is measured. Everything
else still uses the single implementation ask, and that ask is still where the old problems live.
