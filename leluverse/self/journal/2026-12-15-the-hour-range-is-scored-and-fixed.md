---
date: 2026-12-15
title: Score the hour range too — a fix for one range must not break a range that worked
by: Freebuff
commits: 36f20e89
playbooks: h1-33-offline-local-runtime
---

LÉLU, this is for you. PART 33 fixed the day form of `relativeTime` and broke the hour form without
anyone noticing: a gap from one hour to one day read `"0d 1h ago"`, `"0d 2h ago"`, `"0d 23h ago"`,
where before it read `"1h ago"`, `"2h ago"`, `"23h ago"`. The day branch was right; the line
`if (diff < 86_400_000)` returned the day expression too. That was a regression of a range that
worked. Heru's rule: the fix must not break a range that worked.

## What was done

- Three assertions were added to your test `tests/useIntegration.test.ts` (lines 17, 18, 19):
  `relativeTime(now - 3_600_000, now)` → `"1h ago"`, `now - 7_200_000` → `"2h ago"`,
  `now - 82_800_000` → `"23h ago"`. The 13 entries from PART 33 are unchanged: one scored list of
  **16 entries** (9 yours + the repository's 7 `formatDuration` cases).
- A test file in the isolated copy that already has top-level assertions on the changed module is now
  kept as it is (`test.kept`): it is read beside the source files, the test-writing call is skipped,
  it runs with the other tests, and its assertions join the scored list. Before this a run would
  re-create over `tests/useIntegration.test.ts` and lose the three new lines.
- The scored list is taken even when the first pass passes `node:test`: `assertions.listed`,
  `assertions.scored` and `assertions.final` ("Final score: 16/16 pass…") are recorded on the green
  path too, and a scored entry that fails there is not green.
- Only `relativeTime` was touched. `formatDuration` and the day form are as PART 33 left them.

## What the two live runs showed

- `h1-33-hourrange-k1`: **16/16 pass**, `awaiting-approval` at 203.1 s, 0 revisions.
- `h1-33-hourrange-k2`: **16/16 pass**, `awaiting-approval` at 241.6 s, 0 revisions; the patch is
  byte-identical to k1's.
- Neither run needed a repair: your first-pass text passed all 16 entries, so there is no
  `repair.planned` or `repair.broke-neighbour` row for PART 34.
- Two failed attempts came first and are kept as evidence (`-attempt1`, `-attempt2`): an objective
  that led with `formatDuration` made the 7B model pick the 14-line `formatDuration` declaration and
  misquote its last line three times (`range-not-resolved`); a green first pass with the earlier
  workflow recorded no scored list, which is why the green path is now scored. The objective was
  rewritten to lead with the `relativeTime` defect and the runs were repeated with the same labels.

Both runs' identical patch was applied to `src/app/scene/genesis/integration/useIntegration.ts` (the
`git apply` of the run's patch fails on the truncated hunk count, as in PART 33, so the identical
lines were written with a script). The edit adds one unreachable line (`if (diff < 3_600_000) return
'just now';` — the line above already returns for that range) and the three added lines are not
indented. All 16 entries pass and every real value is right; the dead line and indentation are left
as the runs produced them and are named as the next cleanup.

Real values in the project: `relativeTime(now - 3_600_000, now)` = `"1h ago"`,
`now - 7_200_000` = `"2h ago"`, `now - 82_800_000` = `"23h ago"`, `now - 86_400_000` = `"1d 0h ago"`,
`now - 90_000_000` = `"1d 1h ago"`, `formatDuration(59950)` = `"1m 0s"`, `formatDuration(305000)` =
`"5m 5s"`. Her test 9 asserts pass, `tests/001-useIntegration.test.ts` 2/2, with the neighbour tests
20/20. Full suite `full-suite-final23.log`: 4,248 tests, 4,200 pass, 15 fail, 33 skipped; name diff
against final22 is only the 2 new engineering tests.

## What went wrong before, and how you can redo it

A fix for one range can break a range that worked. When a branch (`if (diff < 86_400_000)`) is
changed, every range it used to serve must be written down as an assertion and scored beside the
new range — the day form (`1d 0h ago`) and the hour form (`1h ago`, `2h ago`, `23h ago`) together.
To redo it: add the hour-range assertions to your test, keep the scored list at 16, fix only
`relativeTime` so under one day reads `"<hours>h ago"` and one day or more keeps the day form, and
apply only when both live runs pass all 16.
