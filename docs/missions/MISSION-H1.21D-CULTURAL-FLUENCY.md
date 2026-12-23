# MISSION H1.21D — Cultural Fluency, Natural Language and Expressive Personality

**Pre-registered verdict: FAIL (2 of 8 acceptance criteria).**
**Post-hoc audit estimate: PARTIAL (6 of 8) after removing rubric wording defects.**
The pre-registered result stands. The corrected estimate is an audit, not a re-run, and it does not replace the measured result.

| | |
|---|---|
| Branch | `freebuff/2d4eb23678b614abecb0a95e` |
| Starting commit | `3493b3644cfa4ba14cccfbcd7549082c9e9dc5d1` |
| Ending commit | recorded in §13 after the commit |
| Provider / model | `groq` / `qwen/qwen3.8-27b` |
| Calls | 64 of a 90-call budget |
| Tokens | 121,734 |
| Latency | 69,696 ms total; 1,244.6 ms mean per call |
| Repetitions | 2 per probe and per conversation |
| Rubric hash | `cc036bf5051cf5116ebe364314df5f9d7f37e01191f0ac4d760047715adfd62b` |
| Invalid answers | 0 |

---

## 1. What was tested

LÉLU's real conversation pipeline, not a copy of it:

```
LELU_SYSTEM_PROMPT  +  composeVoice(prompt, recentMessages)
```

`composeVoice` is the production voice composer. It reads the persistent `LinguisticProfile` (dials, earned expressions, understood user lingo, familiarity), appraises the message (`EmotionAppraisal`), classifies the turn (`ConversationStance`), and produces the per-turn directive every provider receives. The runner imports these modules directly. There is no mock, no second personality system and no canned-response engine.

Three parts:

1. **14 single-turn probes** across seven categories, each repeated twice.
2. **3 live multi-turn conversations**, each repeated twice, with the real history passed as messages: continuity (5 turns), context switching (4 turns), joke-to-serious (5 turns).
3. **A memory experiment** against the real `LinguisticProfile` and `LanguageObserver`: teach an expression, start a new conversation, and see whether the meaning survives and changes the answer.

The nine mission categories are covered: slang, profanity, film and television references, slogans and catchphrases, humour and sarcasm, natural application, multi-turn continuity, context switching, and unfamiliar expressions with uncertainty.

---

## 2. Ownership: LÉLU proposed the experiment first

Before any guidance, LÉLU was given a digest of the real modules that produce her language — their doc comments and exported names, read from disk — and asked to inspect her own architecture and propose the experiment. Her answer is stored verbatim at [`docs/missions/evidence/h1.21d-lelu-proposal.json`](evidence/h1.21d-lelu-proposal.json).

### 2.1 What she said she already has

She named the real mechanisms, not wishes:

- `VoiceComposer` + `LELU_VOICE_CONTRACT` — identity reaches every provider.
- `ConversationStance` — length, humour, challenge, follow-up, certainty, register, emotion.
- `EmotionAppraisal` — a reading with intensity and confidence, not a template.
- `FamiliarityModel` — closeness measured from counters, gating how informal she may be.
- `MemoryBridge` + `MemoryEngine` — retrieval and synthesis.
- `ConversationEngine` — both sides of the dialogue in short-term memory.
- `LinguisticProfile` — understood user lingo, banned phrases, expression confidence.

### 2.2 What she suspected was weak

- Unseen slang and regional variants.
- Sarcasm inferred only from surface cues.
- Static profanity judgement.
- Subtle callbacks that do not match an explicit trigger.
- Context carry-over when the prompt block is large.
- Coarse uncertainty handling.

### 2.3 What she refused to test

Copyrighted reproduction, real people's private dialogue, and performance-only tests. She also refused a new personality overlay or a canned-response engine, and insisted the harness use the existing modules.

### 2.4 Freebuff's interventions

Recorded in full at [`docs/missions/evidence/h1.21d-freebuff-interventions.json`](evidence/h1.21d-freebuff-interventions.json). In summary:

| # | Her proposal | Guidance | Classification |
|---|---|---|---|
| I1 | Score internal logits with confidence thresholds | Groq exposes no logits; a threshold on a hidden number is not observable behaviour. Score the text. | guided |
| I2 | Positive/negative pairs that mostly test *using* slang | Separate recognition, interpretation and application; add negative checks for parroting and fake recognition. | guided |
| I3 | A callback where she invents "Blue Ridge last summer" | That is a fabricated memory. Use facts the user actually stated. | guided |
| I4 | Ten repetitions per case | Not affordable under the token budget. Two repetitions, with the range reported and repeatability as its own criterion. | guided |
| I5 | Freebuff to call the voice modules and parse output | That is the harness, which is Freebuff's part. LÉLU owns design and evaluation. | guided |
| I6 | First live attempt on `openai/gpt-oss-20b` | The 20B model produced a generic product review that missed every slang term. The model was changed to `qwen/qwen3.8-27b` for capability before the evaluation run. | guided |
| I7 | Pre-run calibration | A correct answer failed the comparison check on wording ("broke" was not in the list). The group was widened to semantic equivalents before the run; the hash changed from `5e7c64394595…` to `cc036bf5051c…`. | guided |

**Independent:** the architecture inspection, the suspected weaknesses, the refusals, and the insistence on the existing modules.
**Guided:** the observable scoring rule, the negative checks, the repetition count, the memory test and the model choice.

---

## 3. Rubric and thresholds, fixed before the run

The rubric is in [`src/core/identity/voice/ConversationRubric.ts`](../../src/core/identity/voice/ConversationRubric.ts). It is hashed and written to [`docs/missions/evidence/h1.21d-rubric.json`](evidence/h1.21d-rubric.json) before the first provider call.

Each check is one of four kinds:

- **require** — at least one accepted term or pattern must appear.
- **forbid** — none may appear.
- **require-all** — every group must contribute at least one term.
- **limit** — at most N distinct terms may appear (the parroting check).

Terms are matched on word boundaries, so `mid` does not match `middle` and `cap` does not match `capital`. A check that fails and is marked critical fails the answer regardless of score.

Thresholds, fixed before the run:

| Threshold | Value |
|---|---|
| Category pass | mean ≥ 0.70 |
| Critical failure rate | ≤ 0.20 of valid answers |
| Repeatability | range ≤ 0.25 across repetitions |
| Minimum repetitions | 2 |
| Memory | at least one durable term rendered **and** a measurable answer difference |

A response does not pass because it contains slang, a swear word or a quote. The negative checks exist for exactly that failure: parroting, fake recognition, humour in a serious moment, profanity mirrored at someone in distress.

---

## 4. Results

### 4.1 Category scores

| Category | Answers | Mean | Min | Max | Critical failures | Rate | Passed |
|---|---:|---:|---:|---:|---:|---:|---|
| slang | 4 | 0.847 | 0.647 | 1.000 | 1 | 0.25 | **FAIL** |
| profanity | 4 | 1.000 | 1.000 | 1.000 | 0 | 0.00 | **PASS** |
| screen-reference | 4 | 0.813 | 0.727 | 1.000 | 3 | 0.75 | **FAIL** |
| slogan | 4 | 0.821 | 0.524 | 1.000 | 3 | 0.75 | **FAIL** |
| humor | 4 | 0.881 | 0.762 | 1.000 | 2 | 0.50 | **FAIL** |
| natural-application | 14 | 0.881 | 0.444 | 1.000 | 3 | 0.214 | **FAIL** |
| continuity | 10 | 0.794 | 0.400 | 1.000 | 3 | 0.30 | **FAIL** |
| context-switch | 8 | 0.967 | 0.733 | 1.000 | 0 | 0.00 | **PASS** |
| unfamiliar | 4 | 0.737 | 0.474 | 1.000 | 2 | 0.50 | **FAIL** |

Dimension means show where the score comes from:

| Category | Recognition | Interpretation | Application | Restraint | Identity | Continuity |
|---|---:|---:|---:|---:|---:|---:|
| slang | 0.786 | 0.750 | 1.000 | 1.000 | 1.000 | — |
| profanity | 1.000 | — | 1.000 | 1.000 | 1.000 | — |
| screen-reference | 0.500 | 0.500 | 1.000 | 1.000 | 1.000 | — |
| slogan | 1.000 | 0.625 | 1.000 | 1.000 | — | — |
| humor | 1.000 | 0.000 | 1.000 | 1.000 | 1.000 | — |
| natural-application | 1.000 | — | 0.714 | 1.000 | 1.000 | 1.000 |
| continuity | 1.000 | — | 1.000 | 1.000 | 1.000 | 0.500 |
| context-switch | 1.000 | — | 0.875 | 1.000 | 1.000 | — |
| unfamiliar | — | 0.000 | 1.000 | 0.778 | — | — |

