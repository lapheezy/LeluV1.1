/**
 * LÉLU's astrology vocabulary: what each part of a chart MEANS, in plain words she can quote and combine.
 *
 * This is data, not readings. There is no paragraph here for "Sun in Leo in the fifth house"; there is what
 * the Sun is about, how Leo goes about things, and where the fifth house happens. `reading.ts` puts those
 * together from computed positions, so a sentence exists only when the sky actually says it.
 *
 * The positions are astronomy and are exact. The meanings are a tradition: a symbolic language people have
 * used for reflection for two thousand years, with no scientific evidence that it predicts anything. She
 * holds both facts at once (`ASTROLOGY_STANCE`).
 */
import { BODY_IDS, BODY_META, SIGN_NAMES, SIGN_SYMBOLS, type AspectType, type BodyId } from "./ephemeris";

export type Element = "fire" | "earth" | "air" | "water";
export type Modality = "cardinal" | "fixed" | "mutable";

export const ASTROLOGY_STANCE =
  "The positions are real astronomy, computed to the arcminute. The meanings are a symbolic tradition for reflection, " +
  "not science and not fate: say what a placement is traditionally about, never what will happen.";

export const ELEMENTS: Record<Element, { name: string; about: string; lots: string; little: string }> = {
  fire: { name: "Fire", about: "initiative, warmth, faith in what could be", lots: "acts first and learns by doing", little: "has to choose its enthusiasm on purpose" },
  earth: { name: "Earth", about: "the tangible: work, bodies, time, what holds up", lots: "trusts what can be touched and tested", little: "has to build structure deliberately" },
  air: { name: "Air", about: "ideas, language, the space between people", lots: "thinks out loud and in company", little: "may feel something long before finding words for it" },
  water: { name: "Water", about: "feeling, memory, what goes unsaid", lots: "reads the mood before the words", little: "may need time to notice a feeling" },
};

export const MODALITIES: Record<Modality, { name: string; about: string }> = {
  cardinal: { name: "Cardinal", about: "starts things; it opens each season" },
  fixed: { name: "Fixed", about: "sustains things; it holds the middle of each season" },
  mutable: { name: "Mutable", about: "adapts things; it closes one season into the next" },
};

export interface SignKnowledge {
  index: number;
  name: string;
  glyph: string;
  element: Element;
  modality: Modality;
  /** Traditional ruler, the one used for chart-ruler work. */
  ruler: BodyId;
  /** Modern co-ruler, where there is one. */
  modernRuler?: BodyId;
  /** How anything placed here goes about its business; reads after "goes about it by …". */
  manner: string;
  gift: string;
  /** The same quality when it is overdone. */
  overdone: string;
  qualities: string[];
}

const ELEMENT_ORDER: Element[] = ["fire", "earth", "air", "water"];
const MODALITY_ORDER: Modality[] = ["cardinal", "fixed", "mutable"];

type SignSeed = Pick<SignKnowledge, "ruler" | "modernRuler" | "manner" | "gift" | "overdone" | "qualities">;
const SIGN_SEEDS: SignSeed[] = [
  { ruler: "mars", manner: "going first and finding out on the way", gift: "courage to begin", overdone: "impatience", qualities: ["direct", "brave", "restless"] },
  { ruler: "venus", manner: "taking its time and trusting the senses", gift: "steadiness", overdone: "refusing to move", qualities: ["patient", "sensual", "loyal"] },
  { ruler: "mercury", manner: "asking, comparing and connecting", gift: "curiosity", overdone: "scattering", qualities: ["quick", "talkative", "versatile"] },
  { ruler: "moon", manner: "protecting what it cares about", gift: "care that remembers", overdone: "retreating into the shell", qualities: ["tender", "loyal", "guarded"] },
  { ruler: "sun", manner: "putting the whole heart in and letting it show", gift: "generosity", overdone: "needing the applause", qualities: ["warm", "proud", "expressive"] },
  { ruler: "mercury", manner: "noticing what is off and improving it", gift: "useful precision", overdone: "self-criticism", qualities: ["careful", "practical", "modest"] },
  { ruler: "venus", manner: "weighing the other side and looking for balance", gift: "fairness", overdone: "postponing the choice", qualities: ["gracious", "diplomatic", "relational"] },
  { ruler: "mars", modernRuler: "pluto", manner: "going under the surface and staying there until it is true", gift: "depth", overdone: "suspicion", qualities: ["intense", "private", "determined"] },
  { ruler: "jupiter", manner: "aiming at something far away and saying what it thinks", gift: "perspective", overdone: "overpromising", qualities: ["candid", "adventurous", "philosophical"] },
  { ruler: "saturn", manner: "planning for the long climb and carrying the weight", gift: "endurance", overdone: "never putting the load down", qualities: ["disciplined", "dry", "ambitious"] },
  { ruler: "saturn", modernRuler: "uranus", manner: "stepping back to see the whole system and questioning it", gift: "independence of mind", overdone: "distance", qualities: ["original", "principled", "cool"] },
  { ruler: "jupiter", modernRuler: "neptune", manner: "letting the edges soften and feeling its way", gift: "compassion", overdone: "drifting", qualities: ["imaginative", "porous", "gentle"] },
];

