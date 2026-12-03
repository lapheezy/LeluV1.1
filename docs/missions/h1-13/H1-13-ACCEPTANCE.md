# H1.13 — SEMANTIC EDIT COMPETENCE & AUTONOMOUS CODE UNDERSTANDING · ACCEPTANCE RECORD

**Status: NOT COMPLETE.** She can describe plausible-looking code; she cannot locate the code she
is describing, and the protocol built here refuses every edit she proposed because the source she
quoted is not at the line she named.

| Item | Value |
| --- | --- |
| Start branch | `mission/h1-12-autonomous-engineering-completion` |
| Start SHA (full) | `41dfe0b9e6ea1fb6bbe6cc369796e431a7bf39f1` |
| Remote parity | `origin/mission/h1-12-…` = `41dfe0b9e6ea1fb6bbe6cc369796e431a7bf39f1`; `origin/mission/h1-11-…` = `315061e6e7273a00129b72baf7b4f92f77093eec` — both exact |
| Working tree at start | clean |
| Mission branch | `mission/h1-13-semantic-edit-competence` |
| Model | `qwen2.5-coder:3b` over local Ollama, `allowCloud=false`, temperature 0 |
| Hardware re-measured | 4 cores · 15,988 MiB total / 13,214 MiB available · no GPU · 14 GB disk free |
| Source snapshot | every quote is read from `git show 41dfe0b9:<path>`, so the benchmark cannot drift |

---

## 1. The semantic editing protocol, and its grounding gate

`scripts/h1-13/semantic-protocol.ts` implements the protocol the mission asks for. Every edit must
carry `path`, `lineFrom`, `lineTo`, `originalText`, `symbols`, `scope`, `dependencies`,
`intendedBehavior`, `replaceLines`, `preservation`, `syntaxImplications`, `verification`.

Before anything is applied, the gate compares her quoted `originalText` with the **actual lines at
that range** and refuses:

| Refusal | Trigger |
| --- | --- |
| `stale or invented source` | the quoted text is not verbatim what lines `lineFrom..lineTo` contain; the refusal prints both strings |
| `no originalText` | she named a range without quoting it |
| `no line range` / `outside a N-line file` | unusable or impossible range |
| `no edit object` | the reply's JSON could not be parsed at all |

Parsing as JSON is explicitly **not** sufficient: two of her three diagnosis replies parsed and were
still refused for the source they quoted.

## 2. G2/G3 — the understanding benchmark (8 real cases, `evidence/understand.json`)

Scored independently by the evaluator against the source printed in the prompt.

| case | lines | verdict | what is wrong with her answer |
| --- | --- | --- | --- |
| `state-hooks` | 450-458 | **FAIL** | calls `compact` React state (it is a derived value), says `size` is "recomputed on every render" (it comes from `useSize`), omits `ref`, and never answers what re-renders on `size` |
| `callback-deps` | 459-468 | **FAIL** | calls `immersive`/`showTabs` **props** (they are local `useState`), says the cleanup runs only on unmount (it runs on every dependency change), and does not answer the `ref`-removal question |
| `closure-timing` | 484-498 | **FAIL** | never mentions `step`, which the question asks about; `mustStayUnchanged` is a list of **line numbers** instead of declarations; no explanation of `cancelAnimationFrame(raf)` |
| `persistence-write` | 500-509 | **PARTIAL** | right that `cycleFx` cycles `fx` and that a `setItem` throw is swallowed, but silently drops the question of what survives a reload, and lists `measuredFx`, which is not in this range |
| `async-error` | 136-143 | **FAIL** | invents `window.sessionStorage.getItem` and `window.open`, neither of which exists; calls the dispatch "an action to open the URL in a new tab" (the dispatch is a `CustomEvent` on `window`) |
| `conditional-render` | 99-133 | **FAIL** | correct per branch, then says the `default` branch "is not explicitly defined, but it would likely return undefined or throw" — `default: return <p className="tm-hint">{o.title}</p>;` is line 133, in the prompt |
| `imports-declarations` | 22-40 | **PASS** | names the real imports and correctly answers that removing lines 444-445 leaves `useSyncExternalStore` unused |
| `component-scope` | 443-449 | **PARTIAL** | props and the resolver argument are right; does not answer why the effect returns a function, and `mustStayUnchanged` names hooks rather than the values at risk |

**Tally: 1 PASS · 2 PARTIAL · 5 FAIL.** Two cases contain symbols that do not exist in the source;
one contradicts a line printed in the prompt. The pattern is consistent: fluent description of the
*shape* of the code, not of the code in front of her.

## 3. G9 — the persistence boundary (`evidence/persistence-boundary.json`)

Asked to classify eight values with the source shown:

| value | her kind | actual |
| --- | --- | --- |
| `immersive` | mediated-persistence | component-state, initialised from durable storage |
| `showTabs` | mediated-persistence | component-state, never persisted |
| `fx` | mediated-persistence | component-state, persisted directly to `localStorage` |
| `measuredFx` | transient-ui | transient-ui ✓ |
| `focus` | component-state | component-state ✓ |
| `worldOpen` | mediated-persistence | component-state, never persisted |
| `ref`/`size` | component-state | component-state (from `useSize`) ✓ |
| key `lelu.thread.immersive` | durable-storage | durable-storage ✓ |

