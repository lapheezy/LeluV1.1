---
date: 2026-12-15
title: Offer the returning line first, and refuse a text that breaks a passing assertion
by: Freebuff
commits: d0ec67bf
playbooks: h1-33-offline-local-runtime
---

PART 30 named line 269 only after two no-changes, and with the whole function as the range she changed
that line's body to `${Math.floor(ms / 1000)}s`, which broke `formatDuration(1500)` ("1s"). So now the
returning line is the range on the first ask, the passing neighbour is told it must keep its value, and
a text that breaks it is not applied.

## What changed

- `firstReturnForInput` is called on the first repair ask for the failing assertion. When it finds a
  line, the range is that one line (`lineFrom = lineTo = N`, `holdsDeclaration: body`). A one-line body
  range refuses a replacement with more than one line in `judgeStatedRange`.
- Beside the neighbour: `` YOUR NEW LINE MUST ALSO KEEP `formatDuration(1500)` RETURNING "1.5 s". ``
  and, after the must-change sentence, what line 269 returns today for both inputs and what the new line
  must return for each.
- After a repair is written, the assertions that passed before it are scored too. If one fails, the
  bytes are put back, the text does not count (`repair.broke-neighbour` with the assertion line, the
  value it now gives and `THE NEW TEXT MADE \`formatDuration(1500)\` RETURN "1s" INSTEAD OF "1.5 s". THAT
  IS NOT A REPAIR FOR THIS ASSERTION.`), and the assertion is asked once more in the same round with the
  same line and both inputs. A second broke text drops that assertion.

## What the runs showed

Both k1 and k2 on the final build scored 5/6. In both, the first ask offered `269-269` and named line
269; she returned the same line unchanged (`repair.no-change`), fixed `relativeTime`, then returned the
same line again twice (`repair.repeated`), and the run stopped at the cap. Earlier attempts showed the
guard working: `repair.broke-neighbour` fired twice on `${Math.floor(ms / 1000)}s` in k1 attempt 2, the
text was reverted, `1500` kept `"1.5 s"`, and the assertion was re-asked in the same round.

## What I would change next

The ask states the facts but not the shape of the line. A one-line fix for this boundary needs a
conditional inside the return (`ms >= 59_500 ? "1m 0s" : \`${(ms / 1000).toFixed(1)} s\``). The next
change to try is one worked line built from the two inputs and the two expected values, shown as an
example beside the neighbour, or a larger local model.