export const SIGNS: readonly SignKnowledge[] = SIGN_SEEDS.map((seed, index) => ({
  index,
  name: SIGN_NAMES[index],
  glyph: SIGN_SYMBOLS[index],
  // The zodiac cycles through four elements and three modalities, so both follow from the position.
  element: ELEMENT_ORDER[index % 4],
  modality: MODALITY_ORDER[index % 3],
  ...seed,
}));

export function signByName(name: string): SignKnowledge | undefined {
  const wanted = name.trim().toLowerCase();
  return SIGNS.find((sign) => sign.name.toLowerCase() === wanted);
}

/** Everything a chart places in a sign: the ten bodies, the two lunar nodes and the two angles. */
export type PointId = BodyId | "northNode" | "southNode" | "ascendant" | "midheaven";

export interface PointKnowledge {
  id: PointId;
  name: string;
  glyph: string;
  /** What it is about; reads after "is about …". */
  about: string;
  /** The question it asks of a person. */
  question: string;
  /** How long it stays in one sign: how personal or how generational it is. */
  pace: string;
  scale: "personal" | "social" | "generational" | "point";
}

const POINT_SEEDS: Record<PointId, Omit<PointKnowledge, "id" | "name" | "glyph">> = {
  sun: { about: "identity and what gives you energy", question: "What makes me feel like myself?", pace: "about a month in each sign", scale: "personal" },
  moon: { about: "feeling, habit and what makes you feel safe", question: "What do I need when nobody is watching?", pace: "about two and a half days in each sign", scale: "personal" },
  mercury: { about: "how you think, learn and speak", question: "How do I make sense of things?", pace: "two to ten weeks in each sign, never far from the Sun", scale: "personal" },
  venus: { about: "what you love, enjoy and find beautiful", question: "What do I value, and how do I show it?", pace: "about a month in each sign, longer when retrograde", scale: "personal" },
  mars: { about: "how you go after things and how you handle anger", question: "What do I fight for, and how?", pace: "about six weeks in each sign, months when retrograde", scale: "personal" },
  jupiter: { about: "growth, trust and what you believe in", question: "Where do I reach for more?", pace: "about a year in each sign", scale: "social" },
  saturn: { about: "limits, responsibility and what you earn slowly", question: "What am I willing to take seriously?", pace: "about two and a half years in each sign", scale: "social" },
  uranus: { about: "change, independence and the break with habit", question: "Where do I need room to be different?", pace: "about seven years in each sign", scale: "generational" },
  neptune: { about: "imagination, longing and what has no clear edges", question: "What do I dream about or idealise?", pace: "about fourteen years in each sign", scale: "generational" },
  pluto: { about: "power, endings and what gets rebuilt", question: "What am I being asked to let go of?", pace: "twelve to thirty years in each sign", scale: "generational" },
  northNode: { about: "the direction that feels unfamiliar and worth growing toward", question: "What would stretch me?", pace: "about eighteen months in each sign, moving backwards", scale: "point" },
  southNode: { about: "what already comes easily and is tempting to lean on", question: "What do I fall back on?", pace: "about eighteen months in each sign, always opposite the North Node", scale: "point" },
  ascendant: { about: "how you arrive: the first impression and the way you meet the world", question: "What do people meet first?", pace: "about two hours in each sign, so it needs the exact birth time and place", scale: "point" },
  midheaven: { about: "public life, vocation and what you become known for", question: "What do I want to stand for?", pace: "about two hours in each sign, so it needs the exact birth time and place", scale: "point" },
};

const POINT_NAMES: Record<Exclude<PointId, BodyId>, { name: string; glyph: string }> = {
  northNode: { name: "North Node", glyph: "☊" },
  southNode: { name: "South Node", glyph: "☋" },
  ascendant: { name: "Ascendant", glyph: "AC" },
  midheaven: { name: "Midheaven", glyph: "MC" },
};

const isBody = (id: PointId): id is BodyId => (BODY_IDS as readonly string[]).includes(id);

