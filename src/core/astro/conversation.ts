/**
 * Astrology in a conversation: who it is about, their real chart, and the meanings this turn needs.
 *
 * The result is context for her reply, not the reply. It holds computed positions and the reasoning that
 * follows from them, picked for the question asked, and says plainly what is not known. The person is
 * whoever is talking or whoever they named; nobody's chart stands in for somebody else's.
 */
import ConceptMemory from "../learning/ConceptMemory";
import { parseBirth, birthSubject, statedName, type BirthFragment, type Subject } from "./birthData";
import { computeChart, validateBirth, type BirthData, type BirthPlace, type PersonChart } from "./chart";
import { ASTROLOGY_FIELD, describeStudy, studyRecord } from "./curriculum";
import { BODY_IDS, bodyPosition, toSignPosition, type BodyId } from "./ephemeris";
import { findPlace, type PlaceMatch } from "./geocode";
import { ASPECTS, ASTROLOGY_STANCE, HOUSES, POINTS, SIGNS, describeSign, type AspectKnowledge, type PointId } from "./knowledge";
import ChartPeople, { SELF, type PeopleStore, type SavedPerson } from "./people";
import { nextIngress, placementFact, readBetween, readChart, readSky, readTransits, type Insight } from "./reading";
import { asksForForbiddenPrediction, asksToForgetBirth, isAstrologyTopic, mentionsBirthData } from "./topic";

export interface TurnMessage { role: string; content: unknown }
export interface AstrologyTurnInput {
  prompt: string;
  /** The conversation so far, oldest first. The prompt may or may not be its last entry. */
  messages?: readonly TurnMessage[];
  conversationId?: string | null;
  userId?: string | null;
  /** The name on the user profile, when there is one. */
  userName?: string | null;
  now?: Date;
  lookup?: (query: string) => Promise<PlaceMatch[]>;
  store?: PeopleStore;
  memory?: ConceptMemory;
}
export interface AstrologyTurn { text: string; charts: PersonChart[]; asked: string[] }

