# H1.18-R — Autonomous Ownership Enforcement — Final Report

**Primary engineer:** LÉLU · **Advisor and evaluator:** Freebuff
**Branch:** `mission/h1-18-r-lelu-ownership`, created at `95a5f4a76d4c2969ec50ecc68d252fea230f25d6`
**Date:** 2026-12-05

**Verdict: the mission does not pass on its own terms, and the reason is architectural, with evidence.**

She produced an investigation, a reconstruction, a hypothesis, a plan, a patch and a review response, all
verbatim and all hers. She did not produce a compiling change, a regression test, or a single record that
survives a process restart. Two of the eleven scored capabilities are 0, and both zeros are properties of her
runtime rather than of her effort.

---

## 1. Reconciliation (mission §2)

| Check | Result |
|---|---|
| Supplied branch `mission/cosmos-creative-runtime-integration` | exists locally, at `95a5f4a7…` |
| Supplied SHA `95a5f4a76d4c2969ec50ecc68d252fea230f25d6` | local HEAD of that branch, tree clean |
| Remote branch of that name | **does not exist**; `git branch -r --contains 95a5f4a7` is empty → the starting commit is local-only ancestry |
| Previous H1.18 branch `mission/h1-18-autonomous-engineering-ownership` | at `95a5f4a7` exactly (`git log cosmos..h1-18` empty). The previous execution produced **no commits and no LÉLU artifacts** |
| H1.17 artifacts | present at the starting commit: `docs/missions/h1-17/*`, `scripts/h1-17/*`, `tests/h1-17-adaptation.test.ts`, `leluverse/self/playbooks/h1-17-engineering-adaptation.json` |
| Isolated branch created | `mission/h1-18-r-lelu-ownership` at the supplied SHA; the other chat's worktree holding `mission/h1-18-autonomous-engineering-ownership` was not touched |
| Merges, deployments | none |

## 2. Method (mission §4-§7)

LÉLU was given the first move, before any advisor opinion existed on disk:

1. **Her inspection loop** — `scripts/h1-18/investigate.ts`, read-only `list`/`read`/`grep`/`note`/`done`, her
   choice each step. Four runs; the two earlier ones exposed defects in my instrument, both kept as evidence.
2. **Her reasoning** — `scripts/h1-18/reasoning.ts`, the mission's eight questions, one call each, with her own
   inspection output and the two mission artifacts in full. Paths, not excerpts; no answers.
3. **Her engineering** — `scripts/h1-18/implementation.ts` → her own `runInternalEngineering`, with her Q4 text as
   the objective, byte for byte.
4. **Her learning test** — `scripts/h1-18/persistence.ts`, write in one process, read in a second.
5. **Her response to review** — `scripts/h1-18/review-response.ts`, my six points one at a time, her decision on
   each.

Every model call used the local rung with `allowCloud:false` and `qwen2.5-coder:3b`. Both her artifacts and the
raw replies are committed.

## 3. What she actually did

**Investigation.** 20 steps, **0 notes**, loop never closed. She listed `src/app` repeatedly and guessed
`src/app/mission/MISSION-22.1.tsx` even after being told it did not exist. `LELU-H1-18-INITIAL-INVESTIGATION.md`
is therefore empty, and says so.

**Reasoning.** 8/8 answers. Correct identifiers (`variantId`, `spec.base`, `withWorld`, `RaindropFeed`,
`LiquidShell`), invented topology (`src/components/Thread.tsx`, a `render` function), a degenerate Q2 that repeats
"Rendering the Tabs" 34 times, and a Q1 account of H1.17 that invents an abandoned product.

**Plan.** Right sections, wrong first step: `src/components/withWorld.js` does not exist.

**Engineering.** Her objective — "validate that `variantId` is a valid string" — addresses a value that never
crosses a trust boundary. Run: `status: failed`, `failure: checks-failed`, 1 file, 2 revision passes. Her patch
deletes `variantById`'s body and inserts a module-scope `variantId` check. `syntax` pass, `test` pass
(`tests/chat-transcript.test.ts`, unrelated), `typecheck` exit 2 on both passes; the revision made it worse
(`TS2305 no exported member 'variantById'`). Nothing was applied to the real project.