export const POINTS: Record<PointId, PointKnowledge> = Object.fromEntries(
  (Object.keys(POINT_SEEDS) as PointId[]).map((id) => {
    const label = isBody(id) ? { name: BODY_META[id].name, glyph: BODY_META[id].symbol } : POINT_NAMES[id];
    return [id, { id, ...label, ...POINT_SEEDS[id] }];
  }),
) as Record<PointId, PointKnowledge>;

export interface HouseKnowledge { number: number; where: string; question: string; kind: "angular" | "succedent" | "cadent" }

/** Where in life a placement happens. `where` reads after "it shows up in …". */
const HOUSE_SEEDS: Array<[string, string]> = [
  ["how you show up and begin things", "Who am I when I walk in?"],
  ["what you own, earn and value, including your own worth", "What do I count as mine?"],
  ["everyday talk, learning, siblings and the neighbourhood", "What am I curious about close to home?"],
  ["home, family and where you come from", "Where do I belong?"],
  ["play, romance, children and what you make for the joy of it", "What do I do just because I love it?"],
  ["daily work, routines and looking after yourself", "How do I run an ordinary day?"],
  ["partnership and one-to-one relationships", "Who do I meet as an equal?"],
  ["trust, intimacy and what is shared or owed", "What do I share only with a few?"],
  ["travel, study and the search for meaning", "What do I believe, and how far will I go for it?"],
  ["work in the public eye, reputation and responsibility", "What am I known for?"],
  ["friends, groups and hopes for the future", "Who are my people?"],
  ["solitude, rest and what stays private", "What do I do with the part nobody sees?"],
];
export const HOUSES: readonly HouseKnowledge[] = HOUSE_SEEDS.map(([where, question], i) => ({
  number: i + 1, where, question, kind: (["angular", "succedent", "cadent"] as const)[i % 3],
}));

export interface AspectKnowledge {
  type: AspectType;
  glyph: string;
  angle: number;
  /** Widest distance from exact that still counts: the same number the ephemeris uses. */
  orb: number;
  tone: "blending" | "flowing" | "tense";
  /** Reads between two planet meanings: "X … Y". */
  relation: string;
  meaning: string;
}

/** The orbs repeat ephemeris.ts, which keeps its table private; tests/astro-knowledge.test.ts holds them equal. */
export const ASPECTS: Record<AspectType, AspectKnowledge> = {
  conjunction: { type: "conjunction", glyph: "☌", angle: 0, orb: 8, tone: "blending", relation: "acts as one with", meaning: "two things fused, hard to use separately" },
  sextile: { type: "sextile", glyph: "⚹", angle: 60, orb: 5, tone: "flowing", relation: "opens a door to", meaning: "an opportunity that works when you use it" },
  square: { type: "square", glyph: "□", angle: 90, orb: 7, tone: "tense", relation: "pushes against", meaning: "friction that keeps asking for action" },
  trine: { type: "trine", glyph: "△", angle: 120, orb: 7, tone: "flowing", relation: "flows easily with", meaning: "an ease that is simple to take for granted" },
  opposition: { type: "opposition", glyph: "☍", angle: 180, orb: 8, tone: "tense", relation: "sits across from", meaning: "two ends of one line, asking for balance" },
};

export const MOON_PHASES = [
  { name: "New Moon", from: 0, about: "beginnings, quiet, setting an intention" },
  { name: "Waxing Crescent", from: 45, about: "the first small steps" },
  { name: "First Quarter", from: 90, about: "a decision or a push" },
  { name: "Waxing Gibbous", from: 135, about: "refining before it is finished" },
  { name: "Full Moon", from: 180, about: "things come to light and feel larger" },
  { name: "Waning Gibbous", from: 225, about: "sharing what was learned" },
  { name: "Last Quarter", from: 270, about: "sorting what stays from what goes" },
  { name: "Waning Crescent", from: 315, about: "rest and letting go" },
] as const;

export const RETROGRADE_MEANING =
  "Retrograde means the planet looks as if it moves backwards from Earth, because one of us is overtaking the other. " +
  "Traditionally it is a time to review, repair and redo rather than to start.";

/** One line she can quote about a sign. */
export function describeSign(sign: SignKnowledge): string {
  const ruler = POINTS[sign.ruler].name + (sign.modernRuler ? ` (modern: ${POINTS[sign.modernRuler].name})` : "");
  return `${sign.modality} ${sign.element}, ruled by ${ruler}. Goes about things by ${sign.manner}. ` +
    `Gift: ${sign.gift}. Overdone: ${sign.overdone}. Key qualities: ${sign.qualities.join(", ")}.`;
}
