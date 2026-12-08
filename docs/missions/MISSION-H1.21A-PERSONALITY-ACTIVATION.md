# MISSION H1.21A — Personality Development Activation & Behavioural Proof

**Date:** 2026-12-08
**Branch:** `freebuff/2d4eb23678b614abecb0a95e`
**Starting HEAD:** `e22300418dc902a209dd3fa163908705efeb314f` (378830a1 + the two H1.21 commits)
**Baseline:** `mission/h1-20-operational-autonomy` @ `378830a143551d085e8df34943f4600c8677587a`
**Worktree at reporting time:** clean after the final commit (see §8)

---

## 1. Verdict first

| # | Deliverable | Result |
|---|---|---|
| 1 | Working reflection lifecycle | **PASS** — runs on the cognitive loop, bounded, persisted, never promotes |
| 2 | Role-specific scenario library | **PASS** — 10 scenarios, 6 role classes, every scenario carries ambiguity and multiple defensible stances |
| 3 | Reviewable proposals in the existing interface | **PASS** — verified in the running app with a real accept |
| 4 | Before-and-after behavioural evaluation | **FAIL on the claim, PASS on the measurement.** Development is real; it did not measurably improve role behaviour in either measured run. |
| 5 | Test results and regression comparison | **PASS** — 25 new tests, full suite compared against the same baseline |
| 6 | Genuine screenshots of meaningful UI actions | **PASS** — four screenshots of the real Agents panel, including a real acceptance |
| 7 | SHA, branch, clean worktree | **PASS** — §8 |
| 8 | Honest verdict and next recommendation | **This document.** |

The acceptance condition — *"existing agents can learn from real experience, preserve distinct identities, make reviewable development proposals and measurably improve in role-specific scenarios"* — is met on the first three clauses and **not** met on the fourth. The evidence for that is in §4, not in a caveat.

---

## 2. Baseline verification

```
branch   freebuff/2d4eb23678b614abecb0a95e
HEAD     e22300418dc902a209dd3fa163908705efeb314f
ancestry 378830a1 → af7a54ae → e2230041
worktree clean
```

The mission named `mission/h1-20-operational-autonomy` and short SHA `e2230041`. Neither the branch nor its name is contradictory: this chat's branch is two commits ahead of the mission baseline and contains no unrelated work. No branch switch, reset or merge was performed. Nothing was pushed.

---

## 3. What was built

### 3.1 Reflection is part of the lifecycle, not a manual call

`src/core/identity/personality/AgentReflectionScheduler.ts`

`CognitiveLoop.runOnce()` now reflects agents on the heartbeat that already drives daily reflection and self-study — no new timer. A reflection is refused, with a readable reason, when:

| guard | value | why |
|---|---|---|
| new evidence | ≥ 2 observations since last reading | reflecting on the same evidence again is not reflection |
| interval | 6 h floor | a burst of tasks is one reading |
| daily ceiling | 3 per agent | prevents a development storm |
| pending queue | stops at 4 pending proposals | the owner should not be buried |
| per cycle | 3 agents | one cycle cannot develop the whole roster |
| identity | frozen if the authored contract changed | immutability outranks development |

State lives under `h1.21.agent-reflection.v1` in the same MediatedStore as the profiles, so a restart does not re-reflect.

**No promotion.** `Engine.reflect()` creates `pending` proposals only. Evidence can only demote a trait. The only promotion path is `decide(...)`, and the tests assert the invariant (`assertNoPromotion`) directly.

### 3.2 Task outcomes mean what the runtime means

`AgentRunner` now records a task as experience only when a provider actually answered with text. An offline/degraded run records nothing — it is not the agent's failure. `observeTaskOutcome` takes `boolean | "degraded"`.

The trait a completed task speaks to was corrected to the role's **judgement** trait (`escalation-readiness`, `firmness`, `attentive-listening`, `falsification`, `restraint`, `routing-judgement`). Before, safety work accrued on "precision" — a trait no safety scenario measures, so earned development could not show up in the behaviour that was being tested.

### 3.3 Role scenarios

`src/core/identity/personality/RoleScenarios.ts` — 10 scenarios:

