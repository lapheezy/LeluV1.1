# H1.14 — GROUNDED CODE RETRIEVAL & SEMANTIC LOCALIZATION · ACCEPTANCE RECORD

**Status: NOT COMPLETE.** The retrieval layer works and is safe: it localizes exactly, refuses
ambiguity and refuses stale spans. She chooses correctly in 4 of 6 cases, explains correctly in 3
of 6, and the one edit that passed every mechanical gate was semantically wrong — a behaviour change
described as a refactor. Her judgement is still the gap; the arithmetic is no longer hers.

| Item | Value |
| --- | --- |
| Start branch | `mission/h1-13-semantic-edit-competence` |
| Start SHA (full) | `4979fc05980461399ef357427a0d16b8fe959db3` |
| Remote parity | `origin/mission/h1-13-…` = `4979fc05980461399ef357427a0d16b8fe959db3` — identical |
| Working tree at start | clean (`git status --short` empty) |
| Mission branch | `mission/h1-14-grounded-code-retrieval` (cut from the verified commit) |
| Model | `qwen2.5-coder:3b` local Ollama, `allowCloud=false`, temperature 0 |
| Hardware re-measured | 4 cores · ~13 GiB available · no GPU · 14 GB disk free |
| Infrastructure note | the runner restarted mid-mission and killed the Ollama server; it was restarted on the same `/tmp/ollama-models` store (6.4 GB, 4 models intact). The one benchmark run made while it was down returned six `ok:false, 0 ms` replies and is **excluded** from every behavioural metric, not counted as her failure. |

---

## 1. What already existed, and what was added (G3)

Audited before writing anything:

| Capability | Existing | Reused |
| --- | --- | --- |
| file reading / listing / origin | `src/core/selfdev/SourceAccess.ts`, `SourceAccessRepository.ts` | yes (paths, repository port) |
| comment/string masking, line numbers, digests | `RepositoryAnalyzers.maskCode`, `lineAt`, `stableDigest` | yes |
| import graph / dependency traversal | `RepositoryAnalyzers.buildImportGraph`, `fanInOf`, `transitiveImporters` | yes (available to the layer) |
| persistence-bypass detection | `RepositoryAnalyzers.persistenceBypassSites` | yes (the detector the objective came from) |
| syntax parsing | `scripts/syntax-check.mjs` (project `typescript`) | yes, same parser |
| **symbol declaration lookup** | none | **added** |
| **exact-quote span extraction** | none | **added** |
| **AST node / ancestor context** | none | **added** |
| **reference resolution** | none | **added** |
| **pinned identity + stale verification** | none | **added** |

New: `src/core/retrieval/GroundedSource.ts`. Every span carries `repository.root/commit/dirty`,
`path`, exact `startLine/endLine` and byte offsets, verbatim `text`, the enclosing declaration and
AST ancestors, the `method`, a `confidence`, and the file's own sha256 (`fileDigest`).

## 2. G4/G5 — exact localization, ambiguity and staleness (`evidence/retrieval.json`)

Run against the real tree at `4979fc05` (8 requests, 9.5 s total, **~1.2 s per request** including
process start and per-file AST parsing):

| request | status | candidates | note |
| --- | --- | --- | --- |
| the H1.13 quote `const spec = variantById(variantId);` | **multiple** | 2 | code at `ThreadStage.tsx:452` **and** the same text inside a comment in `GroundedSource.ts:6` — the layer lists both and chooses neither |
| `localStorage.setItem("lelu.thread.immersive"` in the file | **unique** | 1 | lines 471-473 |
| `localStorage.setItem(` repo-wide | **multiple** | 12 | |
| invented text (`window.sessionStorage.getItem(…)`) | **none** | 0 | "no file in this repository state contains that text verbatim" |
| symbol `variantId` | **ambiguous-symbol** | 4 | a parameter in three components plus the stage's own local |
| symbol `ThreadStage` | **ambiguous-symbol** | 2 | the component and a `lazy()` binding in `UniverseChatWindow.tsx:74` |
| references to `MediatedStore` in `ThreadStage` | **none** | 0 | correct: the component never mentions it |
| AST `CallExpression` containing `requestAnimationFrame` | **multiple** | 3 | |

**Ambiguity is never resolved by taking the first candidate** (`ambiguityRule.firstCandidateSelected
= false` in the evidence). Verification refusals, tested without touching the tree:

