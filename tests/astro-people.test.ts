/**
 * LÉLU — A CHART FOR ANYONE
 *
 * CATEGORY: unit. Strangers' charts against a reference that shares no code with hers: Swiss Ephemeris for the
 * positions and houses, Python's IANA data for the time zones (scripts/astro/make-reference-charts.py).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { angleDiff } from "../src/core/astro/ephemeris";
import { computeChart, meanNorthNode, placementOf, type BirthPlace } from "../src/core/astro/chart";
import { parseBirth, birthSubject } from "../src/core/astro/birthData";
import ChartPeople, { type PeopleStore } from "../src/core/astro/people";
import { NATAL_KEY, loadNatal } from "../src/core/astro/natal";
import { readChart } from "../src/core/astro/reading";

interface Reference {
  name: string; utc: string; birth: { date: string; time: string; place: BirthPlace };
  longitudes: Record<string, number>; ascendant: number; midheaven: number; cusps: number[];
}
const { charts } = JSON.parse(readFileSync("tests/fixtures/astro-reference-charts.json", "utf8")) as { charts: Reference[] };
const ARCMIN = 1 / 60;
const off = (a: number, b: number) => Math.abs(angleDiff(a, b));

function memoryStore(): PeopleStore {
  const m = new Map<string, unknown>();
  return {
    get: ((k: string) => (m.has(k) ? structuredClone(m.get(k)) : null)) as PeopleStore["get"],
    set: ((k: string, v: unknown) => { m.set(k, structuredClone(v)); return true; }) as PeopleStore["set"],
  } as PeopleStore;
}

for (const ref of charts) {
  test(`${ref.name}: the instant, every body, the angles and all twelve cusps match the reference`, () => {
    const chart = computeChart("a stranger", ref.birth);
    assert.equal(chart.precision, "exact");
    assert.ok(Math.abs(chart.at.getTime() - Date.parse(ref.utc)) <= 1000, `instant ${chart.at.toISOString()} vs ${ref.utc}`);
    for (const body of chart.bodies) assert.ok(off(body.longitude, ref.longitudes[body.id]) < ARCMIN, `${body.id}: ${body.longitude} vs ${ref.longitudes[body.id]}`);
    assert.ok(off(meanNorthNode(chart.at), ref.longitudes.northNode) < ARCMIN, "mean node");
    assert.ok(off(chart.ascendant!.longitude, ref.ascendant) < 2 * ARCMIN, "rising");
    assert.ok(off(chart.midheaven!.longitude, ref.midheaven) < 2 * ARCMIN, "Midheaven");
    chart.houseCusps!.forEach((cusp, i) => assert.ok(off(cusp, ref.cusps[i]) < 2 * ARCMIN, `house ${i + 1}`));
  });
}

test("no birth time: no rising sign, no houses, and a Moon that may have changed sign is not stated", () => {
  const chart = computeChart("someone", { date: "1988-05-14", time: null, place: null });
  assert.equal(chart.ascendant, null);
  assert.equal(chart.houseCusps, null);
  assert.deepEqual(chart.missing, ["time", "place"]);
  assert.deepEqual(placementOf(chart, "moon")!.possibleSigns, ["Aries", "Taurus"]);
  assert.equal(placementOf(chart, "sun")!.sign, "Taurus");
  assert.ok(!readChart(chart).some((i) => i.points.includes("ascendant") || /house/.test(i.because.join(" "))), "nothing is read from what is not known");
});

test("two people get two different charts, and the app ships nobody's", () => {
  const people = new ChartPeople("owner", memoryStore());
  assert.equal(people.self("c1", null), null, "an unknown person has no chart");
  assert.equal(people.self("c1", "Amara"), null, "a name that is not saved has no chart");
  people.remember({ kind: "self" }, charts[2].birth, { conversationId: "c1", name: "Amara" });
  assert.equal(people.self("c1", null)!.birth.date, "1990-01-15");
  assert.equal(new ChartPeople("another user", people["store" as never]).self("c1", null), null, "one user's data is not another's");
  assert.equal(people.named("Heru"), null, "no name is known until somebody gives it");
  assert.equal(loadNatal(null), null, "no default chart");
});

test("a chart entered on this device answers for the name written there", () => {
  const { birth } = charts[2];
  const entered = JSON.stringify({ name: "Amara", date: birth.date, time: birth.time, place: birth.place.label, latitude: birth.place.latitude, longitude: birth.place.longitude, timeZone: birth.place.timeZone });
  const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => (k === NATAL_KEY ? entered : null) } });
  try {
    const people = new ChartPeople(null, memoryStore());
    assert.equal(people.self("c1", "Amara")!.birth.date, birth.date);
    assert.equal(people.self("c1", "Kofi"), null);
    assert.deepEqual(people.mentioned("How do Amara and I get on?").map((p) => p.label), ["Amara"]);
    assert.deepEqual(people.mentioned("How do I get on?"), []);
  } finally {
    if (before) Object.defineProperty(globalThis, "localStorage", before); else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

test("a second person on the same device does not replace the first", () => {
  const people = new ChartPeople(null, memoryStore());
  people.remember({ kind: "self" }, charts[0].birth, { conversationId: "first" });
  people.remember({ kind: "self" }, charts[4].birth, { conversationId: "second" });
  assert.equal(people.self("second", null)!.birth.date, charts[4].birth.date);
  assert.equal(people.self("third", null)!.birth.date, charts[0].birth.date);
  assert.equal(people.conflictingSelf("second")!.birth.date, charts[0].birth.date);
  assert.equal(people.forget("self"), 3);
  assert.equal(people.self("first", null), null);
});

test("birth data is read from the way people write it, and an ambiguous date stays ambiguous", () => {
  const now = new Date("2026-12-27T00:00:00Z");
  assert.deepEqual(parseBirth("born march 3rd 1990 at 7:15 am in Lagos, Nigeria", { now }), { date: "1990-03-03", time: "07:15", placeText: "Lagos, Nigeria" });
  assert.deepEqual(parseBirth("was born 3 june 1990 in Accra, how do we get on?", { now }), { date: "1990-06-03", placeText: "Accra" });
  assert.deepEqual(parseBirth("born 04/03/1991", { now }).ambiguousDate, ["1991-04-03", "1991-03-04"]);
  assert.equal(parseBirth("born 31 February 1990", { now }).date, undefined);
  assert.deepEqual(birthSubject("My sister Ama was born on 9 Sept 2001"), { kind: "other", key: "ama", label: "Ama" });
  assert.deepEqual(birthSubject("I was born 14 May 1988"), { kind: "self" });
});
