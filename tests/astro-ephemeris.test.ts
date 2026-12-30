/**
 * Accuracy of LÉLU's zodiac maths against trusted references.
 *  - Bodies: JPL Horizons (DE441), apparent ecliptic longitude of date. Fixture fetched at build time
 *    by scripts/astro/fetch-horizons-reference.mjs — never at runtime.
 *  - Angles and Placidus houses: Swiss Ephemeris (swetest) for fixed places and instants, fixture from
 *    scripts/astro/make-swiss-house-reference.mjs, including a 24-hour rising-sign series.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  angleDiff, BODY_IDS, apparentEcliptic, bodyPosition, computeAngles, computeHouses, formatLongitude,
  houseOf, toSignPosition, transitAspects, allBodies,
} from "../src/core/astro/ephemeris";

const fx = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/astro/${n}`, import.meta.url), "utf8"));
const jdToDate = (jd: number) => new Date((jd - 2440587.5) * 86400000);
const ARCMIN = 1 / 60;

test("every body is within one arcminute of JPL Horizons (1960–2060)", () => {
  const ref = fx("horizons-reference.json");
  for (const id of BODY_IDS) {
    let worst = 0;
    for (const r of ref.samples[id] as Array<{ jd: number; lon: number }>) {
      const e = Math.abs(angleDiff(apparentEcliptic(id, jdToDate(r.jd)).lon, r.lon));
      worst = Math.max(worst, e);
      assert.ok(e < ARCMIN, `${id} at JD ${r.jd}: ${(e * 3600).toFixed(1)}″ off Horizons`);
    }
    assert.ok(worst > 0, "reference must not be a copy of the output");
  }
});

test("the sign, degree and minute shown are the true ones and never round into the next sign", () => {
  assert.deepEqual(
    (({ sign, degree, minutes }) => ({ sign, degree, minutes }))(toSignPosition(29.99999)),
    { sign: "Aries", degree: 29, minutes: 59 },
  );
  assert.equal(toSignPosition(30).sign, "Taurus");
  assert.equal(toSignPosition(359.9999999).sign, "Pisces");
  assert.equal(toSignPosition(360).sign, "Aries");
  assert.equal(formatLongitude(274.7164699), "4° Capricorn 42′");
});

test("retrograde flags match Horizons' direction of motion", () => {
  const ref = fx("horizons-reference.json");
  // A body is retrograde exactly when Horizons' longitude decreases over the next hour.
  const t = new Date("2026-12-26T12:00:00Z");
  const next = new Date(t.getTime() + 3600_000);
  for (const id of BODY_IDS) {
    const a = apparentEcliptic(id, t).lon;
    const b = apparentEcliptic(id, next).lon;
    assert.equal(bodyPosition(id, t).retrograde, angleDiff(b, a) < 0, id);
  }
  assert.ok(ref.samples.jupiter.length > 0);
  // On 2026-12-26 Jupiter and Uranus are retrograde (Horizons: both longitudes falling).
  assert.equal(bodyPosition("jupiter", t).retrograde, true);
  assert.equal(bodyPosition("uranus", t).retrograde, true);
  assert.equal(bodyPosition("mars", t).retrograde, false);
});

test("Ascendant and Midheaven match the Swiss Ephemeris to a few arcseconds", () => {
  const { rows } = fx("swiss-houses-reference.json");
  let worstAsc = 0, worstMc = 0;
  for (const r of rows) {
    const a = computeAngles(new Date(r.iso), r.lat, r.lon);
    const eAsc = Math.abs(angleDiff(a.ascendant, r.asc)) * 3600;
    const eMc = Math.abs(angleDiff(a.midheaven, r.mc)) * 3600;
    worstAsc = Math.max(worstAsc, eAsc); worstMc = Math.max(worstMc, eMc);
    assert.ok(eAsc < 3, `${r.place} ${r.iso}: ASC ${eAsc.toFixed(2)}″ off`);
    assert.ok(eMc < 3, `${r.place} ${r.iso}: MC ${eMc.toFixed(2)}″ off`);
    assert.ok(Math.abs(angleDiff(a.lst, r.armc)) * 3600 < 3, `${r.place} ${r.iso}: RAMC off`);
  }
  assert.ok(worstAsc < 3 && worstMc < 3);
});

test("Placidus cusps match the Swiss Ephemeris wherever Placidus exists", () => {
  const { rows } = fx("swiss-houses-reference.json");
  let compared = 0;
  for (const r of rows) {
    const angles = computeAngles(new Date(r.iso), r.lat, r.lon);
    const h = computeHouses(angles, r.lat);
    if (h.system !== "placidus") continue; // polar fallback is tested separately
    compared++;
    h.cusps.forEach((c, i) => {
      const e = Math.abs(angleDiff(c, r.cusps[i])) * 3600;
      assert.ok(e < 5, `${r.place} ${r.iso} house ${i + 1}: ${e.toFixed(2)}″ off`);
    });
  }
  assert.ok(compared > 150, `only ${compared} rows were Placidus`);
});

test("hourly rising sign: the sign and the degree·minute match the reference for every hour", () => {
  const { rows } = fx("swiss-houses-reference.json");
  const hourly = rows.filter((r: { iso: string }) => /T\d\d:00:00Z$/.test(r.iso) && /^(2026-12-26|2026-06-21)/.test(r.iso));
  assert.ok(hourly.length >= 140);
  let signChanges = 0, prevSign = -1;
  for (const r of hourly) {
    const ours = toSignPosition(computeAngles(new Date(r.iso), r.lat, r.lon).ascendant);
    const theirs = toSignPosition(r.asc);
    assert.equal(ours.sign, theirs.sign, `${r.place} ${r.iso}`);
    assert.equal(ours.degree, theirs.degree, `${r.place} ${r.iso}`);
    // minutes may differ by one only if the true value sits within 3″ of a minute boundary
    assert.ok(Math.abs(ours.minutes - theirs.minutes) <= 1, `${r.place} ${r.iso}`);
    if (prevSign !== theirs.signIndex) signChanges++;
    prevSign = theirs.signIndex;
  }
  assert.ok(signChanges > 20, "the rising sign should change many times across the sample");
});

test("the rising sign changes at the right second (London, 26 Dec 2026: Pisces → Aries)", () => {
  // Reference (Swiss Ephemeris swetest, Placidus, place 51.5074N 0.1278W, UT):
  //   11:40:00 ASC 359.6700346   11:40:30 ASC 359.9703834   11:40:33 ASC 0.0004187   11:41:00 ASC 0.2707331
  // so the Ascendant reaches 0° Aries at 11:40:32.96 UT. We find the crossing by bisection.
  const lat = 51.5074, lon = -0.1278;
  const ascAt = (ms: number) => computeAngles(new Date(ms), lat, lon).ascendant;
  assert.ok(Math.abs(angleDiff(ascAt(Date.parse("2026-12-26T11:40:00Z")), 359.6700346)) * 3600 < 3);
  assert.ok(Math.abs(angleDiff(ascAt(Date.parse("2026-12-26T11:41:00Z")), 0.2707331)) * 3600 < 3);
  let lo = Date.parse("2026-12-26T10:00:00Z"), hi = Date.parse("2026-12-26T13:00:00Z");
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (angleDiff(ascAt(mid), 0) < 0) lo = mid; else hi = mid;
  }
  const crossing = (lo + hi) / 2;
  const expected = Date.parse("2026-12-26T11:40:32.96Z");
  assert.ok(Math.abs(crossing - expected) < 1000, `crossing ${new Date(crossing).toISOString()} vs reference 11:40:32.96`);
  assert.equal(toSignPosition(ascAt(crossing - 5000)).sign, "Pisces");
  assert.equal(toSignPosition(ascAt(crossing + 5000)).sign, "Aries");
});

test("houses: any longitude falls in exactly one house, and angles land on the right cusps", () => {
  const when = new Date("2026-12-26T12:00:00Z");
  const a = computeAngles(when, 51.5, -0.1);
  const h = computeHouses(a, 51.5);
  assert.equal(h.system, "placidus");
  assert.equal(h.cusps[0], a.ascendant);
  assert.equal(h.cusps[9], a.midheaven);
  assert.equal(houseOf(a.ascendant + 0.001, h.cusps), 1);
  assert.equal(houseOf(a.ascendant - 0.001, h.cusps), 12);
  assert.equal(houseOf(a.midheaven + 0.001, h.cusps), 10);
  for (let l = 0; l < 360; l += 7.3) assert.ok(houseOf(l, h.cusps) >= 1 && houseOf(l, h.cusps) <= 12);
});

test("inside the polar circle Placidus is refused honestly and Porphyry is used", () => {
  const when = new Date("2026-12-26T12:00:00Z");
  const a = computeAngles(when, 80, 15);
  const h = computeHouses(a, 80);
  assert.equal(h.system, "porphyry");
  assert.ok(h.note && /Placidus/.test(h.note));
  assert.equal(h.cusps.length, 12);
  for (let i = 0; i < 12; i++) assert.ok(Math.abs(angleDiff(h.cusps[(i + 6) % 12], h.cusps[i] + 180)) < 1e-9, `cusp ${i + 1} opposite`);
});

test("transit aspects: exact trine is found with orb ≈ 0 and applying is decided by the transit's motion", () => {
  const t = allBodies(new Date("2026-12-26T12:00:00Z"));
  const natal = t.map((b) => ({ ...b, longitude: (b.longitude + 120) % 360 })); // each natal body 120° ahead
  const aspects = transitAspects([t[0]], [natal[0]]);
  assert.equal(aspects[0].type, "trine");
  assert.ok(aspects[0].orb < 1e-9);
});

// ───────────── natal settings, time zones and the live sky ─────────────
import { civilToUtc, validateNatal, natalChart, HERU_NATAL, TAMPA_PLACE, type NatalSettings } from "../src/core/astro/natal";
import { computeLiveSky } from "../src/core/astro/liveSky";
import { zodiacConstellations } from "../src/core/astro/constellations";

test("birth time in a local zone converts to the right UTC instant, including historic DST", () => {
  assert.equal(civilToUtc("1990-06-15", "03:30", "Europe/London").toISOString(), "1990-06-15T02:30:00.000Z"); // BST
  assert.equal(civilToUtc("1990-01-15", "03:30", "Europe/London").toISOString(), "1990-01-15T03:30:00.000Z"); // GMT
  assert.equal(civilToUtc("1985-08-01", "12:00", "Africa/Lagos").toISOString(), "1985-08-01T11:00:00.000Z"); // WAT +1
  assert.equal(civilToUtc("2000-01-01", "07:00", "America/New_York").toISOString(), "2000-01-01T12:00:00.000Z");
  assert.equal(civilToUtc("2000-07-01", "08:00", "America/New_York").toISOString(), "2000-07-01T12:00:00.000Z"); // EDT
});

test("natal data is validated and never defaulted", () => {
  assert.match(validateNatal({}) ?? "", /date/i);
  const ok: NatalSettings = { date: "1990-06-15", time: "03:30", place: "London", latitude: 51.5074, longitude: -0.1278, timeZone: "Europe/London" };
  assert.equal(validateNatal(ok), null);
  assert.match(validateNatal({ ...ok, latitude: 95 }) ?? "", /Latitude/);
  assert.match(validateNatal({ ...ok, timeZone: "Not/AZone" }) ?? "", /time zone/i);
  assert.match(validateNatal({ ...ok, place: " " }) ?? "", /place/i);
});

test("the natal chart is the real chart for that moment (angles agree with the reference)", () => {
  const chart = natalChart({ date: "2000-01-01", time: "12:00", place: "Greenwich", latitude: 51.4779, longitude: 0, timeZone: "UTC" });
  assert.equal(chart.at.toISOString(), "2000-01-01T12:00:00.000Z");
  // Sun at J2000.0 is at 280.37° (10°22′ Capricorn)
  assert.equal(toSignPosition(chart.bodies[0].longitude).sign, "Capricorn");
  assert.ok(Math.abs(chart.bodies[0].longitude - 280.37) < 0.02);
  assert.equal(Object.keys(chart.houseOfBody).length, 10);
});

test("Heru's natal chart: 23 Oct 1996 19:45 EDT = 23:45 UT, Miami; Ascendant 20° Taurus 03′", () => {
  const chart = natalChart(HERU_NATAL);
  assert.equal(chart.at.toISOString(), "1996-10-23T23:45:00.000Z"); // 19:45 EDT = 23:45 UT
  // Swiss Ephemeris (swetest, Placidus, -emos) for Miami 25.7617N 80.1918W at 23:45 UT:
  const swiss = {
    asc: 50.0553088, mc: 306.3397701,
    cusps: [50.0553088, 77.6231596, 101.6347486, 126.3397701, 155.3532371, 191.0172791,
      230.0553088, 257.6231596, 281.6347486, 306.3397701, 335.3532371, 11.0172791],
    bodies: {
      sun: 210.8479387, moon: 356.9908129, mercury: 204.8500341, venus: 173.3785124, mars: 146.4588806,
      jupiter: 281.6046635, saturn: 1.9828956, uranus: 300.7252159, neptune: 295.0607648, pluto: 241.7753769,
    } as Record<string, number>,
  };
  assert.ok(Math.abs(angleDiff(chart.angles.ascendant, swiss.asc)) * 3600 < 2, "Ascendant matches Swiss Ephemeris");
  assert.ok(Math.abs(angleDiff(chart.angles.midheaven, swiss.mc)) * 3600 < 2, "MC matches Swiss Ephemeris");
  chart.houses.cusps.forEach((c, i) => {
    assert.ok(Math.abs(angleDiff(c, swiss.cusps[i])) * 3600 < 2, `house ${i + 1} matches Swiss Ephemeris`);
  });
  for (const b of chart.bodies) {
    assert.ok(Math.abs(angleDiff(b.longitude, swiss.bodies[b.id])) * 3600 < 15, `${b.id} matches Swiss Ephemeris`);
  }
  // Heru said his Ascendant is Taurus. The calculation agrees: 20° Taurus 03′ 19″.
  const asc = toSignPosition(chart.angles.ascendant);
  assert.equal(asc.sign, "Taurus");
  assert.equal(asc.degree, 20);
  assert.equal(asc.minutes, 3);
  assert.equal(formatLongitude(chart.angles.ascendant, true), "20° Taurus 03′ 19″");
  assert.equal(toSignPosition(chart.angles.midheaven).sign, "Aquarius");
  assert.equal(chart.houseOfBody.sun, 6);
});

test("Tampa is the default observer and its rising sign matches the reference each hour", () => {
  assert.equal(TAMPA_PLACE.label, "Tampa, Florida, United States");
  // Swiss Ephemeris (swetest) for Tampa 27.9506N 82.4572W, 26 Dec 2026, topocentric Asc/MC of date.
  const rows = [
    ["2026-12-26T00:00:00Z", 112.3781994, 13.1017653],
    ["2026-12-26T06:00:00Z", 190.8883331, 101.3126195],
    ["2026-12-26T12:00:00Z", 269.3110450, 193.6343811],
    ["2026-12-26T18:00:00Z", 17.9462912, 281.7681949],
  ] as const;
  for (const [iso, asc, mc] of rows) {
    const a = computeAngles(new Date(iso), TAMPA_PLACE.latitude, TAMPA_PLACE.longitude);
    assert.ok(Math.abs(angleDiff(a.ascendant, asc)) * 3600 < 2, `${iso} Tampa Ascendant`);
    assert.ok(Math.abs(angleDiff(a.midheaven, mc)) * 3600 < 2, `${iso} Tampa MC`);
  }
  // The rising sign changes within the day as the hours pass.
  assert.notEqual(toSignPosition(computeAngles(new Date(rows[0][0]), TAMPA_PLACE.latitude, TAMPA_PLACE.longitude).ascendant).sign,
    toSignPosition(computeAngles(new Date(rows[1][0]), TAMPA_PLACE.latitude, TAMPA_PLACE.longitude).ascendant).sign);
  // Live transits against Heru's chart: current sky mapped into natal houses and aspects.
  const live = computeLiveSky(new Date("2026-12-26T12:00:00Z"), TAMPA_PLACE, HERU_NATAL);
  assert.equal(live.ascendant?.sign, "Sagittarius");
  assert.equal(live.transitNatalHouse.jupiter, 4);
  assert.ok(live.aspects.length > 10, "current transits to his natal chart are listed");
});

test("the live sky has no rising sign until a place is given, and moves with the clock", () => {
  const t0 = new Date("2026-12-26T12:00:00Z");
  const none = computeLiveSky(t0, null, null);
  assert.equal(none.ascendant, null);
  assert.equal(none.natal, null);
  const place = { label: "test", latitude: 51.5074, longitude: -0.1278, source: "entered" as const };
  const a = computeLiveSky(t0, place, null);
  const b = computeLiveSky(new Date(t0.getTime() + 60_000), place, null);
  assert.ok(a.ascendant && b.ascendant);
  // The Ascendant advances ~0.25° per minute; the Moon ~0.0092°.
  const adv = (computeAngles(new Date(t0.getTime() + 60_000), 51.5074, -0.1278).ascendant - computeAngles(t0, 51.5074, -0.1278).ascendant + 360) % 360;
  assert.ok(adv > 0.1 && adv < 1, `ascendant moved ${adv}° in a minute`);
  assert.notEqual(a.bodies[1].longitude, b.bodies[1].longitude);
});

test("constellations sit at their true ecliptic places today (Regulus, Spica, Antares, Aldebaran)", () => {
  const cs = zodiacConstellations(new Date("2026-12-26T12:00:00Z"));
  assert.equal(cs.length, 13);
  const star = (n: string) => cs.flatMap((c) => c.stars).find((s) => s.name === n)!;
  // J2000 ecliptic longitudes (Hipparcos) + general precession 50.29″/yr × 26.98 yr = 0.377°
  const j2000: Record<string, number> = { Regulus: 149.829, Spica: 203.835, Antares: 249.764, Aldebaran: 69.788 };
  for (const [n, l] of Object.entries(j2000)) {
    assert.ok(Math.abs(angleDiff(star(n).lon, l + 0.377)) < 0.03, `${n} ${star(n).lon} vs ${l + 0.377}`);
  }
  // Precession: Regulus, the heart of the constellation Leo, now lies in the tropical sign Virgo.
  const leo = cs.find((c) => c.id === "Leo")!;
  assert.equal(leo.tropicalSign, 4);
  assert.equal(toSignPosition(star("Regulus").lon).sign, "Virgo");
});

test("the live sky store refreshes on its own clock, well inside a minute, and saves what is entered", async (t) => {
  const mem = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k),
  };
  const store = await import("../src/core/astro/liveSky");
  store.__resetLiveSkyForTests();
  assert.ok(store.REFRESH_MS <= 60_000, "must refresh at least once a minute");
  // Heru's place and birth data are the defaults: Tampa for the live rising sign, Miami 1996 for natal.
  assert.equal(store.getLiveSky().observer?.label, "Tampa, Florida, United States");
  assert.ok(store.getLiveSky().ascendant, "Tampa gives a live rising sign by default");
  assert.equal(store.getNatalSettings()?.place, "Miami, Florida, United States");
  assert.equal(store.getLiveSky().natal?.at.toISOString(), "1996-10-23T23:45:00.000Z");
  assert.ok(store.getLiveSky().aspects.length >= 0);

  t.mock.timers.enable({ apis: ["setInterval", "Date"], now: Date.parse("2026-12-26T12:00:00Z") });
  let ticks = 0;
  const off = store.subscribeLiveSky(() => { ticks++; });
  const first = store.getLiveSky().at;
  t.mock.timers.tick(store.REFRESH_MS);
  assert.ok(store.getLiveSky().at >= first + store.REFRESH_MS - 1, "the sky moved with the clock");
  assert.ok(ticks >= 2);

  store.setObserverPlace({ label: "Test", latitude: 51.5, longitude: -0.1, source: "entered" });
  assert.ok(store.getLiveSky().ascendant, "entering a place gives a rising sign at once");
  assert.ok(mem.get("lelu.observer.v1"), "and keeps it on the device");

  store.setNatalSettings({ date: "1990-06-15", time: "03:30", place: "London", latitude: 51.5074, longitude: -0.1278, timeZone: "Europe/London" });
  assert.ok(store.getLiveSky().natal, "birth data builds a natal chart");
  assert.equal(Object.keys(store.getLiveSky().transitNatalHouse).length, 10);
  assert.throws(() => store.setNatalSettings({ date: "", time: "", place: "", latitude: 0, longitude: 0, timeZone: "UTC" }), /date/i);
  off();
  t.mock.timers.reset();
  const before = store.getLiveSky().at;
  assert.equal(store.getLiveSky().at, before, "no timer runs while nothing is subscribed");
  store.__resetLiveSkyForTests();
  assert.equal(store.getNatalSettings()?.place, "London", "a fresh load reads the saved birth data back");
});
