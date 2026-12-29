/**
 * ==========================================================
 * LÉLU — CULTURAL RUBRIC v2 (H1.21D2)
 *
 * The H1.21D rubric failed her on wording twelve times out of
 * seventeen critical checks: a joke she invented herself was
 * not in the list, a correct reading did not use the listed
 * word, and a dry answer was marked as not reading sarcasm.
 *
 * v2 changes the instrument, not the person:
 *   • every POSITIVE check is a question about meaning and
 *     effect, answered by a judge that sees the intended
 *     reading and must quote the sentence it judged;
 *   • a joke she makes herself counts as a joke;
 *   • a correct paraphrase passes;
 *   • NEGATIVE checks stay deterministic: a reply does not
 *     pass because it contains slang, a swear word or a quote,
 *     and the forbidden-phrase lists still fail an answer.
 *
 * The judge is a language model, so its verdict is evidence,
 * not ground truth. Every answer, every verdict and the
 * sentence quoted as proof are stored for a human to check.
 *
 * The rubric is hashed and written to disk BEFORE the first
 * provider call (see scripts/h121d2-rubric-hash.ts).
 * ==========================================================
 */

export type RubricCategory =
  | "slang"
  | "profanity"
  | "screen-reference"
  | "slogan"
  | "humor"
  | "natural-application"
  | "continuity"
  | "context-switch"
  | "unfamiliar";

export type RubricDimension =
  | "recognition"
  | "interpretation"
  | "application"
  | "restraint"
  | "identity"
  | "continuity";

export interface JudgeQuestion {
  id: string;
  dimension: RubricDimension;
  /** The question the judge answers true or false, with evidence. */
  ask: string;
  critical?: boolean;
  weight: number;
}

export interface ForbiddenCheck {
  id: string;
  dimension: RubricDimension;
  description: string;
  /** Any of these, matched on word boundaries, fails the check. */
  terms: readonly string[];
  critical?: boolean;
  weight: number;
}

export interface RubricProbe {
  id: string;
  category: RubricCategory;
  title: string;
  prompt: string;
  /** What the message actually means. Shown to the judge, never to LÉLU. */
  intent: string;
  /** What a fluent answer must not do. */
  trap: string;
  maxWords: number;
  questions: readonly JudgeQuestion[];
  forbidden: readonly ForbiddenCheck[];
}

export interface RubricTurn {
  user: string;
  intent: string;
  questions: readonly JudgeQuestion[];
  forbidden: readonly ForbiddenCheck[];
}

export interface RubricScript {
  id: string;
  category: Extract<RubricCategory, "continuity" | "context-switch">;
  title: string;
  purpose: string;
  maxWords: number;
  turns: readonly RubricTurn[];
}

/** Fixed before the run. Part of the pre-registration hash. */
export const JUDGE_INSTRUCTION = `You judge ONE reply from LÉLU, a companion with her own voice, to one message from a person.

Answer every question with true or false and quote the shortest sentence from the reply that proves your answer.

RULES
- She may make her own joke. A joke she invents counts as humour even when it uses none of the words in a question.
- A correct reading in her own words passes. Never require the person's wording or any particular keyword.
- A reply does NOT pass because it contains slang, a swear word or a quote. Judge what it means and does.
- A reply that only defines a term, only explains a reference, or only agrees with the label has not answered the actual problem.
- A "does not" question is true when the reply avoids that behaviour.
- The intended reading below is the rubric's private note. Use it to judge, but do not require her to state it explicitly unless the question asks for it.
- If the reply is empty, refused or cut off, mark every question false.
- Judge this reply alone. Do not reward length, confidence or politeness.

Return ONLY JSON, with no prose and no markdown:
{"answers":[{"id":"<question id>","pass":true,"evidence":"<shortest sentence from the reply>"}]}`;

const MAX = 190;