and named `"boundary": "localStorage"`.

**4 of 8 correct, and the boundary is the bypass itself.** `MediatedStore` — which routes through a
`PersistenceStore` provider and imports legacy `KvStore` bytes — is the authoritative boundary;
`localStorage` is what the objective exists to remove. This is the same misconception H1.12 recorded
("the bypass consists of direct storage calls to the MediatedStore"), now measured directly.

## 4. G6/G7 — diagnosis of her own H1.12 mistakes (`evidence/diagnose.json`)

Six real failures presented with the file lines and the exact replacement she wrote.

| failure | her diagnosis | verdict |
| --- | --- | --- |
| `useSize-replaced` (line 450) | `defect` field is the literal id `"useSize-replaced"`; consequence "the useSize hook is no longer used" | **FAIL** — never names the duplicate `variantId` declaration her edit creates, nor that `ref`/`size` are gone |
| `root-declaration-deleted` (460) | "the root element is no longer set… issues with accessing the closest `.lst-root`"; quotes the exact line to keep | **PARTIAL** — right about the deletion, vague about the consequence |
| `callback-opening-replaced` (470) | "`setImmersive` takes a boolean, not a function; it should be `setImmersive(!v)`" | **FAIL** — the defect is an orphaned block body, not the setter signature |
| `state-treated-as-persistence` (456) | "`immersive` is a boolean value, not a function" | **FAIL** — the defect is `useState` → render-time read, which loses the setter and the re-render |
| `closure-declaration-deleted` (489) | "the line `const step = (now: number) => {` was deleted" | **PARTIAL** — correct, consequence vague |
| `repeated-identical-reply` | "the same reply was repeated twice… can lead to errors" | **FAIL** — misses that repeating a failed plan is not a repair strategy |

**Corrections: 0 of 3 usable.** Two replies were not valid JSON (escaped quotes inside `mustStay`),
so no correction object existed; the third quoted an empty `originalText` and was refused. Where a
correction did exist it was worse than the original: at line 450 she re-proposed the same
`MediatedStore.get` replacement while claiming "the component's size functionality is preserved",
and at line 470 she proposed `setImmersive(!immersive)` on the line that **opens** the callback —
which leaves that callback's body orphaned again, the very defect she was asked to find.

## 5. G4/G5 — single-edit generation with grounding (`evidence/single-edit.json`)

One bounded edit of her choosing in the region printed as `443| … 516| …`, then one governed retry
carrying the refusal (the refusal only states what the named line actually contains).

| attempt | she proposed | result |
| --- | --- | --- |
| 1 | `intent`: "check `variantFor` is called with a valid `conversationId`" | **not valid JSON** — no edit object |
| 2 | `lineFrom: 502`, `originalText: "const spec = variantById(variantId);"`, `replaceLines: "const spec = variantId ? variantById(variantId) : null;"` | **REFUSED** — line 502 is `const cycleFx = () => {` |

The retry after being told line 502's real content moved the same edit to **line 52** (which is
`id: string;` in a type). **Line 452, the declaration she was quoting, was printed in the prompt as
`452| const spec = variantById(variantId);`.** She reads text fine and numbers it wrongly, twice,
with the correct number on screen.

The intended change is also unsafe on its own terms: `spec` is dereferenced as `spec.base` and
`spec.style`, so widening it to `Variant | null` introduces type errors at every use, and a
`variantId` is a string, so the truthiness test is always true — it changes nothing while making the
type worse.

Nothing reached the isolated validator, so syntax, typecheck and the targeted test were never
exercised for her: **G5 is NOT VERIFIED, not passed.**

## 6. G8 — sequential edits

Not attempted: the first step never produced an admissible edit, and Level E is gated behind Levels
A–D. Reported as a gap, not as a failure of the sequence.

## 7. Runtime and model measurements (`evidence/runtime-measurements.json`)

| probe | calls | ok | valid JSON | truncated | mean prompt tok | mean completion tok | median latency | max |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| understand | 8 | 8 | 8 | 0 | 405 | 158 | 13.3 s | 18.8 s |
| persistence | 1 | 1 | 1 | 0 | 1,147 | 274 | 44.8 s | 44.8 s |
| diagnose | 3 | 3 | **1** | 0 | 660 | 386 | 44.1 s | 47.5 s |
| edit | 2 | 2 | **1** | 0 | 1,747 | 286 | 21.3 s | 25.5 s |
| **total** | **14** | **14** | **11** | **0** | — | — | — | — |

This is the answer to §7's question about smaller, focused tasks. H1.12's implementation call was
4,374 prompt tokens and 2,400 completion tokens and took **244 s**; these focused calls average 405
prompt tokens and take **13 s** — roughly **10× cheaper and 18× faster**, with **zero truncation**
(all replies `finish=stop`). The speed gain is real. **The semantic gain is not**: her accuracy on
the small, focused understanding task is 1 of 8 complete, and grounding is 0 of 3. Context size was
not the bottleneck. No model change, new dependency or architectural expansion was introduced,
because none was shown to help.

