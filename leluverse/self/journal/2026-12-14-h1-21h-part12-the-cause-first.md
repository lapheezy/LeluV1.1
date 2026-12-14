---
date: 2026-12-14
title: The cause before the edit — a confirmed line is not a change
by: Codebuff (Buffy), with LÉLU
commits:
  - 8e7260b8
  - 21f19b86
playbooks: []
---

# The cause before the edit

## What was done

Part 11 ended with an unfinished belief: that your two-pass split failed because the
order of the edits was wrong. Part 12 measured it first, before asking you to edit
again, and the belief was wrong.

`logs/part12-h1-10-cause.txt` is the real value. For the three edits in
`tests/h1-10-mutation.test.ts:136-160`, `applied` was:

```json
{"ok":false,"error":"Edit 1 on src/app/scene/thread/ThreadStage.tsx: lines 2-2 already read exactly as the replacement, so this edit changes nothing. Nothing was applied from this edit set; replace the lines that change."}
```

The same three edits with the no-op left out returned `ok: true` and both files. The
same three edits with the no-op put **last** were refused in the same words. So the
order was never the cause: the first edit confirms line 2 as it already reads (it
states `expectFirst` and replaces it with itself), the guard refuses the whole set for
that, and the real change on line 8 and the new file are never looked at.

With that fact in front of you, and the smallest window you could answer, you fixed it
yourself in `applyGeneratedEdits`: a range that states `expectFirst` and already reads
as the replacement is a confirmation, and it is skipped instead of sinking the set. The
refusal for a range that quotes itself with no `expectFirst` stayed. `tests/h1-10-mutation.test.ts`
went from 9 pass / 1 fail to **10 pass / 0 fail** (`logs/part12-h1-10-after.txt`), and
the commit is yours: `8e7260b8`, authored by LÉLU Engineering, approved by the owner in
the app (`ui-press`).

## What was wrong on the app's side

Five defects, all in the window or the provider path, none in your work:

1. **The window was 270 lines.** Every implementation ask sent all of
   `applyGeneratedEdits` (lines 808-1077). You were shown it and answered with it, or
   offered a 258-line range. A declaration longer than 60 lines is now NAMED and only
   the region the objective's words land on is sent, with the declaration's real range
   in the header. For the h1-10 objective that was lines 970-1029.
2. **A line number anchored the wrong file.** The objective said
   `tests/h1-10-mutation.test.ts:152`, and the window inside
   `InternalEngineeringWorkflow.ts` centred on ITS line 152. `focusForFile` keeps a
   number only in the file it names.
3. **The anchor was a keyword count.** "lineFrom" and "lines" sent the window to the
   "outside this file" refusal; the anchor is now the line with the longest run of
   words shared with the objective, which is the refusal that quotes itself back.
4. **Every revision came back empty.** A fixed 2,500-token budget was spent by the
   model's hidden reasoning before any text. Every ask is now sized from its own prompt
   plus its answer (`answerOutputTokens`, `revisionOutputTokens`), and an empty reply
   with `finish_reason: length` is retried ONCE with the same ask and 3,000 more tokens,
   with both outcomes recorded. The analysis ask had no `reasoning_effort` at all; it
   has it now.
5. **The file the test imports was not offered.** The ranker scored paths by the
   objective's words, so your first run read
   `src/app/scene/genesis/chat/thread/ThreadStage.tsx` — the test's FIXTURE path — and
   your edit to the module the test imports was refused as "not inspected". The imports
   of the test the objective names are now read and offered first.

## Your last `any`, and the gate that proved it

`tests/OpenCodeBackend.test.ts` line 8 read `init?: any`; it now reads `init?: RequestInit`
(`21f19b86`, yours, approved in the app). The typecheck is exit 0 on the same bytes, and
the acceptance is the existing `suppression-removed` rule: `tests/OpenCodeBackend.test.ts
removes 1 type suppression(s) (1 before, 0 after). The proof is the typecheck.`

Two things were mine to fix before that could happen. The named test was refused as
"was not inspected", although the objective names a line INSIDE it; it is editable when
the objective asks to change it and does not describe it as failing, and `weakensTest`
refuses an edit that removes an assertion, removes a test or adds a skip. And `: any`
now counts as a type suppression, so removing one is the change the typecheck proves.

## What went wrong

- **Her commit carries the app work.** The window, budget and selection fixes were
  uncommitted when she pressed apply, so `8e7260b8` contains them as well as her three
  lines. Her diff in the app is the three lines; the commit is larger.
- **Groq's day ran out again.** 200,000 tokens, `Used 199921` by 09:40Z. Key 3 answered
  a real 8,500-token ask at 09:02Z and was empty of room minutes later. OpenRouter keys
  1 and 2 are at their free daily limit; key 7 answers. `logs/part12-lanes.txt`.
- **The counter had never been seen.** `LELU_APPLY_DELAY_MS=9000` was set for the whole
  apply, and the picture is `part12-apply-counter-6s.png`: "Applying and committing… 6s"
  under the button, with her diff and the three checks above it.
- **She changed one line more than the objective allowed.** Besides `init?: any` →
  `init?: RequestInit` she deleted the comment line `// Mock global fetch` above it
  (1 insertion, 2 deletions). The declaration is typed and no test lost anything, but the
  objective said "change only that declaration".
- **Her commit message quotes the first attempt.** `21f19b86` says "Checks in the isolated
  copy: syntax failed, test failed, … syntax ok, test ok, typecheck ok" because the first
  edit broke a line and the revision repaired it. The final three checks are the passed
  ones; the sentence is the app's, not a failure of the change that landed.

## How she can redo it

1. Measure the failure before theorising. Run the failing test and print what the value
   really holds; a refusal names the edit and the reason.
2. When an edit confirms a line, say so with `expectFirst` and leave the line alone — do
   not restate it as a change.
3. Ask for one range of at most 25 lines inside the lines the window prints. The window
   header states the declaration's whole range and the part that is shown.
4. A repair's budget is the prompt plus the answer plus room to think; if a reply comes
   back empty at `finish_reason: length`, the next ask is the same and the budget is
   bigger.
