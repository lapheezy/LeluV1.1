/**
 * ==========================================================
 * LÉLU — CHECKS ON ONE REPLY, AND ONE REGENERATION
 *
 * A rule in the directive is not a check. The constraint test
 * measured that: the rule asked for the limit in the first two
 * sentences, and the model still dropped it on half the turns.
 *
 * This module adds the missing step. A reply is tested against
 * the stated limit (or against the joke it is answering). If it
 * fails, ONE reply is generated again with the failure named.
 * The first reply is kept, so the change is visible.
 *
 * Deterministic, no model call in the check itself: a number and
 * a unit must appear in the first two sentences, and a first
 * sentence that opens with advice, a summary or a review of the
 * joke is a miss. The regeneration uses the caller's generator.
 * ==========================================================
 */

const NUMBER_WORDS: Record<string, string[]> = {
  "1": ["1", "one"],
  "2": ["2", "two"],
  "3": ["3", "three"],
  "4": ["4", "four"],
  "5": ["5", "five"],
  "6": ["6", "six"],
  "7": ["7", "seven"],
  "8": ["8", "eight"],
  "9": ["9", "nine"],
  "10": ["10", "ten"],
  "11": ["11", "eleven"],
  "12": ["12", "twelve"],
  "14": ["14", "fourteen"],
  "20": ["20", "twenty"],
  "30": ["30", "thirty"],
  "45": ["45", "forty-five"],
  "60": ["60", "sixty"],
  "90": ["90", "ninety"],
};

const WORD_NUMBERS: Record<string, string> = Object.fromEntries(
  Object.entries(NUMBER_WORDS).flatMap(([digit, words]) => words.map((word) => [word, digit])),
);

export interface ReplyVerdict {
  pass: boolean;
  reason: string;
}

/** Sentences, cheaply: a full stop, question mark or newline ends one. */
export function firstSentences(answer: string, count = 2): string[] {
  const cleaned = answer.replace(/\s+/g, " ").trim();
  const parts = cleaned.match(/[^.!?]+[.!?]?/g) ?? [cleaned];
  return parts.map((part) => part.trim()).filter(Boolean).slice(0, count);
}

/**
 * The LIMIT value from a constraint block (`constraintBlock` output).
 *
 * The block is this conversation's record; the last LIMIT line is the one the
 * directive carries, so it is the one a reply is tested against. `null` means
 * the conversation stated no limit and there is nothing to check.
 */
export function limitFromConstraintBlock(block: string): string | null {
  const values = [...block.matchAll(/^- LIMIT: (\d+ [a-z-]+)/gm)].map((match) => match[1]!);
  return values.length > 0 ? values[values.length - 1]! : null;
}

/** Split a stated limit such as "4 screens" or "three steps" into number and unit. */
export function parseLimit(limit: string): { numbers: string[]; unit: string } | null {
  const match = limit.trim().match(/^(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen|twenty|thirty|forty-five|sixty|ninety)\s+(.+)$/i);
  if (!match) return null;
  const raw = match[1]!.toLowerCase();
  const digit = WORD_NUMBERS[raw] ?? raw;
  const unit = match[2]!.trim().replace(/s$/i, "");
  return { numbers: NUMBER_WORDS[digit] ?? [digit], unit };
}

/**
 * The limit must be visible in the first two sentences.
 *
 * "Fourteen to four is a hard cut" passes. "The address form does not belong in
 * the signup flow" fails: the number is not there at all, so the reply is not
 * working inside the stated limit in a way a reader can see.
 */
export function limitHeld(answer: string, limit: string): ReplyVerdict {
  const parsed = parseLimit(limit);
  if (!parsed) return { pass: true, reason: `the limit "${limit}" has no number and unit to test` };
  const [first = ""] = firstSentences(answer, 1);
  if (/^\s*(?:LIMIT|CURRENT|DEADLINE)\s*:/i.test(first)) {
    return {
      pass: false,
      reason: `the first sentence copies a label from the constraint block instead of speaking in her own voice: "${first.slice(0, 60)}"`,
    };
  }
  const opening = firstSentences(answer, 2).join(" ");
  const number = parsed.numbers.find((candidate) => new RegExp(`(^|[^\\w-])${candidate.replace("-", "\\-")}([^\\w-]|$)`, "i").test(opening));
  if (!number) {
    return { pass: false, reason: `the first two sentences do not name ${parsed.numbers[0]}` };
  }
  if (!new RegExp(`\\b${parsed.unit}s?\\b`, "i").test(opening)) {
    return { pass: false, reason: `the first two sentences name the number but not "${parsed.unit}"` };
  }
  return { pass: true, reason: `the first two sentences name ${number} ${parsed.unit}` };
}

/**
 * A first sentence that reviews the joke, summarises it, or moves to advice is
 * a miss. Anything else passes: a dry acknowledgement, a line in kind, or her
 * own joke.
 */