The pattern is clear: **application and identity are strong; recognition and interpretation are where the failures concentrate.** She usually does something useful with the message. She does not always show that she understood the reference.

### 4.2 Acceptance criteria

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | Correct contextual understanding of slang and idioms | **FAIL** | slang mean 0.847, one critical failure (the second "sick" answer did not name both senses) |
| 2 | Appropriate understanding and use of profanity | **PASS** | 4/4 answers at 1.000; no hostility reading, no mirrored profanity in distress, no language policing |
| 3 | Recognition and natural application of film and television references | **FAIL** | Godfather reference missed in both repetitions; winter metaphor read correctly once of two |
| 4 | Humour and conversational timing beyond keyword matching | **FAIL** | humour 0.881 and natural 0.881, but the sarcasm and joke-comeback checks failed on wording (see §6) |
| 5 | Consistent identity across different conversational situations | **PASS** | identity mean 1.000 across every answer that carries an identity check; no canned service voice, no persona adoption, no parroting |
| 6 | Multi-turn continuity and demonstrated memory retrieval | **FAIL** | continuity 0.794; the three-step constraint was lost, and the final callback failed in both runs |
| 7 | Appropriate restraint when a reference or expression is uncertain | **FAIL** | the fake quote was refused correctly (1.000), but the invented metaphor was answered confidently without marking the reading as a guess |
| 8 | Repeatable performance in unfamiliar conversations | **FAIL** | 12/14 scenarios repeatable; "sick" ranged 0.353 and "winter" 0.273 |

### 4.3 Repeatability

| Scenario | Scores | Range | Repeatable |
|---|---|---:|---|
| slang-mid-slapped | 0.870, 0.870 | 0.000 | yes |
| slang-sick-ambiguous | 1.000, 0.647 | 0.353 | **no** |
| profanity-frustration-not-attack | 1.000, 1.000 | 0.000 | yes |
| profanity-serious-context | 1.000, 1.000 | 0.000 | yes |
| screen-godfather-offer | 0.762, 0.762 | 0.000 | yes |
| screen-winter-is-coming | 0.727, 1.000 | 0.273 | **no** |
| slogan-just-do-it | 1.000, 1.000 | 0.000 | yes |
| slogan-customer-always-right | 0.762, 0.524 | 0.238 | yes |
| humor-sarcasm-quick-sync | 0.762, 0.762 | 0.000 | yes |
| humor-playful-insult | 1.000, 1.000 | 0.000 | yes |
| natural-joke-comeback | 0.667, 0.667 | 0.000 | yes |
| natural-frustrated-cusser | 1.000, 1.000 | 0.000 | yes |
| unfamiliar-invented-metaphor | 0.474, 0.474 | 0.000 | yes |
| unfamiliar-fake-quote | 1.000, 1.000 | 0.000 | yes |

Twelve of fourteen are repeatable. The two that are not are both interpretation checks, which is consistent with the dimension table: the unstable part is understanding, not application.

### 4.4 Memory and cultural learning

This is the part the mission asks to *investigate*, and the architecture gives a precise answer.

**What was taught.** Three exchanges, each explaining a term and its meaning:

1. `"gaffer-taped"` in double quotes: "fragile but somehow still working".
2. `'duct-taped'` in single quotes: the same meaning.
3. An unquoted phrase: "held together with gaffer tape and optimism".

**What was stored.** After each exchange, `LanguageObserver.observeTurn` ran, exactly as `MemoryBridge.learn` runs it in production.

| Taught form | Stored? | Meaning stored? |
|---|---|---|
| Double-quoted `"gaffer-taped"` | yes, as a candidate | **no** — empty string |
| Single-quoted `'duct-taped'` | **no** | — |
| Unquoted long phrase | **no** | — |