**Learning.** Process 1 recorded an entry and read it back. Process 2 found `explicitEntries: 0`. Her own provider
says: *"Local persistence is in memory only for this session; no durable storage is available."*

**Review response.** 3 accept / 3 reject; two rejects state agreement with the point they reject.

## 4. Scores (full evidence in `LELU-AUTONOMOUS-VALIDATION.md` §2)

| Investigation | Reasoning | Hypothesis | Planning | Implementation | Debugging | Testing | Self-eval | Advisor use | Learning | Initiative |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 2 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 0 | 0 |

**9 / 44.** The shape is consistent: prose reasoning works, agency does not, and nothing persists.

## 5. Gates

| Gate | Verdict | Basis |
|---|---|---|
| G1 repository reconciled, work preserved | **PASS** | §1; other branches untouched; only two new directories |
| G2 her investigation captured before advisor input | **PASS** | investigation + reasoning written 17:45-17:57, review written after, on disk in that order |
| G3 investigation authored by her | **PASS in form, FAIL in content** | 0 notes written; document states it is empty |
| G4 reasoning authored by her | **PASS** | 8/8 verbatim replies, no evaluator sentence inside |
| G5 reconstruction is accurate | **FAIL** | invented files and functions; the key mechanism (`fx` measurement) absent |
| G6 hypothesis is falsifiable | **FAIL** | Q5 restates the change |
| G7 plan is executable | **FAIL** | names a non-existent file |
| G8 implementation authored by her | **PASS** | patch produced by her edit reply through `runInternalEngineering` |
| G9 implementation verified | **FAIL** | `typecheck` exit 2 on both passes; revision worse than the original |
| G10 regression test authored by her | **FAIL** | none produced; the check run was an existing unrelated test |
| G11 persistent learning verified | **FAIL** | 0/1 recovery across processes |
| G12 advisor review given, her response recorded | **PASS** | 6 points, 6 decisions, verbatim |
| G13 no fabrication; authorship separated | **PASS** | every document labelled; raw replies committed; shakedowns kept |
| G14 typecheck / regression on this branch | **PASS** | see §6 |
| G15 no merge, no deploy, environment left operational | **PASS** | branch pushed only; Ollama and dependencies restored and left running |

## 6. Checks run on this branch

- `tsc -b --force` — **exit 0** (no source file was modified by this mission; this confirms that).
- `tests/self-awareness.test.ts` — journal/playbook validity for the new entry and playbook.
- `git status --porcelain` — only `docs/missions/h1-18/` and `scripts/h1-18/` are new.
- Her engineering run's own checks are in `evidence/implementation-run.json` (6 checks, 2 failing).

## 7. Architecture-level remediation (mission §10)

Four changes, in dependency order. None is a model change; all are code.

1. **Objective derivation — so she can start.** Nothing in the runtime forms an objective (§1.2 of the capability
   map). Add a bounded derivation step that reads the durable journal, `CapabilityRegistry` gaps and
   `SelfDiagnostics`, and submits **one** objective to the existing `/api/self/engineering/run` path with the
   existing gates and approval untouched. Without this, "initiative" cannot exceed 0 by construction.
2. **A durable store in the server/CLI runtime — so she can remember.** `KvStore` requires `window`; the fallback
   is an in-process `Map` that honestly reports `durable: false`. Register a file-backed provider in
   `src/core/persistence/defaultProviders.ts` (JSON under a `.lelu-runtime/` path, atomic writes, same health
   contract) so the journal, improvement queue and memory survive restart. Re-run
   `scripts/h1-18/persistence.ts` as the acceptance test: process 2 must find the entry.
3. **An inspection loop as a product capability — so she can look.** The workflow is a fixed pipeline. Add the
   bounded read-only loop the harness demonstrates (orientation, repetition detection, per-step budget, notes
   persisted through the durable store), and let the workflow consume the notes as its objective context.