| test | result |
| --- | --- |
| genuine span | `ok` — digest and text both match |
| text tampered | `stale` — "lines 452-452 no longer read as retrieved" |
| file digest tampered | `changed` — file moved under the retrieval |
| commit tampered | `stale` — "retrieved at commit … now at …: retrieve again" |

## 3. G6/G7 — localization and meaning, scored apart (`evidence/localization.json`)

Six real cases. Candidates were retrieved with the layer, presented with their file, lines, enclosing
symbol and text; the answer key is computed from a known line or a unique quote and never shown.

| case | candidates | chosen | localization | semantic |
| --- | --- | --- | --- | --- |
| `persistence-write-fx` | 2 | 1 (immersive write) | **MISS** | describes candidate 1 accurately but calls it the visual-quality write; says the fx write "does not relate to the visual-quality mode" — the reverse is true |
| `variant-id-declaration` | 4 | 1 (`LiquidShell` parameter) | **MISS** | calls a parameter "the thread stage's own variant id … passed as a prop to LiquidShell" — confuses the receiving parameter with the component's own local (`variantFor(conversationId)`) |
| `subscribe-calls` | 2 | 2 | **OK** | correct: subscribes to the variant count, snapshot returns `variants().length`; correctly says the other subscribes to thread contents |
| `swallowed-storage-error` | 3 | 3 | **OK** | correct: `cycleFx`'s catch swallows the write failure; justification (a visual preference must not break the chat) is sound |
| `object-body-default` | 1 | 1 | **OK** (unique) | **generic**: a textbook definition of a `switch` default; never says `ObjectBody`, never says it renders `<p className="tm-hint">{o.title}</p>`, never says when it runs |
| `frame-step-closure` | 8 | 8 | **OK** | correct: the rAF callback captures `now`, `t`, `start`, `raf`; computes the median and sets `measuredFx`; symbols listed correctly |

**Localization 4/6 (67 %) · Semantics 3/6 (50 %)**, kept separate as required. The two failures are
of different kinds and both matter: a wrong location with a fluent explanation
(`variant-id-declaration`) and a right location with an explanation that would fit any file
(`object-body-default`).

## 4. G8 — the controlled edit (`evidence/controlled-edit.json`)

Three spans were retrieved and verified unique; the system supplied their exact lines and text, so
no numbering was hers to get wrong. She chose span 1 and wrote a replacement. The span was
re-verified against the working tree immediately before mutation (commit, digest, exact text), the
edit was written **at the real path** (a copy under `.lelu-runtime` is outside the tsconfig and would
typecheck clean without being parsed — that is not a check), and three gates ran.

| gate | result |
| --- | --- |
| span re-verification | `ok` — "the file digest and the exact text at this range both match the retrieval" |
| esbuild parse | clean |
| `tsc -b --force` | clean |
| `tests/thread-variants.test.ts` | clean |

```diff
-  const compact = size.w < 700;
+const compact = size.w <= 700;
```

Her intent: *"Refactor the condition to use a more readable comparison operator."*

**Evaluator verdict: rejected and reverted; not counted as a successful modification.**

- `<` → `<=` **changes the result at exactly `size.w === 700`**: compact mode now starts one pixel
  earlier. That is a behaviour change, and calling it a refactor is false.
- the replacement drops the line's two leading spaces, breaking the file's indentation.
- no test covers the 700 boundary, so **none of the three gates could catch either problem** — which
  is the point: a green pipeline is not a correct edit.

## 5. G9 — performance against H1.13 (`evidence/performance.json`)

| measure | H1.13 | H1.14 |
| --- | --- | --- |
| model calls (behavioural) | 14 | 8 (6 localization + 2 edit attempts) |
| valid JSON | 11/14 | **8/8** |
| exact localization | 0/3 ungrounded references, all refused | **4/6 candidates chosen correctly** |
| semantic correctness | 1/8 fully correct | **3/6 passes** |
| self-corrections usable | 0/3 | not required; the one admitted edit was rejected on semantic review |
| median focused generation | 13.3 s | 18.1 s |
| prompt tokens | 269-1,778 | 326-1,074 |
| retrieval cost | n/a | **~1.2 s per request**, no model |