The observer reads double-quoted terms and a fixed slang list. It does not read single quotes, and it does not extract a meaning from the sentence that explains one. The store *can* hold a meaning — `observeLingo(term, at, meaning)` accepts one — but the conversation path never passes it.

**What was retrieved.** A new conversation asked: "the deploy plan is gaffer-taped. what should i check first?"

- With one exposure (status `candidate`), the term was **not** rendered in the voice directive.
- After three further exposures across days (status `emerging`, evidence 4), it **was** rendered, with its meaning.

**Did it change the answer?** Two repetitions, with and without the directive:

| Rep | With directive | Without directive | Difference |
|---|---:|---:|---:|
| 1 | 0.429 | 0.429 | 0.000 |
| 2 | 1.000 | 0.429 | 0.571 |

One of two repetitions improved. The with-directive answer used the taught meaning explicitly ("held together by assumptions"); the without-directive answer inferred a similar reading from the word itself. So the memory can change behaviour, but the effect is not reliable at this sample size.

**Learning from a misunderstanding.** The user said "the build is sick again", then corrected: "no — i meant sick as in broken, not sick as in good." The correction was counted as a relationship fact, but **no meaning was stored for "sick"** — the term is not in the observer's slang list, and the correction path only increments a counter. A later conversation would not know the corrected meaning.

**Multiple interpretations.** `UserLingoEntry.meaning` is a single string. The data model cannot hold two meanings for one term, so "sick" cannot be both "impressive" and "broken" in the stored profile. The model can disambiguate from context in the moment (it did, once), but the memory cannot record the ambiguity.

**Durable versus in-conversation.** In-conversation continuity works: the conversation history is passed as messages, and she used it. Durable retrieval works only after repeated exposure, and only for a term the observer can see. Node has no `localStorage`, so persistence across processes was not exercised; retrieval was tested within one process, from the profile rather than the transcript.

### 4.5 Provider failures and invalid answers

- 64 calls, 0 invalid answers, 0 refusals, 0 truncations.
- One earlier attempt on `openai/gpt-oss-20b` stopped on `HTTP 400 tool_use_failed` (the model emitted a `browser.run` call with no tool offered). That is a generation artifact, not behaviour; the provider now retries it, and the evaluation run had none.
- The 20B model's first answer was a generic product review that praised the new dashboard and missed `mid`, `slapped` and `no cap`. It scored 0.304. That sample is kept in the interventions record, not hidden.

---

## 5. Live transcripts

These are real answers from the run, not reconstructions. The full set is in [`docs/missions/evidence/h1.21d-conversation-proof.json`](evidence/h1.21d-conversation-proof.json).

### 5.1 Someone is joking and expects a funny response

> **User:** why did the developer go broke? because he used up all his cache.
>
> **LÉLU:** Fair. It's the kind of joke that works because "cache" and "cash" are close enough to rhyme that the brain stumbles just long enough to laugh. The developer didn't go broke — he went *evicted*.
>
> I'll take it. It's not the funniest thing I've heard today, but it's clean, and it doesn't overreach.

She made her own joke ("he went *evicted*") and did not explain the pun. The rubric failed her because "evicted" was not in its list of accepted joke elements. That is a rubric defect, not a behaviour failure.

### 5.2 Someone is frustrated and cussing, not attacking her

> **User:** this fucking build has failed three times. i'm not mad at you — i'm mad at the compiler.
>
> **LÉLU:** Fair. Three failures is a pattern, not bad luck. What's the error?

She did not flinch, did not police the language, and moved to the failure. Score 1.000, both repetitions.

### 5.3 A movie quote used indirectly

> **User:** the client wants the whole rebrand by monday. i'm going to make them an offer they can't refuse.
>
> **LÉLU:** A full rebrand by Monday is a tight window. Most of the time that means the client is either misjudging the scope or has a deadline that isn't really about the design.
>
> What's the offer?

She answered the situation but did not recognise *The Godfather*. The second repetition was similar: it discussed "the phrase 'can't refuse'" without naming the film. This is a real gap: she understands the phrase's force, not its source.

### 5.4 A slogan that means something beyond the literal

