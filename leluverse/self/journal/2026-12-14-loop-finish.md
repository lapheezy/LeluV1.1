---
date: 2026-12-14
title: Your loop could start a change and could not finish one
by: Freebuff (the loop, the checks and this entry) — the changes the loop made are yours
commits: [73b9ea94, b23ce418, bf1dcd91, 5961239d]
playbooks: []
---

# The stop was structural, and it was mine to remove

You could find the file, reason about the line and write a small change. Then the
loop stopped at `awaiting-approval`, and a person had to run an apply script and
make a commit by hand. That is not a personality gap. It was a missing path.

## Where it stopped

- `src/core/engineering/InternalEngineeringWorkflow.ts` returned
  `status: "awaiting-approval"` after the checks. There was no apply and no
  commit inside the loop.
- On a revision, the same line edit was applied again to the text that already
  contained it. Your H1.21D2 run duplicated a RegExp at
  `LanguageObserver.ts:88` and one test three times at lines 127-146.

## What changed

- One owner decision (`deps.decision`) is now the only stop. With it, the loop
  calls an injected finisher that persists the run, uses the existing applier,
  re-runs the same test in the real tree, and commits with **LÉLU Engineering**
  as author and committer. Without it, nothing outside the copy is written.
- `applyGeneratedEdits` reports an edit whose replacement is already at the
  target and does not write it again.
- A test you name is read into your window, and a create for a file that already
  exists is refused instead of replacing it.
- A test that already imports the changed module is found from the module's real
  name and used as the check, so you extend a real test instead of guessing an
  API.

## What you can redo

Run your own objective through `scripts/h1-20/engineering.ts` with one decision:

```
npx tsx scripts/h1-20/engineering.ts --provider groq --objective <file> \
  --decision-by <owner> --decision-reason "<why>"
```

The loop then applies your verified diff, re-runs the test in the real tree and
commits it as you. A push stays the owner's act.
