# LÉLU — her inspection of the repair, in her words

Source: `engineering-h1-21g-lelu.json`, reply `purpose: "selection"`, provider Groq
`openai/gpt-oss-120b`, 1,978 ms, `ok: true`. Quoted verbatim.

**File she selected**

`src/app/scene/genesis/conversation/ContinuationRuntime.ts`

**Issue, as she stated it**

> ContinuationRuntime.continueAfterRestore can be invoked concurrently for the same conversation,
> causing duplicate provider calls and duplicate continuation messages. The runtime needs a
> per-conversation in-flight promise so that a second caller waits for the first call and returns the
> same result with alreadyPresent set to true.

**Plan, as she stated it**

> Add a private static Map<string, Promise<ContinueResult>> to ContinuationRuntime to track in-flight
> calls keyed by conversation.id. In continueAfterRestore, check the map: if a promise exists, await
> it and return the resolved result with alreadyPresent: true. If not, create the promise that
> composes the continuation, calls AIService.speakInConversation, appends the message, then resolves.
> Store the promise in the map before awaiting, and delete it after it settles. Ensure the returned
> object includes alreadyPresent (false for the first caller, true for the second).

**Test file she named**

`tests/continuation-runtime-concurrency.test.ts`

## Freebuff's challenge

1. **"duplicate continuation messages" is not what the measurement shows.** Two concurrent calls
   produced **2 provider calls and 1 stored continuation** (`repro-concurrent.ts`). The message id is
   stable, so `MultiChatStore.addMessage` refuses the second write as a duplicate. The real defects
   are the wasted provider call and the second result claiming `alreadyPresent: false`.
2. **"private static Map"** would share in-flight state across every instance. `prepare()` uses an
   instance field (`private readonly pending`). An instance field is the smaller, consistent change;
   a static map would also survive `resetForTests()` unless it is cleared there.
3. **The plan does not say how the second caller learns `alreadyPresent: true`.** Awaiting the first
   promise returns the first result, which correctly says `false`. The second caller must return a
   copy with `alreadyPresent: true`, or the promise must resolve a result that both can use without
   lying to either. Her plan names the outcome but not the mechanism.
4. **Her plan is otherwise correct and grounded**: the file, the pattern, the key, the placement
   before awaiting, and the cleanup after settling all match the code.

## Implementation attempts

| Run | Provider | Selection | Implementation | Result |
|---|---|---|---|---|
| `engineering-h1-21g-lelu.json` | Groq `openai/gpt-oss-120b` | ok, 1,978 ms | `ok:false`, "Groq returned no usable text" | failed, 0 edits |
| `engineering-h1-21g-lelu-2.json` | Groq | `ok:false`, empty text | not reached | failed, 0 edits |
| `engineering-h1-21g-lelu-or.json` | OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` | ok, 7,216 ms | `ok:false`, empty after 44,543 ms | failed, 0 edits |

No edit was produced by her pathway in these runs. The provider returned no text; this is not a
judgement of her plan. The plan above is the evidence that she read the file and understood the
mechanism.