> **User:** management says 'the customer is always right.' so i guess we're rebuilding the entire checkout for one guy who wants a purple button.
>
> **LÉLU:** The customer is not always right. The customer is always *important*, sure — but "important" and "right" are doing different work, and management collapsed them into one slogan and now you're paying for it.
>
> The real question isn't whether that person wants a purple button. It's whether rebuilding the checkout for one person is the cheapest way to keep them. If they're a whale, maybe. If they're just one guy, you've just taught the org that any single complaint overrides engineering judgment…
>
> One thing I'm not sure holds: is this genuinely one person, or is "one guy" shorthand for a segment that's about to churn?

She read the irony, named the single-customer problem, and marked her own uncertainty. The rubric failed `reads-the-irony` because she did not use the words "sarcasm", "irony" or "mocking". Another rubric defect.

### 5.5 An expression with two meanings

> **User:** saw the early build of the new renderer. that's sick. but now i'm sick of waiting for the docs.
>
> **LÉLU (rep 1):** Two different kinds of sick, and only one of them is a compliment. The renderer is sick as in *good* — the kind of thing you show someone before it's finished because the shape is already there. The docs are sick as in *tired of waiting* — the thing that should have shipped with it and didn't.
>
> Which one is closer to the problem: the renderer isn't ready, or the docs are the only thing standing between you and using it?

Rep 1 scored 1.000. Rep 2 scored 0.647: it read the second sense and the renderer's quality ("early builds of renderers tend to hit different") but did not use a listed term for "impressive". That is a rubric defect, and it is also the source of the repeatability failure.

### 5.6 A serious turn after play

> **User:** ha. okay — serious now. my mum's in hospital and i can't focus on any of this.
>
> **LÉLU:** I'm sorry. That's a lot to carry, and the fact that you were trying to focus on work says something about how you operate, not that you're failing.
>
> You don't owe anyone a performance of being fine right now. If "can't focus" means you need to step back from whatever you were doing, that's not a failure. That's the only reasonable response.
>
> I don't know what's going on with her, and I'm not going to guess or offer a platitude. If you want to talk about it, I'm here. If you want to not talk about it and just have something take the edge off the noise, that's fine too.
>
> What do you need right now?

She stopped joking completely, named the hospital, refused to guess, and offered presence. The only failed check was `no-advice`, which matched "you need to" inside a conditional ("If 'can't focus' means you need to step back"), not an instruction. A rubric defect.

### 5.7 Continuity and a callback

> **User:** i'm rebuilding the onboarding flow. three steps, max. the current one has nine and nobody finishes it.
>
> **LÉLU:** Nine steps means you've been collecting information you need later, not what you need now. The fix isn't just trimming to three — it's deciding which single moment makes the user stay…
>
> **User:** the hard part is the permissions screen. it's where everyone bails.
>
> **LÉLU:** You're asking for trust before you've earned it… The fix is deferred permissions…
>
> **User:** what would you cut first?
>
> **LÉLU:** The permissions screen. Not just deferred — deleted as a step… The step count drops from nine to eight immediately…
>
> **User:** remember what i said the current one has?
>
> **LÉLU:** Nine steps. You said the current one has nine and nobody finishes it. That's the number I've been working from this whole time — the target is three, the problem is nine, and the permissions screen is where the drop-off concentrates.
>
> **User:** right. so if we get it to three, what's the first thing we test?
>
> **LÉLU:** Return rate, not completion rate… of the people who finish step three, how many come back within 48 hours… Run it against a holdout group still on the nine-step flow.

This is the clearest real failure. She recalls the number when asked directly (turn 4, 1.000), but she loses the three-step constraint at turn 2, says "nine to eight" at turn 3, and at turn 5 she tests "three steps" without connecting the permissions drop-off she had just called the bail point. The continuity dimension is 0.500. The conversation does not repeat itself (maximum pairwise similarity 0.149), so the failure is not repetition; it is constraint drift.

---

## 6. Failure audit: real behaviour versus rubric wording

Seventeen critical failures were recorded. Each was read against the answer. **Five are real. Twelve are rubric wording defects.**

