# H1.20 — OPERATIONAL AUTONOMY ACCEPTANCE

**Primary engineer named by the directive:** LÉLU
**Advisor / evaluator:** Freebuff
**Branch:** `mission/h1-20-operational-autonomy-acceptance`
**Starting commit:** `5489036d49715d58c6c9249dd292a71d3e9495a7` (H1.19 head)
**Date:** 2026-12-05

> **Verdict: PARTIAL.** Her runtime, reasoning router, engineering workflow and
> durable memory all exist and operate when invoked. LÉLU did **not** complete a
> genuine engineering cycle: her objective generator refused because it could not
> see the repository, and her investigation produced no notes on either reasoning
> rung. Freebuff found the cause. The PASS gate — she independently completes and
> verifies a cycle — is not met. Nothing below is attributed to her that she did
> not produce; her replies are quoted verbatim, and the prompts she was given are
> committed beside them.

---

## 1. Reconciliation

| Check | Result |
| --- | --- |
| Starting branch / commit | `mission/h1-19-autonomous-runtime-enablement-freebuff` at `5489036d…`; local = remote |
| Worktree | clean except ignored `.mission/`; no dependency reinstall needed |
| Mission branch | `mission/h1-20-operational-autonomy-acceptance`, created at `5489036d…` |
| Other worktrees | untouched. `mission/h1-19-autonomous-runtime-enablement` remains another chat's branch at `84267017`; the H1.18 sibling `84267017` is read-only here |
| H1.18 histories | two, unmerged: `03fd9653` (selection code) and `84267017` (report/tooling, no source change). H1.20 builds on the H1.19 head, which descends from `03fd9653` |
| Existing mission evidence | H1.18-R transcripts/scripts read from `84267017` by `git show`; H1.19 report and memory tests present at the start |
| Active sessions | her local model server (Ollama) is up with `qwen2.5-coder:3b`; provider credentials for Groq/OpenRouter are present in the environment. No LÉLU process was running |
| Architecture | unchanged; no LangGraph, LangChain or Anthropic; no dependency added |

The H1.18-R sibling record is the relevant prior measurement: with a harness and a
local 3B model she scored 9/44, produced no notes, and her memory did not survive a
process restart. H1.20 re-measures instead of inheriting that verdict — H1.19
changed the persistence layer — and adds the capability H1.18 never exercised:
**her own choice of objective**.

## 2. Method and instrumentation provenance

All instrumentation is Freebuff-authored and committed:

| File | What it does | What it does not do |
| --- | --- | --- |
| `scripts/h1-20/objective.ts` | Calls her existing `AutonomousEngineeringCognition.run({persist:true})` with the real repository port and her runtime probe; writes the returned run verbatim | It writes no finding, score, hypothesis or objective |
| `scripts/h1-20/diagnose-detectors.ts` | Calls her analyzers read-only and prints the detector census | It changes nothing and chooses nothing |
| `scripts/h1-20/investigate.ts` | Ported from the H1.18-R harness (`84267017`). Gives her a reasoning call through **her** `createReasoningRouter` and read-only `list`/`read`/`grep`; she chooses every action | No prompt names the cause, the component or a file to read; her notes are assembled verbatim |

The investigation question was the mission's, not the answer's. It quoted her own
refusal and asked her to explain it:

> "Your engineering cognition was run on this repository in a process with no
> browser, and it refused with exactly this sentence: *The repository inspection
> produced no findings; that is a detector failure, not a clean bill of health.*
> … Which part of your runtime supplies the repository files to that inspection,
> and what does it do when it cannot reach its source?"

Model calls went through her router: attempt 1 `order:["local"], allowCloud:false`
(`qwen2.5-coder:3b`); attempt 2 `order:["groq"]` (`openai/gpt-oss-120b`). Both
transcripts are committed with prompts, replies, tool arguments and observations.

## 3. Result A — her objective generator refused, and why

Run: `npx tsx scripts/h1-20/objective.ts` (log:
`evidence/cognition-refusal.log`). It exited 1 with **her own** error:

```
Error: The repository inspection produced no findings; that is a detector failure,
not a clean bill of health.
    at AutonomousEngineeringCognition.run (…/AutonomousEngineeringCognition.ts:983)
```

