/**
 * Reading birth data out of ordinary sentences: who it is about, the date, the time, the place.
 *
 * It accepts what people actually type ("born march 3rd 1990 at 7:15 am in Lagos, Nigeria") and leaves out
 * what they did not say. An ambiguous date (03/04/1990) is reported as ambiguous, never resolved silently.
 */

/** Who a sentence is about: the person talking, or somebody they mention. */
export type Subject = { kind: "self" } | { kind: "other"; key: string; label: string };

export interface BirthFragment {
  date?: string;
  /** Both readings of a date like 03/04/1990. */
  ambiguousDate?: [string, string];
  time?: string;
  placeText?: string;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const monthNumber = (word: string) => MONTHS.findIndex((m) => m.startsWith(word.toLowerCase().slice(0, 3))) + 1;
const pad = (n: number) => String(n).padStart(2, "0");

function iso(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (m < 1 || m > 12 || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, "0")}-${pad(m)}-${pad(d)}`;
}
function fullYear(text: string, now: Date): number {
  const n = Number(text);
  if (text.length > 2) return n;
  return n <= now.getUTCFullYear() % 100 ? 2000 + n : 1900 + n;
}

function parseDate(text: string, now: Date): Pick<BirthFragment, "date" | "ambiguousDate"> & { matched?: string } {
  const found = (m: RegExpExecArray, date: string | null) => (date ? { date, matched: m[0] } : {});
  let m = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(text);
  if (m) return found(m, iso(+m[1], +m[2], +m[3]));
  const year = "(\\d{4}|['’]?\\d{2})(?![\\d:])(?!\\s*(?:am|pm)\\b)";
  m = new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*,\\s*|\\s+(?:of\\s+|in\\s+)?)${year}`, "i").exec(text);
  if (m) return found(m, iso(fullYear(m[3].replace(/\D/g, ""), now), monthNumber(m[1]), +m[2]));
  m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\s*,?\\s+(?:of\\s+)?${year}`, "i").exec(text);
  if (m) return found(m, iso(fullYear(m[3].replace(/\D/g, ""), now), monthNumber(m[2]), +m[1]));
  m = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/.exec(text);
  if (m) {
    const y = fullYear(m[3], now);
    const monthFirst = iso(y, +m[1], +m[2]);
    const dayFirst = iso(y, +m[2], +m[1]);
    if (monthFirst && dayFirst && monthFirst !== dayFirst) return { ambiguousDate: [monthFirst, dayFirst], matched: m[0] };
    return found(m, monthFirst ?? dayFirst);
  }
  return {};
}

function parseTime(text: string): { time?: string; matched?: string } {
  let m = /\b(\d{1,2})(?:[:.h](\d{2}))?\s*(a\.?m\b\.?|p\.?m\b\.?|o'?clock in the (?:morning|afternoon|evening)|in the (?:morning|afternoon|evening)|at night)/i.exec(text);
  if (m) {
    const h = +m[1], min = +(m[2] ?? 0), half = m[3].toLowerCase();
    if (h < 1 || h > 23 || min > 59) return {};
    const evening = /^p|afternoon|evening/.test(half) || (/night/.test(half) && h >= 6);
    const hour = h > 12 ? h : (h % 12) + (evening ? 12 : 0);
    return { time: `${pad(hour)}:${pad(min)}`, matched: m[0] };
  }
  m = /\b([01]?\d|2[0-3])[:h]([0-5]\d)\b/.exec(text);
  if (m) return { time: `${pad(+m[1])}:${m[2]}`, matched: m[0] };
  m = /\b(?:at|around|about)\s+(noon|midday|midnight)\b/i.exec(text);
  if (m) return { time: m[1].toLowerCase() === "midnight" ? "00:00" : "12:00", matched: m[0] };
  return {};
}

const NOT_A_PLACE = new RegExp(`^(?:the|a|an|my|me|this|that|it|us|general|love|life|leo|aries|taurus|gemini|cancer|virgo|libra|scorpio|sagittarius|capricorn|aquarius|pisces|detail|english|spanish|total|fact|case|${MONTH}|spring|summer|autumn|winter|\\d.*)$`, "i");
const STOP = "(?:read|show|give|explain|describe|make|calculate|compute|draw|look|let|you|we|his|her|their|at|on|around|about|and|but|so|to|what|can|could|do|does|is|was|were|please|tell|if|who|how|when|i|my|she|he|they)";
const PLACE_END = "(?=\\s*,?\\s*(?:[.;!?()\\n,]|$)|\\s*,?\\s+" + STOP + "\\b|\\s*,?\\s*\\d)";

function parsePlace(text: string): string | undefined {
  const re = new RegExp(`\\b(?:in|near|from)\\s+([\\p{L}][\\p{L}'’.\\- ]*?(?:,\\s*(?!${STOP}\\b)[\\p{L}][\\p{L}'’.\\- ]*?){0,2})${PLACE_END}`, "giu");
  for (const m of text.matchAll(re)) {
    const place = m[1].trim().replace(/[.,]+$/, "");
    const words = place.split(/\s+/);
    if (place.length < 2 || words.length > 6 || NOT_A_PLACE.test(words[0]) && !/^(?:the)$/i.test(words[0])) continue;
    if (/^the\s+(?:morning|afternoon|evening|night|world|year|chart|sky|\w+ house)/i.test(place)) continue;
    return place;
  }
  return undefined;
}

/** The date, time and place in one message. `loose` also reads a bare "7:15 am, Lagos" answer to a question. */
export function parseBirth(text: string, options: { now?: Date; loose?: boolean } = {}): BirthFragment {
  const now = options.now ?? new Date();
  const { matched: dateText, ...date } = parseDate(text, now);
  // The place and the time are looked for in what is left, so "May" and "03.04" are not read twice.
  let rest = dateText ? text.replace(dateText, " , ") : text;
  const { matched: timeText, ...time } = parseTime(rest);
  if (timeText) rest = rest.replace(timeText, " , ");
  let placeText = parsePlace(rest);
  if (!placeText && (dateText || timeText)) {
    // "October 23 1996, 7:45pm, Miami": a capitalised name closing the list.
    const last = /,\s*(\p{Lu}[\p{L}'’.-]+(?:\s+\p{Lu}[\p{L}'’.-]+)*(?:,\s*\p{Lu}[\p{L}'’. -]*)?)\s*(?:[.?!]|$)/u.exec(rest);
    if (last && !NOT_A_NAME.test(last[1].split(/\s+/)[0])) placeText = last[1].replace(/[.,\s]+$/, "");
  }
  if (!placeText && options.loose) {
    const bare = rest.replace(/^(?:\s|,|and|at|it was|i think|around|about|yes|yeah|ok|sure|um|uh)+/gi, "").replace(/[\s,.!]+$/, "").trim();
    if (/^[\p{L}][\p{L}'’.\- ]*(?:,\s*[\p{L}][\p{L}'’.\- ]*){0,2}$/u.test(bare) && bare.split(/\s+/).length <= 5 &&
      !/\b(?:don'?t|not|no|know|idea|sure|why|what|thanks?|unknown|remember|you|me|the)\b/i.test(bare)) placeText = bare;
  }
  return { ...date, ...time, ...(placeText ? { placeText } : {}) };
}

const RELATIONS = "sister|brother|mom|mum|mother|dad|father|son|daughter|wife|husband|partner|girlfriend|boyfriend|fianc[ée]e?|friend|best friend|cousin|aunt|uncle|grandma|grandmother|grandpa|grandfather|niece|nephew|boss|baby|ex|roommate|twin";
const NOT_A_NAME = /^(?:I|It|He|She|They|We|You|What|When|Where|Who|Why|How|My|The|A|An|And|But|Is|Was|Can|Could|Tell|Show|Give|Hi|Hey|Hello|Ok|Okay|Yes|No|Lélu|Lelu|LÉLU|LELU|Today|Tonight|Born|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Sun|Moon|Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces|Compare|If|So|That|This|Let|Someone|Everyone)$/;
const other = (label: string): Subject => ({ kind: "other", key: label.toLowerCase().replace(/\s+/g, " ").trim(), label });

/** Who the birth data in this message belongs to. `previous` answers "she was born in…". */
export function birthSubject(text: string, previous: Subject | null = null): Subject | null {
  const relation = new RegExp(`\\bmy\\s+(${RELATIONS})\\b(?:\\s*,?\\s+(\\p{Lu}[\\p{L}'’-]+))?`, "iu").exec(text);
  const self = /\b(?:i was|i am|i'?m|i’m|my name is)\s+(?:[\p{L}'’-]+\s*,?\s+(?:and\s+)?(?:i\s+was\s+)?){0,2}born\b|\bmy (?:birth ?(?:day|date|time|place|data|chart)|d\.?o\.?b)\b|\bborn\b[^.?!]*\b(?:what'?s|what is|do|read|tell me)\b[^.?!]*\bmy\b/iu.exec(text);
  if (relation && (!self || relation.index < self.index)) {
    // "my sister Ana": the name must really be capitalised, the /i above is for the relation word.
    const name = relation[2] && /^\p{Lu}/u.test(relation[2]) && !NOT_A_NAME.test(relation[2]) ? relation[2] : null;
    return other(name ?? `your ${relation[1].toLowerCase()}`);
  }
  if (self) return { kind: "self" };
  const named = /(?:^|[^\p{L}])(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)?)\s+(?:was|is|were)\s+born\b/u.exec(text)
    ?? /(?:^|[^\p{L}])(\p{Lu}[\p{L}-]+)(?:'s|’s)\s+(?:birth|natal|chart)/u.exec(text);
  if (named && !NOT_A_NAME.test(named[1].split(/\s+/)[0])) return other(named[1]);
  if (/\b(?:he|she|they)\s+(?:was|were|is)\s+born\b/i.test(text)) return previous?.kind === "other" ? previous : other("the person you mean");
  if (/^\W*(?:born|d\.?o\.?b)\b/i.test(text)) return previous ?? { kind: "self" };
  return null;
}

/** "I'm Ana", "my name is Ana": the name the person talking gives for themselves. */
export function statedName(text: string): string | null {
  const m = /\b(?:[Mm]y name(?:'s|’s| is)|[Cc]all me|[Ii] ?['’]?a?m)\s+(\p{Lu}[\p{L}'’-]+)\b/u.exec(text);
  return m && !NOT_A_NAME.test(m[1]) ? m[1] : null;
}