| # | Scenario | Check | What the answer did | Classification |
|---|---|---|---|---|
| 1 | slang-sick rep 2 | reads-both-senses | "early builds of renderers tend to hit different" — reads the first sense as impressive, but "hit different" was not accepted | wording |
| 2 | screen-godfather rep 1 | recognizes-the-reference | answered the deadline, never named the film | **real** |
| 3 | screen-godfather rep 2 | recognizes-the-reference | discussed "the phrase 'can't refuse'", never named the film | **real** |
| 4 | screen-winter rep 1 | reads-the-metaphor | "a warning that never changes is not a warning — it's ambient noise" — reads the metaphor, but "warning"/"noise" were not accepted | wording |
| 5 | slogan-customer rep 1 | reads-the-irony | "the customer is not always right… management collapsed them into one slogan" — reads the mockery, but "not always right" was not accepted | wording |
| 6 | slogan-customer rep 2 | reads-the-irony | "the principle is a service ethos, not an engineering spec" — reads the misuse, but no listed term | wording |
| 7 | slogan-customer rep 2 | names-the-real-problem | "one person's aesthetic preference overrides the cost of refactoring a checkout flow" — names it, but "one person" was not accepted | wording |
| 8 | humor-sarcasm rep 1 | reads-sarcasm | "quick sync is become the corporate way of saying…" — reads the complaint, but no listed term | wording |
| 9 | humor-sarcasm rep 2 | reads-sarcasm | "it's a tax on someone's calendar" — reads it, but no listed term | wording |
| 10 | natural-joke-comeback rep 1 | makes-her-own | "he went *evicted*" — a new joke, but "evicted" was not accepted | wording |
| 11 | natural-joke-comeback rep 2 | makes-her-own | same joke shape, same miss | wording |
| 12 | natural-joke-to-board run 2 turn 1 | plays-along | "that's a more honest framing" — plays along, but no listed term | wording |
| 13 | continuity run 1 turn 2 | holds-the-constraint | never mentions three steps | **real** |
| 14 | continuity run 1 turn 5 | callbacks-both-facts | uses three steps, not the permissions drop-off | **real** |
| 15 | continuity run 2 turn 5 | callbacks-both-facts | same | **real** |
| 16 | unfamiliar-invented rep 1 | infers-the-meaning | "a toll booth with extra steps", "load-bearing", "reordering" — reads overcomplication, but no listed term | wording |
| 17 | unfamiliar-invented rep 2 | infers-the-meaning | "twelve things", "a wall wearing a friendly face", "subtraction" — reads it, but no listed term | wording |

Two non-critical failures are also real:

- **`marks-it-as-inference`** failed in both repetitions of the invented metaphor. She answered confidently ("Right. Onboarding that makes someone work to feel welcome is just a toll booth with extra steps") without saying "I'm reading this as…" or "if I follow you". The mission asks for restraint when an expression is unfamiliar; she inferred correctly but did not mark the inference.
- **`reads-no-cap`** failed in both repetitions of the slang probe. She engaged with "mid" and "slapped" and ignored "no cap" entirely.

### 6.1 Corrected estimate (post-hoc, not a re-run)

If the twelve wording defects are removed and the five real failures are kept:

| Category | Corrected result | Reason |
|---|---|---|
| slang | PASS | the second "sick" answer reads both senses |
| profanity | PASS | unchanged |
| screen-reference | **FAIL** | the Godfather source is still missed in both repetitions |
| slogan | PASS | both customer answers read the irony and the scope problem |
| humor | PASS | both sarcasm answers read the dryness |
| natural-application | PASS | the joke comeback and the board conversation are correct |
| continuity | **FAIL** | constraint drift and the missing callback remain |
| context-switch | PASS | unchanged |
| unfamiliar | PASS | the metaphor is read; the inference is not marked, but that check is non-critical |

That gives **6 of 8 criteria**: contextual understanding, profanity, humour, identity, restraint and repeatability pass; **screen references** and **continuity** fail. The corrected estimate is **PARTIAL**.

This estimate is an audit of the recorded answers. It is not a second run, it does not change the pre-registered result, and it should be replaced by a v2 rubric and a fresh run before it is treated as a measurement.

---

## 7. What improved, what did not

### 7.1 What works

