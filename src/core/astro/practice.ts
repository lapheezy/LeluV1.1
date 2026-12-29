/**
 * How she checks herself, against the real sky rather than against her own notes.
 *
 * Each lesson carries a working rule. The first is the shortcut everybody repeats ("the Sun changes sign on
 * fixed dates", "Mercury is in your Sun sign"). She predicts with it on fresh random cases, the ephemeris
 * says what is true, and the misses are recorded. A rule that fails is replaced by a better one, which is
 * then tested the same way on cases it has not seen. She may hold back an answer when her rule says it
 * cannot be known that way: that is counted, not scored as right.
 *
 * Which rule she uses is read from her concept memory (how many times she corrected it), so forgetting is
 * real: with an empty memory she starts from the shortcut again.
 */
import * as A from "astronomy-engine";
import ConceptMemory, { type ConceptCheck, type StudiedConceptInput } from "../learning/ConceptMemory";
import { allBodies, angleDiff, apparentEcliptic, bodyPosition, computeAngles, computeHouses, houseOf, norm360, toSignPosition, type BodyId } from "./ephemeris";
import { ASPECTS, ELEMENTS, HOUSES, MODALITIES, MOON_PHASES, POINTS, SIGNS, describeSign, type AspectKnowledge, type PointId } from "./knowledge";
import { aspectsWithin, birthWindow, computeChart, type BirthData } from "./chart";
import { readChart } from "./reading";
import { ASTROLOGY_FIELD, lessonById, ruleTerm } from "./curriculum";

const DAY = 86_400_000;

/** Small seeded generator (mulberry32): each round gets new cases, and a round can be repeated exactly. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Random = () => number;

const randomDate = (r: Random) => new Date(Date.UTC(1930, 0, 1) + Math.floor(r() * 90 * 365.25) * DAY + Math.floor(r() * 1440) * 60_000);
const day = (d: Date) => d.toISOString().slice(0, 10);
const signOf = (lon: number) => toSignPosition(lon).sign;
const signIndex = (lon: number) => toSignPosition(lon).signIndex;
const sunLon = (d: Date) => apparentEcliptic("sun", d).lon;

/** One case: what she says (null = holds back), and what the sky says. */
interface Case { ask: string; said: string | null; truth: string }
interface Rule { says: string; ask: (r: Random) => Case; cases: number }
interface LessonPlan { concepts: () => StudiedConceptInput[]; rules: Rule[] }

/* --------------------------------- signs --------------------------------- */

/** The dates printed in every horoscope column: the first day of Aries … Pisces, as [month, day]. */
const COLUMN_DATES: Array<[number, number]> = [[3, 21], [4, 20], [5, 21], [6, 21], [7, 23], [8, 23], [9, 23], [10, 23], [11, 22], [12, 22], [1, 20], [2, 19]];
function columnSign(d: Date): { sign: string; margin: number } {
  let best = { sign: "", since: Infinity }, margin = Infinity;
  COLUMN_DATES.forEach(([m, dd], i) => {
    for (const y of [d.getUTCFullYear() - 1, d.getUTCFullYear(), d.getUTCFullYear() + 1]) {
      const days = Math.floor((d.getTime() - Date.UTC(y, m - 1, dd)) / DAY);
      if (days >= 0 && days < best.since) best = { sign: SIGNS[i].name, since: days };
      margin = Math.min(margin, Math.abs((d.getTime() - Date.UTC(y, m - 1, dd, 12)) / DAY));
    }
  });
  return { sign: best.sign, margin };
}
/** Half the cases fall near a sign change, where the shortcut is tested hardest. */
function birthdayCase(r: Random): Date {
  if (r() < 0.5) return randomDate(r);
  const [m, d] = COLUMN_DATES[Math.floor(r() * 12)];
  return new Date(Date.UTC(1930 + Math.floor(r() * 90), m - 1, d) + (r() * 4 - 2) * DAY);
}

/* -------------------------------- aspects -------------------------------- */

