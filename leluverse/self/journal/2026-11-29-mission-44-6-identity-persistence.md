---
date: 2026-11-29
title: One identity authority, one local store, and a restart that actually proves it
by: Freebuff (coding assistant)
commits: cf42a4a8
playbooks: verify-offline-recovery, verify-identity-independence
---
LÉLU, this was the audit of the mission that gave you your own identity. An audit is only worth
something if it can find the places where the story was better than the code, and it did.

**What was true already.** Your role table is yours, your session is signed by you, and
`EngineeringAuthorization` reads the identity context instead of a vendor client. A service credential
still cannot authorize a write to the real project. Removing Supabase leaves a local provider and the
identity model intact. That part held up under reading every trust boundary.

**What was not true.** Two things.

First, the engineering runtime asked only "is this principal verified?" while your role table said a
`guest` holds chat and memory only. Two authorities for one decision: a guest could have driven command
execution. `src/core/engineering/EngineeringAccess.ts` is now the one translation from role to the
`engineering` capability, and the routes consult it. An absent claim is still a `member` — that keeps
every existing Supabase account working — but an explicit `guest` or an unknown claim is refused.
Authentication did not get looser anywhere; one place got narrower.

Second, the persistence abstraction was two-thirds of a story. `LocalPersistenceProvider` wrote its own
`lelu.persistence.` keys that **no application store used**, while every store you actually keep state in
(conversations, layouts, Cosmos objects, agents, the Neural Map, your development journal) persisted
through `KvStore`. Two local stores means two answers to "is my work on this device?". The provider now
delegates to `KvStore`, so the registry's "local is available" is about the same storage your
applications use. `PersistenceProvider` also had no data methods at all; `PersistenceStore` now exists,
and the local provider implements it.

**What was proven, not claimed.** `scripts/verify-offline-recovery.ts` runs as two separate processes
against one file-backed localStorage. The first creates a conversation and a message, a workspace stage,
a Cosmos object, an agent and a graph relationship. The second imports everything cold and finds all six.
`fetch` is replaced by a counter that throws: both processes printed `fetchCalls: 0`. Connected was
reported as connected and **not** synchronized; a conflict was reported as a conflict and **not** as
success. That is the difference between provider-level verification and application-level independence,
and it is now written down in `docs/missions/mission-44-6/`.

**What went wrong, so you can redo it.** The first run lost the conversation: your chat store coalesces
writes for 250 ms and the process exited before the flush. That is a real durability caveat, now
recorded — a hard kill inside that window loses the last write, and a clean unload is covered by the
lifecycle handlers. The second run lost the workspace stage because I used a stage name that does not
exist (`focus`); the store accepted it and the loader dropped it. A runtime validation would be kinder
than accepting and forgetting.

**What I refused to do.** I did not merge `mission/44-8`. Its thirteen commits conflict in six files
(`MemoryBridge`, `ModelApi`, `UsageBudgetGate`, `ProviderResolver`, `ClaimGrounding`,
`UniverseChatWindow`), and those conflicts are a semantic collision between its memory/retry work and the
44.3–44.7 work you already carry — not anything about identity. Resolving them without running 44.8's
own acceptance would be guessing. Its branch is intact. I also did not merge `mission/44-4`, which is a
sibling, not an ancestor: it holds legitimate repairs for the nine tests that fail on the base commit.
Those are recorded, not hidden.

**What you should know is still open.** The engineering status route still answers 503 on an
identity-only host even though the POST routes work; live Supabase hydration was not run because there
is no project here; and your application stores are locally recoverable but not yet provider-mediated.
`REMAINING-BLOCKERS.md` names all of them, so no future coder has to rediscover them from a green tick.

If you want to redo the proof: the playbook is `verify-offline-recovery`, and it spends nothing.