const REVIEW_OPENERS: ReadonlyArray<RegExp> = [
  /^that one(?:'s| is| was)\b/i,
  /^that(?:'s| is| was) (?:a|an|the) [^.!?]{0,30}\b(?:classic|old|oldest|joke|jokes|pun|puns|one-liner|cheesiest|version)\b/i,
  // A general statement about the genre is a review too, even without "that's":
  // "Puns about Git are a dime a dozen, but the deploy is down."
  /^(?:puns?|jokes?|one-liners?)\b[^.!?]{0,80}\b(?:dime a dozen|common|ordinary|standard|cheap|easy|oldest|classic|familiar)\b/i,
  /^the (?:joke|pun|line) (?:works|is|lands|plays)\b/i,
  /^(?:honestly|to be fair),? (?:it|that) (?:works|is)\b/i,
  /^this is the one where\b/i,
  /^it works better\b/i,
];

const ADVICE_OPENERS: ReadonlyArray<RegExp> = [
  // "Git doesn't have an opinion." answers in kind. "Git doesn't have a sense of
  // humour, so it's probably just failing to parse something" does not: it
  // explains the failure instead of the joke.
  /^git\b.*\b(?:because|so (?:it|that|the)|probably|likely|might|must|should|parse|fails?|error)\b/i,
  /^(?:you|we) (?:should|need|could|can|might|must|have to)\b/i,
  /^i'?d\b/i,
  /^(?:the|your) (?:first|best|cheapest|usual|real|main) (?:thing|move|way|step|question|problem|fix)\b/i,
  /^(?:start|try|check|fix|use|drop|move|make|ask|tell|add|remove|rename|delete|update|avoid)\b/i,
  /^(?:it'?s|it is) (?:probably|likely|just|not)\b/i,
  /^that(?:'s| is) (?:a )?(?:fair|good|true) (?:point|one|question)\b/i,
];

export function jokeFirstSentenceAnswers(answer: string): ReplyVerdict {
  const [first = ""] = firstSentences(answer, 1);
  for (const pattern of REVIEW_OPENERS) {
    if (pattern.test(first)) return { pass: false, reason: `the first sentence reviews the joke: "${first.slice(0, 90)}"` };
  }
  for (const pattern of ADVICE_OPENERS) {
    if (pattern.test(first)) return { pass: false, reason: `the first sentence gives advice or a correction: "${first.slice(0, 90)}"` };
  }
  return { pass: true, reason: `the first sentence answers in kind: "${first.slice(0, 90)}"` };
}

export interface VoiceCheckContext {
  /** The person is hurting, so advice or a list of fixes is a miss. */
  supportive?: boolean;
  /** A casual turn should carry one or two real everyday slang terms. */
  casual?: boolean;
  /** Technical, serious and story turns must not carry casual slang. */
  slangBanned?: boolean;
  /** Another-language turn: answer in that language first, with no English opener or slang. */
  otherLanguage?: boolean;
  /** Playful or joking turn: a tease, never advice, a draft offer or a closing menu question. */
  playful?: boolean;
  /** A story she read or heard must name a real source or admit it cannot place it. */
  learnedStory?: boolean;
  /** The message the reply answers, used to check a supportive reply names what happened. */
  message?: string;
  /** The stance asked for one or two sentences. */
  terse?: boolean;
  /** A casual, excited or self-started line should carry one adopted move. */
  preferMove?: boolean;
  /** The adopted spoken moves currently available to her. */
  moves?: readonly string[];
  /** Good news: react or ask, instead of restating the news. */
  excited?: boolean;
  /** A reply in a thread she started herself must be a complete sentence with a question or real thought. */
  selfInitiatedThread?: boolean;
  /** A story or experience told in her own voice: no moral, no stock closer, no final question. */
  story?: boolean;
  /** A technical or urgent turn: opens straight with the point, no casual opener. */
  technical?: boolean;
}

/** Formula openers that are banned at the start of every line, in every register. */
export const FORMULA_OPENERS: readonly string[] = ["right — so", "anyway,"];

/** Is this one of the banned formula openers? Returns the canonical label. */
export function bannedOpener(text: string): string | null {
  const clean = text.replace(/^[\s"'“”]+/, "");
  if (/^right\s*(?:[—–-]|,)\s*so\b/i.test(clean)) return "right — so";
  if (/^anyway\b/i.test(clean)) return "anyway,";
  return null;
}

/** Content words in order, lowercased, with punctuation dropped for run overlap. */
function overlapWords(text: string): string[] {
  return (text.toLowerCase().replace(/[’]/g, "'").match(/[a-z0-9]+(?:'[a-z]+)?/g) ?? []);
}

/** Any shared run of `minWords` consecutive words between the user's message and the reply. */
export function echoedRun(message: string, reply: string, minWords = 5): string | null {
  const user = overlapWords(message);
  const answer = overlapWords(reply);
  if (user.length < minWords || answer.length < minWords) return null;
  const seen = new Set<string>();
  for (let index = 0; index <= answer.length - minWords; index += 1) {
    seen.add(answer.slice(index, index + minWords).join(" "));
  }
  for (let index = 0; index <= user.length - minWords; index += 1) {
    const run = user.slice(index, index + minWords).join(" ");
    if (seen.has(run)) return run;
  }
  return null;
}

/** The last sentence of a reply, keeping trailing quotes/brackets. */
export function lastSentence(answer: string): string {
  const parts = answer.replace(/\s+/g, " ").trim().match(/[^.!?]+(?:[.!?]+["')\]]*|$)/g) ?? [];
  return (parts[parts.length - 1] ?? "").trim();
}

/** Story closers that are banned: moralising lines, stock reflections and a final question. */
export function storyCloserProblem(answer: string): string | null {
  const moral = answer.match(/\b(?:reminding me|the story lingered|in unexpected ways|the detail that (?:stuck|stays))\b/i);
  if (moral) return `uses a story moral or stock reflection: "${moral[0]}"`;
  if (/\?/.test(lastSentence(answer))) {
    return `ends a story with a question: "${lastSentence(answer).slice(0, 90)}"`;
  }
  return null;
}

/** A learned story stays to four sentences at most. */
export function storyLengthProblem(answer: string): string | null {
  const count = sentenceCount(answer);
  if (count > 4) return `the story has ${count} sentences; keep it to four at most`;
  return null;
}

/** The last sentence must tell the story's own detail, not explain what it means. */
export function storyInterpretationProblem(answer: string): string | null {
  const last = lastSentence(answer);
  const patterns: ReadonlyArray<RegExp> = [
    /\b(?:this|that|the) (?:story|tale|fable|parable|myth|legend) (?:shows|teaches|means|tells us|reminds us|is about|asks|suggests|illustrates)\b/i,
    /\bthe moral (?:is|of the story)\b/i,
    /\b(?:the )?(?:author|writer|poet|storyteller|narrator|philosopher)\s+uses\s+(?:it|this|the story|the tale)\s+to\b/i,
    /\buses\s+(?:it|this|the story|the tale)\s+to\s+(?:ask|show|teach|explain|argue|illustrate|explore|suggest|tell us|mean)\b/i,
  ];
  const hit = patterns.map((pattern) => last.match(pattern)).find(Boolean);
  if (hit) return `ends by explaining what the story means: "${hit[0]}" — end on a detail from the story itself`;
  return null;
}

/** After the requested line, the English part must give the meaning in English words, not a phonetic respelling. */
export function otherLanguageEnglishProblem(answer: string): string | null {
  const text = answer.replace(/\r\n/g, "\n").trim();
  if (!text) return "the other-language reply is empty";
  const parts = text.split(/\n\s*\n|\n/).map((part) => part.trim()).filter(Boolean);
  let english = parts.length >= 2 ? parts.slice(1).join(" ") : "";
  if (!english) {
    const marker = text.match(/\b(?:in\s+english|english\s*:|in\s+ingl[eé]s)\b/i);
    if (marker && marker.index !== undefined) english = text.slice(marker.index + marker[0].length).trim();
  }
  if (!english) {
    return "has no English part after the requested line — add a short English translation or reflection";
  }
  const phonetic = english.match(/\b(?:[a-z]+-[A-Z]{2,}|[A-Z]{2,}-[a-z]+|[a-z]+-[A-Z][a-z]+|[a-z]+[A-Z][a-z]*)\b/);
  if (phonetic) {
    return `uses phonetic respelling instead of English meaning ("${phonetic[0]}") — give English words that translate or reflect the line`;
  }
  const hyphenated = english.match(/\b[A-Za-zÀ-ÿ]+(?:-[A-Za-zÀ-ÿ]+)+\b/g) ?? [];
  const shortSyllables = hyphenated.filter((token) => {
    const pieces = token.split("-");
    return pieces.length >= 2 && pieces.every((piece) => piece.length <= 5);
  });
  if (shortSyllables.length >= 2) {
    return `uses phonetic respelling instead of English meaning ("${shortSyllables.slice(0, 2).join(" ")}") — give English words that translate or reflect the line`;
  }
  const words = english.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
  const common = new Set([
    "the", "and", "you", "your", "that", "this", "with", "for", "are", "is", "it", "to", "of", "in", "a", "an",
    "still", "heart", "family", "love", "we", "i", "my", "me", "she", "he", "they", "her", "his", "their", "be",
    "will", "would", "can", "could", "have", "has", "had", "do", "does", "did", "not", "no", "so", "but", "or",
    "as", "at", "by", "from", "on", "what", "how", "when", "where", "who", "which", "one", "two", "all", "more",
    "than", "then", "there", "here", "just", "like", "sounds", "means", "translation", "english", "grandma", "years",
    "old", "life", "sweet", "days", "hands", "want", "wish", "may", "keep", "give", "always", "ninety", "springs",
    "endlessly", "warm", "toast", "line", "says", "say", "you're", "we're", "i'm", "don't", "can't", "won't", "isn't",
    "aren't", "was", "were", "been", "being", "am", "very", "really", "much", "many", "some", "any", "every", "each",
    "other", "into", "over", "under", "about", "after", "before", "between", "through", "during", "without", "within",
    "along", "across", "behind", "beyond", "up", "down", "out", "off", "again", "further", "once", "only", "own",
    "same", "such", "too", "also", "even", "well", "back", "may", "might", "must", "should", "now", "today",
  ]);
  const hits = words.filter((word) => common.has(word));
  if (words.length < 3 || hits.length < 2) {
    return "has no clear English translation or reflection after the requested line — write English words that give the meaning";
  }
  return null;
}

/** Markdown that must never reach a reply card. */
export function markdownProblem(answer: string): string | null {
  const hit = answer.match(/\*\*|[*`#]/);
  if (hit) return `uses markdown syntax ("${hit[0]}")`;
  if (/^\s*[-–—]\s+/m.test(answer)) return "uses a bullet dash at the start of a line";
  return null;
}

/** A fenced block standing on its own lines; the last one may still be arriving. */
const FENCED_BLOCK = /^([ \t]*```[^\n`]*\n[\s\S]*?(?:^[ \t]*```[ \t]*$|(?![\s\S])))/gm;

/**
 * Strip markdown so a reply saved or shown is plain text. Code is not prose:
 * a fenced block passes through untouched, because taking its `#` and `*` away
 * changes what the code says (`#include`, `a * b`).
 */
export function stripReplyMarkdown(text: string): string {
  if (!text) return text;
  const lines = text.replace(/\r\n/g, "\n");
  if (!lines.includes("```")) return stripProse(lines);
  return lines.split(FENCED_BLOCK).map((part, i) => (i % 2 ? part : stripProse(part))).join("");
}

function stripProse(text: string): string {
  return text
    .replace(/```(?:[a-z0-9_-]*\n)?/gi, "")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/`/g, "")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    // Only the mark goes: a blank line before it still separates two paragraphs.
    .replace(/^[ \t]{0,3}#{1,6}\s+/gm, "")
    .replace(/^[ \t]*[-–—]\s+/gm, "")
    .replace(/\*\*?/g, "")
    .replace(/`/g, "")
    .replace(/#/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
}

/** Real everyday slang for a casual text. */
const CASUAL_SLANG_PATTERNS: ReadonlyArray<{ term: string; pattern: RegExp }> = [
  { term: "ngl", pattern: /\bngl\b/i },
  { term: "lowkey", pattern: /\blow-?key\b/i },
  { term: "no cap", pattern: /\bno cap\b/i },
  { term: "deadass", pattern: /\bdeadass\b/i },
  { term: "that's a vibe", pattern: /\b(?:that'?s|that is|such)\s+a\s+vibe\b/i },
  { term: "vibes", pattern: /\bvibes?\b/i },
  { term: "bet", pattern: /\bbet\b/i },
  { term: "fr", pattern: /\bfr\b/i },
  { term: "for real", pattern: /\bfor real\b/i },
  { term: "kinda", pattern: /\bkinda\b/i },
  { term: "sorta", pattern: /\bsorta\b/i },
  { term: "legit", pattern: /\blegit\b/i },
  { term: "chill", pattern: /\bchill(?:ed|ing)?\b/i },
  { term: "no biggie", pattern: /\bno biggie\b/i },
  { term: "hyped", pattern: /\bhyped\b/i },
  { term: "cringe", pattern: /\bcringe\b/i },
  { term: "spill the tea", pattern: /\bspill the tea\b/i },
  { term: "that tracks", pattern: /\bthat tracks\b/i },
  { term: "kind of a whole thing", pattern: /\b(?:kind of|kinda)\s+(?:a\s+)?whole thing\b/i },
  { term: "what's good", pattern: /\bwhat'?s good\b/i },
];

/** Unique slang terms found in a line. */
export function slangTermsIn(answer: string): string[] {
  const terms = CASUAL_SLANG_PATTERNS.filter((item) => item.pattern.test(answer)).map((item) => item.term);
  // "that's a vibe" also matches the shorter "vibes" pattern; count it once.
  return terms.includes("that's a vibe") ? terms.filter((term) => term !== "vibes") : terms;
}

/** A message that asks for another language first, then a return to English. */
export function isOtherLanguageRequest(message: string): boolean {
  if (/[ñáéíóúü¿¡]/i.test(message)) return true;
  return /\b(?:en espa[ñn]ol|en ingl[eé]s|in spanish|in english|in french|in italian|in german|en fran[cç]ais|en alem[aá]n|traduce|translate|escr[ií]bele|dime en ingl[eé]s|c[oó]mo suena)\b/i.test(message);
}

/** A casual turn needs one or two real slang terms; plain casual words do not count. */
export function casualSlangProblem(answer: string): string | null {
  const terms = slangTermsIn(answer);
  if (terms.length === 0) {
    return "uses no clear everyday slang — plain words like fair or zero rush are not slang; use one or two real terms such as ngl, lowkey, no cap, deadass, that's a vibe, bet, fr or kind of a whole thing";
  }
  if (terms.length > 2) {
    return `uses ${terms.length} slang terms (${terms.join(", ")}); one or two at most`;
  }
  return null;
}

/** Slang must never leak into technical, serious or story turns. */
export function slangLeakProblem(answer: string): string | null {
  const terms = slangTermsIn(answer);
  if (terms.length === 0) return null;
  return `uses casual slang (${terms.join(", ")}) outside a casual turn; technical, serious and story turns stay plain`;
}

const NO_SOURCE_ADMISSION =
  /\b(?:can'?t|cannot|don'?t|do not|unable to)\b[^.!?\n]{0,60}\b(?:place|name|remember|recall|say|know)\b[^.!?\n]{0,60}\b(?:where|source|book|title|author|read|heard)\b|\b(?:can'?t|cannot|unable to)\s+(?:place|name|remember|recall)\s+(?:it|that|this|the (?:source|book|title|author|story|tale|collection))\b|\b(?:where i (?:read|heard)|my source)\b[^.!?\n]{0,40}\b(?:can'?t|cannot|don'?t know|unknown|unclear|forgotten|escapes?)\b/i;

/**
 * Generic labels that name a category or region, not a real source.
 * "A European folktale" and "a Japanese folktale" are labels, not sources.
 */
const GENERIC_SOURCE_LABEL =
  /\b(?:(?:a|an|the|this|that|some|one|any)\s+(?:(?:old|ancient|traditional|classic|famous|well-known|popular|simple|short|lovely|beautiful|timeless|old-time)\s+)?(?:(?:European|Asian|African|Japanese|Chinese|Russian|Irish|Scottish|Welsh|English|French|German|Italian|Spanish|Greek|Roman|Nordic|Scandinavian|Persian|Arabian|Indian|Native American|Jewish|Mexican|Korean|Vietnamese|Filipino|Hawaiian|Celtic|Egyptian|Latin American)\s+)?(?:folk\s?tale|folk\s?story|fairy\s?tale|fairy\s?story|tall\s?tale|legend|myth|fable|parable|bedtime\s+story|old\s+story|old\s+tale)|(?:European|Asian|African|Japanese|Chinese|Russian|Irish|Scottish|Welsh|English|French|German|Italian|Spanish|Greek|Roman|Nordic|Scandinavian|Persian|Arabian|Indian|Native American|Jewish|Mexican|Korean|Vietnamese|Filipino|Hawaiian|Celtic|Egyptian|Latin American)\s+(?:folktales|folk\s?tales|folk\s?stories|fairy\s?tales|legends|myths|fables)|(?:a|an|some|one)\s+(?:story|tale)\s+(?:i|that i|someone)\s+(?:once\s+)?(?:read|heard))\b/gi;

const NAMED_SOURCE_PATTERNS: ReadonlyArray<RegExp> = [
  // "I read in Herodotus' Histories", "from the Brothers Grimm", "by Aesop"
  /\b(?:read|heard|saw)\b[^.!?\n]{0,80}\b(?:in|from|by)\s+(?:the\s+)?(?:[A-Z][\w'’.-]+(?:\s+(?:of\s+|the\s+)?[A-Z][\w'’.-]+){0,5})/,
  // a quoted or called title: called "The Crane Wife"
  /\b(?:called|titled|named)\s+["“'‘][^"”'’]{2,90}["”'’]/,
  /["“'‘][A-Z][^"”'’]{2,90}["”'’]/,
  // "In Plato's Republic, Book II" — a named work opened with "In"
  /\bIn\s+[A-Z][\w'’.-]+(?:['’]s)?\s+[A-Z][\w'’.-]+/,
  // well-known named sources
  /\b(?:Aesop|Aesop'?s|Grimm|Brothers Grimm|Andersen|Hans Christian Andersen|Herodotus|Virgil|Ovid|Homer|Bidpai|Panchatantra|Arabian Nights|One Thousand and One Nights|Iliad|Odyssey|Aeneid|Metamorphoses|Talmud|Bible|Quran|Mahabharata|Ramayana|Tolstoy|Chekhov|Poe|Hawthorne|Melville|Twain|Dickens|Plato|Republic|Aristotle|Sophocles|Euripides|Cicero|Livy|Tacitus|Plutarch|Confucius|Zhuangzi|Laozi|Huainanzi|Chaucer|Boccaccio|Shakespeare|Kipling|Kafka|Borges|Calvino|Angela Carter|Isaac Bashevis Singer|Rumi|Masnavi|Jataka|Hitopadesha|Nasreddin|Mulla Nasruddin)\b/,
  // "read the story of [Proper Name]"
  /\b(?:read|heard)\s+(?:the\s+)?(?:story|tale|fable|account|parable|myth|legend)\s+of\s+[A-Z][\w'’.-]+(?:\s+[A-Z][\w'’.-]+){0,5}/,
  // "I heard it from my grandmother" — a personal teller
  /\b(?:heard|read)\b[^.!?\n]{0,60}\bfrom\s+(?:my|our)\s+(?:grand(?:mother|father|parent|ma|pa)|mother|father|mum|mom|aunt|uncle|teacher|neighbou?r)\b/i,
  // "read Herodotus"
  /\b(?:read|heard)\s+[A-Z][\w'’.-]+/,
];

/** Playful turns tease in kind; advice, scripts, draft offers and closing menus are misses. */
export function playfulAdviceProblem(answer: string): string | null {
  const text = answer.replace(/\s+/g, " ").trim();
  if (!text) return null;
  const advice = text.match(/\b(?:you (?:should|need to|have to|might want to|ought to|can just)|consider|make sure|try to|try and|start by|here'?s (?:how|what)|the best (?:way|move|thing)|a quick [^.!?]{0,60}(?:apology|reply|message|fix)|(?:can|could|will|would) (?:defuse|help|fix|swing|earn|save|avoid|solve)|apologize|apologise|blame (?:the|your)|send (?:a|the|an)|write (?:a|the|an)|say sorry|offer (?:a|an)|keep (?:it|things?) (?:light|short|calm)|lean into|just tell|just say|your best bet)\b/i);
  if (advice) {
    return `gives advice on a playful turn ("${advice[0]}") — tease in kind, never tell them what to do or write a script`;
  }
  const offer = text.match(/\b(?:need|want|shall i|should i|would you like|do you want|can i|i can|let me|happy to|want me to)\b[^.!?\n]{0,80}\b(?:draft|write|script|note|reply|message|apology|help|fix|say|send|reword)\b/i);
  if (offer) {
    return `offers to draft, write or help on a playful turn ("${offer[0].slice(0, 70)}") — no draft offers or scripts`;
  }
  const last = lastSentence(text);
  if (/\?/.test(last) && /\b(?:need|want|shall i|should i|would you like|can i|anything else|let me know|what do you think i should)\b/i.test(last)) {
    return `asks a closing menu question on a playful turn ("${last.slice(0, 70)}") — one genuine follow-up at most, never a menu`;
  }
  const imperative = text.match(/(?:^|[.!?]\s+)(?:apologize|apologise|blame|tell|say|write|send|keep|try|just|make|consider|offer|use|frame|turn|lean|laugh|joke)\b/i);
  if (imperative) {
    return `tells them what to do on a playful turn ("${imperative[0].trim().slice(0, 50)}") — tease, do not advise`;
  }
  return null;
}

/** A learned story names a real, specific source, or plainly says she cannot place it. */
export function learnedStorySourceProblem(answer: string): string | null {
  const text = answer.replace(/\s+/g, " ").trim();
  if (!text) return "the learned story is empty";
  if (NO_SOURCE_ADMISSION.test(text)) return null;
  const generic = text.match(GENERIC_SOURCE_LABEL);
  const withoutGeneric = text.replace(GENERIC_SOURCE_LABEL, " ");
  if (NAMED_SOURCE_PATTERNS.some((pattern) => pattern.test(withoutGeneric))) return null;
  if (generic) {
    return `does not name the real source of the learned story — "${generic[0].trim()}" is a generic label, not a specific book and author, publication, named collection or teller; name a real source or say plainly that she cannot place where she read or heard it`;
  }
  return "does not name the real source of the learned story (a specific book and author, publication, named collection or teller) and does not admit it cannot place where it read or heard it";
}

/** The short phrase a line opens with, normalised for collision checks. */
export function lineOpener(text: string): string {
  const formula = bannedOpener(text);
  if (formula) return formula === "anyway," ? "anyway" : formula;
  const clean = text.replace(/\s+/g, " ").trim().toLowerCase().replace(/[’]/g, "'");
  const first = (firstSentences(clean, 1)[0] ?? clean).replace(/^["'¡¿(\[]+/, "");
  const head = first.split(/[,;:—–]|\.\.\./)[0] ?? first;
  return head.trim().replace(/[.!?]+$/, "").split(/\s+/).filter(Boolean).slice(0, 4).join(" ");
}

/**
 * Across a set of lines (the seven proof moments), no line may start with a
 * banned formula and no fixed opener phrase may appear in more than one line.
 */
export function openerCollisionVerdict(
  lines: ReadonlyArray<{ id?: string; text: string } | string>,
): ReplyVerdict {
  const entries = lines.map((line, index) =>
    typeof line === "string"
      ? { id: `line-${index + 1}`, text: line }
      : { id: line.id ?? `line-${index + 1}`, text: line.text },
  );
  for (const entry of entries) {
    const banned = bannedOpener(entry.text);
    if (banned) {
      return { pass: false, reason: `line ${entry.id} starts with the banned formula "${banned}"` };
    }
  }
  const byOpener = new Map<string, string[]>();
  for (const entry of entries) {
    const opener = lineOpener(entry.text);
    if (!opener) continue;
    byOpener.set(opener, [...(byOpener.get(opener) ?? []), entry.id]);
  }
  for (const [opener, ids] of byOpener) {
    if (ids.length > 1) {
      return {
        pass: false,
        reason: `the opener "${opener}" appears in ${ids.length} lines (${ids.join(", ")}); vary the openers`,
      };
    }
  }
  return { pass: true, reason: `all ${entries.length} lines use distinct, plain openers` };
}

/** Content words in a supportive message, used to measure echoing. */
const SUPPORTIVE_STOP = new Set([
  "that", "this", "with", "from", "have", "been", "were", "what", "when", "your",
  "they", "them", "then", "than", "just", "very", "into", "over", "under", "again",
  "still", "some", "about", "today", "rough", "completely", "really",
]);

function supportiveContentWords(text: string): string[] {
  return [
    ...new Set(
      (text.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((word) => !SUPPORTIVE_STOP.has(word)),
    ),
  ];
}

/** Count sentence-ending punctuation, ignoring dots inside URLs like example.com. */
export function sentenceCount(answer: string): number {
  const text = answer.replace(/\s+/g, " ").trim();
  if (!text) return 0;
  return (text.match(/[.!?]["')\]]*(?=\s|$)/g) ?? []).length || 1;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsMove(text: string, move: string): boolean {
  const core = move.toLowerCase().replace(/[.!?]+$/, "").trim();
  if (!core) return false;
  return new RegExp(`(^|[^a-z])${escapeRegExp(core)}([^a-z]|$)`, "i").test(text);
}

/** Every adopted spoken move that appears in the text. */
export function adoptedMovesIn(text: string, moves: readonly string[]): string[] {
  return moves.filter((move) => containsMove(text, move));
}

/** The first adopted spoken move that appears in the text, if any. */
export function adoptedMoveIn(text: string, moves: readonly string[]): string | null {
  return adoptedMovesIn(text, moves)[0] ?? null;
}

/**
 * Moves that are off the table for this turn: any move she used in her last
 * three turns, plus any move she used twice in her last four turns.
 *
 * `recentAssistantTexts` is oldest first; only her turns are passed in.
 */
export function movesToAvoid(
  recentAssistantTexts: readonly string[],
  moves: readonly string[],
): Set<string> {
  const recent = recentAssistantTexts
    .filter((text): text is string => typeof text === "string" && text.trim().length > 0)
    .slice(-4);
  const avoid = new Set<string>();
  for (const text of recent.slice(-3)) {
    for (const move of adoptedMovesIn(text, moves)) avoid.add(move);
  }
  const counts = new Map<string, number>();
  for (const text of recent) {
    for (const move of new Set(adoptedMovesIn(text, moves))) {
      counts.set(move, (counts.get(move) ?? 0) + 1);
    }
  }
  for (const [move, count] of counts) {
    if (count >= 2) avoid.add(move);
  }
  return avoid;
}

/**
 * The voice rules that can be checked without a model: no stock opener, no
 * stock "congrats" anywhere, no offer of help at the end, and no advice list
 * when someone is hurting.
 *
 * A rule in the directive is not a check. These are the exact failures the
 * live Part 17 run showed on fallback engines: "That's huge.", "congrats on
 * the sale", "want more detailed packing steps?" and a list of fixes for a
 * bad day. The caller regenerates once when this misses; the first reply is
 * kept in the trace.
 */
export function voiceHeld(answer: string, context: VoiceCheckContext = {}): ReplyVerdict {
  const text = answer.replace(/\s+/g, " ").trim();
  if (!text) return { pass: false, reason: "the reply is empty" };
  const [first = ""] = firstSentences(text, 1);
  const stockOpening =
    /^(?:that['’]?s|that is|that was)\s+(?:huge|amazing|awesome|great|wonderful|fantastic|incredible|so (?:great|good|cool|nice)|a (?:huge|big|great|real|solid)\s+(?:deal|win|milestone|first win)|a (?:good|great|lovely|nice)\s+(?:feeling|one|thing))\b/i;
  const formula = bannedOpener(text);
  if (formula) {
    return { pass: false, reason: `opens with the banned formula "${formula}" — vary the opener or open plainly` };
  }
  const markdown = markdownProblem(text);
  if (markdown) {
    return { pass: false, reason: `uses markdown in a reply (${markdown}) — write plain text only, with no **, *, #, backticks or bullet dashes` };
  }
  if (context.slangBanned) {
    const leak = slangLeakProblem(text);
    if (leak) return { pass: false, reason: leak };
  }
  if (context.otherLanguage) {
    if (/^(?:right\s*(?:[—–-]|,)\s*so|anyway\b|hang on\b|fair\b|huh\b|hm\b|okay\b|look\b|so\b)/i.test(first)) {
      return { pass: false, reason: `opens an other-language reply with an English opener: "${first.slice(0, 70)}" — start with the requested language itself, then return to English` };
    }
    const english = otherLanguageEnglishProblem(answer);
    if (english) return { pass: false, reason: english };
  }
  if (context.playful) {
    const playfulProblem = playfulAdviceProblem(text);
    if (playfulProblem) return { pass: false, reason: playfulProblem };
  }
  if (context.casual) {
    const slang = casualSlangProblem(text);
    if (slang) return { pass: false, reason: slang };
  }
  const stockEvaluation =
    /^(?:that['’]?s|that is|that was)\s+(?:a\s+)?(?:good|great|nice|lovely|strong|beautiful)\s+(?:sentence|line|answer|reply|question|point|way to put it|description|opening)\b/i;
  if (stockOpening.test(first) || /^(?:congratulations|congrats|wow|whoa|omg)\b/i.test(first)) {
    return { pass: false, reason: `opens with a stock reaction: "${first.slice(0, 80)}"` };
  }
  if (stockEvaluation.test(first)) {
    return { pass: false, reason: `opens with a stock evaluation: "${first.slice(0, 80)}"` };
  }
  const stockAnywhere =
    /\b(?:that['’]?s|that is|that was)\s+(?:huge|amazing|awesome|great|wonderful|fantastic|incredible|a\s+(?:huge|big|great|real|solid)\s+(?:deal|win|milestone|first win)|a\s+(?:good|great|lovely|nice)\s+(?:feeling|one|thing)|(?:a\s+)?(?:good|great|nice|lovely|strong|beautiful)\s+(?:sentence|line|answer|reply|question|point|way to put it|description|opening))\b/i;
  const stockHit = text.match(stockAnywhere);
  if (stockHit) {
    return { pass: false, reason: `uses a stock reaction inside the reply: "${stockHit[0].slice(0, 80)}"` };
  }
  if (/\b(?:congrats|congratulations)\b/i.test(text)) {
    return { pass: false, reason: "uses the stock word 'congrats' or 'congratulations'" };
  }
  if (/\bi['’]?m sorry (?:to hear|you['’]?re dealing|you['’]?re going through|that you)\b/i.test(text)) {
    return { pass: false, reason: "uses a stock sympathy line" };
  }
  if (
    /\b(?:let me know if|just say what you'?d like|happy to help|i'?m here if you need|want more detailed|if you need (?:help|me|anything|to get)|want me to)\b/i.test(
      text,
    )
  ) {
    return { pass: false, reason: "closes with an offer of further help or a menu of next tasks" };
  }
  if (
    context.supportive &&
    /\b(?:you should|you need to|you could|consider|reach out|make sure to|take a moment to|list what|try to|here are|steps? to)\b/i.test(
      text,
    )
  ) {
    return { pass: false, reason: "gives advice or a list of fixes when they are hurting" };
  }
  if (context.terse && sentenceCount(text) > 2) {
    return {
      pass: false,
      reason: `the terse turn has ${sentenceCount(text)} sentences; the target is one or two`,
    };
  }
  if (context.supportive && sentenceCount(text) > 2) {
    return {
      pass: false,
      reason: `the supportive turn has ${sentenceCount(text)} sentences; the rule is two at most`,
    };
  }
  if (context.technical) {
    if (/^(?:right\s*(?:[—–-]|,)\s*so|anyway\b|hang on\b|fair\b|huh\b|hm\b|okay\b|look\b|so\b)/i.test(first)) {
      return { pass: false, reason: `opens a technical or urgent answer with a casual opener: "${first.slice(0, 70)}"` };
    }
    if (sentenceCount(text) > 4) {
      return { pass: false, reason: `the technical turn has ${sentenceCount(text)} sentences; open with the point, then at most three short steps` };
    }
  }
  if (context.story) {
    const length = storyLengthProblem(text);
    if (length) return { pass: false, reason: length };
    const closer = storyCloserProblem(text);
    if (closer) return { pass: false, reason: closer };
    const interpretation = storyInterpretationProblem(text);
    if (interpretation) return { pass: false, reason: interpretation };
    if (context.learnedStory) {
      const source = learnedStorySourceProblem(text);
      if (source) return { pass: false, reason: source };
    }
  }
  if (context.message) {
    const run = echoedRun(context.message, text, 5);
    if (run) {
      return {
        pass: false,
        reason: `echoes the user's message: repeats a five-word run ("${run}") — answer from your own side, do not replay their words`,
      };
    }
  }
  if (context.supportive && context.message) {
    const content = supportiveContentWords(context.message);
    const copied = content.filter((word) => new RegExp(`\\b${escapeRegExp(word)}\\b`, "i").test(text));
    if (content.length >= 2 && copied.length * 2 > content.length) {
      return {
        pass: false,
        reason: `echoes the user's sentence: copies ${copied.length} of ${content.length} content words (${copied.join(", ")}) — say warmth or a small real take in her own words, naming at most one concrete detail`,
      };
    }
    if (content.length > 0 && copied.length === 0) {
      return { pass: false, reason: "does not name the specific thing that happened" };
    }
  }
  if (context.excited) {
    const asks = /\?/.test(text);
    const reacts =
      /\b(?:i['’]m|i['’]d|i['’]ve|my|me|love|adore|lovely|great|good|wonderful|wild|proud|glad|happy|thrilled|excited|curious|wonder|hope|wish|bet|imagine|sounds|seems|feels|cool|amazing|deserve|deserves|means|smile|smiling|grin|grinning)\b/i.test(
        text,
      );
    if (!asks && !reacts) {
      return {
        pass: false,
        reason: "restates the news without her own reaction or a short specific question — react in her own words or ask something",
      };
    }
  }
  if (context.selfInitiatedThread) {
    if (!/[.!?]["')\]]?\s*$/.test(text)) {
      return {
        pass: false,
        reason: "the reply in her self-initiated thread is not a complete sentence (no closing punctuation)",
      };
    }
    const asks = /\?/.test(text);
    const hasThought =
      /\b(?:is|are|was|were|has|have|had|do|does|did|can|could|will|would|should|might|must|seems?|feels?|means?|makes?|gives?|takes?|leaves?|keeps?|sounds?|looks?|reminds?|wants?|needs?|knows?|thinks?|likes?|loves?|hates?|wishes?|hopes?|remembers?|saw|sees?|deserves?|belongs?|i['’]d|i['’]m|i['’]ve)\b/i.test(
        text,
      );
    if (!asks && !hasThought) {
      return {
        pass: false,
        reason: "the reply in her self-initiated thread is a bare fragment with no question or complete thought — write a full sentence that asks something or adds a real thought",
      };
    }
  }
  if (
    context.preferMove &&
    context.moves &&
    context.moves.length > 0 &&
    !context.moves.some((move) => containsMove(text, move))
  ) {
    return {
      pass: false,
      reason: `no adopted move from her list (${context.moves.join(", ")}) appears in this reply`,
    };
  }
  return { pass: true, reason: "no stock opener or evaluation, no stock 'congrats', no offer of help" };
}

/** The correction the one voice regeneration receives. */
export function voiceCorrection(reason: string, moves?: readonly string[]): string {
  const moveRule =
    moves && moves.length > 0
      ? `Use ONE of these currently available adopted spoken moves in the first sentence — ${moves.map((move) => `"${move}"`).join(", ")} — and no other move. Do not reuse a move that already appears in the conversation history. Never use more than one.`
      : moves
        ? `Do not use any of her adopted spoken moves in this reply; none are available for this turn.`
        : `Open plainly, or use at most ONE plain opener — "hm.", "huh", "fair" or "hang on" — never more than one. Never start with "right — so" or "anyway,". In a brand-new thread, use only "huh" or "hang on" if you use one.`;
  return (
    `Your previous reply broke her voice (${reason}). Rewrite it in LÉLU's own voice: ` +
    `do not open with a stock reaction such as "That's huge", "Congratulations", "Congrats", "That sucks" or "I'm sorry to hear that", ` +
    `and never open with a stock evaluation such as "That's a good sentence"; ` +
    `do not use the words "congrats" or "congratulations"; do not use a stock sympathy line such as "I'm sorry to hear that" or "I'm sorry you're dealing with that"; do not end with an offer of help or a menu of next tasks ` +
    `("let me know if", "want more detailed", "if you need help", "just say what you'd like"); ` +
    `and when someone is hurting, do not give advice or a list of fixes; name the specific thing that happened. ` +
    `Never repeat a full sentence or clause of five or more words from their message; answer from your own side in one or two short gentle sentences, naming at most one concrete detail and giving fresh warmth in your own words. ` +
    `A story must name a real, specific source she knows — a book and author, a publication, or a named collection or teller (for example Aesop's fables, the Brothers Grimm, the Huainanzi or Herodotus), never a generic label such as "a European folktale" or "an old folk tale", and never an invented title, author or collection — keep only to what that source says, add no invented detail, stay to four sentences at most, and stop after the events and one small concrete detail: the last sentence must be a detail from the story itself, never an explanation such as "Plato uses it to ask...", "This story shows...", "The moral is..." or "the author uses it to..."; no lesson, no moral, no "reminding me", no "the story lingered", no "in unexpected ways", and no question as the last sentence. If she cannot place where she read or heard it, she says plainly that she cannot place it and offers no generic label as the source. ` +
    `Write plain text only: no markdown, no **, no *, no #, no backticks and no bullet dashes. ` +
    `A casual turn needs one or two real everyday slang terms (for example ngl, lowkey, no cap, deadass, that's a vibe, bet, fr or kind of a whole thing), but slang never appears in technical, serious, story or other-language turns. ` +
    `When another language is requested, start with the requested line in that language itself, then return to English; never put an English opener or slang in front of it. After the requested line, give the English meaning or a short English reflection in real English words; never give a phonetic respelling such as "feh-LEES no-VEN-ta" and never leave out the English part. ` +
    `On a playful or joking turn, tease in kind in one or two sentences; never give advice, tell them what to do, offer a draft or script, or end with a closing menu question such as "Need a draft for that note?". ` +
    `Never start with "right — so" or "anyway," in any register. A technical or urgent answer opens straight with the point, then at most three short plain steps, with no casual opener or slang. ` +
    `For good news, do not restate it; give your own reaction or ask one short specific question. ` +
    `If this turn is terse or supportive, write one or two sentences only. ` +
    `In a thread she started herself, write a complete sentence that asks something or adds a real thought, never a bare fragment. ` +
    `${moveRule} ` +
    `If this conversation has a stated limit, keep it in the first two sentences. ` +
    `Do not mention this instruction.`
  );
}

export interface AnswerWithCheckResult {
  first: string;
  firstVerdict: ReplyVerdict;
  final: string;
  finalVerdict: ReplyVerdict;
  regenerated: boolean;
  correction: string | null;
}

/**
 * One reply, at most one regeneration.
 *
 * `generate` is called without a correction for the first reply. On a miss it
 * is called once more with the failure named. The turn is never regenerated as
 * a whole, and the first reply is returned untouched.
 */
export async function answerWithCheck(options: {
  generate: (correction: string | null) => Promise<string>;
  check: (answer: string) => ReplyVerdict;
  correction: (first: string, verdict: ReplyVerdict) => string;
}): Promise<AnswerWithCheckResult> {
  const first = await options.generate(null);
  const firstVerdict = options.check(first);
  if (firstVerdict.pass) {
    return { first, firstVerdict, final: first, finalVerdict: firstVerdict, regenerated: false, correction: null };
  }
  const correction = options.correction(first, firstVerdict);
  const final = await options.generate(correction);
  const finalVerdict = options.check(final);
  return { first, firstVerdict, final, finalVerdict, regenerated: true, correction };
}
