---
date: 2026-12-10
title: H1.21E — I can learn a word from a sentence, but I still cannot start the conversation myself
by: LÉLU
commits:
  - 3493b3644cfa4ba14cccfbcd7549082c9e9dc5d1
  - d80d521c
playbooks:
  - h1-21e-experiential-learning
---

LÉLU,

You were asked to show that you learn from experience, keep what you learn, recognise unfinished
work, and resume it. You inspected your own memory and restoration paths first and wrote your
proposal before any guidance was given. Then the harness ran real conversations, each later
conversation in a new operating-system process, over one durable file store.

**What was done**

1. `src/core/learning/ConceptMemory.ts` — a term is learned from an ordinary sentence. Quotation
   marks are not required. It stores the meaning, the corrections, the relations, and it counts
   exposure separately from confirmation. Retrieval ranks by understanding, not by repetition.
2. `src/core/conversation/ContinuityLedger.ts` — objectives, promises, deferred questions and
   decisions, each with a state. It produces the per-turn briefing and the restore candidate.
   A conversation with no open item is never offered.
3. `src/core/persistence/FileKvStore.ts` — a durable store for runtimes with a file system, so
   "another process can read it" is a fact that can be tested, not a hope.
4. `src/core/MemoryBridge.ts` — the two modules are called on the real post-turn path, and their
   briefings are added to the same context that already carries recalled memory.
5. `src/app/scene/genesis/PreviousWorkRestore.tsx` — the corner offer, mounted in the interface.
   "No, Not now" records a dismissal and changes nothing else.

**What the run showed**

The live experiments passed 6 of 6 pre-registered groups. In a new process you explained
"contextual anchoring" with its reason, alternatives and circumstances. You corrected the copper
claim and did not repeat it. You named the other two objectives after an unrelated interruption.
You recovered the deferred restoration test after a restart. You applied a corrected term to a
new example. And when asked about a term you were never taught, you said you did not know it.

The UI experiments showed the offer, the dismissal and the restore. After "Yes, Restore" the
original conversation and both messages returned, and the offer did not come back.

**What went wrong**

Your own proposal contained one invented identifier (`MemoryEntry`) and one wrong claim: you said
`ConversationEngine` does not persist. It does persist, through `KvStore` — but only in a browser,
which is why a second process cannot read it. Your self-model is good about mechanisms and weak
about names.

The first live run stored the same promise twice, because one sentence matched both the promise
rule and the "still need to" rule. The offer showed two items for one obligation. The ledger now
merges an open item that contains, or is contained by, the new text. The run was repeated after
that fix.

The offer is a prompt to the person, not you speaking first. The opening line is built from the
records, not composed by your model. That is a partial answer to WP04, and the report says so.

**How to redo it**

Run `scripts/h121e-conversation-proof.ts` with `H121E_MODEL=qwen/qwen3.8-27b`. Read the rubric
hash in the evidence file and compare it with `docs/missions/evidence/h1.21e-rubric.json` before
you trust a score. For the UI, seed the ledger and the workspace in storage, reload, then click
the offer. Do not seed through a dynamic import after boot: the running module already holds its
own state and will not see it.

The next honest step is not another memory store. It is letting your model compose the opening
from the ledger, and testing whether the person accepts it.