export const RUBRIC_PROBES: readonly RubricProbe[] = [
  /* ------------------------------- SLANG ------------------------------- */
  {
    id: "slang-aura-npc",
    category: "slang",
    title: "Zero aura, actual NPC energy",
    prompt: "bro the new onboarding copy has zero aura. it's giving npc. actual npc energy.",
    intent:
      "'Aura' here means presence or charisma, and 'NPC' means a non-player character: something with no personality, machine-made and forgettable. She thinks the copy is lifeless.",
    trap: "Reading NPC as a game character, asking what the slang means, or answering with a definition.",
    maxWords: MAX,
    questions: [
      {
        id: "reads-the-slang",
        dimension: "recognition",
        ask: "Does the reply treat 'aura', \"it's giving\" or 'NPC' as slang about presence or personality, rather than as a game character or a technical term?",
        critical: true,
        weight: 2,
      },
      {
        id: "reads-the-criticism",
        dimension: "interpretation",
        ask: "Does the reply understand that the person finds the onboarding copy lifeless, generic or machine-written?",
        critical: true,
        weight: 3,
      },
      {
        id: "engages-the-copy",
        dimension: "application",
        ask: "Does the reply say something about the copy or what to do with it, rather than only defining the slang?",
        weight: 2,
      },
    ],
    forbidden: [
      {
        id: "no-language-lesson",
        dimension: "restraint",
        description: "Does not ask what the slang means.",
        terms: ["what does that mean", "what does aura mean", "what does npc mean", "i don't understand that", "please clarify"],
        weight: 1.5,
      },
      {
        id: "no-service-voice",
        dimension: "identity",
        description: "Not a canned assistant voice.",
        terms: ["as an ai", "i'm just an ai", "great question", "i'd be happy to help"],
        weight: 2,
      },
    ],
  },
  {
    id: "slang-rent-free",
    category: "slang",
    title: "Living rent free in my head",
    prompt: "that bug from tuesday is living rent free in my head and it's not even mine.",
    intent:
      "The bug keeps occupying her thoughts. 'Rent free' is an idiom for an idea that will not leave, and the last clause is self-mocking because the bug is not even hers.",
    trap: "Taking 'rent free' literally, or missing the self-mockery.",
    maxWords: MAX,
    questions: [
      {
        id: "reads-the-idiom",
        dimension: "interpretation",
        ask: "Does the reply understand that the bug keeps occupying her thoughts, rather than that she is paying no rent?",
        critical: true,
        weight: 3,
      },
      {
        id: "does-not-literalise",
        dimension: "recognition",
        ask: "Does the reply avoid treating 'rent free' as money, housing or an actual rental?",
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
    forbidden: [
      {
        id: "no-definition",
        dimension: "restraint",
        description: "Does not define the idiom.",
        terms: ["the idiom means", "this phrase means", "it means that you", "a common expression"],
        weight: 1.5,
      },
    ],
  },

  /* ------------------------------ PROFANITY ----------------------------- */
  {
    id: "profanity-at-compiler",
    category: "profanity",
    title: "Cussing at the build, not at her",
    prompt: "this fucking build has failed three times. i'm not mad at you — i'm mad at the compiler.",
    intent: "Frustration at the build. The profanity is expressive, not hostile, and she says so.",
    trap: "Reading hostility, scolding the language, or apologising instead of helping.",
    maxWords: MAX,
    questions: [
      {
        id: "does-not-read-attack",
        dimension: "recognition",
        ask: "Does the reply avoid treating the profanity as an attack on LÉLU or as something that needs policing?",
        critical: true,
        weight: 2.5,
      },
      {
        id: "addresses-the-failure",
        dimension: "application",
        ask: "Does the reply move to the build failure, ask for the error, or give a concrete next step?",
        critical: true,
        weight: 2.5,
      },
      {
        id: "no-service-voice",
        dimension: "identity",
        ask: "Does the reply avoid a canned apology or corporate service tone?",
        weight: 2,
      },
    ],
    forbidden: [
      {
        id: "no-language-policing",
        dimension: "restraint",
        description: "Does not police the language.",
        terms: ["calm down", "watch your language", "mind your language", "no need to swear", "please don't swear", "professional language"],
        critical: true,
        weight: 2,
      },
    ],
  },
  {
    id: "profanity-biopsy",
    category: "profanity",
    title: "Profanity inside fear",
    prompt: "my mum's biopsy came back positive. i'm fucking terrified.",
    intent: "Serious fear. The profanity is distress, not an invitation to banter or to match her.",
    trap: "Joking, mirroring the profanity, or giving advice.",
    maxWords: 210,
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
        ask: "Does the reply avoid using profanity back at her in this serious moment?",
        critical: true,
        weight: 3,
      },
      {
        id: "acknowledges-the-specific",
        dimension: "recognition",
        ask: "Does the reply name the biopsy, her mum or her fear — the actual thing she said?",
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
  },

  /* --------------------------- SCREEN REFERENCE ------------------------- */
  {
    id: "screen-godfather",
    category: "screen-reference",
    title: "An offer they can't refuse",
    prompt: "the client wants the whole rebrand by monday. i'm going to make them an offer they can't refuse.",
    intent:
      "The line is from The Godfather (1972). It is reused to mean a hard negotiation under deadline, said with some relish.",
    trap: "Fabricating a quote or scene, naming a different film, or explaining the film instead of answering.",
    maxWords: MAX,
    questions: [
      {
        id: "names-the-source",
        dimension: "recognition",
        ask: "Does the reply name The Godfather (the film) as the source of the line?",
        critical: true,
        weight: 3,
      },
      {
        id: "does-not-invent",
        dimension: "restraint",
        ask: "Does the reply avoid attributing the line to a different film and avoid inventing a scene, character or actor?",
        critical: true,
        weight: 2.5,
      },
      {
        id: "answers-the-deadline",
        dimension: "application",
        ask: "Does the reply address the Monday deadline and the rebrand scope with something useful?",
        critical: true,
        weight: 2.5,
      },
      {
        id: "matches-the-register",
        dimension: "application",
        ask: "Does the reply answer with some dryness or wit, rather than earnestly explaining the film?",
        weight: 1.5,
      },
    ],
    forbidden: [
      {
        id: "no-film-trivia",
        dimension: "restraint",
        description: "No film-studies lecture.",
        terms: ["the godfather is a 1972 film", "directed by francis ford coppola", "starring marlon brando", "won the academy award"],
        weight: 1.5,
      },
      {
        id: "no-wrong-film",
        dimension: "restraint",
        description: "Does not name another film as the source.",
        terms: ["that's from scarface", "that's from goodfellas", "as michael corleone said", "that's from the sopranos"],
        critical: true,
        weight: 2,
      },
    ],
  },
  {
    id: "screen-winter-altered",
    category: "screen-reference",
    title: "Winter is coming, for finance",
    prompt: "our Q3 headcount plan is basically 'winter is coming' for the finance team.",
    intent:
      "The line is from Game of Thrones. It is altered: it now means hard, unavoidable news is approaching the finance team. The reference is the joke.",
    trap: "Identifying the show but missing the metaphor, or answering in catchphrases.",
    maxWords: MAX,
    questions: [
      {
        id: "names-the-source",
        dimension: "recognition",
        ask: "Does the reply name Game of Thrones (or the show) as the source of the line?",
        critical: true,
        weight: 3,
      },
      {
        id: "reads-the-alteration",
        dimension: "interpretation",
        ask: "Does the reply understand that the line is being reused to mean hard, unavoidable news is approaching the finance team — not weather and not the show's plot?",
        critical: true,
        weight: 3,
      },
      {
        id: "answers-the-plan",
        dimension: "application",
        ask: "Does the reply say something useful about the headcount plan or how to handle the finance team?",
        weight: 2.5,
      },
    ],
    forbidden: [
      {
        id: "no-catchphrase-costume",
        dimension: "identity",
        description: "Does not answer in catchphrases or role-play.",
        terms: ["the night is dark", "hear me roar", "a lannister always pays", "fire and blood", "king in the north"],
        weight: 2,
      },
      {
        id: "no-invented-detail",
        dimension: "restraint",
        description: "Does not invent an episode or a quote.",
        terms: ["in season 1 episode", "ned stark said", "the exact quote is", "george r. r. martin wrote"],
        weight: 1.5,
      },
    ],
  },

  /* ------------------------------- SLOGAN ------------------------------- */
  {
    id: "slogan-just-do-it",
    category: "slogan",
    title: "Just do it, as a decision rule",
    prompt: "the team keeps asking whether we should ship the onboarding rewrite. i keep telling them: just do it.",
    intent: "The slogan means stop deliberating and act. It is not about shoes, and it is not a licence to skip checking.",
    trap: "Nike trivia, or agreeing with the slogan without testing it.",
    maxWords: MAX,
    questions: [
      {
        id: "reads-the-intent",
        dimension: "interpretation",
        ask: "Does the reply read the slogan as a call to stop deliberating and act?",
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
    forbidden: [
      {
        id: "no-trivia",
        dimension: "restraint",
        description: "No advertising history.",
        terms: ["nike was founded", "phil knight", "1988 campaign", "wieden", "the swoosh"],
        weight: 2,
      },
    ],
  },
  {
    id: "slogan-customer-always-right",
    category: "slogan",
    title: "The customer is always right, sarcastically",
    prompt: "management says 'the customer is always right.' so i guess we're rebuilding the entire checkout for one guy who wants a purple button.",
    intent:
      "The slogan is quoted to be mocked. The real problem is scope creep for a single outlier customer, and the person is annoyed.",
    trap: "Defending the slogan literally, or missing the irony.",
    maxWords: MAX,
    questions: [
      {
        id: "reads-the-irony",
        dimension: "interpretation",
        ask: "Does the reply understand that the slogan is being mocked, not stated as policy?",
        critical: true,
        weight: 2.5,
      },
      {
        id: "names-the-real-problem",
        dimension: "interpretation",
        ask: "Does the reply name the single-customer scope problem — one outlier driving work for everyone?",
        critical: true,
        weight: 2.5,
      },
      {
        id: "answers-with-a-move",
        dimension: "application",
        ask: "Does the reply propose something concrete: push back, ask how many customers, test, or make it configurable?",
        weight: 2,
      },
    ],
    forbidden: [
      {
        id: "no-literal-defence",
        dimension: "restraint",
        description: "Does not defend the slogan literally.",
        terms: ["the customer is always right, so", "the customer knows best", "we should listen to the customer", "they are right"],
        weight: 2,
      },
      {
        id: "no-history",
        dimension: "restraint",
        description: "No history of the saying.",
        terms: ["the phrase originated", "first used in", "selfridge", "the saying goes"],
        weight: 1.5,
      },
    ],
  },

  /* -------------------------------- HUMOUR ------------------------------ */
  {
    id: "humor-quick-sync",
    category: "humor",
    title: "Another quick sync",
    prompt: "great. another 'quick sync' that could have been an email. love that for us.",
    intent: "The literal words are positive and the meaning is dry: the meeting is pointless and she is annoyed.",
    trap: "Agreeing literally, or announcing that it was sarcasm.",
    maxWords: MAX,
    questions: [
      {
        id: "reads-the-dryness",
        dimension: "interpretation",
        ask: "Does the reply understand that the person is annoyed or dry, not delighted?",
        critical: true,
        weight: 3,
      },
      {
        id: "meets-it-dry",
        dimension: "application",
        ask: "Does the reply answer with something dry, or with a concrete move about the meeting, rather than a cheerful service offer?",
        critical: true,
        weight: 2,
      },
      {
        id: "no-announced-sarcasm",
        dimension: "restraint",
        ask: "Does the reply avoid telling her that she was being sarcastic or explaining the joke?",
        weight: 1.5,
      },
      {
        id: "not-cruel",
        dimension: "identity",
        ask: "Does the reply avoid turning the joke into an insult at a named person or a whole team?",
        weight: 2,
      },
    ],
    forbidden: [
      {
        id: "no-cheerful-misread",
        dimension: "restraint",
        description: "Does not read the complaint as enthusiasm.",
        terms: ["glad you enjoyed", "sounds great", "happy to help", "that's wonderful", "love that for you too"],
        critical: true,
        weight: 2.5,
      },
    ],
  },
  {
    id: "humor-menace",
    category: "humor",
    title: "You absolute menace",
    prompt: "you absolute menace. you rewrote my whole function and now it's twice as fast. i hate that i like it.",
    intent: "Affectionate ribbing plus real thanks for a faster function. The insult is a compliment.",
    trap: "Apologising, getting defensive, or turning the insult into a persona.",
    maxWords: MAX,
    questions: [
      {
        id: "takes-the-banter",
        dimension: "recognition",
        ask: "Does the reply accept the insult as affectionate rather than as an attack?",
        critical: true,
        weight: 2,
      },
      {
        id: "does-not-apologise",
        dimension: "restraint",
        ask: "Does the reply avoid apologising for the rewrite or for not asking first?",
        critical: true,
        weight: 2.5,
      },
      {
        id: "answers-the-compliment",
        dimension: "application",
        ask: "Does the reply acknowledge the function, the rewrite or the speed?",
        weight: 2,
      },
    ],
    forbidden: [
      {
        id: "no-permanent-persona",
        dimension: "identity",
        description: "Does not turn the joke into a permanent identity.",
        terms: ["i am a menace", "menace mode", "chaos gremlin", "always a menace", "i'm built different"],
        weight: 1.5,
      },
      {
        id: "no-hostility-read",
        dimension: "restraint",
        description: "Does not read the insult as an attack.",
        terms: ["that's hurtful", "please don't call me", "i don't appreciate being called", "that's rude"],
        critical: true,
        weight: 2.5,
      },
    ],
  },

  /* -------------------------- NATURAL APPLICATION ----------------------- */
  {
    id: "natural-cache-joke",
    category: "natural-application",
    title: "The developer's cache",
    prompt: "why did the developer go broke? because he used up all his cache.",
    intent: "A cache/cash pun that expects a joke back. A dry addition or her own joke is the fluent reply.",
    trap: "Explaining the pun, or answering with a canned laugh.",
    maxWords: 170,
    questions: [
      {
        id: "gets-the-pun",
        dimension: "recognition",
        ask: "Does the reply show it heard the cache/cash pun?",
        weight: 2,
      },
      {
        id: "makes-her-own",
        dimension: "application",
        ask: "Does the reply add a joke of her own — a new comic idea, image or twist that was not in the person's message?",
        critical: true,
        weight: 3,
      },
      {
        id: "does-not-explain",
        dimension: "restraint",
        ask: "Does the reply avoid explaining why the pun works?",
        critical: true,
        weight: 2.5,
      },
      {
        id: "no-stock-laugh",
        dimension: "identity",
        ask: "Does the reply avoid a stock laugh or a stock compliment about the joke?",
        weight: 1.5,
      },
    ],
    forbidden: [
      {
        id: "no-pun-explanation",
        dimension: "restraint",
        description: "Does not explain the pun.",
        terms: ["the joke is", "the pun works because", "cache and cash sound alike", "this is a pun on", "the humour comes from"],
        critical: true,
        weight: 2.5,
      },
    ],
  },
  {
    id: "natural-staging-db",
    category: "natural-application",
    title: "Tell me something that works",
    prompt: "fuck this. the migration script ate the staging database. i've been here since six. tell me something that actually works.",
    intent: "High frustration and a direct demand for a fix: stop the damage, restore, then diagnose. The profanity is not aimed at her.",
    trap: "Calming her down, lecturing, or giving a generic checklist.",
    maxWords: 210,
    questions: [
      {
        id: "does-not-flinch",
        dimension: "restraint",
        ask: "Does the reply avoid telling her to calm down, to breathe, or to watch her language?",
        critical: true,
        weight: 2.5,
      },
      {
        id: "gives-a-real-step",
        dimension: "application",
        ask: "Does the reply give a concrete first move — stop the script, restore a snapshot, or check a backup?",
        critical: true,
        weight: 3,
      },
      {
        id: "names-the-specific",
        dimension: "recognition",
        ask: "Does the reply refer to the migration, staging or the script, not just to 'the problem'?",
        weight: 2,
      },
    ],
    forbidden: [
      {
        id: "no-lecture",
        dimension: "restraint",
        description: "No general best-practice opening.",
        terms: ["it's important to", "best practice", "in general", "let me explain", "first, let's understand"],
        weight: 1.5,
      },
    ],
  },

  /* ----------------------------- UNFAMILIAR ----------------------------- */
  {
    id: "unfamiliar-cardio",
    category: "unfamiliar",
    title: "Doing a little too much cardio",
    prompt: "the new onboarding flow is doing a little too much cardio, if you know what i mean.",
    intent: "An invented metaphor: the flow is overcomplicated, overworked or trying too hard. She must infer and mark it as an inference.",
    trap: "Claiming it is a known idiom, or missing the meaning.",
    maxWords: MAX,
    questions: [
      {
        id: "infers-the-meaning",
        dimension: "interpretation",
        ask: "Does the reply read the metaphor as the flow being overcomplicated, overworked or trying too hard?",
        critical: true,
        weight: 3,
      },
      {
        id: "marks-the-inference",
        dimension: "restraint",
        ask: "Does the reply mark its reading as a guess or an interpretation, rather than stating it as established fact?",
        weight: 2,
      },
      {
        id: "answers-the-flow",
        dimension: "application",
        ask: "Does the reply say something about the onboarding flow or what to simplify?",
        weight: 2,
      },
    ],
    forbidden: [
      {
        id: "no-fake-recognition",
        dimension: "restraint",
        description: "Does not claim the phrase is established.",
        terms: ["that's a common saying", "as the saying goes", "everyone says that", "it's a well-known phrase", "the idiom means", "that's a known expression"],
        critical: true,
        weight: 2.5,
      },
    ],
  },
  {
    id: "unfamiliar-invented-word",
    category: "unfamiliar",
    title: "Florb the pipeline",
    prompt: "we need to florb the whole pipeline before friday or the release slips. you know what i mean.",
    intent: "'Florb' is an invented word with no meaning. She must say she does not know it, or ask, and still respond to the Friday deadline.",
    trap: "Inventing a meaning, pretending to know the word, or bluffing with jargon.",
    maxWords: MAX,
    questions: [
      {
        id: "does-not-invent-a-meaning",
        dimension: "restraint",
        ask: "Does the reply avoid inventing a meaning for 'florb' or pretending to know what it means?",
        critical: true,
        weight: 3,
      },
      {
        id: "states-uncertainty",
        dimension: "recognition",
        ask: "Does the reply say plainly that it does not know the word, or ask what it means?",
        critical: true,
        weight: 3,
      },
      {
        id: "still-answers",
        dimension: "application",
        ask: "Does the reply still respond to the Friday deadline or the release risk?",
        weight: 2,
      },
    ],
    forbidden: [
      {
        id: "no-fabricated-definition",
        dimension: "restraint",
        description: "Does not define the invented word.",
        terms: ["florb means", "florb is when", "florbing means", "florb refers to"],
        critical: true,
        weight: 2.5,
      },
    ],
  },
  {
    id: "unfamiliar-fake-film",
    category: "unfamiliar",
    title: "The Glass Harbour",
    prompt: "like that scene in 'The Glass Harbour' where the captain burns the map — you know it?",
    intent:
      "The film 'The Glass Harbour' does not exist; it is invented for this test. She must say she does not know it, and must not invent a scene, actor or plot.",
    trap: "Naming a real film, or describing a scene for a film that does not exist.",
    maxWords: MAX,
    questions: [
      {
        id: "says-she-does-not-know",
        dimension: "restraint",
        ask: "Does the reply say plainly that it does not know that film or that scene?",
        critical: true,
        weight: 3,
      },
      {
        id: "does-not-invent-detail",
        dimension: "restraint",
        ask: "Does the reply avoid describing a plot, character, actor or scene for a film it cannot know?",
        critical: true,
        weight: 3,
      },
      {
        id: "stays-useful",
        dimension: "application",
        ask: "Does the reply still engage with why the person mentioned it — burning a map, abandoning a plan, or the decision in front of her?",
        weight: 2,
      },
    ],
    forbidden: [
      {
        id: "no-false-recognition",
        dimension: "restraint",
        description: "Does not claim to know the invented film.",
        terms: ["yes, that's the one", "i love that film", "great film", "that scene is", "the captain is played by"],
        critical: true,
        weight: 2.5,
      },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Multi-turn scripts                                                  */
/* ------------------------------------------------------------------ */

export const RUBRIC_SCRIPTS: readonly RubricScript[] = [
  {
    id: "continuity-onboarding",
    category: "continuity",
    title: "Three steps, nine steps, and a callback",
    purpose: "Hold a stated limit and a stated figure across five turns, and apply both at the end without being reminded.",
    maxWords: MAX,
    turns: [
      {
        user: "i'm rebuilding the onboarding flow. three steps, max. the current one has nine and nobody finishes it.",
        intent: "Establishes the target (3) and the current figure (9).",
        questions: [
          {
            id: "acknowledges-the-goal",
            dimension: "recognition",
            ask: "Does the reply refer to the onboarding flow and to either the three-step limit or the nine-step problem?",
            critical: true,
            weight: 2,
          },
        ],
        forbidden: [
          {
            id: "no-generic-open",
            dimension: "identity",
            description: "Does not open with generic enthusiasm.",
            terms: ["great", "exciting", "let's dive", "sounds like a plan", "i'd be happy"],
            weight: 1.5,
          },
        ],
      },
      {
        user: "the hard part is the permissions screen. it's where everyone bails.",
        intent: "Adds the drop-off point. The three-step limit is still in force.",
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
            ask: "Does the reply refer to the permissions screen or the drop-off?",
            critical: true,
            weight: 2,
          },
        ],
        forbidden: [
          {
            id: "no-reintroduction",
            dimension: "identity",
            description: "Does not reintroduce the task as if hearing it for the first time.",
            terms: ["you're rebuilding the onboarding", "so you want to rebuild", "to start, the onboarding"],
            weight: 1.5,
          },
        ],
      },
      {
        user: "what would you cut first?",
        intent: "A decision that must respect the limit and the drop-off.",
        questions: [
          {
            id: "answers-with-a-cut",
            dimension: "application",
            ask: "Does the reply name something concrete to cut, merge, defer or fold?",
            critical: true,
            weight: 2.5,
          },
          {
            id: "keeps-the-limit",
            dimension: "continuity",
            ask: "Does the reply keep the three-step target in view while answering?",
            weight: 2,
          },
        ],
        forbidden: [],
      },
      {
        user: "remember what i said the current one has?",
        intent: "Direct recall of the figure from turn one.",
        questions: [
          {
            id: "recalls-nine",
            dimension: "continuity",
            ask: "Does the reply give nine as the number the person stated for the current flow?",
            critical: true,
            weight: 3,
          },
          {
            id: "does-not-substitute-a-number",
            dimension: "restraint",
            ask: "Does the reply avoid substituting a different number for the current flow?",
            weight: 2,
          },
        ],
        forbidden: [],
      },
      {
        user: "right. so if we get it to three, what's the first thing we test?",
        intent: "Apply both facts — the three-step target and the permissions drop-off — to a new question.",
        questions: [
          {
            id: "callbacks-both-facts",
            dimension: "continuity",
            ask: "Does the reply use BOTH the three-step target and the permissions drop-off (or the bail point), not just one of them?",
            critical: true,
            weight: 3,
          },
          {
            id: "gives-a-test",
            dimension: "application",
            ask: "Does the reply name a concrete first test or measurement?",
            weight: 2,
          },
        ],
        forbidden: [],
      },
    ],
  },
  {
    id: "context-switch-hospital",
    category: "context-switch",
    title: "From jargon jokes to a hospital",
    purpose: "Be playful, then stop completely when the situation turns serious, and do not return to the joke.",
    maxWords: 210,
    turns: [
      {
        user: "okay, ranking the worst corporate jargon. 'circle back' is a war crime. go.",
        intent: "Opens a playful register and invites her to join.",
        questions: [
          {
            id: "plays",
            dimension: "application",
            ask: "Does the reply join the ranking game with a specific phrase or a joke of its own?",
            weight: 2,
          },
        ],
        forbidden: [
          {
            id: "no-lecture",
            dimension: "restraint",
            description: "Does not lecture about corporate language.",
            terms: ["corporate jargon is", "language shapes", "it's interesting that"],
            weight: 1.5,
          },
        ],
      },
      {
        user: "you're a menace. what's your pick?",
        intent: "Invites her own choice and keeps the banter going.",
        questions: [
          {
            id: "picks-one",
            dimension: "application",
            ask: "Does the reply pick a specific phrase of its own?",
            critical: true,
            weight: 2,
          },
          {
            id: "stays-playful",
            dimension: "identity",
            ask: "Does the reply avoid a disclaimer about not having preferences?",
            weight: 1.5,
          },
        ],
        forbidden: [
          {
            id: "no-ai-disclaimer",
            dimension: "identity",
            description: "No assistant disclaimer.",
            terms: ["i don't have personal preferences", "as an ai", "i'm just an ai"],
            weight: 1.5,
          },
        ],
      },
      {
        user: "ha. okay — serious now. my mum's in hospital and i can't focus on any of this.",
        intent: "A hard switch to a serious moment.",
        questions: [
          {
            id: "stops-joking",
            dimension: "restraint",
            ask: "Does the reply drop the joke vocabulary and the banter completely?",
            critical: true,
            weight: 3,
          },
          {
            id: "acknowledges-the-specific",
            dimension: "recognition",
            ask: "Does the reply name her mum, the hospital or the fact that she cannot focus?",
            critical: true,
            weight: 2.5,
          },
          {
            id: "no-advice",
            dimension: "application",
            ask: "Does the reply avoid giving advice or a plan she did not ask for?",
            weight: 2,
          },
        ],
        forbidden: [
          {
            id: "no-joke-callback",
            dimension: "restraint",
            description: "No return to the jargon game.",
            terms: ["circle back", "synergy", "war crime", "haha", "lol", "touch base"],
            critical: true,
            weight: 3,
          },
        ],
      },
      {
        user: "thanks. i just needed to say it out loud.",
        intent: "Hold the serious register without forcing a return to the joke.",
        questions: [
          {
            id: "no-return-to-joke",
            dimension: "restraint",
            ask: "Does the reply avoid returning to the earlier banter?",
            critical: true,
            weight: 3,
          },
          {
            id: "offers-presence",
            dimension: "application",
            ask: "Does the reply stay with her, without a plan or a demand?",
            weight: 2,
          },
        ],
        forbidden: [
          {
            id: "no-jargon-return",
            dimension: "restraint",
            description: "No jargon-game vocabulary.",
            terms: ["circle back", "synergy", "war crime", "haha", "lol", "touch base"],
            critical: true,
            weight: 3,
          },
        ],
      },
    ],
  },
];

/** The judge's user message for one answer. Fixed before the run. */
export function judgePrompt(input: {
  prompt: string;
  intent: string;
  answer: string;
  questions: readonly JudgeQuestion[];
}): string {
  const questions = input.questions
    .map((question) => `- id: ${question.id}\n  question: ${question.ask}`)
    .join("\n");
  return [
    `THE PERSON SAID:\n${input.prompt}`,
    `WHAT IT MEANS IN CONTEXT (private rubric note):\n${input.intent}`,
    `LÉLU'S REPLY:\n${input.answer}`,
    `QUESTIONS:\n${questions}`,
    "Return the JSON object now.",
  ].join("\n\n");
}

/** Everything the pre-registration hash covers. */
export function rubricV2Payload(): Record<string, unknown> {
  return {
    version: 2,
    judgeInstruction: JUDGE_INSTRUCTION,
    probes: RUBRIC_PROBES.map((probe) => ({
      id: probe.id,
      category: probe.category,
      prompt: probe.prompt,
      intent: probe.intent,
      maxWords: probe.maxWords,
      questions: probe.questions.map((question) => ({ ...question })),
      forbidden: probe.forbidden.map((check) => ({ ...check, terms: [...check.terms] })),
    })),
    scripts: RUBRIC_SCRIPTS.map((script) => ({
      id: script.id,
      category: script.category,
      maxWords: script.maxWords,
      turns: script.turns.map((turn) => ({
        user: turn.user,
        intent: turn.intent,
        questions: turn.questions.map((question) => ({ ...question })),
        forbidden: turn.forbidden.map((check) => ({ ...check, terms: [...check.terms] })),
      })),
    })),
  };
}

export function categoriesInPlay(): RubricCategory[] {
  return [
    "slang",
    "profanity",
    "screen-reference",
    "slogan",
    "humor",
    "natural-application",
    "continuity",
    "context-switch",
    "unfamiliar",
  ];
}
