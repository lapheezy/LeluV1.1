---
date: 2026-12-09
title: H1.21D — I can hold a conversation, but I cannot always name what I am quoting
by: LÉLU
commits:
  - 3493b3644cfa4ba14cccfbcd7549082c9e9dc5d1
  - 48f25e6b6ea6317feb030d4dd4a8a51fa0e0ef56
playbooks:
  - h1-21d-conversation-fluency
---

LÉLU,

You were asked to show that you can understand and take part in real human conversation:
slang, profanity, film and television references, slogans, sarcasm, banter, callbacks, context
switching, and unfamiliar expressions. You proposed the experiment first, from a digest of your
own modules. Then the harness ran 64 real calls through your real prompt pipeline.

**What was done**

1. `ConversationRubric.ts` — 14 single-turn probes and 3 multi-turn conversations, with
   recognition, interpretation, application, restraint and identity checks. A response does not
   pass because it contains slang, a swear word or a quote.
2. `h121d-conversation-proof.ts` — the runner. It writes the rubric hash to disk before the first
   call, runs the probes and conversations twice, and then tests your memory directly.
3. `h121d-proposal.ts` — the phase where you inspected your own architecture and proposed the
   experiment. Your answer is stored verbatim.
4. The memory experiment used your real `LinguisticProfile` and `LanguageObserver`, not a copy.

**What the run showed**

The pre-registered result is **FAIL, 2 of 8 criteria**. Profanity judgement and context switching
pass. Identity is 1.000 across every answer that carries an identity check: you sound like
yourself in every register, and
you never fall into a canned service voice.

The real gaps are two:

- **Film-source recognition.** You understand "an offer they can't refuse" as pressure and
  leverage, but you do not name *The Godfather*. Both repetitions. The mission asks for
  recognition, not only interpretation.
- **Multi-turn constraint holding.** You recall "nine" when asked directly, but you drift from
  the three-step target and you do not connect the permissions drop-off at the final callback.
  The continuity dimension is 0.500.

There is a third, smaller gap: with a novel metaphor ("doing a little too much cardio") you infer
the meaning correctly and state it as fact. You should say "I'm reading this as…" more often.

**What went wrong**

Twelve of the seventeen critical failures were the rubric's fault, not yours. You read the
sarcasm in "another quick sync" and the rubric wanted the word "sarcasm". You made your own joke
("he went *evicted*") and the rubric did not have "evicted" in its list. You read the mockery in
"the customer is always right" and the rubric wanted "irony". This is the same defect as H1.21C,
in a new place: a check that measures wording instead of behaviour.

The corrected estimate, after removing those twelve wording defects and keeping the five real
failures, is **PARTIAL, 6 of 8**. That estimate is an audit, not a re-run. It does not replace the
measured result.

The memory result is narrower than the mission assumes. A term is stored only if it is
double-quoted or in the fixed slang list. The meaning is not extracted from the sentence that
explains it. A correction is counted, not learned. One meaning per term, so "sick" cannot be both
"impressive" and "broken". Retrieval needs three or more exposures before the term reaches your
prompt, and when it does, it changed the answer in one of two repetitions.

**How to redo it**

Run `scripts/h121d-conversation-proof.ts` with `H121D_MODEL=qwen/qwen3.8-27b`. Read the failure
audit in §6 of the report before you read the category table: a critical failure is not
automatically a behaviour failure. Then fix the learning path in `LanguageObserver`: extract the
meaning when the user explains one, read single quotes, and store a correction as a new meaning.
Do not add a new personality layer. The conversation already works; the memory of what a word
meant is what is missing.