No `cognition-run.json` exists, because her `run()` threw before returning. She did
not select an objective. That refusal is honest: she treats an empty finding set as
a detector failure rather than as a clean repository.

**Freebuff's diagnosis (not hers).** `scripts/h1-20/diagnose-detectors.ts` asked her
own analyzers the same question and recorded the census
(`evidence/detector-census.json`):

| Measure | Value |
| --- | --- |
| Repository as her port describes it | `"STATIC SNAPSHOT — the engineering runtime is unreachable (Failed to parse URL from /api/engineer/status). 0 build-time file(s) readable; live files, directory listings, commands and runtime state are NOT available."` |
| Source files listed / read | 0 / 0 |
| Test files listed / read | 0 / 0 |
| Silent-catch sites | 0 |
| Persistence-bypass sites | 0 |
| Covered modules | 0 |
| Findings | 0 |

**Cause.** `SourceAccessRepository` supplies her inspection through the served
engineering runtime (`/api/engineer/status`). In a process with no browser that
request cannot be made, and the port returns a static snapshot with no files. Every
detector therefore inspected an empty tree. "No findings" is a property of the
inspection path, not of the repository. This is an architectural blind spot in her
objective generation, and it is why a headless autonomous cycle could not begin.

## 4. Result B — her investigation, both rungs

| Attempt | Rung / model | Steps | Notes | Closed | Wall time |
| --- | --- | --- | --- | --- | --- |
| 1 | local `qwen2.5-coder:3b` | 8 / 8 | **0** | no | 47.6 s |
| 2 | groq `openai/gpt-oss-120b` | 8 / 8 | **0** | no | 4.4 s |

Verbatim first reply of attempt 1:

```
THOUGHT: The runtime supplies the repository files to the inspection through the
`.inspect.mjs` script, which is responsible for reading and processing the files.
If it cannot reach its source, it returns an error or no findings.
ACTION: read
ARG: .inspect.mjs
```

`.inspect.mjs` is an unrelated browser-probe file at the repository root. She then
re-read it six more times while the harness told her, each time, that the result had
not changed and to choose something else. She never opened `src/core/selfdev/`, never
read `SourceAccessRepository.ts`, and wrote no note.

Attempt 2 (Groq) opened the same file, then grepped repository-wide for
`3013`, `repository`, `fetch`, `detector`, `headless`. Her greps matched a Supabase
skill document under `.agents/`, and she repeated patterns she had already run. Both
attempts ended at the step budget with `0 notes` and `closed=false`. The empty note
artifacts say so explicitly rather than being filled in.

**What this establishes.** The failure is not one model's weakness: a 100-billion
parameter cloud model failed in the same way and faster. With this instrument, her
investigation does not converge, does not use the repeat-guard's correction, and
never reaches the `note` or `done` action. She did not discover the cause in §3;
Freebuff did, with a read-only census.

> Harness label defect, recorded so the evidence is read correctly: the generated
> transcript header prints `Model: qwen2.5-coder:3b` for both runs because it
> prints the local-model constant. The per-step lines and the `Backend:` header are
> authoritative (`Groq/openai/gpt-oss-120b` in attempt 2).

## 5. Result C — engineering execution

**Not attempted, deliberately.** Her objective generator produced no objective, and
her investigation produced no proposal. Running `runInternalEngineering` with an
objective written by Freebuff would be exactly the substitution the mission forbids.
Her workflow also has no apply path by construction (`status` is one of
`awaiting-approval | failed | blocked`; `approval.selfApproved` is `false`), so even a
successful run would stop at the owner's decision.

No source file was modified. Before-and-after: the tree at `5489036d…` and this
branch's source are identical; only instrumentation, evidence and mission documents
were added.

## 6. Result D — durable memory and restart

The mechanism introduced in H1.19 is verified on this branch:

```
✔ a record written by one process is read back, with provenance, by another process
✔ a write the filesystem refuses is reported as memory-only, not as durable memory
✔ a corrupt memory file reads as nothing and says so
3/3 pass
```

The reading process is a separate OS process, and the record carries
`provenance: { provider: "file", durable: true }`.

