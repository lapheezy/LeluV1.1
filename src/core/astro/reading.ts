/**
 * The reasoning layer: from computed positions to things that can be said.
 *
 * Every insight carries `because`, the computed facts it rests on. There are no stored readings; change the
 * birth minute and the insights change with the chart. What it returns is material for her own reply, not a
 * script: the order is by weight, and signals that disagree are named as disagreeing, since that tension is
 * usually the most human part of a chart.
 */
import { allBodies, toSignPosition, transitAspects, type BodyId, type BodyPosition } from "./ephemeris";
import {
  ASPECTS, ELEMENTS, HOUSES, MODALITIES, MOON_PHASES, POINTS, RETROGRADE_MEANING, SIGNS, signByName,
  type Element, type PointId, type SignKnowledge,
} from "./knowledge";
import { aspectsBetween, aspectsWithin, dominant, moonAge, placementOf, type ChartAspect, type PersonChart, type Placement } from "./chart";

export interface Insight {
  /** What kind of statement this is, so a caller can pick the parts a question needs. */
  kind: "core" | "placement" | "ruler" | "balance" | "cluster" | "aspect" | "tension" | "sky" | "transit" | "between";
  text: string;
  because: string[];
  weight: number;
  points: PointId[];
}

const signOf = (p: Placement): SignKnowledge => signByName(p.sign)!;
const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
const deg = (orb: number) => `${orb.toFixed(1)}° from exact`;

export function placementFact(p: Placement): string {
  if (p.possibleSigns) return `${p.name}: ${p.possibleSigns.join(" or ")} (it changed sign around then; the exact time and place decide)`;
  const where = p.position ?? p.sign;
  return `${p.name} ${where}${p.house ? `, ${ordinal(p.house)} house` : ""}${p.retrograde && !p.id.endsWith("Node") ? ", retrograde" : ""}`;
}

/** What one placement says: the point's subject, the sign's manner, the house's setting. */
export function readPlacement(p: Placement): Insight | null {
  if (p.possibleSigns) return null;
  const point = POINTS[p.id];
  const sign = signOf(p);
  const house = p.house && p.id !== "ascendant" && p.id !== "midheaven" ? HOUSES[p.house - 1] : null;
  const personal = { personal: 6, point: 5, social: 3, generational: 1 }[point.scale];
  const core = p.id === "sun" || p.id === "moon" || p.id === "ascendant";
  return {
    kind: core ? "core" : "placement",
    text:
      `${p.name} in ${p.sign}: ${point.about}, which goes about it by ${sign.manner}` +
      (house ? `; it shows up in ${house.where}` : "") +
      `. Gift: ${sign.gift}; overdone: ${sign.overdone}.` +
      (point.scale === "generational" ? ` (Shared by everyone born within a few years, so ${house ? "the house is the personal part" : "it says little about one person"}.)` : ""),
    because: [placementFact(p)],
    weight: personal + (core ? 4 : 0) + (p.house && HOUSES[p.house - 1].kind === "angular" ? 1 : 0),
    points: [p.id],
  };
}

/** `measured` false: the aspect holds for the whole birth window, but its exact distance is not known. */
function readAspect(x: ChartAspect, kind: Insight["kind"] = "aspect", names: [string, string] = ["", ""], measured = true): Insight {
  const k = ASPECTS[x.type];
  const [a, b] = [POINTS[x.a], POINTS[x.b]];
  const both = [a, b].filter((p) => p.scale === "personal").length;
  const own = (who: string, p: { name: string; about: string }) => (who ? `${who}'s ${p.name}` : p.name) + ` (${p.about})`;
  return {
    kind,
    text: `${own(names[0], a)} ${k.relation} ${own(names[1], b)}: ${k.meaning}.`,
    because: [`${a.name} ${k.glyph} ${b.name}, ${k.type}, ${measured ? `${deg(x.orb)} (counts within ${k.orb}°)` : "at any time that day"}`],
    // Closer is stronger; two slow planets together describe a generation, not a person.
    weight: both * 3 + 3 * (1 - x.orb / k.orb),
    points: [x.a, x.b],
  };
}

const friendly = (a: Element, b: Element) =>
  a === b || (["fire", "air"].includes(a) && ["fire", "air"].includes(b)) || (["earth", "water"].includes(a) && ["earth", "water"].includes(b));

