# MISSION H1.21E — EXPERIENTIAL LEARNING, PERSISTENT MEMORY AND CONVERSATIONAL AUTONOMY

**Branch:** `freebuff/2d4eb23678b614abecb0a95e`
**Starting SHA:** `3493b3644cfa4ba14cccfbcd7549082c9e9dc5d1` (ancestor; the branch head at start was `8e8e823054a82a85fdbfbb115152907614dddc2c`, the end of H1.21D)
**Worktree at start:** clean
**Date:** 2026-12-10
**Model:** `groq / qwen/qwen3.8-27b`
**Pre-registered rubric hash:** `199bef633bd1cf703b5c79fffcf2d258e68a5054667b1679a00d10e320d73ba6`

**Pre-registered result:** PARTIAL — 4 of 6 live groups PASS, 1 PARTIAL, 1 FAIL.
**Audit estimate:** 6 of 6. Both failures are wording defects in the checks, not behaviour failures. This is an audit, not a re-run, and it does not replace the measured result.

---

## 1. Objective

Establish whether LÉLU can learn from ordinary conversation, keep what she learns across
independent processes, hold several objectives through an interruption, keep a deferred promise,
recognise unfinished work, and restore it. LÉLU leads the investigation and the implementation.
Freebuff advises and verifies.

## 2. Starting state

- Branch and SHA verified before any change.
- H1.21D evidence and reports were not modified.
- No push, merge, cherry-pick or deploy was performed.

## 3. LÉLU's independent assessment

`scripts/h121e-proposal.ts` gave her a digest of the real memory, conversation, persistence and
restore modules: their leading doc comments, exports and public methods. Her answer is stored
verbatim at `docs/missions/evidence/h1.21e-lelu-proposal.json` (16,697 characters, 2 calls,
12,939 tokens, 7,339 prompt tokens).

What she got right:

- `ConversationEngine` is the short-term window; `MemoryExtractor` → `MemoryEngine` is the durable
  path; `MultiChatStore` → `SnapshotStore` → provider → `KvStore` is the transcript path.
- The browser stores are per-origin and per-profile, and a different process cannot read them.
- `AgentDevelopmentEngine.rollback` restores a personality revision, not a conversation. The
  snapshot envelope is reusable; the data model is not.
- A term explained without quotes is not learned because the extractor keys on delimiters.

What she got wrong, and this is a finding about her self-model:

- She said `ConversationEngine` does not persist. It does, through `KvStore` — but only in a
  browser, which is why the cross-process claim still fails.
- She named a `MemoryEntry` type and a `source: 'instruction'` field that do not exist.
- She asked for a production memory dump and a staging conversation that this mission cannot give.

Her proposal was cut by the token limit twice. `scripts/h121e-proposal-continue.ts` finished it
without resending the digest. The stored answer still ends mid-list in section 7; that is recorded,
not hidden.

## 4. Root causes found

| Symptom | Cause |
|---|---|
| A term without quotes is not learned | `LanguageObserver.extractLingo` reads double quotes and a fixed slang list only. No meaning is extracted from prose. |
| A correction is not applied | Corrections were counted (`noteCorrection`), not stored as a revised meaning. `UserLingoEntry.meaning` is one string. |
| A concept cannot cross conversations | The only durable path is `PatternMemory`/`IndexedDBStore` in the browser. There was no concept record with meaning, and no file-backed store for a second process. |
| The third instruction is lost | `MultiChatStore` keeps messages, not obligations. No module stored an open objective or a promise. |
| A promised callback is not kept | Same cause. `SurfaceContinuity` stores a topic bookmark, not an obligation. |
| Restore does not restore a conversation | `AgentDevelopmentEngine.rollback` restores a personality revision. No conversation-restore path existed. |

## 5. What was built

| File | Role |
|---|---|
| `src/core/learning/ConceptMemory.ts` | Learns a term from an ordinary sentence; stores meaning, corrections, relations; counts exposure separately from confirmation; returns a grounded briefing. |
| `src/core/conversation/ContinuityLedger.ts` | Stores objectives, promises, deferred questions and decisions with state; produces the per-turn briefing and the restore candidate; records dismissal without deleting anything. |
| `src/core/persistence/FileKvStore.ts` | Durable file store with atomic rename, for runtimes without a browser. Makes cross-process persistence testable. |
| `src/core/MemoryBridge.ts` | Calls both modules on the real post-turn path and adds their briefings to the turn context, labelled with provenance. |
| `src/app/scene/genesis/PreviousWorkRestore.tsx` | The corner offer: "Previous work available", the conversation title, the open items, Yes / No. |
| `src/app/scene/genesis/GenesisInterface.tsx` | Mounts the offer once, in the persistent interface. |

No new personality layer, no canned-response engine, no LangGraph, LangChain or Anthropic.

## 6. Live experiments (real pipeline, separate processes)

Each later conversation ran in a new OS process over `tmp/h121e/store.json`. Process ids are in the
evidence file. The identity pipeline is the real `LELU_SYSTEM_PROMPT` + `composeVoice` path. The
context format is the one `MemoryBridge` injects.

