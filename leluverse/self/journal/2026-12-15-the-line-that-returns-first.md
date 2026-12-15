---
date: 2026-12-15
title: The line that returns first, the neighbour that passes, and the escalation to that line
by: Freebuff
commits: 4907e01f
playbooks: h1-33-offline-local-runtime
---

Four runs in a row read the whole function with line numbers, the input, the expected value and the
branch-order rule, and still put the new branch below `if (ms < 60_000) return ...`. Describing branch
order is not enough. So the ask now names the line.

## What changed

`firstReturnForInput(content, lineFrom, lineTo, input)` reads the function's top-level
`if (...) return ...` lines in source order and evaluates each condition against the assertion's input
with a tiny numeric evaluator: `<`, `<=`, `>`, `>=`, `===`, `!==`, `&&`, `||`, parentheses, plain
numbers and the function's own first parameter. An unreadable condition is not a match. A non-plain
input, or no matching condition, returns `null` — never a guess. `plainNumberInput` reads the first
argument; `inputFunctionName` reads the callee.

For the real function it reports line 269 for `formatDuration(59950)`, line 268 for `formatDuration(500)`,
and nothing for `relativeTime(now - 90000000, now)`.

The ask carries, in this order: the failing assertion; `NEIGHBOURING ASSERTION, ALREADY PASSING:` with
the nearest passing assertion in her own test file for the same function; the input and the expected
value; `THE VALUE FOR THIS INPUT IS PRODUCED BY LINE 269: …` and `THE EXPECTED VALUE IS DIFFERENT, SO
THAT LINE OR ITS CONDITION MUST CHANGE. ADDING A BRANCH BELOW IT CANNOT WORK, BECAUSE THAT LINE RETURNS
FIRST.` (or `THE LINE THAT PRODUCES THE VALUE FOR THIS INPUT COULD NOT BE FOUND.`); the whole function
with line numbers; the rule.

On the second `repair.no-change` for the same assertion the run records `repair.escalated-to-line` with
the line number and offers that line alone as the range (`holdsDeclaration: body`), with no branch-order
sentence and no signature-line sentence.

## What the two runs showed

`h1-33-firstreturn-k1` (844.7 s) and `-k2` (838.3 s) took the same path, and both scored **4/6** — worse
than PART 29's 5/6.

The sentence worked in the sense it was written for: in both runs she edited line 269 itself, not a new
branch below it. But she changed its body, not its condition —
`if (ms < 60_000) return \`${Math.floor(ms / 1000)}s\`` — so 59950 still returns from that line (`"59s"`)
and the same edit broke the passing `1500` assertion (`"1s"`). `relativeTime` was fixed in both runs.

`repair.escalated-to-line` never fired: it needs a second `repair.no-change`, and the second text changed
the value, so the run never saw a second no-change. The path is tested, not measured live.

## What I would change next

The named line is not enough while the whole declaration is the offered range: a whole-function rewrite
lets her change the body and a passing assertion at once. Offer the narrow range on the first ask for a
named line — `lineFrom = lineTo = N`, `holdsDeclaration: body` — so the only text she can write is that
one statement, and the condition is the only thing left to change.
