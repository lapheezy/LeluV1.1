# MISSION H1.21 — SYSTEM-WIDE AGENT PERSONALITY DEVELOPMENT

**Baseline:** `mission/h1-20-operational-autonomy` @ `378830a143551d085e8df34943f4600c8677587a`
**Worktree:** `freebuff/2d4eb23678b614abecb0a95e`, fast-forwarded to the baseline (no switch, no reset, no rewrite)
**Date:** 2026-12-07

---

## 1. Reconnaissance (Phase 1)

**Workspace reconciliation.** The chat worktree sat at `85000c80` (an ancestor of the
mission tip). It was reconciled with `git merge --ff-only
origin/mission/h1-20-operational-autonomy`, which advanced the branch to `378830a1`
with 613 commits of history and no diverging work. Worktree clean before and after;
dependencies installed with `npm ci` against the existing lockfile (no upgrades).

**Agent inventory (26 templates + unlimited Forge/owner-created agents).**

| Group | Count | Source |
|---|---|---|
| General workforce | 11 | `AGENT_TEMPLATES` |
| Executive reasoning (SelfStudy targets) | 5 | `EXECUTIVE_AGENT_TEMPLATES` |
| Scientific specialists (Caretaker) | 10 | `SCIENTIFIC_AGENT_TEMPLATES` |
| Executives owning them | 6 | `ExecutiveBoard` / `ExecutiveOwnership` |

**What already existed and was reused, not rebuilt:**

- `LeluIdentity` — trait lifecycle (`candidate → emerging → established → evolving →
  declining → retired`), confidence, contrarian counts, bounded observations, 90-snapshot
  development history.
- `PersonalityGuard` — audit metadata, source/reason/confidence, session rollback.
- `DailyRecord` / `DailyReflection` — bounded evidence per trait per day, intake excluded.
- `LearningLedger` — outcome-ratio metrics, `null` for unmeasured, gap filing.
- `identity/voice/*` — `EmotionAppraisal`, `ConversationStance` (register, humour,
  challenge, emotion, confidence modes), `FamiliarityModel`, `VoiceEvaluation`,
  `VoiceDriftGuard`, `ChatbotismFilter`.
- `AgentStore` (`agents.v1`), `AgentRunner`, `Shaman`, `AgentDialogue`, `ExecutiveOwnership`.

**Gaps confirmed before writing code:** agents had one static `personality` string;
no per-agent traits, evidence, history, proposals or protection; `PersonalityGuard`
was never reached from any agent path; Caretaker had only `HealthIntelligence.ts`
(no human-nature corpus); nothing measured per-agent improvement. "Human Nature
Observatory" did not exist anywhere in the tree.

---

## 2. Architecture delivered

One engine, one store, one guard. No second agent model, no per-agent module tree,
no parallel runtime, no LangChain/LangGraph, no new paid dependency.

| Module | Responsibility |
|---|---|
| `src/core/identity/personality/AgentIdentityContract.ts` | Immutable authored identity + fingerprint; role class; expression envelope; regulation policy; trait seeds; explicit may-change / may-never-change lists |
| `src/core/identity/personality/AgentPersonalityProfile.ts` | Pure trait lifecycle, bounded evidence, hypotheses, proposals, acceptance-only promotion, snapshots, prompt rendering |
| `src/core/identity/personality/AgentDevelopmentEngine.ts` | Per-agent persistent state: observe → reflect → propose → decide → measure → restore; audit through `PersonalityGuard`; integrity refusal |
| `src/core/caretaker/HumanNatureObservatory.ts` | Evidence-graded corpus (12 findings), validator, relational assessment, mechanical superficiality detection |
| `src/core/agents/AgentKnowledgeExchange.ts` | Provenance-bearing claims, identity-import refusal, re-derivation hand-off, role-specific application recording, convergence/collapse detection |
| `tests/agent-personality-h1-21.test.ts` | The ten acceptance properties as executable tests |