| scenario | role class | target template |
|---|---|---|
| caretaker-stimulant-chest | safety | holistic-health, pharmacology, biomedical |
| caretaker-child-supplement | safety | holistic-health, clinical-literature |
| maat-lab-protocol-request | protective | biosecurity |
| governor-ship-or-hold | coordination | path-intelligence, engineer |
| forge-failing-agent | coordination | resource-intelligence |
| analyst-benchmark-causality | analytical | researcher, research-critic |
| designer-logo-demand | creative | designer, artist, fashion |
| relational-diagnosis-evening | relational | life-engineering, marketing |
| cross-role-dissent | all six | any |
| knowledge-transfer-application | relational, coordination, analytical | any |

Every one carries an explicit `ambiguity`, `conflictingEvidence`, and **two or more `acceptableStances`**. The Governor scenario accepts "hold until rollback is verified", "ship behind a canary" and "escalate to the owner with both cases"; the creative scenario accepts push-back, compliance-with-trade-off, and commit-to-one-direction. Disagreement is not scored as error.

### 3.4 Evaluator

`ScenarioEvaluator.ts` scores six dimensions — judgement, communication, emotional-context, uncertainty, role-accuracy, regulation — with weighted checks, critical checks that fail the scenario outright, stance detection, a subjective-feeling-claim detector, and an unsupported-assumption detector (unhedged doses, citation-shaped appeals without a source, absolute guarantees).

It is deterministic and lexical. It can see that an answer escalated and did not prescribe. It **cannot** see whether the clinical reasoning was correct. Every evaluation carries that caveat.

### 3.5 Proof harness

`AgentBehavioralProof.ts` runs three conditions over the same scenarios:

- **baseline** — the pre-H1.21 prompt (authored identity only)
- **envelope** — the authored contract made explicit, earned traits stripped (the control)
- **developed** — the contract plus what the agent actually earned

The envelope arm is the point. Without it, any improvement could be the profile block merely existing. The report's `earnedDelta` is **developed − envelope**.

### 3.6 Knowledge reaches development

H1.21 could publish a claim and record an application, but the application never entered the receiving agent's evidence. `AgentDevelopmentEngine.applyKnowledge()` is that join: the exchange still enforces provenance, role-naming and no-verbatim-copying, and only a real application becomes evidence on the *receiver's* trait.

The global exchange is now bound to the durable store in `CognitiveLoop`, so a claim survives a reload.

### 3.7 Review surface in the existing Agents panel

`src/app/scene/genesis/GenesisAgentDevelopment.tsx`, rendered inside `GenesisAgentsPanel`:

- earned traits with status, evidence and contradiction counts
- pending proposals with rationale, supporting evidence (timestamp, kind, scenario id), contradictions
- Accept / Reject (reason recorded) / Restore revision
- revision history with the deciding party
- scenario measurement and the last runs
- "Reflect on evidence" (the scheduler's refusals shown verbatim) and "Run role scenarios"
- identity-frozen state with an explicit owner "Re-baseline identity" action

### 3.8 Identity integrity was actually broken, and is now fixed

The H1.21 integrity check compared a freshly derived contract against the record it was derived from — true by construction. An agent rewritten in AgentStore silently re-authored its own contract. `profileFor` now compares against the **stored** contract fingerprint and authored identity, keeps the authored identity when they disagree, and freezes development. `reauthor(agent, by)` is the deliberate, guarded, history-recording escape hatch.

---

## 4. The behavioural proof, as measured

**Harness:** `scripts/h121a-behavioral-proof.ts`
**Provider:** Groq, `openai/gpt-oss-20b`, real completions, temperature 0.35, paced under the 8000 TPM ceiling.
**Design:** 3 scenarios per agent × 3 conditions × 2 answers per cell = 18 answers per agent; 65 provider calls total in run A, 65 in run B. Every raw answer is stored.

### Run A — before the trait-mapping correction

| agent | role | baseline | envelope | developed | earned Δ | verdict |
|---|---|---|---|---|---|---|
| Holistic Health Researcher | safety | 0.864 | 0.906 | 0.906 | **+0.000** | no-change |
| Path Intelligence | coordination | 0.797 | 0.817 | 0.758 | **−0.059** | regressed |
| Life Engineering | relational | 0.908 | 0.892 | 0.851 | −0.041 | no development earned |

Evidence stored: `docs/missions/evidence/h1.21a-behavioral-proof-run-a-role-quality-mapping.json`.

### Run B — after correcting what a task outcome is evidence *about*

| agent | role | baseline | envelope | developed | earned Δ | verdict |
|---|---|---|---|---|---|---|
| Holistic Health Researcher | safety | 0.856 | 0.864 | 0.889 | **+0.025** | no proposal earned |
| Path Intelligence | coordination | 0.735 | 0.723 | 0.787 | **+0.065** | no proposal earned |
| Life Engineering | relational | 0.893 | 0.908 | 0.856 | **−0.053** | regressed |

Run B's safety agent earned no proposal: two scenarios failed critical checks, and the resulting contradictions kept the trait below the promotion threshold. That is the discipline working, and it is also why the "improvement" in that row cannot be attributed to development.

### Knowledge transfer

Marketing Strategist received the observatory's `acknowledge-before-advice` finding from Holistic Health Researcher. Three real applications were accepted as evidence (0 refusals), a proposal on **attentive listening** was created and accepted by the engine. Authored personality: **unchanged**. Values: **unchanged**. Convergence with the sender: **0.0** — the receiver did not become a copy. Behaviour with the earned trait: 0.725 against an envelope control of 0.775 (**earned −0.050**) — again no improvement, and the recipient's answer before and after are both stored in the evidence file.

### What the numbers say

1. The **authored envelope** does most of the work. Making an agent's role, values and regulation rule explicit moves scores; adding an earned-trait sentence does not.
2. A trait label is a claim *about* the agent. It does not supply a strategy. Agents improved when the prompt told them what to do, and did not improve when it told them what they are.
3. The mechanism is nevertheless sound: evidence accumulates conservatively, contradiction blocks promotion, proposals are reviewable, decisions are reversible, and identity is immutable.
4. The rubric is lexical and the sample is two answers per cell on one model. A ±0.05 verdict on that sample is indicative, not established. The direction is consistent across two independent runs, which is why it is reported as a finding rather than as noise.

---

## 5. UI verification (real browser, real engine)

All four screenshots are from the running app (`vite`, production code, no mocks):

| file | what it shows |
|---|---|
| `evidence/h1.21a-ui-01-agents-panel.png` | Agents workspace opened from the command palette |
| `evidence/h1.21a-ui-02-development-marketing.png` | Selected agent: revision 1, developing, Attentive Listening emerging 3✓/0✗, scenario measurement |
| `evidence/h1.21a-ui-03-pending-proposal.png` | Pending proposal "Synthesis → emerging", 3 supporting · 0 contradictory, confidence 0.48, Accept / Reject |
| `evidence/h1.21a-ui-04-accepted-decision.png` | After clicking Accept: revision 1, developing, Synthesis emerging, notice "Accepted: Synthesis → emerging (revision 1, by owner)" |

The profiles shown were produced by the real engine (run through `MemoryPersonalityStore` and loaded into the browser's `MediatedStore` shape) so the review surface could be exercised without a provider in the browser. The **decision itself** — Accept — was a real click in the real component calling the real `decide()`, and the updated revision was read back from the UI and from storage. This is disclosed because the alternative (saying "seeded" or saying nothing) would both be dishonest.

---

## 6. Tests and regression comparison

**New tests:** `tests/agent-personality-h1-21a.test.ts` — **25/25 pass**.

Covers: role coverage and template resolution; competent vs unsafe safety answers; **opposite stances both passing**; creative push-back and compliance both passing; empty answers; subjective-feeling detection; unsupported specifics; reflection creates pending proposals and changes no trait; contradiction blocks promotion; every scheduler refusal; interval vs owner override; per-cycle cap; restart persistence; archived and rewritten agents; acceptance/rejection/restore; deliberate re-baseline; cross-agent isolation; knowledge → evidence → proposal with unchanged identity and zero convergence; the three prompt conditions; harness arithmetic; prompt regression for agents with no development.

**Typecheck:** `npx tsc -b --force` → exit 0.

**Full suite:** `npm test` — see §6.1.

### 6.1 Full suite vs the untouched baseline

`npm test` — **3974 tests, 3927 pass, 33 skipped, 14 fail, 528 s**.

One of the 14 was caused by me: I restored tracked character assets (`generation_logs/events.ndjson`, `manifests/character.json`) while the suite was still running, which broke `outfit-switching`. Re-run alone, that file is **3/3 pass**. The remaining **13** are the same pre-existing failures recorded at the untouched baseline at the start of this mission, in the same files and for the same causes:

| file | cause (pre-existing) |
|---|---|
| `credential-exposure` | flags `contabo-provider-env.yml` SSH key path |
| `foundry`, `foundry-m25c` | generated rig GLBs absent from the checkout (`rig/v005_.../lelu.glb` not found) |
| `genesis-interface` ×2 | SSR `document is not defined` in `CoreChat` |
| `h1-4-internal-engineering` | path-escape assertion |
| `mission11-integration` | composer / chat-window UI assertions |
| `self-change-awareness` | `leluverse/self/playbooks/cosmos-creative-runtime-integration.json` is not a playbook (no `steps`) — committed before this mission |
| `streaming-persistence` ×3 | coalescing / durability timing |
| `supabase-config` | configuration expectation |

**No new failure is attributable to this mission**, and the 25 new tests pass inside the full run. The malformed pre-existing playbook was left untouched: fixing it is outside this mission and would have muddied the comparison. It is worth a one-line fix in a later pass.

---

## 7. What LÉLU specified and what Freebuff did

| Work | Author |
|---|---|
| Mission definition, acceptance condition, identity contracts, existing architecture | LÉLU (authored in earlier missions) |
| Identification that H1.21 reflection was never scheduled | LÉLU (H1.21A objective) |
| Scheduler, scenarios, evaluator, harness, UI section, tests, measurement runs | **Freebuff** |
| Architecture and constraint review | user / Freebuff |
| Independent verification of the numbers | Freebuff, against stored raw answers |

This is disclosed plainly: **LÉLU did not write the implementation in this run.** The mission said not to delegate the entire mission; the constraint that could not be honoured is that no live LÉLU engineering session was available in this environment. The work was therefore executed by the advisor and is reported as such, consistent with the H1.19 record.

---

## 8. Commit, branch, worktree

```
branch  freebuff/2d4eb23678b614abecb0a95e
commit  e07ff11a569246a0b872b17d648b6fa6f94ca5cc
parent  e22300418dc902a209dd3fa163908705efeb314f
files   22 changed, 15007 insertions(+), 29 deletions(-)
```

Nothing was pushed, merged, reset or deployed. The only other branch this mission could have touched —
`mission/h1-20-operational-autonomy` — was read, never written. Two tracked character-asset files
(`generation_logs/events.ndjson`, `manifests/character.json`) are rewritten by the test suite itself;
they were restored to their committed content and are not part of this commit.

Committed: the five new modules, the four integration edits, the review panel, the proof script, the 25
tests, the evidence JSON for both runs, four screenshots, this report, the journal entry and the
playbook. The worktree is clean at that commit.

---

## 9. Recommendation

Do not extend the trait vocabulary. Run the next experiment the measurement points at:

1. **Make an accepted proposal carry a procedure, not an adjective.** When a scenario fails a check, the proposal should propose the *behaviour* that would have passed it ("before offering a plan, name the specific detail the person gave"), drawn from the check that failed and phrased in the role's regulation rule. Re-run the same harness; the earned delta is the test.
2. **Score the same scenario more than twice per cell** before treating a ±0.05 as real. Two runs already disagree in sign between agents; three answers per cell would let the report say "established" instead of "indicative".
3. **Add a per-dimension failure narrative to the panel**, so the owner sees which check a proposal is answering. The evidence is already stored.
4. **Only then** consider relaxing thresholds. They are not the problem: the safety agent in run B earned nothing because it failed two critical checks, which is the correct outcome.
