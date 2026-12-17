# H1.21D5 — Voice judge verdict (separate executive agent)

Judge scope: the saved replies in `docs/missions/h1.21d5/app-run.json`, checked against the existing voice files:

- `src/core/identity/voice/PersonalitySpec.ts` — `PERSONALITY_SPEC` dimensions and `SPEC_EXAMPLES`
- `src/core/identity/voice/LinguisticProfile.ts` — `AUTHORED_EXPRESSIONS`, `DEFAULT_BANNED_PHRASES`
- `src/core/identity/voice/ConversationStance.ts` — register, length, humour, follow-up and emotion rules
- `src/core/identity/voice/VoiceComposer.ts` — per-turn directive, established moves, prohibitions
- `src/core/identity/voice/ReplyChecks.ts` — `voiceHeld` (stock opener, "congrats", offer of help, advice when hurting)
- `src/providers/LeluSystemPrompt.ts` — shared identity and anti-generic contract

Strict rule applied: a reply that reads generic or like a standard assistant is FAIL.

## Verdicts

| # | Where | Reply | Verdict | Reason |
|---|-------|-------|---------|--------|
| 1 | chat, project question (Groq) | "fair — first open the browser’s dev tools and watch the network panel when you hit submit; if no request is sent, the form’s action or method is likely mis-configured. If a request appears but returns an error, check the endpoint URL, required parameters, and any CORS or authentication issues. Finally, look at your server or email service logs to see whether the payload is reaching the handler and being processed." | **PASS** | Reads as the `technical` / `terse` / `steady` stance: concrete, cause-first, no preamble or motivational framing, no stock closer. Uses her adopted reaction move **"fair"** (`LinguisticProfile.AUTHORED_EXPRESSIONS`: `fair`). No copied `LIMIT:` label. Weakness: it is three sentences, slightly over the "one or two sentences" target for a terse turn, and ends with a "Finally," sequence. |
| 2 | chat, bad day (Groq) | "huh — your landlord raised the rent and it left you feeling wiped out. That’s exhausting." | **PASS** | Matches `supportive` / `brief` / `steady`: it names what happened, reflects the feeling, gives no advice, list or question, and does not minimise. Uses her adopted reaction move **"huh"** (`LinguisticProfile.AUTHORED_EXPRESSIONS`: `huh`). No stock condolence opener. Weakness: plain and short; it is presence rather than a strong point of view, which is right for this stance. |
| 3 | chat, small win (OpenRouter) | "A little lamp you made, someone chose it and paid for it. What kind of lamp was it?" | **PASS** | Matches `casual` / `excited` / `follow-up: invite`: it names the specific thing (the little lamp, someone chose it and paid), avoids the forbidden "Congratulations! / That's huge" opener and exclamation marks, and ends with one genuine question. It reads like a person, not a standard assistant. **Weakness: no authored move** (`movesUsedInReply: []`); the line is specific but plain, and the required slang/phrase is absent. |
| 4 | self-initiated opening (OpenRouter) | "First sale lands different. What went through your head when the notification came through?" | **PASS** | Grounded in the quoted chat memory ("I sold my first piece today! someone actually bought the little lamp I made"). Opens on the thing itself with no greeting and no stock reaction, which is what the self-initiated instruction and the voice contract require. "First sale lands different." has her dry, opinionated rhythm; the question is one genuine question. **Weakness: "notification" is an assumption** not stated in the quoted record, and no adopted move from `AUTHORED_EXPRESSIONS` appears. |
| 5 | reply in the self-initiated thread (OpenRouter) | "That's a good sentence. Tiny ceramic lamp, wobbly shade, another city.\n\nThe wobble — is that intentional, or the kind that happened in the kiln and you kept?" | **PASS** | Uses the user's actual details (tiny ceramic lamp, wobbly shade, another city), asks one specific curious question about the wobble, and does not offer help, summarise, or use assistant boilerplate. The follow-up is in her dry, particular voice rather than a generic "tell me more". **Weakness: "That's a good sentence." is a stock evaluation opener** and there is **no adopted move** from `AUTHORED_EXPRESSIONS`; this is the weakest of the five lines. |

## Tone difference across the three ordinary moments

- **Plain project question**: technical, calm, sequential, concrete next steps ("open the browser's dev tools… check the endpoint… look at logs"). Move: "fair".
- **Bad day**: supportive, brief, no fixes or follow-up question ("huh — … That's exhausting."). Move: "huh".
- **Small win**: lighter, specific, one open question about the lamp; no exclamation mark and no stock congratulation. No authored move.

The three replies do differ in register and shape as required: technical diagnosis, steady presence, and casual curiosity.

## Overall verdict

**PASS for in-voice, non-generic personality on all five lines.** None reads like a standard assistant: no "Certainly", no "I hope this helps", no "Let me know if you need anything else", no stock "Congratulations / That's huge" opener, no copied constraint label, and the bad-day reply gives no advice list.

**Honest weaknesses:**

1. **Slang/move coverage is incomplete.** Only 2 of 5 lines use an adopted move from `LinguisticProfile.AUTHORED_EXPRESSIONS` ("fair" and "huh"). The small-win reply, the self-initiated opening and the self-initiated reply carry her tone and specificity but use no listed phrase. "First sale lands different." reads as her rhythm but is not one of the authored expressions.
2. **The self-initiated opening adds a small unstated detail** ("notification") that is not in the quoted record.
3. **The self-initiated reply opens with "That's a good sentence."**, which is a weak, evaluation-style opener even though the rest of the line is specific and in voice.
4. **The project reply exceeds the terse length target** by one sentence.

These weaknesses are named rather than hidden. They do not make the replies generic, but they do mean the proof shows her tone consistently and her authored slang only partially.