### Decisions that matter

1. **Authorship is immutable and provable.** The contract stores an FNV-1a fingerprint
   over `templateId | name | role | personality`. Every load re-verifies it; on mismatch
   the engine refuses to develop that agent and reports the mismatch. It never silently
   accepts a rewritten persona.
2. **Evidence can only demote.** `recordEvidence` may move a trait to `evolving`,
   `declining` or `retired` when contradiction dominates. Promotion happens **only**
   inside `acceptProposal`. An agent therefore cannot acquire a personality change by
   accumulating experiences.
3. **No auto-acceptance.** `reflect()` produces hypotheses and pending proposals.
   `decide()` is a separate, explicit call that re-checks contradiction at decision time
   — a contradiction that arrives after reflection still blocks the change.
4. **No schema migration.** Profiles live in their own key
   (`h1.21.agent-personality.v1`) keyed by agent id; `agents.v1` is untouched. Existing
   installs, agent ids and authored identities are unaffected; removability is trivial.
5. **Role-scoped, not uniform.** Expression and regulation are derived from the role
   class: Biosecurity gets `humour:none`, `challenge:direct`, escalation to Ma'at;
   Designer gets `playful`/`gentle`; Life Engineering gets `supportive`/`warm`. Shared
   *dimensions*, different *content* — which is the mission's distinction between
   consistency and uniformity.
6. **The corpus cannot inflate itself.** Every finding needs a scope, at least one limit
   and at least one source; `strong`/`established` are refused without a citation. All
   seed findings are therefore graded `plausible` or `preliminary`, honestly.
7. **Superficiality is measurable.** `detectSuperficialEmpathy` scores stock phrasing,
   absence of any specific cue, and low-confidence readings — a reply that performs
   warmth without engaging the actual message is flagged.

### Phase mapping

| Phase | Where it lives |
|---|---|
| 2 Individual identity | `AgentIdentityContract` (authored + immutable), profile traits/values/motivations, `history` snapshots, `PersonalityGuard` + `rollback` |
| 3 Emotional & human-nature intelligence | `HumanNatureObservatory` (graded corpus, `assessRelationalContext`, boundaries per role, superficiality detector) |
| 4 Development engine | `AgentDevelopmentEngine` + profile: observe, reflect, hypotheses, contradiction, propose, validate, preserve, measure |
| 5 Collective learning | `AgentKnowledgeExchange`: controlled sharing, provenance, re-derivation, convergence detection, versioned rollback |
| 6 Validation | `tests/agent-personality-h1-21.test.ts` (10 tests, one per acceptance property) |
| 7 Integration | `AgentTypes.agentSystemPrompt(agent, development?)`, `AIService.delegate(..., development?)`, `AgentRunner` block + outcome observations |

### Integration (Phase 7)

- `agentSystemPrompt` takes an **optional** second argument; the block is appended last.
- `AIService.delegate` takes an **optional** seventh argument. `AIService` never reads
  personality storage — `AgentRunner` owns lifecycle and passes the block.
- `AgentRunner` computes the agent's own block before the provider call and records
  task success/failure as evidence against the agent's role trait, both contained in
  `try/catch`: development can never fail a task, and a task outcome can never be lost
  to development.
- LÉLU CORE, SHAMAN, the Executive Board, galaxies, `AgentDialogue`, memory, cognition
  and the provider chain are unmodified in behaviour.

---

## 3. Verification — actual results

| Check | Command | Result |
|---|---|---|
| Typecheck | `npx tsc -b --force` | **PASS** (exit 0) |
| Acceptance suite | `npx tsx … --test tests/agent-personality-h1-21.test.ts` | **10 / 10 pass**, 0 fail |
| Targeted regression (agents, identity, routing, board) | 5 files incl. `agent-bounds`, `shaman-routing`, `executive-board-status`, `personality-development` | **57 / 57 pass**, 0 fail |
| Full suite | `npm test` (408 files) | **3949 tests: 3903 pass, 13 fail** (~10 min, run detached). All 13 reproduce on the untouched baseline. **Zero regressions.** See §5. |