/** Everything this chart supports, strongest first. */
export function readChart(chart: PersonChart): Insight[] {
  const out: Insight[] = [];
  const all = [...chart.placements, ...(chart.ascendant ? [chart.ascendant] : []), ...(chart.midheaven ? [chart.midheaven] : [])];
  for (const p of all) {
    const insight = readPlacement(p);
    if (insight) out.push(insight);
  }
  const known = (id: PointId) => {
    const p = placementOf(chart, id);
    return p && !p.possibleSigns ? p : null;
  };
  const sun = known("sun"), moon = known("moon"), rising = known("ascendant");

  if (sun && moon) {
    const [s, m] = [signOf(sun), signOf(moon)];
    const easy = friendly(s.element, m.element);
    out.push({
      kind: easy ? "balance" : "tension",
      text: s === m
        ? `What drives this person and what comforts them speak the same language (${s.name}), so the signal is strong and there is little inner argument to check it.`
        : easy
          ? `What energises them (${ELEMENTS[s.element].name}: ${ELEMENTS[s.element].about}) and what comforts them (${ELEMENTS[m.element].name}: ${ELEMENTS[m.element].about}) get along.`
          : `Two different needs: energy comes from ${ELEMENTS[s.element].about}, but safety comes from ${ELEMENTS[m.element].about}. Neither is the real one; both are.`,
      because: [placementFact(sun), placementFact(moon), `${s.element} and ${m.element} are ${easy ? "compatible" : "unlike"} elements`],
      weight: 9, points: ["sun", "moon"],
    });
  }
  if (sun && rising && sun.sign !== rising.sign) {
    out.push({
      kind: "tension",
      text: `People meet ${rising.sign} first (${signOf(rising).qualities.join(", ")}) and find ${sun.sign} (${signOf(sun).qualities.join(", ")}) underneath.`,
      because: [placementFact(rising), placementFact(sun)],
      weight: 8, points: ["ascendant", "sun"],
    });
  }
  if (rising) {
    const ruler = known(signOf(rising).ruler);
    if (ruler) {
      const house = ruler.house ? HOUSES[ruler.house - 1] : null;
      out.push({
        kind: "ruler",
        text: `${ruler.name} rules this chart because ${rising.sign} rises, so where it sits matters more than usual: ${ruler.sign}${house ? `, in ${house.where}` : ""}.`,
        because: [placementFact(rising), placementFact(ruler)],
        weight: 7, points: ["ascendant", ruler.id],
      });
    }
  }

  const element = dominant(chart.elements);
  if (element) out.push({
    kind: "balance", weight: 5, points: [],
    text: `${ELEMENTS[element].name} is the loudest element: someone who ${ELEMENTS[element].lots}.`,
    because: [`${chart.elements[element]} of ten bodies in ${element} signs`],
  });
  // An absent element is only a fact when every body's sign is known.
  if (Object.values(chart.elements).reduce((a, b) => a + b, 0) === 10) {
    for (const e of Object.keys(chart.elements) as Element[]) if (chart.elements[e] === 0) out.push({
      kind: "balance", weight: 5, points: [],
      text: `No body in ${ELEMENTS[e].name}: someone who ${ELEMENTS[e].little}.`,
      because: [`0 of ten bodies in ${e} signs`],
    });
  }
  const modality = dominant(chart.modalities);
  if (modality) out.push({
    kind: "balance", weight: 3, points: [],
    text: `Mostly ${modality} signs. ${MODALITIES[modality].name} ${MODALITIES[modality].about}.`,
    because: [`${chart.modalities[modality]} of ten bodies in ${modality} signs`],
  });

  for (const sign of SIGNS) {
    const here = chart.placements.slice(0, 10).filter((p) => p.sign === sign.name && !p.possibleSigns);
    if (here.length >= 3) out.push({
      kind: "cluster", weight: 4 + here.length, points: here.map((p) => p.id),
      text: `${here.length} bodies gather in ${sign.name}, so its way of doing things (${sign.manner}) colours several parts of life at once.`,
      because: here.map(placementFact),
    });
  }
  for (const x of chart.aspects) out.push(readAspect(x, "aspect", ["", ""], chart.precision === "exact"));
  return out.sort((a, b) => b.weight - a.weight);
}

/** Where two charts touch, tightest and most personal first. */
export function readBetween(a: PersonChart, b: PersonChart): Insight[] {
  return aspectsBetween(a, b).map((x) => readAspect(x, "between", [a.person, b.person])).sort((x, y) => y.weight - x.weight);
}

