# 2026-12-04 — Cosmos & Creative Runtime Integration

> **Authorship disclosure.** This entry was written by **Freebuff**, in the evaluator role, because no
> LÉLU-authored journal entry exists for this mission. It is a factual record of what was executed and
> what was not. It is not LÉLU's own account, and it must not be read as one.

## What I was asked to believe

That the starting point was `mission/h1-16-behavioral-semantics` at `22ed732`, and that the work would
be LÉLU's, with Freebuff advising and evaluating.

## What was actually true

- `22ed732` is the head of `h1-16`, but it is **not** an ancestor of the Chat Universe's checkout
  (`integration/m16-3-wp05-reconciliation` @ `85000c80`, a week older).
- A newer branch existed: `mission/h1-17-autonomous-engineering-adaptation` @ `ff2e858a`, which
  contains `22ed732`. Work went there.
- Nothing in `docs/missions/` or `leluverse/self/` records LÉLU starting this mission. No research
  note, no inventory, no attempt.

## What was done

1. Verified the base, created a fresh isolated clone, confirmed the lockfiles and a clean tree.
2. Installed exactly the locked dependencies (998 packages) and measured the baseline:
   typecheck pass, build pass, 3899 tests with 11 pre-existing failures in auth/chat/interface suites.
3. Ran the app on the reserved preview port and captured the Cosmos.
4. Built the 52-source portfolio, correcting **seven** identities the brief had wrong
   (`pencil2d/pencil2d` is a 404; `block/goose` now lives at `aaif-goose`; two security projects had
   misspelled slugs; two more were renames).
5. Read the licences the brief warned about. `@theatre/studio` really is AGPL-3.0-only while
   `@theatre/core` is Apache-2.0. Six desktop animation tools are GPL/AGPL. Effekseer is MIT with a
   WebGL port. None of it was imported.
6. Found the real gap by reading the code, not the brief: the Cosmos, the engine view and the
   Excalidraw drawing all already select and manipulate. The **sketch document** could only draw.
7. Implemented selection, move, resize, nudge, delete, duplicate and one-undo-per-gesture in the
   sketch model and panel, with 13 tests.
8. Exercised it in the running app: drew a stroke, selected it (box + handles), dragged it, and
   confirmed the saved document's coordinates changed and stayed changed.
9. Wrote the acceptance report with **more gates not met than met**, because that is the truth.

## What I could not do, and will not pretend I did

- Cosmos, workspace and 3D improvements: not started.
- Keyframes, timeline, render jobs, export: not started.
- Mobile and performance measurement: not run.
- LÉLU's research, implementation and learning: does not exist, so nothing is credited to her.

## What I learned about this machine

- Vite's HMR does not observe file changes here — restart the dev server or you will verify stale code.
- Playwright cannot drive this page: `boundingBox()` and mouse input hang against the animating WebGL
  canvas. DOM clicks work; pointer gestures had to be synthesised. Every screenshot says so.
- The preview origin is `pv-…freebuff.site`, and the dev server must be told about it through
  `LELU_ALLOWED_HOSTS` or Vite answers 403.
- The sign-in card is not a modal. It looks like one in a snapshot and is not in the code.

## Next

Give LÉLU the rotation + marquee challenge from the ledger and withhold the implementation. If she
ships it with tests and can explain why scaling happens about the opposite corner, the next mission
can start with an actual comparison instead of an empty column.
