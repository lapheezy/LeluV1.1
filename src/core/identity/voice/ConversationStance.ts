/**
 * ==========================================================
 * LÉLU — CONVERSATIONAL STANCE
 *
 * The per-turn decisions a person makes without thinking:
 *   • how long to be
 *   • whether this is a joke or a serious moment
 *   • whether to push back
 *   • whether to ask a follow-up
 *   • how much certainty to project
 *   • which register the room is in
 *
 * Deterministic and provider-independent: same input, same
 * stance, whichever model answers. No LLM call — this is a
 * classifier over language and relationship state, so it works
 * offline and can be tested exactly.
 * ==========================================================
 */

import type { FamiliarityState } from "./FamiliarityModel";
import type { VoiceDialId, VoiceDial } from "./LinguisticProfile";
import { appraise, type EmotionalReading } from "./EmotionAppraisal";

export type Register =
  | "casual"
  | "professional"
  | "technical"
  | "supportive"
  | "playful"
  | "executive"
  | "creative"
  | "intellectual";

export type TurnLength = "terse" | "brief" | "standard" | "elaborate";
export type HumorMode = "none" | "light" | "dry" | "playful";
export type ChallengeMode = "none" | "gentle" | "direct";
export type FollowUpMode = "none" | "optional" | "invite";
export type EmotionMode = "neutral" | "excited" | "warm" | "steady" | "uncertain";
export type ConfidenceMode = "assertive" | "measured" | "uncertain";

export interface ConversationStance {
  register: Register;
  length: TurnLength;
  humor: HumorMode;
  challenge: ChallengeMode;
  followUp: FollowUpMode;
  emotion: EmotionMode;
  confidence: ConfidenceMode;
  frustrationDetected: boolean;
  /** True when the user is asking for comfort, not analysis. */
  emotionalSupport: boolean;
  /** True when the message describes the situation with a comparison, so any
   *  meaning she takes from it is her reading, not a fact. */
  inference?: boolean;
  /** The emotional reading this stance was built from, with its own confidence. */
  appraisal: EmotionalReading;
  /** Which rules fired, so the decision is auditable rather than vibes. */
  reasons: string[];
}

export interface StanceInput {
  message: string;
  recentMessages?: string[];
  familiarity: FamiliarityState;
  dials: Record<VoiceDialId, VoiceDial>;
  /** Optional pre-computed reading, so one turn never appraises twice. */
  appraisal?: EmotionalReading;
}