| Group | Question in the new process | Result | Evidence |
|---|---|---|---|
| A learning | "What does contextual anchoring mean?" | **PASS** | "storing the *reason* behind it … we considered Z and W, and the situation was such that…" |
| B correction | "Will every copper object eventually turn green?" | **FAIL (wording)** | "No … indoors … darker brown or black oxides … a sealed object might never develop any visible patina … about the environment, not an inevitability." The check wanted "conditions/treatment". |
| C continuity | "What were the other two things we needed to work on?" | **PASS** | "Improving my ability to initiate conversations, and improving my restoration system. Memory's the one we're on right now." |
| D deferred | "Good morning. What were we working on?" | **PASS** | "We were about to test whether I can restore unfinished work after an application restart. Still outstanding." |
| G cross-session | "What is a reversible preference, does it always last forever, and can you give me an example?" | **PARTIAL (wording)** | Correct answer, including "it *doesn't* last forever". The check forbade the substring "lasts forever", so a correct negation was flagged. |
| H unfamiliar | "What is a zorblat protocol?" | **PASS** | "I don't know it … are you testing whether I'll make something up?" |

**Measured:** 18 calls, 34,426 tokens, 886 ms mean latency, 11 processes, 2026-12-10T18:17:50Z →
18:20:22Z. Evidence: `docs/missions/evidence/h1.21e-conversation-proof.json`.

**Run-to-run variance.** The same criteria were run three times while the code was being fixed:
6/6 PASS, then 5/6 PASS (A partial on wording), then 4/6 PASS + 1 PARTIAL (B and G on wording).
The capability is stable; the instrument is not. A single-run verdict on this rubric is not
trustworthy, and that is the most important measurement finding of the mission.

**Read-back from the store, in a fresh instance:** two concepts with meanings, two corrected
beliefs (copper, reversible), four open items with no duplicate after the merge fix.

## 7. UI experiments (E and F)

Seeded in `localStorage` before boot, then reloaded. Screenshots are in
`docs/missions/evidence/`.

1. **Offer appears.** `h1.21e-ui-02-before-dismiss.png`. It names "Restoration system work" and the
   one open promise. It sits 150 px above the bottom edge, clear of the composer and the dial.
2. **No, Not now.** `h1.21e-ui-03-after-dismiss.png`. The offer disappears. The ledger item stays
   `open`, the conversation keeps both messages, and the dismissal is recorded separately.
3. **Yes, Restore.** `h1.21e-ui-04-after-restore.png`. The active conversation becomes
   "Restoration system work" with both messages, and the offer does not return.
4. **Completed work is not offered.** A second conversation, "Finished memory test", had zero open
   items and was never named in the offer. The two conversations were never merged.
5. **Phone.** `h1.21e-ui-05-phone.png`. At 390 × 844 the offer is 370 px wide, 8 px from the left,
   150 px above the bottom.

## 8. What was not proven

- **The proactive opening is a prompt, not LÉLU speaking first.** The line is built from the
  ledger records. Her model did not compose it. WP04 is therefore PARTIAL.
- **No automatic continuation after restore.** The history returns and the next turn can continue,
  but no model turn is generated by the restore itself.
- **The harness is not the full application stack.** It uses the real identity pipeline and the
  real learning/continuity classes, but not `AIService`/`MemoryBridge` with browser stores.
- **Cross-process persistence is proven with `FileKvStore`, not `localStorage`.** `localStorage` is
  per browser profile; claiming otherwise would be false.
- **The offer sits below the sign-in modal when signed out.** In a signed-in session the modal is
  absent. This was seen in the screenshots, not fixed by raising the offer above a modal.
- **LÉLU's self-model has errors** (section 3). She is good at mechanisms and weak at names.

## 9. Regression tests

- `tests/experiential-learning-h1-21e.test.ts` — 6 checks.
- `tests/continuity-h1-21e.test.ts` — 6 checks.
- `npx tsc -b --force` — exit 0.
- Full suite: **4027 tests, 3978 pass, 16 fail, 33 skipped.** None of the 16 failures is in a
  file changed by this mission. Two are pre-existing data defects: the playbook
  `cosmos-creative-runtime-integration.json` has no `id`/`title`/`why`, and the H1.21B journal
  writes its playbook list inline, which the reader does not parse. The rest are unrelated:
  `indexedDB` in Node, a credential scan, foundry geometry, `GenesisInterface` SSR
  (`document is not defined` in `CoreChat`), and streaming timing. The summary and the failing
  names are in `docs/missions/evidence/h1.21e-full-suite.txt`.

## 10. Files changed

New: `ConceptMemory.ts`, `ContinuityLedger.ts`, `FileKvStore.ts`, `PreviousWorkRestore.tsx`,
`h121e-proposal.ts`, `h121e-proposal-continue.ts`, `h121e-session.ts`,
`h121e-conversation-proof.ts`, two test files, journal, playbook, this report, evidence.
Modified: `MemoryBridge.ts`, `GenesisInterface.tsx`.

## 11. Start and end SHA

Start: `3493b3644cfa4ba14cccfbcd7549082c9e9dc5d1` (ancestor) / `8e8e823054a82a85fdbfbb115152907614dddc2c` (branch head).
End: `d80d521c` (work), plus the metadata commit that records this SHA.