const BY_SIGNS = ["conjunction", null, "sextile", "square", "trine", null, "opposition"] as const;
function aspectByDegrees(a: number, b: number): string {
  const apart = Math.abs(angleDiff(a, b));
  const hit = (Object.values(ASPECTS) as AspectKnowledge[]).find((x) => Math.abs(apart - x.angle) <= x.orb);
  return hit?.type ?? "no aspect";
}
function pairCase(r: Random): { ask: string; a: number; b: number; truth: string } {
  for (;;) {
    const bodies = allBodies(randomDate(r));
    const i = Math.floor(r() * 10), j = Math.floor(r() * 10);
    if (i === j) continue;
    const [x, y] = [bodies[Math.min(i, j)], bodies[Math.max(i, j)]];
    const found = aspectsWithin(bodies).find((k) => k.a === x.id && k.b === y.id);
    const at = (p: typeof x) => { const s = toSignPosition(p.longitude); return `${p.name} ${s.degree}° ${s.sign}`; };
    return { ask: `${at(x)} and ${at(y)}`, a: x.longitude, b: y.longitude, truth: found?.type ?? "no aspect" };
  }
}

/* ------------------------------ retrogrades ------------------------------ */

const OUTER: BodyId[] = ["mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
const fromSun = (id: BodyId, d: Date) => Math.abs(angleDiff(apparentEcliptic(id, d).lon, sunLon(d)));
let turningPoints: Record<string, [number, number]> | null = null;
/**
 * Where each outer planet turns, learned by watching: over sampled days, the widest separation from the Sun
 * while still moving forward, and the narrowest while already moving back.
 */
function learnTurningPoints(): Record<string, [number, number]> {
  if (turningPoints) return turningPoints;
  const r = seeded(20260101);
  const learned: Record<string, [number, number]> = {};
  for (const id of OUTER) {
    let forward = 0, back = 180;
    for (let i = 0; i < 260; i += 1) {
      const d = randomDate(r), apart = fromSun(id, d);
      if (apart < 80 || apart > 160) continue;
      if (bodyPosition(id, d).retrograde) back = Math.min(back, apart); else forward = Math.max(forward, apart);
    }
    // Between the two she has seen both, or neither: leave a few degrees and hold back there.
    learned[id] = [Math.min(back, forward) - 4, Math.max(back, forward) + 4];
  }
  return (turningPoints = learned);
}
const retrogradeCase = (r: Random) => {
  const id = OUTER[Math.floor(r() * OUTER.length)], d = randomDate(r);
  return { id, d, apart: fromSun(id, d), truth: bodyPosition(id, d).retrograde ? "retrograde" : "direct" };
};

/* --------------------------------- plans --------------------------------- */

const src = "LÉLU's astrology vocabulary, checked against the computed sky";
const point = (id: PointId): StudiedConceptInput => ({
  term: POINTS[id].name, display: POINTS[id].name, source: src,
  meaning: `${POINTS[id].about}. It asks: ${POINTS[id].question} It spends ${POINTS[id].pace}.`,
});
const randomBirth = (r: Random): BirthData => {
  const latitude = Math.round((r() * 110 - 50) * 100) / 100, longitude = Math.round((r() * 360 - 180) * 100) / 100;
  const d = randomDate(r);
  return { date: day(d), time: d.toISOString().slice(11, 16), place: { label: `${latitude}, ${longitude}`, latitude, longitude, timeZone: "UTC" } };
};

export const PLANS: Record<string, LessonPlan> = {
  signs: {
    concepts: () => SIGNS.map((s) => ({
      term: s.name, display: s.name, meaning: describeSign(s), source: src,
      relations: [{ term: s.element, kind: "kind-of" }, { term: s.modality, kind: "kind-of" }, { term: SIGNS[(s.index + 6) % 12].name.toLowerCase(), kind: "contrasts-with" }],
    })),
    rules: [
      { cases: 24, says: "The Sun changes sign on the fixed dates printed in horoscope columns.",
        ask: (r) => { const d = birthdayCase(r); return { ask: `Sun sign on ${day(d)}`, said: columnSign(d).sign, truth: signOf(sunLon(d)) }; } },
      { cases: 24, says: "The printed dates are only right away from the edges: within two days of a sign change I compute the Sun for that year and time instead of guessing.",
        ask: (r) => { const d = birthdayCase(r), c = columnSign(d); return { ask: `Sun sign on ${day(d)}`, said: c.margin <= 2.5 ? null : c.sign, truth: signOf(sunLon(d)) }; } },
    ],
  },
  planets: {
    concepts: () => (["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "northNode", "southNode"] as PointId[]).map(point),
    rules: [
      { cases: 20, says: "Mercury is always in the same sign as the Sun.",
        ask: (r) => { const d = randomDate(r); return { ask: `Mercury's sign on ${day(d)}, with the Sun in ${signOf(sunLon(d))}`, said: signOf(sunLon(d)), truth: signOf(apparentEcliptic("mercury", d).lon) }; } },
      { cases: 20, says: "Mercury stays within 28° of the Sun, so it is in the Sun's sign or one beside it, never further; which one has to be computed.",
        ask: (r) => { const d = randomDate(r), gap = Math.abs(((signIndex(apparentEcliptic("mercury", d).lon) - signIndex(sunLon(d)) + 18) % 12) - 6);
          return { ask: `Is Mercury within one sign of the Sun on ${day(d)}?`, said: "yes", truth: gap <= 1 ? "yes" : "no" }; } },
    ],
  },
  aspects: {
    concepts: () => (Object.values(ASPECTS) as AspectKnowledge[]).map((x) => ({
      term: x.type, display: x.type, source: src, meaning: `${x.angle}° apart, counted within ${x.orb}°. ${x.tone}: ${x.meaning}.`,
    })),
    rules: [
      { cases: 24, says: "The aspect between two planets follows from their signs: four signs apart is a trine, three a square.",
        ask: (r) => { const p = pairCase(r), n = Math.abs(((signIndex(p.a) - signIndex(p.b) + 18) % 12) - 6); return { ask: p.ask, said: BY_SIGNS[n] ?? "no aspect", truth: p.truth }; } },
      { cases: 24, says: "An aspect is a distance in degrees with an orb, so I measure it; signs alone both invent aspects and hide real ones.",
        ask: (r) => { const p = pairCase(r); return { ask: p.ask, said: aspectByDegrees(p.a, p.b), truth: p.truth }; } },
    ],
  },
  houses: {
    concepts: () => [
      ...HOUSES.map((h) => ({ term: `house ${h.number}`, display: `House ${h.number}`, meaning: `${h.where}. It asks: ${h.question} (${h.kind})`, source: src })),
      point("ascendant"), point("midheaven"),
    ],
    rules: [
      { cases: 20, says: "A new sign rises every two hours, so I can count forward from a known rising sign.",
        ask: (r) => { const d = randomDate(r), lat = Math.round(r() * 100 - 45), lon = Math.round(r() * 360 - 180), later = new Date(d.getTime() + 2 * 3_600_000);
          const now = signIndex(computeAngles(d, lat, lon).ascendant);
          return { ask: `Rising sign two hours after ${SIGNS[now].name} rose at latitude ${lat}° on ${day(d)}`, said: SIGNS[(now + 1) % 12].name, truth: signOf(computeAngles(later, lat, lon).ascendant) }; } },
      { cases: 20, says: "Two hours a sign is only an average and depends on latitude, so without an exact time and place I name no rising sign. What I can check: the Sun is in houses 7 to 12 exactly when the birth was in daylight.",
        ask: (r) => { const b = randomBirth(r), d = new Date(`${b.date}T${b.time}:00Z`), p = b.place!;
          const angles = computeAngles(d, p.latitude, p.longitude);
          // The horizon comes from a separate route through the astronomy library, not from the houses.
          const eq = A.Equator(A.Body.Sun, d, new A.Observer(p.latitude, p.longitude, 0), true, true);
          const height = A.Horizon(d, new A.Observer(p.latitude, p.longitude, 0), eq.ra, eq.dec).altitude;
          return { ask: `Was it daylight at ${p.label} on ${b.date} ${b.time} UT?`, said: Math.abs(height) < 0.1 ? null : houseOf(sunLon(d), computeHouses(angles, p.latitude).cusps) >= 7 ? "day" : "night", truth: height > 0 ? "day" : "night" }; } },
    ],
  },
  elements: {
    concepts: () => [
      ...Object.entries(ELEMENTS).map(([id, e]) => ({ term: id, display: e.name, meaning: `${e.about}. Strong in a chart: ${e.lots}. Absent: ${e.little}.`, source: src })),
      ...Object.entries(MODALITIES).map(([id, m]) => ({ term: id, display: m.name, meaning: m.about, source: src })),
    ],
    rules: [
      { cases: 20, says: "The Sun sign's element is the main element of the chart.",
        ask: (r) => { const d = randomDate(r), bodies = allBodies(d), count: Record<string, number> = {};
          for (const b of bodies) { const e = SIGNS[signIndex(b.longitude)].element; count[e] = (count[e] ?? 0) + 1; }
          const mine = SIGNS[signIndex(sunLon(d))].element, top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
          return { ask: `Main element on ${day(d)}, with the Sun in ${mine}`, said: mine, truth: count[mine] === top[1] ? mine : top[0] }; } },
      { cases: 20, says: "One planet is a tenth of the picture, so I count all ten and only call an element dominant when it leads with at least four.",
        ask: (r) => { const b = randomBirth(r), chart = computeChart("practice", b), count: Record<string, number> = {};
          for (const p of allBodies(chart.at)) { const e = SIGNS[signIndex(p.longitude)].element; count[e] = (count[e] ?? 0) + 1; }
          const ranked = Object.entries(count).sort((x, y) => y[1] - x[1]), lead = ranked[0][1] >= 4 && ranked[0][1] > (ranked[1]?.[1] ?? 0) ? ranked[0][0] : "none";
          const told = readChart(chart).find((i) => i.kind === "balance" && /loudest element/.test(i.text));
          return { ask: `Dominant element for a birth on ${b.date}`, said: told ? told.text.split(" ")[0].toLowerCase() : "none", truth: lead }; } },
    ],
  },
  moon: {
    concepts: () => MOON_PHASES.map((p) => ({ term: p.name, display: p.name, meaning: `${p.about}. The Moon is ${p.from}° ahead of the Sun.`, source: src })),
    rules: [
      { cases: 24, says: "The Moon moves about 13° a day, so I can name its sign three days ahead by adding 39.5°.",
        ask: (r) => { const d = randomDate(r), then = new Date(d.getTime() + 3 * DAY), guess = norm360(apparentEcliptic("moon", d).lon + 39.53);
          return { ask: `Moon sign three days after ${day(d)}`, said: signOf(guess), truth: signOf(apparentEcliptic("moon", then).lon) }; } },
      { cases: 24, says: "The Moon's speed swings between about 12° and 15° a day, so three days ahead I am only sure when the estimate lands well inside a sign; near an edge I compute it.",
        ask: (r) => { const d = randomDate(r), then = new Date(d.getTime() + 3 * DAY), guess = norm360(apparentEcliptic("moon", d).lon + 39.53), inside = guess % 30;
          return { ask: `Moon sign three days after ${day(d)}`, said: inside < 6 || inside > 24 ? null : signOf(guess), truth: signOf(apparentEcliptic("moon", then).lon) }; } },
    ],
  },
  retrogrades: {
    concepts: () => [
      { term: "retrograde", display: "Retrograde", source: src, meaning: "The planet appears to move backwards because Earth and it are passing each other; nothing reverses. Read as reviewing and redoing, not as bad luck." },
      { term: "station", display: "Station", source: src, meaning: "The days when a planet seems to stand still before it changes direction; its theme is felt as concentrated." },
    ],
    rules: [
      { cases: 24, says: "An outer planet is retrograde whenever it is more than 90° from the Sun.",
        ask: (r) => { const c = retrogradeCase(r); return { ask: `${POINTS[c.id].name} on ${day(c.d)}, ${Math.round(c.apart)}° from the Sun`, said: c.apart > 90 ? "retrograde" : "direct", truth: c.truth }; } },
      { cases: 24, says: "Each outer planet turns at its own distance from the Sun: Mars latest, Pluto earliest. I learned the turning points by watching the sky, and close to them I compute.",
        ask: (r) => { const c = retrogradeCase(r), [low, high] = learnTurningPoints()[c.id];
          return { ask: `${POINTS[c.id].name} on ${day(c.d)}, ${Math.round(c.apart)}° from the Sun`, said: c.apart < low ? "direct" : c.apart > high ? "retrograde" : null, truth: c.truth }; } },
    ],
  },
  applied: {
    concepts: () => [
      { term: "chart ruler", display: "Chart ruler", source: src, meaning: "The planet that rules the rising sign. Where it sits says where the person's life tends to gather." },
      { term: "synthesis", display: "Synthesis", source: src, meaning: "Weighing placements against each other instead of listing them; two that disagree are a tension to name, not an error to hide." },
      { term: "unknown birth time", display: "Unknown birth time", source: src, meaning: "No rising sign, no houses, and maybe two possible Moon signs. Say so and ask, rather than fill the gap." },
    ],
    rules: [
      { cases: 8, says: "Every statement about a person must name the placement it comes from, and what the birth data cannot support is left out.",
        ask: (r) => { const full = randomBirth(r), birth: BirthData = r() < 0.5 ? full : { ...full, time: null };
          const chart = computeChart("practice", birth), insights = readChart(chart);
          const facts = [...chart.placements, chart.ascendant, chart.midheaven].filter((p) => p !== null);
          // An aspect must hold at any moment the birth could have been, tried at random moments; everything
          // else must rest on a sign that is certain.
          const { from, to } = birthWindow(birth);
          const moments = [r(), r(), r()].map((x) => aspectsWithin(allBodies(new Date(from.getTime() + x * (to.getTime() - from.getTime())))));
          const holds = (points: PointId[]) => moments.every((found) => found.some((x) => points.includes(x.a) && points.includes(x.b)));
          const grounded = insights.every((i) => i.because.length > 0 &&
            (i.kind === "aspect" ? holds(i.points) : i.points.every((id) => facts.some((p) => p.id === id && !p.possibleSigns))));
          const overreach = !birth.time && insights.some((i) => i.points.includes("ascendant") || i.points.includes("midheaven") || /\bhouse\b/.test(i.because.join(" ")));
          return { ask: `A birth on ${birth.date}${birth.time ? ` at ${birth.time}` : ", time unknown"}`, said: grounded && !overreach ? "every statement grounded" : "a statement without support", truth: "every statement grounded" }; } },
    ],
  },
};

/* ------------------------------ one session ------------------------------ */

export interface StudySession {
  lessonId: string;
  knewBefore: number;
  concepts: number;
  added: string[];
  check: ConceptCheck;
  ruleBefore: string;
  ruleAfter: string;
}

/** Study one lesson: recall, learn, test herself on new cases, and correct what the test proves wrong. */
export function studyLesson(lessonId: string, options: { memory?: ConceptMemory; at?: number } = {}): StudySession {
  const lesson = lessonById(lessonId), plan = PLANS[lessonId];
  if (!lesson || !plan) throw new Error(`No astrology lesson called ${lessonId}.`);
  const memory = options.memory ?? ConceptMemory.getInstance();
  const at = options.at ?? Date.now();
  const term = ruleTerm(lessonId);

  const concepts = plan.concepts();
  const knewBefore = concepts.filter((c) => memory.studiedConcept(ASTROLOGY_FIELD, c.term)?.meaning === c.meaning).length;
  const held = memory.studiedConcept(ASTROLOGY_FIELD, term);
  const level = Math.max(0, plan.rules.findIndex((rule) => rule.says === held?.meaning));
  const rule = plan.rules[level];

  const seed = [...lessonId].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) + (held?.exposures ?? 0) * 7919;
  const random = seeded(seed);
  const check: ConceptCheck = { at, asked: rule.cases, right: 0, heldBack: 0, misses: [] };
  for (let i = 0; i < rule.cases; i += 1) {
    const c = rule.ask(random);
    if (c.said === null) check.heldBack += 1;
    else if (c.said === c.truth) check.right += 1;
    else check.misses.push(`${c.ask}: I said ${c.said}, the sky says ${c.truth}.`);
  }
  const missCount = check.misses.length;
  check.misses = check.misses.slice(0, 5);

  const better = missCount > 0 ? plan.rules[level + 1] : undefined;
  const write = (says: string) => ({ term, display: `Working rule: ${lesson.title}`, meaning: says, source: "tested against the computed sky" });
  const { added } = memory.study(ASTROLOGY_FIELD, [...concepts, write(rule.says)], at);
  memory.recordCheck(ASTROLOGY_FIELD, term, check);
  if (better) memory.study(ASTROLOGY_FIELD, [write(better.says)], at);

  return {
    lessonId, knewBefore, concepts: concepts.length,
    added: added.filter((name) => !name.startsWith("Working rule")),
    check, ruleBefore: rule.says, ruleAfter: (better ?? rule).says,
  };
}

/** The session as evidence lines, in the order that matters: learned, tested, wrong, corrected. */
export function sessionEvidence(s: StudySession): string[] {
  const { check } = s;
  const wrong = check.asked - check.right - check.heldBack;
  return [
    `I held ${s.knewBefore} of ${s.concepts} concepts on this before the session and hold all ${s.concepts} now.`,
    `I tested “${s.ruleBefore}” on ${check.asked} fresh cases against the computed sky: ${check.right} right, ${wrong} wrong${check.heldBack ? `, ${check.heldBack} where I held back` : ""}.`,
    s.ruleAfter !== s.ruleBefore ? `That rule did not hold, so I replaced it: ${s.ruleAfter}` : wrong > 0 ? "I keep the rule for now and will test it again soon." : "The rule held, so I keep it.",
    ...check.misses.map((miss) => `Got wrong: ${miss}`),
  ];
}