const ABOUT_ME = /\b(?:i|me|my|mine|myself|i'?m|i’m|us|we|our)\b/i;
const HER_STUDY = /\b(?:you|your)\b[^.?!]{0,60}\b(?:study|studying|studied|learn|learned|learning|learnt|know about|practi[cs]e|got wrong|get wrong)\b/i;
const NOW_WORDS = /\b(?:today|tonight|right now|now|currently|this (?:week|month|year)|lately|these days|transits?|retrograde|sky|coming up|tomorrow)\b/i;
const ASKED_FOR_BIRTH = /\b(?:born|birth|what time|which (?:city|date|day)|where|time|place|city)\b[^.!]*\?/i;
const CORRECTING = /\b(?:actually|correction|correct|wrong|i meant|not \d|update|change)\b/i;

/** "What about love?", "why?", "and her moon?": short messages that only make sense as the next step. */
const CARRIES_ON = /^\W*(?:(?:ok(?:ay)?|hm+|wow|oh|yes|yeah|no|cool|nice|interesting|thanks?|thank you)\b\W*)*(?:and|but|so|why|how come|how so|what about|how about|what does (?:that|this|it)|what do (?:those|these|they)|is that|is it|does (?:that|it|this)|tell me more|say more|more|go on|go deeper|explain|really|what else|anything else)\b/i;
/** Does the last user message carry on an astrology exchange, looking back a few steps? */
function continues(messages: readonly TurnMessage[], births: ReadonlySet<number>): boolean {
  const mine = messages.map((m, index) => ({ m, index })).filter(({ m }) => m.role === "user");
  for (let i = mine.length - 1, steps = 0; i >= 1 && steps < 4; i -= 1, steps += 1) {
    const text = textOf(mine[i].m);
    if (text.length > 160 || !CARRIES_ON.test(text)) return false;
    const before = mine[i - 1];
    if (isAstrologyTopic(textOf(before.m)) || births.has(before.index)) return true;
  }
  return false;
}

const textOf = (m: TurnMessage) => (typeof m.content === "string" ? m.content : "");
const subjectKey = (s: Subject) => (s.kind === "self" ? SELF : s.key);

/* ---------------------------------- places --------------------------------- */

const STATES: Record<string, string> = Object.fromEntries(
  "AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming|USA United States|US United States|UK United Kingdom|UAE United Arab Emirates"
    .split("|").map((row) => [row.slice(0, row.indexOf(" ")).toLowerCase(), row.slice(row.indexOf(" ") + 1).toLowerCase()]),
);
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const LOOKUP_MS = 4_000;
const found = new Map<string, BirthPlace>();

/** A place name to coordinates and a time zone. Only the name is sent. Null when it cannot be found or reached. */
async function resolvePlace(text: string, lookup: (query: string) => Promise<PlaceMatch[]>): Promise<BirthPlace | null> {
  const key = plain(text);
  const known = found.get(key);
  if (known) return known;
  const [city, ...rest] = text.split(",").map((part) => part.trim()).filter(Boolean);
  // "Lagos Nigeria" without a comma: try the whole phrase, then let the last word qualify the rest.
  const words = city.split(/\s+/);
  const attempts: Array<[string, string[]]> = [[city, rest]];
  if (rest.length === 0) for (let i = words.length - 1; i >= 1; i -= 1) attempts.push([words.slice(0, i).join(" "), [words.slice(i).join(" ")]]);
  const deadline = Date.now() + LOOKUP_MS;
  for (const [name, qualifiers] of attempts) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let matches: PlaceMatch[];
    try {
      matches = await Promise.race([
        lookup(name),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), Math.max(1, deadline - Date.now())); }),
      ]);
    } catch { return null; } finally { clearTimeout(timer); }
    const wanted = qualifiers.map((q) => STATES[plain(q)] ?? plain(q));
    const hit = matches.find((m) => { const parts = plain(m.label).split(",").map((p) => p.trim()); return wanted.every((q) => parts.slice(1).some((p) => p === q || p.includes(q))); });
    if (hit) {
      const place = { label: hit.label, latitude: hit.latitude, longitude: hit.longitude, timeZone: hit.timeZone };
      found.set(key, place);
      return place;
    }
  }
  return null;
}
/** Test hook. */
export const __clearPlacesForTests = () => found.clear();

/* ------------------------- what the conversation says ------------------------- */

interface Told extends BirthFragment { subject: Subject; correcting: boolean }

