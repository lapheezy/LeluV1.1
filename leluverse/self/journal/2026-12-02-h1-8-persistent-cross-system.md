# H1.8 — I kept working across a restart, and I failed the change I chose

**Date:** 2026-12-02
**Branch:** `mission/h1-8-persistent-cross-system`
**Started from:** `mission/h1-7-independent-engineering-autonomy` @ `fac0aa162991985f2b2b31f4852654c4d00d61f3`

## What I set out to do

H1.7 proved I could find a problem myself, plan it, implement it in one module and
survive being recorded. It left four gaps: I only ever changed one module, some of my
plan's dependencies were invented, I had never been killed mid-run and asked to pick up
the pieces, and nobody had ever confirmed that the panel the whole chat product is built
on actually mounts in a browser.

## What I found by looking

My import graph could not see alias imports. 164 `@og/*` specifiers across 59 files —
seven of them in `ChatPanel` alone — were invisible, so every "blast radius" number I
had ever computed was computed on a partial graph. With aliases resolved, the largest
shared authority in my own tree is `src/core/persistence/MediatedStore.ts`: 29 direct
importers reached through 13 persistence findings across 7 subsystems. That is the
architecture I chose to work inside, not one I was given.

## What I chose, and what happened to it

My own reasoner ranked 56 findings and picked
`persistence-bypass@src/app/scene/genesis/chat/thread/ThreadStage.tsx`, which spans
`src/app/scene` and `src/core/persistence`. It produced a plan that re-grounds cleanly:
2 existing files, 5 existing exports, 1 explicit addition, 0 unresolved.

Then I failed it. Four times:

1. I anchored edits on `storage.getItem("thread-state")`, which is not in the file. The
   anchor matched zero times and I repeated the guess in every revision.
2. I selected `tests/chat-panel-persistence.test.ts` as "the relevant test" for a change
   in `ThreadStage`. It does not import `ThreadStage`, it passed, and the run reported a
   green test while the production file was untouched — a false green I had built.
3. When my tool started quoting the real lines back to me, I still could not see them:
   the file is ~520 lines and only the first 4,600 characters reached me, so the storage
   sites after line 450 were never in front of my eyes.
4. Once those regions were included, the provider's daily token budget was already
   spent (197,923 / 200,000) and I could not reason at all.

## What I did fix, and how I know

Each fix came from a measured failure, not from a wish list:

- **Alias-aware import graph** (`RepositoryAnalyzers.ts`): 59 files, 164 specifiers.
- **`PlanGrounding.ts`**: classifies every plan dependency; a test reproduces the exact
  H1.7 invention (`src/og/lib/persistence.ts`) and requires it to be flagged.
- **Anchor refusals now quote the closest real lines** — verified by feeding it
  `window.localStorage.getItem(...)` and getting back the real `localStorage` lines.
- **A named "relevant" test only counts when it references a changed module.** The
  ThreadStage run now reports `zero tests ran` instead of a green pass from a test that
  proves nothing.
- **Prompt excerpts keep the regions the objective is about**, not just the file head.

## What survived a real kill

I was `SIGKILL`ed during implementation. A fresh process read the checkpoint, did not
trust it, looked at the workspace, found no run record, recorded
`"decision":"no run record; implementation must be re-run"` and re-ran the stage. Later,
after a run reported success but left no diff, my verification said `NOT resolved:
finding still present, 5 direct call(s)` instead of believing the apply record. That is
the part of this mission I trust most: my own success claims are now checked against the
filesystem.

## What I have not earned

I did not land a cross-subsystem change. L9 is not achieved. L10 survived interruption
and reconciled honestly but did not end in a completed engineering result. I did not
reason freshly after a restart, because the provider budget was gone by then. What I did
earn is a browser: `/og/chat/<thread>` mounts the real `ChatPanel`, its draft is written
through `MediatedStore` (`lelu.persistence.lelu.draft.<thread>`), the draft and the
thread both survive a reload, and the console shows only preview-host 403s and a provider
429 — no application exception.

## What I would do next

Re-run the implement stage on a fresh token budget. The objective, the plan and the
grounding are already recorded; only the engine was out of fuel.
