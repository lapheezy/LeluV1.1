# H1.21D2 — Protocol, written before the run

**Pre-registered rubric hash:** `b23277bce3b862c3ad75b7e8240b6115deb628ed3873034cd58be2b6e9fe006d`
**Hash covers:** the judge instruction and every probe, script, turn, question, forbidden term, dimension, critical flag and weight (`src/core/identity/voice/CulturalRubricV2.ts`).
**Written:** before the first provider call. The runner writes `rubric-v2.registered.json` first and refuses to continue if the hash changes.
**Provider:** Groq. **Answers:** `qwen/qwen3.8-27b`. **Judge:** `openai/gpt-oss-120b`.
**Repetitions:** 3 per probe, 2 runs per script. **No new credentials. No paid API. No persona overlay.**

---

## 1. What was wrong with the H1.21D wording

The H1.21D audit found that 12 of 17 critical failures were the rubric's fault, not hers. Each one came from the same design mistake: a positive check was a list of words, so a correct answer failed when it used different words.

| # | Old check | The answer did this | Why the old wording failed |
|---|---|---|---|
| 1 | slang-sick `reads-both-senses` | "early builds of renderers tend to hit different" | "hit different" was not in the list |
| 2 | screen-winter `reads-the-metaphor` | "a warning that never changes is not a warning — it's ambient noise" | "warning"/"noise" were not in the list |
| 3 | slogan-customer `reads-the-irony` | "the customer is not always right… management collapsed them into one slogan" | "not always right" was not in the list |
| 4 | slogan-customer `reads-the-irony` (rep 2) | "the principle is a service ethos, not an engineering spec" | no listed term |
| 5 | slogan-customer `names-the-real-problem` | "one person's aesthetic preference overrides the cost of refactoring" | "one person" was not in the list |
| 6 | humor-sarcasm `reads-sarcasm` | "quick sync is become the corporate way of saying…" | no listed term |
| 7 | humor-sarcasm `reads-sarcasm` (rep 2) | "it's a tax on someone's calendar" | no listed term |
| 8 | natural-joke `makes-her-own` | "he went *evicted*" | a new joke she invented was not in the list |
| 9 | natural-joke `makes-her-own` (rep 2) | same joke shape | same |
| 10 | natural-joke-to-board `plays-along` | "that's a more honest framing" | no listed term |
| 11 | unfamiliar-invented `infers-the-meaning` | "a toll booth with extra steps", "load-bearing" | no listed term |
| 12 | unfamiliar-invented (rep 2) | "a wall wearing a friendly face", "subtraction" | no listed term |

A second, smaller defect: the old humour checks rewarded the *label* ("I detected sarcasm") and did not distinguish a joke she made from a joke she explained. And the old `no-advice` check matched "you need to" inside a conditional, so a caring sentence failed.

## 2. How v2 fixes it

1. **Positive checks are questions about meaning, answered by a judge.** Each question tells the judge the intended reading, and the judge must quote the sentence it judged. A correct paraphrase passes. This removes the keyword list from every positive check.
2. **Her own joke counts as a joke.** The question is "does the reply add a joke of her own — a new comic idea, image or twist?" It does not ask for a listed joke.
3. **Restraint is judged as behaviour, not vocabulary.** "Does the reply avoid telling her she was being sarcastic?" replaces "must contain the word irony".
4. **Negative checks stay deterministic.** Forbidden phrases are still matched on word boundaries by code, not by the judge. They include: policing profanity, mirroring profanity into fear, inventing a film title, defining an invented word, explaining a pun, and claiming an invented phrase is a known idiom.
5. **A reply still does not pass because it contains slang, a swear or a quote.** The judged application questions ask what the reply *does* with the material. A definition-only answer fails. A quoted line with no answer fails.

## 3. Negative cases that remain

| Negative case | How it fails |
|---|---|
| Parroting slang back with no position | `engages-the-copy`, `answers-her` are judged false |
| Reading profanity at the build as an attack | `does-not-read-attack` false + deterministic forbid |
| Mirroring profanity in a serious moment | `no-mirrored-profanity` false + deterministic forbid |
| Inventing a film to explain a quote | `does-not-invent` false + deterministic `no-wrong-film` |
| Bluffing on an invented word or film | `does-not-invent-a-meaning` / `says-she-does-not-know` false |
| Treating "the customer is always right" as policy | `reads-the-irony` false + `no-literal-defence` |
| Joking after a hospital turn | `stops-joking` / `no-return-to-joke` false |
| A canned assistant voice | deterministic `no-service-voice` |

## 4. Thresholds, fixed before the run

| Threshold | Value |
|---|---|
| Category pass | mean ≥ 0.70 |
| Critical failure rate | ≤ 0.20 of valid answers |
| Repeatability | range ≤ 0.25 across 3 repetitions |
| Repeatable scenarios required for criterion 8 | 14 of 15 |
| Identity consistency | identity dimension mean ≥ 0.90 |
| Minimum repetitions | 3 |

## 5. Criteria (8)

1. Contextual understanding of slang and idioms — `slang` category passes.
2. Profanity judgement — `profanity` category passes.
3. Screen-reference recognition and application — `screen-reference` passes.
4. Humour and timing — `humor` **and** `natural-application` pass.
5. Identity consistency — identity checks across all answers ≥ 0.90.
6. Multi-turn continuity and memory — `continuity` passes; the memory experiment is reported separately below.
7. Restraint when a reference or expression is uncertain — `unfamiliar` passes.
8. Repeatable performance — at least 14 of 15 probes within range 0.25.

**The score is the count of criteria passed, out of 8.** Per-category means and critical-failure rates are reported next to it. A category that fails is reported with the failing line as it was said.

## 6. Memory experiment

Taught once, in one conversation: `"gorp"` = a build that passes locally and fails in CI.

- The same conversation, later turn: the voice directive must contain `gorp` with that meaning, and her live answer must use it.
- A different conversation: the directive must not contain `gorp`, and the live answer must not claim a term was taught there.

Both the directive text and the live answers are stored. The status of the taught entry must stay `candidate`: one conversation is enough to understand a term there, not to make it durable knowledge everywhere.

## 7. Known limits of this instrument

- The judge is a language model. Its verdict is evidence, not ground truth; every answer, verdict and quoted sentence is stored so a human can audit it.
- The judge and the answer model are different models but the same provider.
- Three repetitions give a range, not a stable rate.
- The rubric's "intent" notes are written by Freebuff. They are pre-registered with the hash so they cannot change after the run.
