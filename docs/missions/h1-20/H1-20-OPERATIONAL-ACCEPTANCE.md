# H1.20 — LÉLU WORKING AUTONOMOUS ENGINEERING

Starting branch `mission/h1-19-autonomous-runtime-enablement` at `f50ea778`.

This mission did not add autonomy infrastructure. It found four defects in the pathway that already
existed, proved each one from recorded evidence, fixed them, and then ran her live against them.

---

## 1. The defects, each proven before it was touched

### 1.1 Selection could not choose a real file outside `src/`, and invented ones were accepted

`runInternalEngineering` listed only `src/`, so an objective naming `plugins/runtimePersistence.ts`
had no correct answer available. The model answered `src/plugins/runtimePersistence.ts`, and
`NEW_FILE_PATTERN = ^(src|tests)/` accepted it as a legitimate creation target. Selection reported
success, `filesInspected` was empty, zero edits were emitted, and the checks ran on "(no files)".

Proof: `docs/missions/h1-19/evidence/engineering-test-d.json` (three passes, zero edits, five
repeated hallucinated paths).

Fix, in `src/core/engineering/InternalEngineeringWorkflow.ts`:
- selection lists `src`, `plugins`, `scripts` and root-level `.ts` files;
- a near-miss path whose basename resolves to exactly one real file is corrected and recorded as
  `path.corrected`, instead of being accepted as a new file;
- a creation target needs a parent directory that **really exists** — derived from the listing, and
  otherwise asked of the copy itself, because a real directory holding no `.ts` file never appears
  in a listing (this is the one regression the change caused, caught by
  `tests/engineering-workflow-recovery.test.ts` and fixed rather than relaxed);
- the failure now names every rejected path and why.

### 1.2 The isolated copy never typechecked the code it was editing

The copy's `typecheck` was `tsc -p tsconfig.app.json`, which covers `src` only. A change to
`plugins/` or `scripts/` passed a "typecheck" that never read it. Now:
`tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.node.json --noEmit` (`plugins/isolatedCopy.ts`).

### 1.3 A verified change to her own plugin could never be applied

`plugins/engineeringApply.ts` had `SAFE_PATH = ^(src|tests)/`, while
`InternalEngineeringPrincipal`'s own recorded scope already permits `plugins/` and `scripts/`.
The applier was stricter than the authorization it runs under: LÉLU validated a change to
`plugins/runtimePersistence.ts`, and the apply path refused it for its path shape. The pattern now
allows the same code roots the principal covers; **authority is unchanged** and still comes from
`principal.covers(path)`, checked before any write.

### 1.4 Unbounded context, with no recovery from a size refusal

Measured in `docs/missions/h1-20/evidence/engineering-live-3.json` and `-3b.json`:

```
Groq replied 413: Request too large for model `qwen/qwen3.8-27b` ...
on input tokens per minute (ITPM): Limit 7000, Requested 7933
```

She had selected three real files; the prompt built from them overflowed the provider budget.
`saysProviderUnavailable` matched the 413 and the run ended **blocked** with nothing written. The
revision prompt had the same shape and failed the same way (`-3b`, third reply, empty text).

Fix in the workflow:
- `budgetedWindows()` distributes a character budget across the chosen files and elides the middle
  of a window that does not fit, keeping the head and tail whose printed numbers are still real;
- `isContextOverflow()` classifies a size refusal separately from an unavailable provider;
- both the implementation and the revision request are built by a closure so the **same** request
  can be re-sent with a third of the context, one file, and the anchored windows dropped. A 413 is
  now a recovery the pathway performs, not a dead end. `LELU_ENGINEERING_CONTEXT_CHARS` overrides
  the budget.

Reproduced fix: `engineering-live-3b.json` — the run no longer ends `blocked`; she emits an edit to
the file she chose. `engineering-live-3c/3d.json` record `reasoning.retried` in the attribution.