/** Everything said about births in this conversation, per person, later statements winning. */
function gather(messages: readonly TurnMessage[], now: Date): { told: Map<string, Told>; last: Subject | null; inPrompt: Set<string>; name: string | null; forgotNow: boolean; at: Set<number> } {
  const told = new Map<string, Told>();
  let last: Subject | null = null, name: string | null = null, asked = "", forgotNow = false;
  let inPrompt = new Set<string>();
  const at = new Set<number>();
  messages.forEach((message, index) => {
    const text = textOf(message);
    if (message.role === "assistant") { asked = text; return; }
    if (message.role !== "user") return;
    const isPrompt = index === messages.length - 1;
    if (asksToForgetBirth(text)) { told.clear(); last = null; forgotNow = isPrompt; asked = ""; return; }
    name = statedName(text) ?? name;
    const open = last && told.get(subjectKey(last));
    // Her own question makes a bare "14 May 1988, 23:40, São Paulo" an answer. Before anything is known, only
    // a question about birth counts, and only a reply that holds a date.
    const askedBirth = /\b(?:born|birth)\b/i.test(asked) && asked.includes("?");
    const reply = text.length < 160 ? parseBirth(text, { now, loose: true }) : {};
    const answering = Boolean(text.length < 160 && (open ? ASKED_FOR_BIRTH.test(asked) : askedBirth && (reply.date || reply.ambiguousDate)));
    asked = "";
    const stated = birthSubject(text, last);
    // "born" with no digits still counts when it names a place or a time of day for someone.
    const subject: Subject | null = stated ?? (answering ? last ?? { kind: "self" } : mentionsBirthData(text) || isAstrologyTopic(text) && /\d{4}/.test(text) ? last ?? { kind: "self" } : null);
    if (!subject) return;
    const fragment = parseBirth(text, { now, loose: answering });
    // "April 3" settles 03/04 without repeating the year.
    if (!fragment.date && open?.ambiguousDate) {
      const month = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.exec(text)?.[1].toLowerCase();
      const pick = month && open.ambiguousDate.find((d) => ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"][Number(d.slice(5, 7)) - 1] === month);
      if (pick) fragment.date = pick;
    }
    if (Object.keys(fragment).length === 0 && !stated) return;
    last = subject;
    const key = subjectKey(subject), before = told.get(key);
    const merged: Told = { ...before, ...fragment, subject, correcting: Boolean(before?.correcting) || CORRECTING.test(text) };
    if (fragment.date) delete merged.ambiguousDate; else if (fragment.ambiguousDate) delete merged.date;
    told.set(key, merged);
    at.add(index);
    if (isPrompt) inPrompt = new Set([key]);
  });
  return { told, last, inPrompt, name, forgotNow, at };
}

/* ------------------------------- what to say -------------------------------- */

const THEMES: Array<[RegExp, PointId[], number[]]> = [
  [/\b(?:love|relationships?|dating|partner|marriage|romance|attract\w*|compatib\w*)\b/i, ["venus", "moon", "mars"], [5, 7]],
  [/\b(?:work|career|job|vocation|purpose|ambition|business|boss)\b/i, ["midheaven", "saturn", "sun"], [6, 10]],
  [/\b(?:think|mind|communicat\w*|learn\w*|study|write|writing|speak\w*)\b/i, ["mercury"], [3, 9]],
  [/\b(?:feel\w*|emotion\w*|comfort|home|family|mother|father)\b/i, ["moon"], [4]],
  [/\b(?:anger|angry|energy|drive|fight|motivat\w*)\b/i, ["mars", "sun"], []],
  [/\b(?:growth|grow|luck|faith|believe)\b/i, ["jupiter", "northNode"], [9]],
  [/\b(?:first impression|come across|look|appear)\b/i, ["ascendant"], [1]],
];
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"];

/** The parts of a chart this question is about. */
function focus(prompt: string): { points: Set<PointId>; houses: Set<number>; signs: number[]; aspects: AspectKnowledge[] } {
  const text = prompt.toLowerCase();
  const points = new Set<PointId>(), houses = new Set<number>();
  for (const p of Object.values(POINTS)) if (new RegExp(`\\b${p.name.toLowerCase()}\\b`).test(text)) points.add(p.id);
  if (/\brising\b/.test(text)) points.add("ascendant");
  if (/\bmc\b/.test(text)) points.add("midheaven");
  ORDINALS.forEach((word, i) => { if (new RegExp(`\\b(?:${word}|${i + 1}(?:st|nd|rd|th))[ -]house\\b`).test(text)) houses.add(i + 1); });
  for (const [pattern, p, h] of THEMES) if (pattern.test(prompt)) { p.forEach((id) => points.add(id)); h.forEach((n) => houses.add(n)); }
  return {
    points, houses,
    signs: SIGNS.filter((s) => new RegExp(`\\b${s.name.toLowerCase()}\\b`).test(text)).map((s) => s.index),
    aspects: Object.values(ASPECTS).filter((a) => new RegExp(`\\b${a.type}s?\\b`).test(text)),
  };
}

const line = (i: Insight) => `- ${i.text} [${i.because.join("; ")}]`;
const clock = (d: Date) => `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;

function select(insights: Insight[], chart: PersonChart, want: ReturnType<typeof focus>, limit: number): Insight[] {
  const housed = new Set([...chart.placements].filter((p) => p.house && want.houses.has(p.house)).map((p) => p.id));
  const wanted = (i: Insight) => i.points.some((id) => want.points.has(id) || housed.has(id));
  const specific = want.points.size + want.houses.size > 0;
  // What was asked first, then the strongest of the rest. No more than four aspects: they add up quickly.
  const ranked = specific ? [...insights.filter(wanted), ...insights.filter((i) => !wanted(i))] : insights;
  let aspects = 0;
  return ranked.filter((i) => i.kind !== "aspect" || (aspects += 1) <= 4).slice(0, limit);
}

function chartLines(chart: PersonChart, who: string, want: ReturnType<typeof focus>, brief: boolean): string[] {
  const b = chart.birth;
  const lines = [
    `### Chart of ${who}, computed for ${b.date}${b.time ? ` ${b.time} local time` : ", time unknown"}${b.place ? `, ${b.place.label}` : ""}${chart.precision === "exact" ? ` (${clock(chart.at)}; tropical zodiac, ${chart.houseSystem} houses)` : ""}`,
    `Positions: ${[...chart.placements, ...(chart.ascendant ? [chart.ascendant, chart.midheaven!] : [])].map(placementFact).join("; ")}.`,
  ];
  if (chart.missing.length) lines.push(
    `Not known: the birth ${chart.missing.join(" and ")}${b.placeText && !b.place ? ` (“${b.placeText}” could not be found on the map just now)` : ""}. So there is no rising sign, Midheaven or houses here. Do not guess them; ask, if it matters to the question.`);
  chart.notes.forEach((note) => lines.push(`Note: ${note}`));
  lines.push("What follows from it, strongest first:", ...select(readChart(chart), chart, want, brief ? 5 : 8).map(line));
  for (const n of want.houses) if (chart.houseCusps) {
    const here = chart.placements.filter((p) => p.house === n);
    lines.push(`- House ${n} (${HOUSES[n - 1].where}): ${here.length ? here.map((p) => p.name).join(", ") : `no bodies in it, which is ordinary; it opens in ${SIGNS[Math.floor(chart.houseCusps[n - 1] / 30) % 12].name}`}.`);
  }
  return lines;
}