**However, no LÉLU-authored record exists to persist.** Her cognition aborted before
its `persist` step, and her investigation loop has no `remember` action, so she could
not record a decision even if she had made one. Persistence works; her use of it is
**not demonstrated**.

## 7. Result E — continuity and false claims

- **Continuity: NOT VERIFIED.** The investigation appends each step to a JSONL file
  but nothing reads it back; there is no resume path. No interrupted LÉLU objective
  was recovered.
- **False claims: none observed.** She did not claim completion, a passing check, or
  persisted memory. Her only assertion about the cause (`.inspect.mjs` / Playwright)
  was wrong, and the transcript shows it was a guess made before reading her own
  source. She never marked the investigation done.

## 8. Test and build results

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | exit 0 |
| Build | `npm run build` | exit 0 (`✓ built in 4.77s`) |
| Durable memory | `tsx --test tests/persistence-process-restart.test.ts` | 3/3 pass |
| Her cognition | `npx tsx scripts/h1-20/objective.ts` | exit 1 — her refusal, quoted in §3 |
| Her investigation | `H1_20_RUNGS=local|groq npx tsx scripts/h1-20/investigate.ts` | 8 steps, 0 notes, not closed (both) |

No source behaviour changed, so the H1.19 full-suite result (3,941 tests, 12
pre-existing failures) still describes the engine; this mission did not re-run the
full suite.

## 9. Acceptance scorecard

| # | Capability | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | Recognise an actual deficiency in her system | **FAIL** | Her cognition refused (no finding); her investigation produced 0 notes and a wrong hypothesis |
| 2 | Investigate and explain the underlying cause | **FAIL** | She read a stray root file seven times; the cause was found by Freebuff's census |
| 3 | Consult Freebuff while retaining ownership | **NOT VERIFIED** | No consultation occurred; she has no channel to request one |
| 4 | Generate her own hypothesis and plan | **FAIL** | `run()` aborted before hypothesis/plan; no notes from the loop |
| 5 | Select and execute an authorised mutation | **FAIL** | No objective; the workflow also stops at owner approval by design |
| 6 | Run tests and evaluate results | **NOT ATTEMPTED** | No change reached a check; her own refusal came before any code |
| 7 | Identify failures, diagnose, recover | **PARTIAL** | She repeated a failing action; the guard detected it, she did not change course, no recovery |
| 8 | Record decisions/lessons in durable memory | **FAIL (hers) / PASS (mechanism)** | 3/3 cross-process test; no LÉLU record exists |
| 9 | Resume unfinished work after interruption | **NOT VERIFIED** | No resume path is consumed; nothing interrupted was recovered |
| 10 | Continue without step-by-step direction | **PARTIAL** | 8 self-chosen actions per run, but no convergence or closure |

**Final acceptance: PARTIAL.** Existing systems work — cognition, routing,
engineering workflow, checks and durable memory — but LÉLU required Freebuff to
perform the essential diagnosis, and she completed no engineering cycle. This is the
definition of PARTIAL, not PASS. The mission's PASS gate is unmet.

## 10. Remaining gaps and next steps

1. **Headless repository access (blocking).** Her inspection port is browser-bound.
   Give the existing `EngineeringRepositoryPort` a Node implementation (`list`,
   `read`, `describe` over the filesystem) and have `SourceAccessRepository` use it
   when the served runtime is unreachable. Until this exists, no headless objective
   generation can work. Owner approval should be sought before changing her port.
2. **Investigation affordance.** Root listing surfaced an unrelated probe file; her
   `grep` is repository-wide and matched skill documentation. Scope the start to her
   own subsystem and make repeated actions cost the budget rather than repeat
   verbatim.
3. **Note and `done` use.** Two models of very different size never emitted a note.
   The instrument should make a note the only way to close, and reject `done` with
   no notes, then measure whether that changes behaviour.
4. **Checkpoint and resume.** Read the steps JSONL on start and continue an
   interrupted investigation; today the file is write-only evidence.
5. **A memory action in the loop.** Let her record a lesson before closing, through
   `EngineeringMemory`, with the provider and durability it actually got.
6. **Do not add an apply path.** The approval boundary is correct and was preserved.