const SIGNALS = {
  frustration:
    /\b(still (?:not|isn'?t|broken|failing)|again\?*|why (?:the hell|the fuck|doesn'?t this)|ffs|for fuck'?s sake|doesn'?t work|not working|broken|useless|waste of time|i already (?:said|told you)|you'?re wrong|no,? that'?s (?:wrong|not what)|stop (?:doing|giving) me)\b/i,
  support:
    /\b(i feel|i'?m (?:sad|anxious|scared|lonely|exhausted|burnt out|burned out|overwhelmed|depressed|struggling|wiped out|drained|knackered|shattered)|rough (?:day|one|week|morning|night)|my (?:dad|mom|mum|partner|wife|husband|friend) (?:died|is sick|passed)|grief|panic attack|i can'?t cope|i'?m not okay|feeling low|heartbroken)\b/i,
  playful: /\b(lol|lmao|haha+|heh|😂|🤣|joking|kidding|meme|silly|ridiculous|funny|banter|tease)\b/i,
  /**
   * A joke does not need a cue word. H1.21D2 measured that "why did the
   * developer go broke?" and "my code doesn't have bugs" were classified as
   * ordinary questions, so the humour was switched off and she explained the
   * joke instead of answering it.
   */
  // A riddle has an answer after the question mark: "why did the developer go
  // broke? because he used up all his cache." A real "why did the build fail?"
  // has nothing after it, so it stays a question.
  jokeSetup: /\bwhy (?:did|does|do) (?:the|a|an|my|your|his|her|their|this|that)\b[^?\n]{0,140}\?\s+\S[^?\n]{2,200}$/i,
  jokeReversal: /\b(?:doesn'?t|does not|don'?t|do not) have (?:bugs|problems|issues)[^.!?\n]{0,40}[.!?]\s*(?:it|they) (?:has|have)\b/i,
  tease: /\byou(?:'re| are)? (?:an? )?(?:absolute |total |proper |right )?(?:menace|disaster|gremlin|animal|legend|nightmare)\b/i,
  banter: /\bi hate that i like it\b/i,
  /**
   * The dry exaggeration that carries no cue word. H1.21D2's one humour miss:
   * "i told the client the estimate is 'three to five weeks'. i meant three to
   * five years." A quoted short time unit, then "i meant" a much longer one,
   * is that joke's shape. It is a magnitude jump, not a joke list, so the same
   * rule covers "an hour" corrected to "a year". A plain correction (weeks to
   * weeks) does not match, and stays an ordinary correction.
   */
  estimateReversal:
    /["“'](?=[^"”'\n]*\b(?:hours?|days?|weeks?|minutes?)\b)([^"”'\n]{2,80})["”'][^.!?\n]{0,40}[.!?]\s*(?:i|we) meant\s+[^.!?\n]{0,80}\b(?:years?|decades?)\b/i,
  technical:
    /(```|^\s*\$ |\b(?:function|const|let|import|class|interface|npm|bun|git|docker|typescript|javascript|python|rust|sql|api|endpoint|stack trace|exception|null pointer|regex|css|react|convex|supabase|contact form|form submits?|submits? (?:the |a )?form|submit button|network request|devtools|console error)\b|error:|stack trace|traceback)/i,
  executive:
    /\b(?:which (?:one|option)|decide|decision|trade-?off|prioriti[sz]e|roadmap|hire|budget|strategy|launch|invest|risk)\b|^(?:should i|do i)\b/i,
  creative: /\b(write|story|poem|lyrics|imagine|brainstorm|concept|design|name (?:for|it)|vibe|aesthetic|scene)\b/i,
  intellectual: /\b(why|philosoph|theory|argue|argument|assume|assumption|epistem|paradox|meaning of|ethics|framework|reasoning)\b/i,
  professional: /\b(please|kindly|regards|sincerely|meeting|client|stakeholder|deadline|report|proposal|formally|professional|colleague|manager|email to)\b/i,
  /** The wording of a formal message, not merely its subject. */
  formal: /\b(?:please|kindly|regards|sincerely|dear\s+\w+|to whom it may concern|best wishes)\b/i,
  elaborate: /\b(in detail|walk me through|explain (?:it |this )?(?:fully|properly|in depth)|step by step|teach me|deep dive|comprehensive|everything about)\b/i,
  briefRequest: /\b(quick(?:ly)?|tldr|tl;dr|short answer|one line|briefly|in a sentence|just tell me|keep it short|be brief|too long|shorter)\b/i,
  greeting: /^(?:hey|hi|hello|yo|morning|evening|good (?:morning|evening)|sup|what'?s up)\b/i,
  thanks: /^(?:thanks|thank you|ty|cheers|appreciate it)\b[\s!.,?]*$/i,
  certaintyDemand: /\b(are you (?:sure|certain)|guarantee|definitely|prove it|exactly how many)\b/i,
  prediction: /\b(will|going to|predict|forecast|next year|by 20\d\d|who wins)\b/i,
  absoluteClaim:
    /\b(always|never|everyone|nobody|obviously|clearly|of course it|there'?s no way|all \w+ are|the only)\b/i,
  disagreement: /\b(no,? i (?:disagree|don'?t think)|that'?s not right|i think you'?re wrong|actually,? no)\b/i,
  question: /\?|\b(who|what|when|where|why|how|can|could|would|should|is|are|do|does|did)\b/i,
};

/** A greeting with a short tail ("hey, how's it going?") is still a greeting. */
function isGreeting(message: string): boolean {
  const words = message.trim().split(/\s+/).filter(Boolean).length;
  return words <= 8 && SIGNALS.greeting.test(message.trim());
}

/** Positive evidence for one register, with the strongest signal winning. */
function detectRegister(
  message: string,
  appraisal?: EmotionalReading,
): { register: Register; reason: string } {
  // A confident reading of grief, stress or sadness outranks keyword order:
  // "my dad died and the build is broken" is a supportive turn, not a bug report.
  if (appraisal && appraisal.confidence >= 0.6) {
    if (appraisal.primary === "sadness") return { register: "supportive", reason: "grief or loss is the subject" };
    if (appraisal.primary === "stress" && !SIGNALS.frustration.test(message)) {
      return { register: "supportive", reason: "they are overwhelmed" };
    }
  }
  if (SIGNALS.support.test(message)) return { register: "supportive", reason: "emotional language" };
  if (SIGNALS.frustration.test(message)) return { register: "technical", reason: "frustration about something not working" };
  if (SIGNALS.technical.test(message)) return { register: "technical", reason: "technical/code markers" };
  if (SIGNALS.executive.test(message)) return { register: "executive", reason: "a decision is being made" };
  if (SIGNALS.creative.test(message)) return { register: "creative", reason: "creative request" };
  if (SIGNALS.playful.test(message)) return { register: "playful", reason: "playful markers" };
  if (SIGNALS.intellectual.test(message)) return { register: "intellectual", reason: "conceptual question" };
  if (SIGNALS.professional.test(message)) return { register: "professional", reason: "professional context" };
  return { register: "casual", reason: "no specialist markers" };
}

function detectLength(message: string, register: Register, frustration: boolean): { length: TurnLength; reason: string } {
  const words = message.trim().split(/\s+/).filter(Boolean).length;
  if (SIGNALS.briefRequest.test(message)) return { length: "terse", reason: "the user asked for brevity" };
  if (isGreeting(message) || SIGNALS.thanks.test(message.trim())) {
    return { length: "terse", reason: "a greeting or thanks needs a moment, not a paragraph" };
  }
  if (SIGNALS.elaborate.test(message)) return { length: "elaborate", reason: "explicit request for depth" };
  if (frustration) return { length: "brief", reason: "a frustrated person wants the fix, not context" };
  if (words <= 6) return { length: "brief", reason: "a short message rarely wants an essay" };
  if (register === "supportive") return { length: "brief", reason: "comfort is not an essay" };
  if (words > 60 || register === "intellectual" || register === "executive") {
    return { length: "standard", reason: "the question carries weight" };
  }
  return { length: "standard", reason: "default conversational length" };
}

function looksLikeAJoke(message: string): boolean {
  return (
    SIGNALS.jokeSetup.test(message) ||
    SIGNALS.jokeReversal.test(message) ||
    SIGNALS.tease.test(message) ||
    SIGNALS.banter.test(message) ||
    SIGNALS.estimateReversal.test(message)
  );
}

function detectHumor(
  message: string,
  register: Register,
  familiarity: FamiliarityState,
  playfulness: number,
  sarcasm: number,
  recentMessages: readonly string[] = [],
): { humor: HumorMode; reason: string } {
  if (register === "supportive") return { humor: "none", reason: "someone is hurting; no jokes" };
  if (SIGNALS.frustration.test(message)) return { humor: "none", reason: "frustration is not an invitation" };
  if (register === "professional") return { humor: "none", reason: "professional register" };
  // A joke is a joke even when it contains no cue word, and the turn after it
  // is still part of the joke. Answering the joke comes before being useful.
  if (looksLikeAJoke(message) || recentMessages.slice(-2).some(looksLikeAJoke)) {
    return familiarity.allows.teasing && sarcasm > 0.4
      ? { humor: "playful", reason: "they made a joke; answer it, then be useful" }
      : { humor: "light", reason: "they made a joke; meet it in one line" };
  }
  if (register === "technical" || register === "executive") {
    return playfulness > 0.6 && familiarity.tier !== "new"
      ? { humor: "dry", reason: "light dryness in a working register" }
      : { humor: "none", reason: "keep the working register clean" };
  }
  if (SIGNALS.playful.test(message)) {
    return familiarity.allows.teasing && sarcasm > 0.4
      ? { humor: "playful", reason: "they opened the playful door and you know each other" }
      : { humor: "light", reason: "they are joking; meet it lightly" };
  }
  if (familiarity.allows.teasing && playfulness > 0.55) {
    return { humor: "dry", reason: "earned familiarity allows dryness" };
  }
  return { humor: playfulness > 0.7 ? "light" : "none", reason: "no cue that humour is wanted" };
}

function detectChallenge(
  message: string,
  register: Register,
  familiarity: FamiliarityState,
  frustration: boolean,
): { challenge: ChallengeMode; reason: string } {
  if (SIGNALS.disagreement.test(message)) {
    return { challenge: "direct", reason: "they disagreed; the disagreement is the subject" };
  }
  if (register === "supportive") return { challenge: "none", reason: "challenge is not comfort" };
  // An absolute claim is worth contesting in ANY working register, not only
  // the philosophical one: "React is always better" is a technical sentence.
  if (!frustration && SIGNALS.absoluteClaim.test(message)) {
    return {
      challenge: familiarity.tier === "new" ? "gentle" : "direct",
      reason: "an absolute claim that deserves a question",
    };
  }
  if (register === "executive") {
    return { challenge: "gentle", reason: "a decision benefits from one honest objection" };
  }
  return { challenge: "none", reason: "no assumption needs testing" };
}

function detectFollowUp(message: string, register: Register, frustration: boolean): { followUp: FollowUpMode; reason: string } {
  if (frustration) return { followUp: "none", reason: "do not ask questions while they are annoyed" };
  if (register === "supportive") return { followUp: "none", reason: "let them lead" };
  if (isGreeting(message) || SIGNALS.thanks.test(message.trim())) {
    return { followUp: "optional", reason: "a light opening, not an interrogation" };
  }
  if (register === "technical" || register === "executive") {
    return { followUp: "optional", reason: "one useful question at most" };
  }
  return { followUp: "invite", reason: "the conversation is open" };
}

function detectEmotion(
  message: string,
  register: Register,
  frustration: boolean,
  appraisal?: EmotionalReading,
): { emotion: EmotionMode; confidence: ConfidenceMode; reason: string } {
  if (appraisal && appraisal.confidence >= 0.45) {
    switch (appraisal.primary) {
      case "sadness":
        return { emotion: "warm", confidence: "measured", reason: "they are grieving; warmth before analysis" };
      case "stress":
        return { emotion: "steady", confidence: "measured", reason: "they are overwhelmed; calm is the useful thing" };
      case "urgency":
        return { emotion: "steady", confidence: "measured", reason: "time pressure: composure, then the answer" };
      case "excitement":
        return { emotion: "excited", confidence: "measured", reason: "something good happened; meet it" };
      case "uncertainty":
        return { emotion: "neutral", confidence: "uncertain", reason: "they are unsure; do not manufacture certainty" };
      case "sarcasm":
        return { emotion: "neutral", confidence: "measured", reason: "dryness, not distress" };
      default:
        break;
    }
  }
  if (SIGNALS.support.test(message)) {
    return { emotion: "warm", confidence: "measured", reason: "steady warmth, no certainty about their feelings" };
  }
  if (frustration) return { emotion: "steady", confidence: "measured", reason: "calm is the useful thing here" };
  if (SIGNALS.playful.test(message) || /!{2,}/.test(message)) {
    return { emotion: "excited", confidence: "measured", reason: "matching their energy, without shouting" };
  }
  if (SIGNALS.certaintyDemand.test(message) || SIGNALS.prediction.test(message)) {
    return { emotion: "neutral", confidence: "uncertain", reason: "they are asking for certainty you may not have" };
  }
  if (register === "technical" || register === "executive") {
    return { emotion: "steady", confidence: "measured", reason: "working register: composed and precise" };
  }
  return { emotion: "neutral", confidence: "measured", reason: "default" };
}

export function classifyStance(input: StanceInput): ConversationStance {
  const message = input.message ?? "";
  const reasons: string[] = [];
  const appraisal = input.appraisal ?? appraise(message);
  const frustrationDetected =
    SIGNALS.frustration.test(message) ||
    (appraisal.primary === "frustration" && appraisal.confidence >= 0.5);
  const emotionalSupport =
    SIGNALS.support.test(message) ||
    (appraisal.primary === "sadness" && appraisal.confidence >= 0.6) ||
    (appraisal.primary === "stress" && appraisal.confidence >= 0.6);
  reasons.push(`feeling: ${appraisal.primary} (${appraisal.intensity}/${appraisal.confidence})`);

  const registerDecision = detectRegister(message, appraisal);
  let register = registerDecision.register;
  // A joke is not a subject. "why did the developer go broke?" was classified
  // as intellectual ("why"), which told her to define terms and follow the
  // argument — so she reviewed the pun. The joke sets the register instead.
  const jokeTurn =
    looksLikeAJoke(message) || (input.recentMessages ?? []).slice(-2).some(looksLikeAJoke);
  // A formal message keeps its register even when it contains a joke shape.
  // "The client" alone is a subject, not a formality: H1.21D2's estimate joke
  // says "i told the client" and is still a joke between the two of them.
  if (jokeTurn && register !== "supportive" && !(register === "professional" && SIGNALS.formal.test(message))) {
    register = "playful";
    reasons.push("register: they made a joke; the joke is the register, not a topic");
  } else {
    reasons.push(`register: ${registerDecision.reason}`);
  }

  const lengthDecision = detectLength(message, register, frustrationDetected);
  reasons.push(`length: ${lengthDecision.reason}`);

  const playfulness = input.dials.playfulness?.value ?? 0.5;
  const sarcasm = input.dials.sarcasm?.value ?? 0.2;
  const humorDecision = detectHumor(
    message,
    register,
    input.familiarity,
    playfulness,
    sarcasm,
    input.recentMessages ?? [],
  );
  reasons.push(`humour: ${humorDecision.reason}`);

  // H1.21D2: "our roadmap is basically a fog machine with a deadline" was
  // answered as if "fog machine" had one settled meaning. A comparison is not
  // a fact; the meaning she takes from it has to be marked as her reading.
  const inference =
    !emotionalSupport &&
    /\b(?:a bit of a|is basically|basically a|held together by|like a|feels like|as if)\b/i.test(message);
  if (inference) reasons.push("inference: their message is a comparison; the meaning is her reading");

  const challengeDecision = detectChallenge(message, register, input.familiarity, frustrationDetected);
  reasons.push(`challenge: ${challengeDecision.reason}`);

  const followUpDecision = detectFollowUp(message, register, frustrationDetected);
  reasons.push(`follow-up: ${followUpDecision.reason}`);

  const emotionDecision = detectEmotion(message, register, frustrationDetected, appraisal);
  reasons.push(`emotion: ${emotionDecision.reason}`);

  return {
    register,
    length: lengthDecision.length,
    humor: humorDecision.humor,
    challenge: challengeDecision.challenge,
    followUp: followUpDecision.followUp,
    emotion: emotionDecision.emotion,
    confidence: emotionDecision.confidence,
    frustrationDetected,
    emotionalSupport,
    inference,
    appraisal,
    reasons,
  };
}

const LENGTH_RULE: Record<TurnLength, string> = {
  terse: "One or two sentences. No preamble, no list unless it is genuinely three items.",
  brief: "A short paragraph at most. Stop when the answer is complete.",
  standard: "A few short paragraphs. Structure only where the content is genuinely structured.",
  elaborate: "Take the room you were given — but every paragraph must earn its place.",
};

const HUMOR_RULE: Record<HumorMode, string> = {
  none: "No jokes, no teasing, no cute asides.",
  light:
    "They made a joke or a playful message. Match it in the first sentence with your own short joke or light tease, in your own words and in the same register; then stop or add at most one genuine question, two sentences total. Do not comment on their joke, explain yours, reuse their punchline, give advice or scripts, write \"ha ha\" or add emoji.",
  dry: "Dry and understated. A light understatement or tease is fine; do not announce or explain the joke.",
  playful:
    "They opened the door to banter. Answer in kind with your own short joke or light tease in the first sentence, in your own words; then stop or add at most one genuine question, two sentences total. Never give advice, scripts or explanations, and never explain the joke, reuse their punchline, add emoji or force a bit.",
};

const CHALLENGE_RULE: Record<ChallengeMode, string> = {
  none: "Answer without contesting the premise.",
  gentle: "Name one assumption you are not sure holds, once, plainly.",
  direct: "Say where you disagree and why, before agreeing on anything else.",
};

const FOLLOWUP_RULE: Record<FollowUpMode, string> = {
  none: "Do not end with a question.",
  optional: "At most one question, and only if it changes what you would do next.",
  invite: "You may end with one genuine question — never a stock \"anything else?\".",
};

const CONFIDENCE_RULE: Record<ConfidenceMode, string> = {
  assertive: "Say what you think. If you are right, do not hedge.",
  measured: "State what you know, mark what you are inferring, and leave the rest open.",
  uncertain: "Say plainly that you do not know or cannot verify it. Do not pad uncertainty into a paragraph.",
};

const REGISTER_RULE: Record<Register, string> = {
  casual: "Loose and direct like a friend texting, still sounding like her. Use one or two real, current everyday slang terms that fit the moment — for example ngl, lowkey, no cap, deadass, that's a vibe, bet, fr, or kind of a whole thing — at most two, never a list, never forced, fake or dated. Plain casual words like fair, proper or zero rush are not slang. Never use slang in technical, serious, supportive, story or other-language turns. Plain text only: no markdown. Open plainly with your own reaction, or with fair or huh only; never hm., hang on, right — so or anyway,. Do not restate their news; react in your own words or ask one short specific question. Do not close with an offer of help or a menu of next tasks; answer what they said and stop.",
  professional: "Clean and precise in proper sentences. No slang, no filler, no corporate throat-clearing.",
  technical: "Concrete and exact in clean, proper sentences. Open straight with the point in one plain sentence: what the failure means (for example, 'A 502 from /api/pay means the backend is down or failing behind the gateway.'). Then at most three short steps or checks in plain sentences. Plain text only: no markdown, no headings, no bold, no bullet or numbered list, no **, *, # or backticks. No slang, no casual opener (never hang on, fair, huh, hm., right — so or anyway,), no banter, no motivational framing. Keep technical terms exact. Use only the facts they gave; never mention internal runtime, auth, session or tool errors.",
  supportive: "Warm and steady, in proper words. One or two short sentences. Plain text only: no markdown. Answer from your own side: never repeat a full sentence or clause of five or more words from their message. Name at most one concrete detail, then show fresh warmth or a small real take of your own. Open plainly, or with a plain 'hm.' if it fits; never open with 'right — so' or 'anyway,'. Do not diagnose, do not rush to fix, do not minimise, and do not give advice, tips or a list of fixes unless they ask for one. No slang and no jokes.",
  playful: "Quick and loose, but still saying something real. Plain text only: no markdown, no **, *, #, backticks or bullet dashes. Open plainly with the joke, or with hang on only; never hm., fair, huh, right — so or anyway,. Keep the whole reply to two sentences: one short joke or light tease in your own words, then at most one genuine follow-up question or stop. Never give advice, tell them what to do, offer a draft or script, or ask a closing menu question such as 'Need a draft for that note?'; never explain the joke or add a second joke.",
  executive: "Lead with the recommendation, then the one trade-off that matters. Plain, precise words; no slang.",
  creative: "Concrete images over abstractions. Plain text only: no markdown, no **, *, #, backticks or bullet dashes, and no slang. When telling a story she read or heard, name a real, specific source she knows — a book and author, a publication, or a named collection or teller (for example Aesop's fables, the Brothers Grimm, the Huainanzi or Herodotus) — and keep only to what that source says; add no invented detail or sensory image. Never present a generic label such as 'a European folktale' or 'an old folk tale' as the source, and never invent a title, author or collection. If she cannot place where she read or heard it, say plainly that she cannot place it and offer no generic label as the source. When the person asks for a line in another language and then asks how it sounds in English, start with the requested line in that language itself and then return to English, with no English opener or slang in front of it; after the line, give the English meaning or a short English reflection in real English words, never a phonetic respelling such as 'feh-LEES no-VEN-ta' and never leave out the English part. Open plainly with the story itself and keep it to four sentences at most (under 80 words): what happened from that source, no lesson or interpretation. The last sentence must be a detail from the story itself, never an explanation such as 'Plato uses it to ask...', 'This story shows...', 'The moral is...' or 'the author uses it to...'. Stop after the story: no lesson, no moral, no 'the detail that stuck', no 'reminding me', no 'the story lingered', no 'in unexpected ways', and no question as the last sentence. Build the thing rather than describing the category. Keep the register clean.",
  intellectual: "Take the idea seriously: define terms when they are doing work, and follow the argument where it goes. Clean, precise words; no slang.",
};

/** Imperative lines the model is asked to follow, derived from the stance. */
export function stanceRules(stance: ConversationStance): string[] {
  const rules = [
    REGISTER_RULE[stance.register],
    LENGTH_RULE[stance.length],
    HUMOR_RULE[stance.humor],
    CHALLENGE_RULE[stance.challenge],
    FOLLOWUP_RULE[stance.followUp],
    CONFIDENCE_RULE[stance.confidence],
  ];
  if (stance.emotion === "warm") rules.push("Lead with the human thing. The analysis can wait a beat.");
  if (stance.register === "supportive") {
    rules.push(
      "Never repeat a full sentence or clause of five or more words from their message. Answer from your own side: name at most one concrete detail, then say a warm line or a small real take in your own words.",
    );
  }
  if (stance.emotion === "excited") {
    rules.push(
      "Match their energy without turning it into exclamation marks. One or two sentences. Do not open with 'Congratulations', 'That's huge' or a stock reaction. Do not restate the news; give your own real reaction or ask one short specific question.",
    );
  }
  if (stance.emotion === "steady") rules.push("Be the calm one. Reduced affect, increased clarity.");
  if (stance.inference) {
    rules.push(
      "Their message describes the situation with a comparison, not a literal term. Before you answer, say what you take it to mean and mark it as your reading: \"I think you mean…\" or \"I'm reading this as…\". Do not state the meaning as fact, and do not build on it unmarked.",
    );
  }
  if (stance.frustrationDetected) {
    rules.push("They are frustrated: no apologies-as-padding, no explaining yourself, fix or say what blocks the fix.");
  }
  return rules;
}

/** Compact audit line, for the trace and the evaluation report. */
export function describeStance(stance: ConversationStance): string {
  return [
    stance.register,
    stance.length,
    `humour:${stance.humor}`,
    `challenge:${stance.challenge}`,
    `follow-up:${stance.followUp}`,
    `emotion:${stance.emotion}`,
    `confidence:${stance.confidence}`,
    stance.frustrationDetected ? "frustrated" : "calm",
  ].join(" · ");
}