### 1.5 The instrument, not her code

The first harness run dropped `baseHashes` from the evidence file. The applier refused it
("did not record the original hash ... so a stale write cannot be ruled out") and wrote nothing —
correct behaviour, reported instead of bypassed. The field is now recorded.

---

## 2. The live record

Every run below is `runInternalEngineering` — the production isolated copy, the production checks,
the production router — driven by `scripts/h1-20/engineering.ts`.

| Run | Objective | Provider / model | Result |
| --- | --- | --- | --- |
| `live-1` | `keys()` on `RuntimeFileStore` | Groq `qwen/qwen3.8-27b` | pass 1: syntax/test/typecheck **false**; revision 1: **true/true/true**; `awaiting-approval`; 2 files |
| `live-2` | same | same | identical: red → green, 2 files, 1 revision (repeated for a run record the applier could consume) |
| `live-3` | her own selected objective | same | **blocked** — 413 at 7,933 input tokens |
| `live-3b` | same | same | 413 recovered; edit produced; syntax broken; revision also refused for size |
| `live-3c` | same | same | revision size recovery works; 2 revisions; still does not compile |
| `live-3d` | same, double context | same | 2 revisions; still does not compile — **capability boundary, three reproducible attempts** |
| `live-4` | step 1 of her selected objective | same | **`awaiting-approval`** — syntax **true**, test **true**, typecheck **true**; 2 files; applied |

`live-4` is the change she made against the defect **she** found: `collectDefaultObservations`
now takes the health list as an injectable parameter, exactly as her objective's first step asked,
with her own `tests/selfdev-observations-health.test.ts`. Applied through the same authorized path
(`src/`, `tests/` scope, printed with the revocation of the earlier narrower scope).
In the real tree: `tsc -b --force` exit 0; her two tests plus the nine pathway suites → **62/62**.

### What she actually did in `live-1`/`live-2`

Her own replies, from `docs/missions/h1-20/evidence/engineering-live-2.json`:

- selection: chose `plugins/runtimePersistence.ts` from the listing (the defect in 1.1 would have
  made this impossible);
- inspection: read that file from the copy;
- implementation: produced a 5-line line-range edit adding
  `public keys(): string[] { this.load(); return Array.from(this.values.keys()).sort(); }`, plus a
  created `tests/runtime-file-store-keys.test.ts` (30 lines, `node:test`, two cases, real temp
  directories, cleanup);
- **correction of a real failure**: her first pass failed all three checks; the revision request
  carried the real compiler and test output, and her second reply turned all three green.

Applied through the authorized path (`scripts/h1-20/apply.ts`, `.lelu-runtime/logs/h1-20-apply.log`):

```
ok: true  applied: plugins/runtimePersistence.ts, tests/runtime-file-store-keys.test.ts
detail: Applied 2 file(s) from run internal-mxaw6oyt-z00clm and read each one back ...
        Backups are in .lelu-runtime/h1-20/backups/internal-mxaw6oyt-z00clm
```

The principal that authorized it: `issuedBy: owner:h1-20-autonomous-engineering`,
`scope: [plugins/runtimePersistence.ts, tests/runtime-file-store-keys.test.ts]`.

In the real tree: `tsx --test tests/runtime-file-store-keys.test.ts` → **2/2 passing**;
`tsc -b --force` → **exit 0**.

---

## 3. Her own selection, and what happened to it

`scripts/h1-20/memory.ts select` ran her real objective cycle over the real observation sources.
It produced, without being told what to look for
(`docs/missions/h1-20/evidence/objective-cycle.json`):

> **Fix: Local persistence is not durable: work recorded in this process does not survive it, so the
> journal, engineering memory and mission checkpoints all restart empty.** — priority 75/100 (high).

The observation behind it was real, and the defect is real: `persistenceProviderHealth()` returned a
durable `runtime-file` provider *and* an in-memory `local` fallback in the same list, and
`collectDefaultObservations` judged each local provider on its own — so her own health view told her
her memory was not durable while a durable store was serving. (See section 5 for the second thing
this exposed.)