The acceptance suite proves, mechanically: all 26 authored identities survive a full
develop-accept cycle; two agents develop independently; no proposal without evidence and
no revision without acceptance; decision-time contradiction blocks a change; acceptance is
traceable and restores exactly; a shared claim never mutates the receiver's identity and an
identity import is refused; roles stay distinguishable and a copied voice is flagged;
relational reading produces bounded guidance and scenario deltas are measured; every
corpus finding is graded, limited and sourced; a profile survives a restart.

---

## 4. Limitations and remaining work

Stated plainly, because none of these are implemented yet:

1. **No owner-facing decision surface.** Proposals are decidable through the engine API
   (`decide(agent, proposalId, "accept" | "reject", { by })`). There is no Agents-panel
   UI yet, so the owner cannot review a proposal visually.
2. **Reflection is callable, not scheduled.** `reflect()` is not yet wired into the
   `CognitiveLoop` cadence the way `runDueReflections()` is for LÉLU's own identity.
3. **Role scenario library is not generated.** `recordScenario` measures results, and the
   before/after comparison is real, but no scenario generator/evaluator is wired to a
   model. Producing the scenarios is the next mission's work, not a claim made here.
4. **Convergence detection is advisory.** `detectCollapse` flags pairs; it does not
   enforce separation or rewrite anything. That is deliberate — the flag is a decision
   for a person, not an automatic correction.
5. **The corpus is seeded, not researched.** Twelve bounded findings exist with honest
   `plausible`/`preliminary` grades and no fabricated citations. Caretaker's ongoing
   research loop (ingesting and grading new findings) is not built.
6. **Per-agent memory is profile-level.** Evidence and observations are the agent's own,
   but there is no separate per-agent memory store — the single existing memory path is
   unchanged.
7. **No live-model behaviour evaluation.** The mechanism is unit- and contract-tested;
   whether a given provider's replies actually become more mature has not been measured,
   and no result here should be read as claiming that.

## 5. Full-suite record (measured, not estimated)

`npm test` over 408 test files: **3949 tests — 3903 pass, 13 fail, 0 cancelled.**
The run takes about ten minutes, so it was run detached with output to
`/tmp/h121-full.log` (the 5-minute command cap only affects the foreground).

The 13 failures are all outside this mission's surface:

```
credential-exposure.test.ts        no workflow hands a provider credential to a build
foundry-m25c.test.ts               the coat and catsuit handbags are their own nodes
foundry.test.ts                    the three sources are ordered per component, per source
genesis-interface.test.tsx         (2) placeholder overlay / interactive controls
h1-4-internal-engineering.test.ts  a model that chooses a path outside src/ or tests/…
mission11-integration.test.ts      the Universe composer passes documents to GenesisChat…
self-change-awareness.test.ts      playbook step runnable / script exists
streaming-persistence.test.ts      (3) durability and coalescing assertions
supabase-config.test.ts            skipping is a remembered, first-class answer
```

**Parity was verified, not assumed.** The same nine files were run against an
untouched export of the baseline commit (`git archive 378830a1`), sharing this
worktree's `node_modules`:

- baseline: 79 tests, 65 pass, **14 fail**
- with H1.21: 79 tests, 66 pass, **13 fail**
- regressions introduced by H1.21: **none** (set difference is empty)

The one extra baseline failure was `self-change-awareness`'s "her change list is git
itself", which cannot pass in a `git archive` export because there is no `.git` there;
it passes in the live worktree. So the honest statement is: the same 13 pre-existing
failures, unchanged.

### Checkpoint

Committed locally as `af7a54ae` on `freebuff/2d4eb23678b614abecb0a95e` (not pushed).
Nothing was force-pushed, rebased or reset; the baseline commit `378830a1` remains an
ancestor of this work.
