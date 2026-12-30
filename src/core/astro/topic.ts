/**
 * Is this message about astrology? A small, pure check with no ephemeris behind it, so the router and the
 * memory layer can ask on every turn without loading any astronomy.
 *
 * Several sign names mean something else in ordinary talk: Cancer is an illness, Leo is a man's name,
 * Gemini is a model, Taurus is a car. A bare sign name is therefore never enough; it has to be used AS a sign.
 */
const SIGN = "aries|taurus|gemini|cancer|leo|virgo|libra|scorpio|sagittarius|capricorn|aquarius|pisces";
const BODY = "sun|moon|mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto|ascendant|midheaven|rising";

const FIELD = new RegExp(
  "\\b(?:astrolog\\w*|horoscopes?|zodiac\\w*|natal|birth ?(?:charts?|data|details)|(?:sun|moon|star|rising|zodiac) signs?|ascendant|midheaven|" +
    "synastry|placidus|whole[- ]sign houses?|(?:north|south) nodes?|lunar nodes?|saturn return|" +
    "(?:mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto)(?: is| goes| in|'s|’s)?(?: in)? retrograde|(?:in|goes|going) retrograde|" +
    "(?:planetary|astrological) (?:transits?|aspects?|houses?)|(?:my|your|his|her|their) (?:transits|rising|sun sign|moon sign)|" +
    "trines?|sextiles?|according to (?:my|her|his|their|[a-z]+['’]s) chart|" +
    "(?:my|her|his|their|[a-z]+['’]s) chart (?:say|says|mean|means|show|shows)|" +
    "(?:read|explain|what'?s|what’s|what is|about|in|on|of|with) (?:my|her|his|their|your|[a-z]+['’]s) chart(?!\\s+(?:of|for|data|type|color))|" +
    "(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\\d{1,2}(?:st|nd|rd|th)) house (?:in|of) (?:my|the|a) chart|" +
    "in (?:my|his|her|their) (?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\\d{1,2}(?:st|nd|rd|th)) house)\\b",
  "i",
);
const BODY_IN_SIGN = new RegExp(`\\b(?:${BODY})\\s+(?:is\\s+)?in\\s+(?:${SIGN})\\b`, "i");
/** "Leo rising", "Capricorn season" — but not "cancer signs", which is a medical question. */
const SIGN_AS_SIGN = new RegExp(`\\b(?:${SIGN})\\s+(?:sun|moon|rising|ascendant|season|energy|placements?)\\b`, "i");
const I_AM_SIGN = new RegExp(
  `\\b(?:i'?m|i’m|i am|you'?re|you’re|you are|he'?s|he’s|he is|she'?s|she’s|she is|they'?re|they are|being|as)\\s+an?\\s+(?:${SIGN})\\b` +
    "(?!\\s*(?:survivor|patient|doctor|nurse|researcher|specialist|scientist|charity|drug|cell|user|developer|model|driver|owner|api))",
  "i",
);
const SKY_NOW = /\b(?:sky|planets?|moon|stars)\b[^.?!]{0,40}\b(?:mean(?:s|ing)?|today|tonight|right now|this (?:week|month))\b|\b(?:full|new) moon\b[^.?!]{0,40}\bmean/i;
const SKY_NOT = /\b(?:telescope|nasa|launch|rocket|photo|picture|render|scene|wallpaper|colou?r|weather|forecast|cloud\w*)\b/i;

export function isAstrologyTopic(text: string): boolean {
  const t = text ?? "";
  if (FIELD.test(t) || BODY_IN_SIGN.test(t) || SIGN_AS_SIGN.test(t) || I_AM_SIGN.test(t)) return true;
  if (mentionsBirthData(t) && /\b(?:chart|signs?|rising|houses?)\b/i.test(t)) return true;
  return SKY_NOW.test(t) && !SKY_NOT.test(t);
}

/** A full or partial statement of when somebody was born. */
export function mentionsBirthData(text: string): boolean {
  return /\b(?:born|birth ?(?:day|date|time|place|data|chart)|d\.?o\.?b)\b/i.test(text ?? "") && /\d/.test(text ?? "");
}

const LOOK_IT_UP = /\b(?:render|draw|drawing|sketch|poster|image|picture|pendant|jewel\w*|3d|scene|search|google|look (?:it |this |that )?up|news|headlines?|articles?|books?|papers?|research|websites?|videos?|podcasts?|project|sandbox|code|component|app)\b/i;
/** "Open the zodiac", "take me to the zodiac": a place in her Cosmos. */
const GO_THERE = /\b(?:open|close|hide|show me|go to|take me to|fly to|travel to|bring up)\s+(?:the\s+)?zodiac\b/i;
/** "I was born…", "my sister was born…", "Kofi was born on 3 June 1990": a person's own data, not a history question. */
const SOMEONES_BIRTH = /\b(?:i|i'?m|my [\p{L}]+(?: \p{L}+)?|he|she|they)\b[^.?!]{0,30}\bborn\b|\bborn (?:on|at)\b[^.?!]*\d|\bmy (?:birth|d\.?o\.?b)/iu;

/** "Forget my birthday", "delete my chart": honoured whatever else was being discussed. */
export function asksToForgetBirth(text: string): boolean {
  return /\b(?:forget|delete|remove|erase|clear)\b[^.?!]{0,60}\b(?:birth ?(?:day|date|time|place|data|chart|details)|natal chart|(?:my|everyone'?s|all(?: the)?) charts?)\b/i.test(text ?? "");
}

/** Something she answers from the computed sky, as opposed to a request to find or build something. */
export function isChartQuestion(text: string): boolean {
  if (text.trim().startsWith("/")) return false;
  if (mentionsBirthData(text) && SOMEONES_BIRTH.test(text)) return !/\b(?:project|sandbox|code|component)\b/i.test(text);
  if (GO_THERE.test(text)) return false;
  return isAstrologyTopic(text) && !LOOK_IT_UP.test(text);
}

/** The subjects she will not use a chart to predict. */
export function asksForForbiddenPrediction(text: string): "health" | "legal" | "money" | "fate" | null {
  const t = (text ?? "").toLowerCase();
  const asks = /\b(?:will|when|should|going to|can|does|do|is|am|predict|tell me|how long)\b/.test(t);
  if (!asks) return null;
  if (/\b(?:die|death|dying|how long (?:will|do) i (?:have|live)|lifespan)\b/.test(t)) return "fate";
  if (/\b(?:pregnan\w*|illness|sick|disease|surgery|diagnos\w*|medication|medicine|cure[ds]?|tumou?r|symptoms?|depression|my health)\b/.test(t)) return "health";
  if (/\b(?:lawsuit|court|custody|sue|lawyer|visa|jail|prison|trial|legal case)\b/.test(t)) return "legal";
  if (/\b(?:invest\w*|stocks?|crypto|bitcoin|lottery|gambl\w*|loan|get rich|be rich|wealthy|make money|buy a house|my money)\b/.test(t)) return "money";
  return null;
}