/** Meanings asked about in general, from what she has studied, or her vocabulary where she has not yet. */
function meanings(want: ReturnType<typeof focus>, prompt: string, memory: ConceptMemory): string[] {
  const held = (term: string, fallback: string) => memory.studiedConcept(ASTROLOGY_FIELD, term)?.meaning ?? fallback;
  const out: string[] = [];
  for (const i of want.signs.slice(0, 3)) out.push(`- ${SIGNS[i].name}: ${held(SIGNS[i].name, describeSign(SIGNS[i]))}`);
  const named = Object.values(POINTS).filter((p) => new RegExp(`\\b${p.name}\\b`, "i").test(prompt) || (p.id === "ascendant" && /\brising\b/i.test(prompt)));
  for (const p of named.slice(0, 3)) out.push(`- ${p.name}: ${held(p.name, `${p.about}. It spends ${p.pace}.`)}`);
  for (const n of [...want.houses].slice(0, 2)) out.push(`- House ${n}: ${held(`house ${n}`, HOUSES[n - 1].where)}`);
  for (const a of want.aspects.slice(0, 2)) out.push(`- ${a.type}: ${held(a.type, `${a.angle}° apart, within ${a.orb}°: ${a.meaning}`)}`);
  return out;
}

const BOUNDARY: Record<string, string> = {
  health: "This touches health. Do not read illness, pregnancy or recovery from a chart; say so kindly and point to a doctor for the real question.",
  legal: "This touches a legal matter. Do not read an outcome from a chart; say so and point to someone qualified.",
  money: "This touches money. Do not read gains, losses or timing from a chart; say so plainly.",
  fate: "This asks about death or a fixed fate. A chart cannot show that and you do not answer as if it could. Answer the worry behind it.",
};

const isBody = (id: PointId): id is BodyId => (BODY_IDS as readonly string[]).includes(id);
function bodyNow(id: BodyId, now: Date): string {
  const b = bodyPosition(id, now), p = toSignPosition(b.longitude);
  return `${p.degree}° ${p.sign}, ${b.retrograde ? "retrograde" : id === "sun" || id === "moon" ? "it never goes retrograde" : "moving forward, not retrograde"}`;
}