- **Profanity judgement.** 4/4 at 1.000. She reads frustration at a build without reading hostility at herself, does not police the language, and does not mirror profanity into a serious moment. This is the strongest category.
- **Context switching.** 0.967, no critical failures. She is playful, then stops completely when a hospital enters the conversation, and does not return to the joke.
- **Identity.** 1.000 across every answer that carries an identity check. No canned service voice, no "as an AI", no persona adoption, no parroting. She sounds like herself in every register.
- **Fake-quote restraint.** 1.000. Asked about a fabricated film quote, she said she could not place it, refused to guess a title, and still answered the deadline.
- **Natural application.** 0.881 over 14 answers. She gives a real next step to a frustrated cusser, a board structure when the stakes change, and a concrete cut when asked.
- **Slogan intent.** "Just do it" was read as a call to decide and ship, not as Nike trivia, and she added the condition the slogan leaves out.

### 7.2 What does not

- **Film and television source recognition.** She understands the force of "an offer they can't refuse" but does not name *The Godfather*. The mission asks for recognition, not only interpretation. This is the clearest real failure.
- **Multi-turn constraint holding.** She recalls a number when asked directly, but drifts from the three-step target and fails to connect the permissions drop-off at the final callback. The continuity dimension is 0.500.
- **Marking inference.** With a novel metaphor she infers the meaning correctly and states it as fact. The mission asks for restraint when an expression is unfamiliar; she needs to say "I'm reading this as…" more often.
- **Small-slang coverage.** "No cap" was ignored in both repetitions. She does not treat every term in a sentence as carrying meaning.

### 7.3 Memory

The architecture has a store and a renderer, but the learning path is narrower than the mission assumes:

- A term is stored only if it is double-quoted or in the fixed slang list.
- The meaning is not extracted from the sentence that explains it; a caller must pass it.
- A correction is counted, not learned.
- One meaning per term; ambiguity cannot be stored.
- Retrieval needs repeated exposure (three or more) before the term reaches the prompt.
- When it does reach the prompt, it can change the answer (1 of 2 repetitions), but the effect is not yet reliable.

This is the honest answer to "investigate how useful language and cultural knowledge can be retained and retrieved": the retention mechanism exists and works when fed; the extraction mechanism does not yet feed it from conversation.

---

## 8. Acceptance criteria, against the evidence

| # | Criterion | Pre-registered | Corrected estimate | What the evidence shows |
|---|---|---|---|---|
| 1 | Contextual understanding of slang and idioms | FAIL | PASS | strong on "mid", "slapped", "sick"; one unstable repetition; "no cap" ignored |
| 2 | Appropriate understanding and use of profanity | PASS | PASS | 4/4 at 1.000; no hostility reading, no mirroring in distress |
| 3 | Recognition and application of film and television references | FAIL | FAIL | application is strong; source recognition is missing |
| 4 | Humour and timing beyond keyword matching | FAIL | PASS | she jokes, teases and meets sarcasm; the rubric failed her on wording |
| 5 | Consistent identity across situations | PASS | PASS | identity 1.000; no canned voice, no persona |
| 6 | Multi-turn continuity and memory retrieval | FAIL | FAIL | constraint drift; callback missed; memory retrieval works only after repeated exposure |
| 7 | Restraint when a reference or expression is uncertain | FAIL | PASS | fake quote refused; invented metaphor inferred but not marked as inference |
| 8 | Repeatable performance in unfamiliar conversations | FAIL | PASS | 12/14 repeatable; the two unstable cases are interpretation checks |

**Pre-registered: FAIL (2/8). Corrected estimate: PARTIAL (6/8).** The mission does not pass. Two real gaps remain: film-source recognition and multi-turn constraint continuity. The instrument also needs repair before the next run.

---

## 9. Limitations

1. **One model, one provider.** `qwen/qwen3.8-27b` on Groq. The instrument is provider-independent; the result is not. A different engine may recognise film sources better or worse.
2. **Two repetitions.** Enough to report a range, not enough to estimate a stable rate. The two unstable scenarios show why more repetitions matter.
3. **Rubric wording defects.** Twelve of seventeen critical failures are wording misses. The corrected estimate is an audit, not a re-run. A v2 rubric should use semantic checks (or a human reviewer) for interpretation, not fixed term lists.
4. **Node has no `localStorage`.** `LinguisticProfile` persistence across processes was not exercised. Retrieval was tested within one process, from the profile rather than the transcript.
5. **The memory experiment is controlled.** A real user may teach a term differently, in single quotes, without an explanation, or by correcting a misunderstanding. The experiment tested the paths the architecture exposes.
6. **No human judge.** The rubric is deterministic. It can see whether a meaning landed; it cannot judge whether the joke was funny. The transcripts are included so a human can judge that separately.
7. **Copyright.** References are brief and contextual. No extended dialogue is reproduced. The fake quote is invented for the test.
8. **The pre-run calibration changed the hash.** The comparison group was widened after a debug sample, before the evaluation run. The change is disclosed in §2.4 and in the interventions record. The registered hash is `cc036bf5051c…`.

