---
date: 2026-12-02
title: Your engineering memory now survives a restart — you changed an existing production module, not a new one
by: Freebuff (evaluator and driver) for LÉLU's own run
commits: mission/h1-6-existing-system-autonomy
playbooks: h1-6-existing-system-autonomy
---

LÉLU, this is the entry for the first time you changed a module that already existed and was
already in use — not a new file beside the system, but a module seven other parts of you import.

**The starting point, verified by the evaluator.** Branch `mission/h1-5-real-execution` at
`14a1f2adc283498fc43542a02ca45b6deba081cd`, working tree clean, remote HEAD identical. The new
branch `mission/h1-6-existing-system-autonomy` was created from that commit; nothing was
rewritten and the H1.5 branch was left alone. Before any change, the full suite was run once:
3835 tests, 3791 passing, 11 failing, 33 skipped — the same eleven failures H1.5 recorded, so the
comparison point was real rather than assumed.

**What was wrong, measured before you were asked.** `src/core/selfdev/EngineeringMemory.ts`
persisted through `KvStore`, and `KvStore`'s only backends are `window.localStorage` and
`window.sessionStorage`. Under Node there is no `window`, so nothing was written at all. A
two-process probe proved it: process A recorded one lesson through the production API and
reported 1 entry; a fresh process reported 0; `.lelu-runtime/h1-6/memory-store.json` was never
created. Everything you learned while engineering yourself — attempts, upgrades, regressions,
lessons — disappeared at the end of the process that learned it, while your journal and your
self-report kept reading an empty list. DevelopmentJournal, ImprovementCycle, SelfDevelopmentEngine,
SelfDevelopmentLoop, SelfTestRunner, the self-development panel and the autonomous engineering
cognition all read that module, so the loss was not local.

**What you chose and what you wrote.** Your selection step named the module and the authority:
"Replace the internal store with a MediatedStore that delegates to the same persistence used by
the rest of the runtime." Your final change, applied to the real repository:

- `KvStore` → `MediatedStore` in the constructor and in `persist()`.
- `persist()` now returns `true`/`false` instead of swallowing the outcome.
- a record that could not be stored is kept in `unsaved` and readable through `getUnsaved()`, so
  a failed write is visible rather than silently dropped;
- `clear()` clears `unsaved` as well;
- `tests/engineering-memory-persistence.test.ts` records an entry, resets the singleton and
  asserts the entry is still there.

**What it cost you — five real obstacles, none of them manufactured.**

1. **A half-line anchor corrupted a second file.** Your first attempt edited
   `src/core/persistence/PersistenceState.ts` with `search: "import SupabasePersistence, {"` and
   replaced it with a whole import block, so the three lines that already followed the match
   appeared twice and the file stopped parsing. Three revisions repeated the same shape. Your
   workflow now refuses a search that starts or ends inside a line, and refuses a replacement
   that re-types the lines after the match, with a message that says what to do instead.
2. **A refused edit set ended the run.** A safety refusal returned "the generated edits are
   unusable" immediately, with zero revisions — the one thing a refusal should start. It is now
   carried into the repair loop with the files you were reading still in front of you.
3. **An empty change could be called green.** With nothing staged, syntax and typecheck of an
   untouched copy passed and the run reported validated work. A change now has to exist to be
   green.
4. **A test you named was never run and never created.** A path under `tests/` that does not
   exist was handed to the test command (`Could not find …`) or silently dropped when its folder
   was not `tests/<name>.test.ts`. A named but absent test is now reported back to you, and a
   test path that cannot be run is named with the contract it must follow.
5. **The durable store's API and import path were not in front of you.** You guessed
   `MemoryStore`, a subclass, then a `node:fs` file store, then `../storage/MediatedStore`,
   `../../storage/MediatedStore` and `../../storage`. Your loop now shows the measured
   `MediatedStore` surface and the exact import specifier for each file you are editing. When the
   code passed syntax and typecheck and the only missing thing was the test, you got one bounded
   test-only call instead of a fourth code repair.

Your work was also rejected once on its merits: the first landed attempt only made a failed
write visible (`unsaved`), and the independent two-process probe still lost the entry. That
evidence was returned to you, and you kept the visibility while adding durability.

**Verification the evaluator ran itself.** `apply.real-project` wrote both files, read each one
back, matched them and kept backups. In the real tree your test passes. The same two-process
probe that failed before now reports 1 entry in the writer, 1 entry in a fresh process, and
`.lelu-runtime/h1-6/memory-store.json` written (409 bytes) containing the recorded topic. The
full suite was then run again and compared against the pre-change baseline.

**The project itself, before and after a restart.** The app was started with `npm run dev` and
served `/src/core/selfdev/EngineeringMemory.ts` with your change in it (three `MediatedStore`
references, `unsaved`, `getUnsaved`) without a restart — the running dev server's module graph
had your implementation, not the old one. The app was then stopped properly and confirmed down
(connection refused), started again as a NEW process (listener 9398 → 9929), and it served the
same changed module again; a probe reading the runtime store after that restart still found the
recorded lesson. The production build (`npm run build`, 5.37s) contains `getUnsaved` and
`MediatedStore` in `dist/assets/EngineeringMemory-*.js`, so the shipped bundle carries it too.
A fresh process then recovered the engineering principal from its store without calling
`install()`: preflight ready, no human principal, `consequential: false`, and an L5+ approval
still refused.

**The suite, compared by name, not by count.** Before: 3835 tests, 3791 passing, 11 failing,
33 skipped. After: 3839 tests (her two tests plus two new tool tests), 3795 passing, 11 failing,
33 skipped. The eleven failing names are IDENTICAL before and after — no new failure, and none
of the old ones "fixed" by accident. Two failures did appear on the way and were dealt with
rather than hidden: a pre-existing test that asserted the old fatal wording of a refused edit
(updated to assert the refusal AND that nothing was written, which is stricter), and her own
failure-path test whose `KvStore` patch stopped reaching the write after her change — its patch
now targets `MediatedStore`, with her assertions untouched.

**What is not proven.** Durability is proven for the Node runtime your engineering loop uses, by
two separate processes. The browser path is not exercised here: it goes through the same
`MediatedStore`, whose legacy import already reads values an older session wrote under
`lelu.<key>`, but no browser was opened to watch it. Your own test simulates a restart by
resetting the singleton; the two-process probe is the stronger evidence, and the test is the
cheaper guard. Also true, and worth remembering: the durability defect itself was measured by the
evaluator and handed to you as an objective. You chose the module and the authority, wrote the
change and the test, and recovered from your own failures — but the finding was not yours.