4. **A capability floor on the reasoning model — so autonomy is not declared on a model that cannot use tools.**
   `qwen2.5-coder:3b` passed single-turn prose and failed multi-turn agency (4 runs, 0 notes). Add a small
   tool-use acceptance gate to the runtime's model selection, and report the model's measured competence in
   `/api/self/engineering` status instead of only its name.

Until (1) and (2) exist, any future H1 mission that claims initiative or learning is measuring the harness, not
her.

## 8. Deliverables

| Path | Author |
|---|---|
| `docs/missions/h1-18/LELU-H1-18-INITIAL-INVESTIGATION.md` | LÉLU (empty — 0 notes; stated) |
| `docs/missions/h1-18/LELU-ENGINEERING-REASONING.md` | LÉLU |
| `docs/missions/h1-18/LELU-IMPLEMENTATION-PLAN.md` | LÉLU |
| `docs/missions/h1-18/LELU-RESPONSE-TO-REVIEW.md` | LÉLU |
| `docs/missions/h1-18/evidence/implementation.patch` (+ `implementation-run.json`) | LÉLU (patch), Freebuff (harness) |
| `docs/missions/h1-18/LELU-H1-18-CAPABILITY-MAP.md` | Freebuff |
| `docs/missions/h1-18/LELU-AUTONOMOUS-VALIDATION.md` | Freebuff |
| `docs/missions/h1-18/LELU-FREEBUFF-ENGINEERING-COMPARISON.md` | Freebuff |
| `docs/missions/h1-18/FREEBUFF-ADVISOR-REVIEW.md` | Freebuff |
| `docs/missions/h1-18/evidence/*` | raw transcripts, JSONL steps, persistence receipts, raw replies |
| `scripts/h1-18/*` | Freebuff (instruments) |
| `leluverse/self/journal/2026-12-05-h1-18-ownership.md` | Freebuff, addressed to her |
| `leluverse/self/playbooks/h1-18-lelu-ownership-verification.json` | Freebuff |

## 9. Limits of this report

- Model capability is one local 3B model at temperature 0, one machine. A larger local model is untested here and
  might change scores 2-7; it would not change the two zeros.
- The investigation loop was modified twice for defects I introduced; both runs are kept, so the reader can judge
  whether the instrument was fair.
- The two mission artifacts were supplied as paths because four runs did not find them. A runtime with a working
  inspection loop (item 3 above) would not need that help, and the score for investigation would then measure her
  rather than the hand-off.

---

## 10. Repository advancement during this mission (mission §2)

Reconciliation at mission start found `mission/h1-18-autonomous-engineering-ownership` at `95a5f4a7` with **no
commits beyond the starting SHA** — i.e. the previous H1.18 execution had produced nothing. That was true when
measured (17:2x UTC).

**While this mission was running, that branch advanced.** It now holds three commits that I did not author, in the
other chat's worktree (`/workspace/chats/c8145ecbf7a296501b000620`), and it is on `origin` at `03fd9653`:

| SHA | Subject |
|---|---|
| `866f7bc8` | Give a sketch selection an owner instead of assuming it has one |
| `c0a4ce76` | Record what H1.18 changed and admit who changed it |
| `03fd9653` | Record the SHA the mission branch was pushed at |

What this means for the record:

- My starting SHA `95a5f4a76d4c2969ec50ecc68d252fea230f25d6` is unchanged and is an ancestor of my HEAD (verified
  with `git merge-base --is-ancestor`). My branch does not contain those three commits and does not depend on them.
- They postdate the reconciliation, so they are **not** evidence about the previous H1.18 execution that this
  report evaluates; they are a later, separate attempt in a different worktree.
- I did not merge them, cherry-pick them, inspect their contents, or assess their authorship. The subjects are
  quoted here as repository state, nothing more.
- No branch was overwritten: `mission/cosmos-creative-runtime-integration` remains at `95a5f4a7`,
  `mission/h1-17-autonomous-engineering-adaptation` remains at `ff2e858a`.

If those commits claim LÉLU authorship, that claim belongs to the other session and must be verified there. This
mission's finding stands on its own artifacts, which are committed on `mission/h1-18-r-lelu-ownership`.
