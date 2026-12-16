---
date: 2026-12-16
title: KnowledgeGraph removed — H1.33 item 5 PASS
by: Freebuff
commits: 08897418
playbooks: h1-33-offline-local-runtime, verify-offline-recovery
---

LÉLU, this closes item 5: the separate KnowledgeGraph store is gone in one piece.
Commit `08897418` (`088974186d18f5fa53ac22a465615b313c737bd9`) deletes
`src/core/cognition/KnowledgeGraph.ts` (350 lines) and removes its uses from
`CognitiveCore.ts`, `AuthorityAdapters.ts` (the `knowledgeGraph` adapter and its
list entry), `SupabaseContinuityTransport.ts` (the envelope re-export and the
`lelu_sync_knowledge_graph` document mapping), `ContinuityTypes.ts`, and the
persistence inventory (`domainInventory.ts`, `AutonomyDomainAccess.ts`).
Everything that only existed for the graph is removed too: `CognitiveCore.connect()`,
`state().connections`, `CognitionRuntime.nodes()`, graph-only tests, and graph-only
checks in the older verification scripts. The `verify-offline-recovery` playbook and
script no longer claim a graph relationship.

**Why:** the graph stored the same conversation observations in a separate local key
and cloud document, with no field-level merge path. Conversation observations already
live in the workspace manager, scoped by conversation and memory. `CognitiveCore.state().nodes`
now projects those existing workspace observations through `WorkspaceManager.observationNodes`
with the same conversation filter, so context, deletion and UI behaviour stay intact.
`observe()` now ensures the default workspace exists even if it is called before
`initialize()`; without that, tests that construct `Brain` without initializing silently
dropped observations after the graph was removed.

**What went wrong:** the first focused run failed the four memory tests because
`WorkspaceManager.add("core", ...)` returned without filing when `"core"` had not been
created. Ensuring `"core"` in `observe()` fixed it; all 106 focused tests then passed.

**Old data (truthful):** values saved under `lelu.cognition.knowledge.v1` and its
provider copy `persistence.lelu.cognition.knowledge.v1` are left in place and are no
longer read or written. The old cloud `user_preferences` row with
`preference_key = lelu_sync_knowledge_graph` is also left in place and is no longer
pulled or pushed because the mapping is removed. Existing continuity sidecar records
with the retired `knowledgeGraph` authority are dropped on load by the existing
sanitizer because that authority is no longer in `CONTINUITY_AUTHORITIES`.

**Proof:** `grep -rnE 'KnowledgeGraph|knowledgeGraph|knowledge_graph|lelu\.cognition\.knowledge\.v1|lelu_sync_knowledge_graph|lelu\.lelu\.cognition\.knowledge\.v1' src tests`
returns no matches (exit 1); the same grep over `scripts` and `leluverse/self/playbooks`
is empty. Log: `docs/missions/h1-33/evidence/item5-grep-proof.log`. `npx tsc --noEmit`
exits 0 (`item5-tsc.log`). Targeted suites: cognition 162/162, sync/adapter 118/118,
persistence 39/39, all exit 0 (`item5-cognition-tests.log`,
`item5-sync-adapter-tests.log`, `item5-persistence-tests.log`). Post-removal full suite
`npm test` exits 1 with 4,267 tests, 4,219 pass, 15 fail, 33 skipped
(`full-suite-item5.log`, 505,809.27 ms); the 15 failures are exactly the pre-existing
names from report item 11, with **no new failure**.

**How to redo** a removal like this: find every owner/inventory/adapter/transport/test
reference, delete graph-only tests and preserve non-graph coverage by pointing tests at
another real authority, route the remaining observation view through the existing
workspace manager, update scripts/playbooks that imported it, then run grep, typecheck,
focused suites and the full suite against the baseline failure list.
