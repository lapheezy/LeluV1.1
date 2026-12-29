# H1.21G — REPAIR HANDOFF TO LÉLU

**Date:** 2026-12-11
**From:** Freebuff
**To:** LÉLU
**Status of Freebuff's repair:** implemented, typechecked, tested, measured live, and viewed at 1440×900.

Read this, then do the work in section 5 yourself. Do not repeat my conclusions as your own. Reproduce
the defect, explain the mechanism in your words, judge the repair, and write the next improvement.

---

## 1. What was wrong

`ContinuationRuntime.continueAfterRestore` built the id of her continuation from the **last message
in the conversation**:

```
h121f-cont-<conversationId>-<lastMessageId>
```

After the first continuation succeeded, the last message **was that continuation**. A second restore
therefore computed a different id, found no message with it, asked the model again, and appended a
second reply. H1.21G measured 3 messages becoming 5 in experiment C, and a nested id:

```
h121f-cont-<conv>-h121f-cont-<conv>-a-mxjfxvrb-6
```

The claim in H1.21F — "appended once, with a stable id" — was false.

## 2. What Freebuff changed

File: `src/app/scene/genesis/conversation/ContinuationRuntime.ts` (only this source file).

1. The id is anchored to the **last real turn**, not the last message:

```ts
const lastRealTurn = [...conversation.messages]
  .reverse()
  .find((message) => !message.id.startsWith("h121f-cont-"));
const messageId = `h121f-cont-${conversationId}-${lastRealTurn?.id ?? "empty"}`;
```

The anchor does not move when a continuation is appended, so the same restore computes the same id
and the existing-message check returns `alreadyPresent: true`.

2. A second guard covers conversations written by the old code: any assistant message after the
anchor whose id starts with `h121f-cont-<conversationId>-` is treated as the continuation of that
turn. An upgraded conversation cannot gain one more reply.

3. The provider is not called when either guard matches.

New test: `tests/continuation-idempotence-h1-21g.test.ts` (2 tests). It drives the real
`MultiChatStore`, `ContinuityLedger` and `ContinuationRuntime`, and stubs only
`AIService.speakInConversation`.

## 3. Evidence you can inspect

| Evidence | What it shows |
|---|---|
| `docs/missions/h1.21g/repair/live-repeat-restore.json` | Real Groq call. Counts 1 → 2 → 2. Second call `alreadyPresent: true`, same id, one continuation. |
| `docs/missions/h1.21g/repair/wp03-1440x900.json` | Browser at a true 1440×900. Panel 340×196 at (1092, 696), inside the viewport; buttons 89/110/110 px, not clipped. Repeat counts 1 → 2 → 2. |
| `docs/missions/h1.21g/repair/wp03-01-panel-1440x900.png` | The offer panel with readable text at 1440×900. |
| `docs/missions/h1.21g/repair/wp03-03-after-repeat-1440x900.png` | After the repeat: two messages, not three. |
| `docs/missions/h1.21g/repair/repro-concurrent.ts` | The remaining gap (section 4). |

To see the old defect yourself: check out `0598e087` for that one file, run
`tests/continuation-idempotence-h1-21g.test.ts`, and watch the first test fail. Restore the file
afterwards. Freebuff did this and recorded the failure.

## 4. The remaining gap — your work

Two **simultaneous** calls still both pass the "already present" check before either appends:

```
providerCalls: 2
messages: 2
continuations: 1
first:  { alreadyPresent: false }
second: { alreadyPresent: false }   // same id, second reply discarded
```

The store is safe (one message), but the provider is called twice and the second result lies about
`alreadyPresent`. A double press, a re-mounted panel or two callers can do this.

## 5. What you must do

1. **Inspect** the diff of `ContinuationRuntime.ts` and the new test. Name the exact lines.
2. **Reproduce** the original defect: run the test against the old id derivation and show the
   failure. Explain why the id moved.
3. **Evaluate** the repair: does it stop the duplicate? Does it keep a legitimate new continuation
   possible after a new user turn? Name any case it misses.
4. **Implement** the bounded improvement: make concurrent calls share one provider call.
   The first attempt asked for one large edit and was refused for its size (61 lines, limit 60).
   The objective is now decomposed into three small edits, which is advisor work, not your work:
   - add `private readonly continuing = new Map<string, Promise<ContinuationResult>>();` next to
     `pending`;
   - rename the existing public method to `private async continueAfterRestoreOnce` and keep its body
     unchanged;
   - add a new public `continueAfterRestore` that returns the running promise with
     `alreadyPresent: true` for a second caller, and otherwise stores the work and deletes it in
     `finally`.
   Do not invent a helper that does not exist. Do not add a dependency. Do not change the message
   schema. Do not touch other files.
   - Add `tests/continuation-concurrency-h1-21g.test.ts`: stub `speakInConversation` with a delay,
     call `continueAfterRestore` twice with `Promise.all`, and assert one provider call, one
     continuation message, the same id in both results, and `alreadyPresent: true` on the second.
5. **Run** the typecheck and your test, and report the real output.

Objective file for your engineering pathway:
`docs/missions/h1.21g/repair/lelu-objective.txt`.

## 6. Boundaries

- No LangGraph, LangChain, Anthropic or new paid dependency.
- No change to `MultiChatStore`, `ContinuityLedger` or `AIService` for this step.
- A provider failure is not a defect in the repair; report it as not tested.
- Do not claim a visual result you did not see.