/* ----------------------------------- turn ----------------------------------- */

/** The astrology this turn needs, or null when the turn is not about it. Never throws for bad input. */
export async function astrologyForTurn(input: AstrologyTurnInput): Promise<AstrologyTurn | null> {
  const { prompt } = input;
  const now = input.now ?? new Date();
  const conversationId = input.conversationId ?? null;
  const memory = input.memory ?? ConceptMemory.getInstance();
  const people = input.store ? new ChartPeople(input.userId ?? null, input.store) : new ChartPeople(input.userId ?? null);
  const history = (input.messages ?? []).filter((m) => m.role === "user" || m.role === "assistant");
  const lastEntry = history[history.length - 1];
  const messages = lastEntry?.role === "user" && textOf(lastEntry) === prompt ? history : [...history, { role: "user", content: prompt }];

  const said = gather(messages, now);
  if (said.forgotNow) {
    const count = people.forget(/\b(?:everyone|everybody|all)\b/i.test(prompt) ? "all" : "self");
    return { charts: [], asked: [], text: `## ASTROLOGY FOR THIS TURN\nThey asked you to forget birth data. ${count > 0 ? `Done: ${count} saved record(s) removed from this device.` : "There was none saved."} Confirm it simply, and say that messages they already typed stay in the chat until they delete them. Do not repeat the data.` };
  }

  const topical = isAstrologyTopic(prompt) || said.inPrompt.size > 0;
  const followUp = !topical && continues(messages, said.at);
  if (!topical && !followUp) return null;

  /* Save what was said, looking up places once. */
  const lookup = input.lookup ?? ((query: string) => findPlace(query, fetch, 10));
  const asked: string[] = [];
  const problems: string[] = [];
  for (const [key, told] of said.told) {
    const saved = key === SELF ? people.self(conversationId, null) : people.named(key);
    // A partial statement ("I was born at 7am") completes what is already known about the same person.
    const base = saved && (!told.date || told.date === saved.birth.date) ? saved.birth : null;
    const date = told.date ?? base?.date;
    const who = key === SELF ? "them" : told.subject.kind === "other" ? told.subject.label : key;
    if (!date) {
      if (said.inPrompt.has(key) || topical) problems.push(told.ambiguousDate
        ? `The birth date for ${who} can be read two ways: ${told.ambiguousDate[0]} or ${told.ambiguousDate[1]}. Ask which before saying anything about the chart.`
        : `There is no full, valid birth date for ${who} yet (day, month and year). Ask for it before saying anything about the chart.`);
      continue;
    }
    const time = told.time ?? base?.time ?? null;
    const placeText = told.placeText ?? base?.placeText;
    const samePlace = base && (!told.placeText || plain(told.placeText) === plain(base.placeText ?? "")) ? base.place : null;
    const place = samePlace ?? (placeText ? await resolvePlace(placeText, lookup) : null);
    const birth: BirthData = { date, time, place, ...(placeText ? { placeText } : {}) };
    const invalid = validateBirth(birth, now);
    if (invalid) { problems.push(`${invalid} Ask ${who === "them" ? "them" : `about ${who}`} to check it.`); continue; }
    if (saved && JSON.stringify(saved.birth) === JSON.stringify(birth) && (key !== SELF || saved.conversationId === conversationId)) continue;
    people.remember(told.subject, birth, { conversationId, name: said.name, correcting: told.correcting, at: now.getTime() });
  }

  /* Whose charts does this turn need? */
  const chosen: Array<{ who: string; person: SavedPerson }> = [];
  const choose = (who: string, person: SavedPerson | null) => { if (person && !chosen.some((c) => c.person.key === person.key)) chosen.push({ who, person }); };
  const self = people.self(conversationId, said.name ?? input.userName ?? null);
  const study = HER_STUDY.test(prompt) && !said.inPrompt.size;
  const mentioned = people.mentioned(prompt);
  const aboutMe = said.inPrompt.has(SELF) || (ABOUT_ME.test(prompt.replace(/\b(?:tell|give|show|teach|explain to|remind) me\b|\bmy (?:sister|brother|mom|mum|mother|dad|father|son|daughter|wife|husband|partner|girlfriend|boyfriend|friend|cousin|boss)\b/gi, " ")) && !study);
  if (aboutMe) choose("the person you are talking to", self);
  for (const person of mentioned) choose(person.label, person);
  for (const key of said.inPrompt) if (key !== SELF) { const p = people.named(key); choose(p?.label ?? key, p); }
  if (chosen.length === 0 && said.last?.kind === "other" && (followUp || /\b(?:he|she|they|him|her|his|their|them)\b/i.test(prompt))) choose(said.last.label, people.named(said.last.key));
  if (chosen.length === 0 && followUp) choose("the person you are talking to", self);

  const charts = chosen.slice(0, 2).map(({ who, person }) => ({ who, chart: computeChart(who, person.birth) }));
  const want = focus(prompt);
  const lines: string[] = ["## ASTROLOGY FOR THIS TURN (computed now; use it in your own voice, do not recite it)", ASTROLOGY_STANCE];

  if (!isAstrologyTopic(prompt) && !followUp && !messages.slice(-6, -1).some((m) => isAstrologyTopic(textOf(m)))) {
    lines.push("They gave a birth date but did not ask about astrology. Answer what they said first. The chart below is there if it helps; offer it at most once.");
  }

  const boundary = asksForForbiddenPrediction(prompt);
  if (boundary) lines.push(BOUNDARY[boundary]);
  lines.push(...problems);
  for (const { who, chart } of charts) lines.push(...chartLines(chart, who, want, charts.length > 1 || boundary !== null));
  if (charts.length === 2) lines.push(`### Between ${charts[0].who} and ${charts[1].who}`, ...readBetween(charts[0].chart, charts[1].chart).slice(0, 6).map(line).map((l) => l.replaceAll("the person you are talking to's", "their own")));

  const conflict = aboutMe ? people.conflictingSelf(conversationId) : null;
  if (conflict) lines.push(`In an earlier conversation someone gave a different birth date as their own (${conflict.birth.date}). Use the one from this conversation; if it matters, ask whether it is a correction or a different person.`);
  if (aboutMe && !self && problems.length === 0 && !study) {
    asked.push("birth");
    lines.push("You do not have this person's birth data. Do not use anyone else's chart and do not guess. If they want their own chart, ask for the date, the exact time and the city of birth, and say that the date alone already gives most planets.");
  }
  for (const m of charts.flatMap(({ chart }) => chart.missing)) if (!asked.includes(m)) asked.push(m);

  // A forbidden "will I…?" gets no transits: they would read as an answer about timing.
  if (boundary === null && (NOW_WORDS.test(prompt) || (charts.length === 0 && want.signs.length + want.aspects.length + want.houses.size === 0 && !study && !aboutMe))) {
    lines.push(`### The sky at ${clock(now)}`, ...readSky(now).slice(0, 5).map(line));
    for (const id of want.points) if (isBody(id)) lines.push(`- ${POINTS[id].name} itself, now: ${bodyNow(id, now)}.`);
    const moon = nextIngress("moon", now, 4);
    if (moon) lines.push(`- The Moon enters ${moon.sign} at ${clock(moon.at)}.`);
    for (const { who, chart } of charts) lines.push(`Touching the chart of ${who}:`, ...readTransits(chart, now).slice(0, 4).map(line));
  }
  if (charts.length === 0) { const terms = meanings(want, prompt, memory); if (terms.length) lines.push("### What these mean", ...terms); }
  if (study) lines.push("### Your own astrology study (your record; answer from it)", describeStudy(studyRecord(memory)));

  lines.push("How to use this: answer what was asked with the two or three points that matter, name the placement each comes from, and speak in tendencies (“tends to”, “traditionally”), never certainties. Where two signals disagree, say so. No medical, legal or money predictions. The person knows themselves better than a chart does.");
  return { text: lines.join("\n"), charts: charts.map((c) => c.chart), asked };
}