export function moonPhase(bodies: BodyPosition[]): (typeof MOON_PHASES)[number] & { age: number } {
  const age = moonAge(bodies);
  // Each named phase is centred on its angle: New Moon covers 337.5°–22.5°.
  return { ...MOON_PHASES[Math.floor(((age + 22.5) % 360) / 45)], age };
}

const DAY = 86_400_000;

/** The next time a body changes sign, to the minute, or null within `days`. */
export function nextIngress(id: BodyId, at: Date, days: number): { at: Date; sign: string } | null {
  const sign = (t: number) => toSignPosition(allBodies(new Date(t)).find((b) => b.id === id)!.longitude).signIndex;
  const start = sign(at.getTime());
  const step = id === "moon" ? DAY / 4 : DAY;
  for (let t = at.getTime() + step; t <= at.getTime() + days * DAY; t += step) {
    if (sign(t) === start) continue;
    let [lo, hi] = [t - step, t];
    while (hi - lo > 60_000) { const mid = (lo + hi) / 2; if (sign(mid) === start) lo = mid; else hi = mid; }
    return { at: new Date(hi), sign: SIGNS[sign(hi)].name };
  }
  return null;
}

/** Why the sky looks the way it does at this moment: the astronomy first, then what it is taken to mean. */
export function readSky(at: Date): Insight[] {
  const bodies = allBodies(at);
  const body = (id: BodyId) => bodies.find((b) => b.id === id)!;
  const sign = (id: BodyId) => SIGNS[toSignPosition(body(id).longitude).signIndex];
  const stamp = (id: BodyId) => { const p = toSignPosition(body(id).longitude); return `${POINTS[id].name} ${p.degree}° ${p.sign}`; };
  const out: Insight[] = [];

  const season = sign("sun");
  out.push({
    kind: "sky", weight: 9, points: ["sun"],
    text: `The Sun is in ${season.name}: the ${season.modality} ${season.element} part of the year, which goes about things by ${season.manner}.`,
    because: [stamp("sun")],
  });
  const phase = moonPhase(bodies);
  const lit = Math.round((50 * (1 - Math.cos((phase.age * Math.PI) / 180))));
  out.push({
    kind: "sky", weight: 9, points: ["moon"],
    text: `${phase.name} in ${sign("moon").name}: ${phase.about}, with a mood that leans toward ${sign("moon").manner}. It looks ${lit}% lit because it stands ${Math.round(phase.age)}° ahead of the Sun.`,
    because: [stamp("moon"), stamp("sun")],
  });
  const back = bodies.filter((b) => b.retrograde);
  if (back.length) out.push({
    kind: "sky", weight: 7, points: back.map((b) => b.id),
    text: `Retrograde now: ${back.map((b) => `${b.name} in ${sign(b.id).name} (${POINTS[b.id].about})`).join("; ")}. ${RETROGRADE_MEANING}`,
    because: back.map((b) => `${b.name} moving ${b.speed.toFixed(2)}° a day`),
  });
  for (const x of aspectsWithin(bodies).filter((x) => x.orb <= 3)) {
    const insight = readAspect(x, "sky");
    // A pair of slow planets is the weather of the year, not of today.
    out.push({ ...insight, weight: Math.min(8, insight.weight) });
  }
  return out.sort((a, b) => b.weight - a.weight);
}

/** How today's sky touches one person's chart. */
export function readTransits(chart: PersonChart, at: Date): Insight[] {
  const sky = allBodies(at);
  const certain = new Set(chart.precision === "exact" ? chart.bodies.map((b) => b.id) : chart.bodies.filter((b) => b.id !== "moon").map((b) => b.id));
  return transitAspects(sky, chart.bodies)
    .filter((x) => certain.has(x.natal) && x.orb <= 3 && x.transit !== "moon")
    .map((x) => {
      const k = ASPECTS[x.type];
      const [t, n] = [POINTS[x.transit], POINTS[x.natal]];
      const slow = t.scale === "personal" ? 0 : 3;
      return {
        kind: "transit" as const,
        text: `${t.name} (${t.about}) now ${k.relation} their natal ${n.name} (${n.about}): ${k.meaning}; ${x.applying ? "building" : "easing off"}.`,
        because: [`transiting ${t.name} ${k.type} natal ${n.name}, ${deg(x.orb)}`],
        weight: slow + (n.scale === "personal" ? 3 : 0) + (3 - x.orb),
        points: [x.transit, x.natal] as PointId[],
      };
    })
    .sort((a, b) => b.weight - a.weight);
}