She could not implement it: three runs, two revisions each, every reply parseable and on-topic, and
the resulting edit never compiled (`} catch (error) {` at line 281, the same region every time).
The objective needs a two-region restructure of a 729-line file, and a one-line-range edit plus two
revisions from this model did not converge. **That is a capability boundary, measured, not a claim.**

`live-4` is that objective decomposed into its first bounded step (make the observation source
injectable), which is advisor work: naming the obstacle is what I am for, the edit is hers.

---

## 4. Memory, interruption and recovery

Three separate OS processes, nothing passed between them by the harness
(`scripts/h1-20/memory.ts`, each line is a distinct `pid`):

| Step | pid | Result |
| --- | --- | --- |
| `select` | 17637 | cycle proposed the objective; journal entry written; checkpoint created at `plan` |
| `begin` | 17700 | advanced through investigate/execute/verify, then **suspended mid-mission** at `verify` |
| `resume` | 17765 | found the outstanding checkpoint, resumed at `verify`, re-verified the applied files, recorded a `verified: true` learning entry, checkpoint `complete` |
| `record` | (later) | journal entry for the applied change: `verified: true`, `durability.durable: true`, `lastWrite.ok: true` |
| `read` | (later, fresh) | reads all of the above back out of the file store; `outstanding: 0` |

Recorded entry, as a fresh process reads it back:

```
H1.20: an engineering change produced, verified and applied by LÉLU   kind=mission verified=true
Resumed an interrupted engineering mission and verified its applied result  kind=verification verified=true
Objective selected: Fix: Local persistence is not durable ...          kind=improvement
```

`Durable local file store at .lelu-runtime/h1-20/runtime-store.json` — the provider that served it.

---

## 5. What is still not true

- **Which task did she choose?** Both changes were written by her. The `keys()` objective (section
  2) was named by me; she chose the file, read it, wrote the code and test, and corrected them from
  her own failures. The second change (section 3) was written for the defect her own objective cycle
  found — but its scope was **decomposed by me**, because her undivided objective did not converge.
- **The model is a real limit.** It can write a correct small edit and repair it from compiler
  output; it cannot restructure a large function across two regions within two revisions. The
  pathway now recovers from size refusals, but not from this.
- **`DevelopmentJournal.durability()` is wrong before the first write.** A fresh process with a
  durable provider reports `durable: false, detail: "No write has been attempted in this process."`
  (`lastPersist.ok` gates `durable`). Found while collecting her evidence; not fixed here, and it is
  the same class of fault as the one her cycle identified.
- **She does not yet decompose her own objectives.** A single-edit workflow needs a single-edit
  objective; decomposition was done by me in `live-4`. Building a decomposer would be new autonomy
  infrastructure, which this mission forbids.
- **Scope of testing**: `tsc -b --force` exit 0, her test 2/2, and 61 targeted tests
  (engineering workflow/apply/workspace/chain, H1.19 cycle/checkpoint/memory, persistence provider,
  selfdev reconcile, her new test) — 61/61 passing. The remaining ~390 test files in `tests/` were
  not run.

---

## 6. Files

Added: `scripts/h1-20/engineering.ts`, `scripts/h1-20/apply.ts`, `scripts/h1-20/memory.ts`,
`docs/missions/h1-20/`; hers: `tests/runtime-file-store-keys.test.ts`,
`tests/selfdev-observations-health.test.ts`.

Changed by me (pathway): `src/core/engineering/InternalEngineeringWorkflow.ts`,
`plugins/isolatedCopy.ts`, `plugins/engineeringApply.ts`.

Changed by her: `plugins/runtimePersistence.ts` (`keys()`),
`src/core/selfdev/AutonomousObjectiveCycle.ts` (injectable observation source).