The trade is explicit: giving her verified candidates costs a little latency and prompt size, removes
the numbering failure entirely (0 ungrounded references were *possible*, versus 5/5 refused before),
and **raises localization from 0/3 to 4/6** and semantics from 1/8 to 3/6. Correctness improved; it
did not arrive.

## 6. G10 — regression

Baseline: 3,863 tests · 3,819 passing · 11 failing · 33 skipped.

| run | tests | pass | fail | skip | duration | identities |
| --- | --- | --- | --- | --- | --- | --- |
| H1.13 | 3,863 | 3,819 | 11 | 33 | 561 s | the same 11 |
| H1.14 interim (before regeneration) | 3,863 | 3,818 | **12** | 33 | 516 s | + `V2's committed evidence matches the source as it is now` |
| H1.14 final | 3,863 | 3,819 | 11 | 33 | 520 s | the same 11 — `diff` against the baseline list is empty |

The one extra failure was mine and it was a real invariant, not noise: adding
`src/core/retrieval/GroundedSource.ts` changes the import graph, so the committed cognitive-architecture
evidence was stale. It was regenerated with the generator the failing test itself names
(`npx tsx scripts/neural/build-cognitive-architecture.ts` → 78 subsystems, 488 import edges), and that
test file now passes 26/26. The suite was then run again on the final tree.

The mission adds `src/core/retrieval/GroundedSource.ts`, three scripts, one journal entry and one
playbook. **No production behaviour changed**: the one applied edit was reverted, and
`git status` shows `ThreadStage.tsx` unmodified.

## 7. Gates

| Gate | Status | Evidence |
| --- | --- | --- |
| G1 exact H1.13 commit independently resolved | **PASS** | full SHA from `git rev-parse HEAD`, matched to `git ls-remote` |
| G2 branch from the exact commit | **PASS** | `mission/h1-14-grounded-code-retrieval` cut at `4979fc05` |
| G3 grounded retrieval implemented, existing capabilities reused | **PASS** | §1, `GroundedSource.ts`, 8 live requests |
| G4 exact source localization demonstrated | **PASS** (system) | H1.13's mis-numbered quote resolves to `452` exactly; unique spans verified |
| G5 ambiguous and stale references rejected | **PASS** | multiple / ambiguous-symbol / none / stale / changed / wrong-commit, §2 |
| G6 semantic understanding scored independently of retrieval | **PARTIAL** | 3/6 semantic passes, §3; one right location with a generic answer |
| G7 state, scope, dependency and persistence distinctions | **PARTIAL** | closure captures and swallow-reason correct; parameter-vs-local and fx-vs-immersive still confused |
| G8 single-edit mutation safely grounded and validated | **PARTIAL** | grounding, re-verification and three gates work; her edit was semantically wrong and was reverted (§4) |
| G9 performance compared with H1.13 | **PASS** | §5 |
| G10 independent evaluator + full regression | **PASS** | §6, §8 |

## 8. Evaluator interventions (disclosed)

| Intervention | Effect |
| --- | --- |
| `src/core/retrieval/GroundedSource.ts` written | retrieval only: it finds spans and refuses ambiguity; it never interprets code, picks a candidate or writes a replacement |
| `scripts/h1-14/{retrieval-cli,localization-benchmark,controlled-edit}.ts` | instrumentation, prompts, scoring, mutation gating |
| Id normalization (`"SPAN 1"` → 1) and one governed retry for a no-op | a formatting refusal, not a capability one; the retry states what was wrong, never what to write |
| `tsc` moved to the real path | a staged copy under `.lelu-runtime` is outside the tsconfig, so the earlier check could not fail |
| Evaluator verdict on the applied edit | rejected and reverted on semantic grounds, with the mechanical results left as measured |
| Ollama restarted after the runner restart | infrastructure only; the affected run is excluded from metrics |

## 9. Evidence index

- `docs/missions/h1-14/evidence/retrieval.json` — 8 requests, statuses, spans, refusals.
- `docs/missions/h1-14/evidence/localization.json` — 6 cases: candidates, prompts, answers, answer keys.
- `docs/missions/h1-14/evidence/controlled-edit.json` — offers, her reply, re-verification, gates, verdict.
- `docs/missions/h1-14/evidence/performance.json`, `retrieval-latency.json` — measurements.
- `.lelu-runtime/h1-14/*.log`, `full-suite.txt` — run logs and suite output.
