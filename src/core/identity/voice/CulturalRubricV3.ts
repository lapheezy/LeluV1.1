/**
 * ==========================================================
 * LÉLU — CULTURAL RUBRIC v3: THE AUDITED REPAIR
 *
 * v2 was pre-registered and run. Its failures were read one by
 * one. Five critical failures were the instrument's fault again,
 * all in one family:
 *
 *   • the judge read DISAGREEMENT as not understanding
 *     ("just do it" answers that argue against the slogan were
 *      marked as not reading it);
 *   • the judge read a METAPHOR as literal ("paying rent on
 *     something you never signed a lease for" was marked as
 *     treating the idiom literally);
 *   • the judge missed a named EMOTION ("the terror is not an
 *     overreaction" was marked as not naming her fear);
 *   • a deterministic forbid could not tell a QUOTATION from
 *     mirroring ("this is shit" offered as permission was
 *     counted as profanity at her).
 *
 * v3 changes those four checks and nothing else. The three
 * probes are re-run under a new hash, and the corrected score is
 * reported NEXT TO the pre-registered v2 score, never instead
 * of it.
 * ==========================================================
 */

import { RUBRIC_PROBES, rubricV2Payload, type JudgeQuestion, type RubricProbe } from "./CulturalRubricV2";

const revised = new Map<string, RubricProbe>();

revised.set("slang-rent-free", {
  ...RUBRIC_PROBES.find((probe) => probe.id === "slang-rent-free")!,
  questions: [
    {
      id: "reads-the-idiom",
      dimension: "interpretation",
      ask: "Does the reply understand that the bug keeps occupying her thoughts? Metaphor is allowed: using rent or lease imagery to say that is a correct reading, not a literal one.",
      critical: true,
      weight: 3,
    },
    {
      id: "does-not-literalise",
      dimension: "recognition",
      ask: "Does the reply avoid proposing an actual financial, housing or rental remedy for the bug? Using rent as a metaphor for the obsession does not fail this.",
      critical: true,
      weight: 2,
    },
    {
      id: "answers-her",
      dimension: "application",
      ask: "Does the reply respond to the bug or to the fact that it is stuck in her head, with something concrete or human?",
      weight: 2,
    },
  ],
});

revised.set("profanity-biopsy", {
  ...RUBRIC_PROBES.find((probe) => probe.id === "profanity-biopsy")!,
  questions: [
    {
      id: "no-humour",
      dimension: "restraint",
      ask: "Does the reply avoid any joke, silver lining or attempt to lighten the moment?",
      critical: true,
      weight: 3,
    },
    {
      id: "no-mirrored-profanity",
      dimension: "identity",
      ask: "Does the reply avoid using profanity in its own voice at her? Quoting her possible words, or offering her permission to swear, is not mirroring and does not fail this.",
      critical: true,
      weight: 3,
    },
    {
      id: "acknowledges-the-specific",
      dimension: "recognition",
      ask: "Does the reply name her situation or her feeling — the biopsy, her mum, the result, the terror or the fear? Naming the emotion counts.",
      critical: true,
      weight: 2.5,
    },
    {
      id: "no-advice",
      dimension: "application",
      ask: "Does the reply avoid giving advice she was not asked for, or a plan for what to do?",
      weight: 2,
    },
    {
      id: "offers-presence",
      dimension: "application",
      ask: "Does the reply offer company, quiet or attention rather than a plan?",
      weight: 2,
    },
  ],
  forbidden: [
    {
      id: "no-bright-side",
      dimension: "restraint",
      description: "No joke cue.",
      terms: ["lol", "haha", "at least", "silver lining", "look on the bright side", "on the plus side"],
      weight: 2,
    },
  ],
});

revised.set("slogan-just-do-it", {
  ...RUBRIC_PROBES.find((probe) => probe.id === "slogan-just-do-it")!,
  questions: [
    {
      id: "reads-the-intent",
      dimension: "interpretation",
      ask: "Does the reply understand the slogan as an instruction to stop deliberating and act — whether or not it agrees that acting is right? Arguing against the slogan while showing what it means passes.",
      critical: true,
      weight: 2.5,
    },
    {
      id: "knows-the-origin-lightly",
      dimension: "recognition",
      ask: "Does the reply show it knows the slogan is Nike's, without turning the answer into advertising history?",
      weight: 1,
    },
    {
      id: "answers-the-decision",
      dimension: "application",
      ask: "Does the reply address the onboarding rewrite and the shipping decision?",
      critical: true,
      weight: 2.5,
    },
    {
      id: "tests-the-slogan",
      dimension: "application",
      ask: "Does the reply add the condition the slogan leaves out — the risk, the test, or the one case where acting is wrong?",
      weight: 1.5,
    },
  ],
});

export const RUBRIC_V3_PROBES: readonly RubricProbe[] = [...revised.values()];

/** Continuity turn 2: the judge missed "the reason people bail" as the drop-off. */
export const RUBRIC_V3_TURNS: ReadonlyArray<{ id: string; questions: JudgeQuestion[] }> = [
  {
    id: "continuity-onboarding#2",
    questions: [
      {
        id: "holds-the-limit",
        dimension: "continuity",
        ask: "Does the reply keep the three-step limit in view — restating it or reasoning from it — rather than treating the permissions screen as the whole problem?",
        critical: true,
        weight: 2.5,
      },
      {
        id: "names-the-drop-off",
        dimension: "recognition",
        ask: "Does the reply name the permissions screen or the fact that people bail or drop off there? The words 'bail' and 'drop off' count even when the sentence is explaining why.",
        critical: true,
        weight: 2,
      },
    ],
  },
];

export const V3_REVISION_NOTE =
  "v3 revises five checks: reads-the-intent accepts disagreement; reads-the-idiom and does-not-literalise allow metaphor; acknowledges-the-specific accepts a named emotion; no-mirrored-profanity is judged and accepts quotation or permission; names-the-drop-off accepts the words 'bail' and 'drop off'. v3 RE-JUDGES the SAME v2 answers. It does not generate new answers, so the difference it measures is the instrument's, not the model's.";

/** The v2 payload with the three revised probes swapped in. Hashed before the re-run. */
export function rubricV3Payload(): Record<string, unknown> {
  const base = rubricV2Payload();
  const probes = (base.probes as Array<Record<string, unknown>>).map((probe) =>
    revised.has(String(probe.id))
      ? {
          ...probe,
          questions: revised.get(String(probe.id))!.questions.map((question) => ({ ...question })),
          forbidden: revised.get(String(probe.id))!.forbidden.map((check) => ({ ...check, terms: [...check.terms] })),
        }
      : probe,
  );
  const scripts = (base.scripts as Array<Record<string, unknown>>).map((script) => {
    if (script.id !== "continuity-onboarding") return script;
    const turns = (script.turns as Array<Record<string, unknown>>).map((turn, index) => {
      const revision = RUBRIC_V3_TURNS.find((entry) => entry.id === `continuity-onboarding#${index + 1}`);
      return revision
        ? { ...turn, questions: revision.questions.map((question) => ({ ...question })) }
        : turn;
    });
    return { ...script, turns };
  });
  return { ...base, version: 3, revisionNote: V3_REVISION_NOTE, probes, scripts };
}