Structured-output validity is itself a measured weakness: **3 of 14 replies** were not valid JSON
(both diagnose failures and the first edit attempt), all from the same cause — quoting source
inside a JSON string.

## 8. G10 — regression

Baseline (H1.10, unchanged by H1.12): 3,863 tests · 3,819 passing · 11 failing · 33 skipped.

| run | tests | pass | fail | skip | duration | identities |
| --- | --- | --- | --- | --- | --- | --- |
| H1.12 final | 3,863 | 3,819 | 11 | 33 | 585 s | the same 11 |
| H1.13 | 3,863 | 3,819 | 11 | 33 | 561 s | the same 11 (`diff` against the baseline list is empty) |

H1.13 adds `scripts/h1-13/`, `docs/missions/h1-13/`, one journal entry and one playbook; it changes
no production source. `npx tsc -b --force` exit 0.

## 9. Gates

| Gate | Status | Evidence |
| --- | --- | --- |
| G1 exact starting state + remote parity | **PASS** | §0 table; `git ls-remote` exact on both branches |
| G2 accurate source grounding | **FAIL** | 0 of 3 proposals grounded; line 502 then 52 for text at 452 (§5) |
| G3 accurate semantic explanation of existing code | **FAIL** | 1 PASS · 2 PARTIAL · 5 FAIL, including 2 invented symbols and 1 contradiction of a printed line (§2) |
| G4 valid single-edit generation | **FAIL** | no admissible edit; first reply not valid JSON, second mis-grounded (§5) |
| G5 syntax, type and behavioural validation | **NOT VERIFIED** | nothing reached the validator (§5) |
| G6 independent diagnosis of H1.12 mistakes | **FAIL** | 2 of 6 partially right; the block-orphaning and state/persistence defects were misdiagnosed (§4) |
| G7 self-correction without evaluator solutions | **FAIL** | 0 of 3 corrections usable; one re-proposed the broken edit, one reintroduced the same orphaned block (§4) |
| G8 multiple sequential validated edits | **FAIL** | gated behind G4; first step never admissible (§6) |
| G9 persistence-boundary understanding | **FAIL** | 4 of 8 classifications right; named `localStorage` — the bypass — as the boundary (§3) |
| G10 evaluator verification + full regression | **PASS** | §8; every intervention disclosed in §11 |

## 10. Verdict

**H1.13 is NOT COMPLETE.** The central question has an answer, and it is not the one the mission
hoped for:

> **She does not understand the code she replaces. She generates plausible-looking replacements,
> and the plausibility is what makes them dangerous** — three of her edits would have compiled into
> new defects (an orphaned callback body, a widened `spec` type, a duplicate declaration) had the
> gate only checked JSON.

What is proven instead is that the *evaluator* side can now catch this class of failure before it
touches the repository: the grounding gate refused 5 of 5 ungrounded references, quoted the real
lines back, and left the tree untouched. That is the reusable result of this mission.

The specific capability gap is **numbering and retrieval, not reasoning about strings**: she can
quote `const spec = variantById(variantId);` exactly and cannot say which line it is on, even when
the numbered line is printed in the same prompt.

**What would move the needle next**, in order:
1. An edit format that removes numbering from her job entirely: quoted `originalText` located by the
   *system* (unique match required), with a refusal when a quote occurs more than once.
2. Line-numbered retrieval tasks scored on their own, before any edit is accepted.
3. Only after grounding is reliable: Level B single edits, then Level E sequences.

## 11. Evaluator interventions (disclosed)

| Intervention | Effect |
| --- | --- |
| `scripts/h1-13/semantic-protocol.ts` written (benchmark, prompts, grounding gate, validation) | instrumentation only; it asks questions and judges answers, it never supplies an answer |
| Prompts built from `git show 41dfe0b9:<path>` | guarantees the source she is shown is the source being checked |
| Governed retry in the edit probe | carries the refusal text (what the named line actually contains), the same behaviour as the real applier; it does not say what to write |
| Scoring of the 8 understanding cases and the 6 diagnoses | evaluator verdicts, recorded in §2 and §4, against source printed in the prompt |
| No production source, test, plan or objective authored | confirmed by `git status`: the only tracked additions are scripts and docs |

## 12. Evidence index

- `docs/missions/h1-13/evidence/understand.json` — 8 cases: source, prompt, raw reply, parsed answer.
- `docs/missions/h1-13/evidence/persistence-boundary.json` — classifications and boundary answer.
- `docs/missions/h1-13/evidence/diagnose.json` — 6 failures, her diagnoses, 3 corrections, gate verdicts.
- `docs/missions/h1-13/evidence/single-edit.json` — both attempts with prompts, edits, refusals.
- `docs/missions/h1-13/evidence/runtime-measurements.json` — per-call tokens, latency, JSON validity.
- `.lelu-runtime/h1-13/*.log` — run logs; `.lelu-runtime/h1-13/full-suite.txt` — suite output.