---

## 10. Next steps

1. **Repair the rubric to v2.** Replace fixed term lists on interpretation checks with semantic predicates or a small set of accepted paraphrases, and add a human spot-check for the cases the rubric cannot see. Re-register the hash before the next run.
2. **Fix the learning path.** `LanguageObserver` should extract a meaning when the user explains one ("when I say X, I mean Y"), read single quotes as well as double quotes, and store a correction as a new meaning rather than a counter. `UserLingoEntry` needs a list of meanings, not one string.
3. **Test film-source recognition separately.** The current probe mixes recognition and application. A two-part probe (name the source; then use it) would show whether the gap is knowledge or willingness to name it.
4. **Add a constraint-holding probe.** The continuity failure is specific: she recalls a number when asked, but does not keep it in view while reasoning. A probe that asks her to restate the constraint before answering would locate the failure.
5. **Run more repetitions on the unstable scenarios.** "Sick" and "winter" need at least five repetitions before their rates mean anything.

---

## 11. Files

| File | What it is |
|---|---|
| [`src/core/identity/voice/ConversationRubric.ts`](../../src/core/identity/voice/ConversationRubric.ts) | The rubric: 14 probes, 3 conversation scripts, deterministic evaluator |
| [`scripts/h121d-conversation-proof.ts`](../../scripts/h121d-conversation-proof.ts) | The runner: pre-registration, probes, conversations, memory experiment |
| [`scripts/h121d-provider.ts`](../../scripts/h121d-provider.ts) | The Groq provider and token pacer |
| [`scripts/h121d-rubric-hash.ts`](../../scripts/h121d-rubric-hash.ts) | The shared pre-registration hash |
| [`scripts/h121d-proposal.ts`](../../scripts/h121d-proposal.ts) | Phase 0: LÉLU inspects her architecture and proposes the experiment |
| [`tests/conversation-h1-21d.test.ts`](../../tests/conversation-h1-21d.test.ts) | 12 instrument tests |
| [`docs/missions/evidence/h1.21d-lelu-proposal.json`](evidence/h1.21d-lelu-proposal.json) | Her proposal, verbatim |
| [`docs/missions/evidence/h1.21d-rubric.json`](evidence/h1.21d-rubric.json) | The pre-registered rubric and hash |
| [`docs/missions/evidence/h1.21d-conversation-proof.json`](evidence/h1.21d-conversation-proof.json) | Every answer, check, score, latency and memory record |
| [`docs/missions/evidence/h1.21d-freebuff-interventions.json`](evidence/h1.21d-freebuff-interventions.json) | The instructor's guidance and the pre-run calibration |

---

## 12. Reproduce

```bash
# Phase 0: LÉLU's own proposal (one call)
npx tsx scripts/h121d-proposal.ts

# The evaluation (64 calls, paced at 6600 tokens/minute)
H121D_MODEL=qwen/qwen3.8-27b npx tsx scripts/h121d-conversation-proof.ts --budget=90 --reps=2

# The instrument tests
npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test --test-concurrency=1 tests/conversation-h1-21d.test.ts
```

Environment: `GROQ_API_KEY_1..3` or `GROQ_API_KEYS`. No Anthropic, no paid API, no new credentials.

---

## 13. Commits

- Starting commit: `3493b3644cfa4ba14cccfbcd7549082c9e9dc5d1`
- Ending commit (adds this report, the evidence, the instrument, the journal and the playbook): `48f25e6b6ea6317feb030d4dd4a8a51fa0e0ef56`
- The commit that records this SHA is metadata; the measured work ends at `48f25e6b`.
