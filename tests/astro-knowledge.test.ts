/**
 * LÉLU — THE BODY OF KNOWLEDGE IS COMPLETE AND AGREES WITH THE EPHEMERIS
 *
 * CATEGORY: unit. The vocabulary she reasons with, against the ephemeris that measures. A sign without a
 * ruler, or an orb that differs from the one the wheel draws, would make her words disagree with the sky.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { BODY_IDS, SIGN_NAMES, SIGN_SYMBOLS, transitAspects, type BodyPosition } from "../src/core/astro/ephemeris";
import { ASPECTS, ASTROLOGY_STANCE, ELEMENTS, HOUSES, MODALITIES, POINTS, SIGNS } from "../src/core/astro/knowledge";
import { asksForForbiddenPrediction, isAstrologyTopic, isChartQuestion } from "../src/core/astro/topic";
import { readSky } from "../src/core/astro/reading";
import IntentDetector from "../src/core/router/IntentDetector";

test("twelve signs, each element three times and each modality four, with the ephemeris's names and glyphs", () => {
  assert.deepEqual(SIGNS.map((s) => s.name), [...SIGN_NAMES]);
  assert.deepEqual(SIGNS.map((s) => s.glyph), [...SIGN_SYMBOLS]);
  for (const e of Object.keys(ELEMENTS)) assert.equal(SIGNS.filter((s) => s.element === e).length, 3, e);
  for (const m of Object.keys(MODALITIES)) assert.equal(SIGNS.filter((s) => s.modality === m).length, 4, m);
  for (const s of SIGNS) assert.ok(POINTS[s.ruler], `${s.name} has a ruler she knows`);
});

test("ten bodies, both nodes and both angles have a meaning; twelve houses do too", () => {
  for (const id of [...BODY_IDS, "northNode", "southNode", "ascendant", "midheaven"] as const) assert.ok(POINTS[id].about.length > 5, id);
  assert.equal(BODY_IDS.length, 10);
  assert.equal(HOUSES.length, 12);
  assert.ok(HOUSES.every((h) => h.where.length > 5));
});

test("the orbs she states are exactly the orbs the ephemeris measures with", () => {
  const at = (longitude: number) => ({ id: "mars", longitude, speed: 0.5 }) as unknown as BodyPosition;
  for (const a of Object.values(ASPECTS)) {
    const inside = transitAspects([at(a.angle + a.orb - 0.01)], [at(0)]);
    const outside = transitAspects([at(a.angle + a.orb + 0.01)], [at(0)]);
    assert.ok(inside.some((x) => x.type === a.type), `${a.type} counts just inside ${a.orb}°`);
    assert.ok(!outside.some((x) => x.type === a.type), `${a.type} does not count just outside ${a.orb}°`);
  }
});

test("she knows it is a symbolic tradition, and every sky statement names what was computed", () => {
  assert.match(ASTROLOGY_STANCE, /not science/i);
  for (const insight of readSky(new Date("2026-12-27T21:00:00Z"))) {
    assert.ok(insight.because.length > 0, insight.text);
    assert.doesNotMatch(insight.text, /\byou will\b|guarantee|destined/i);
  }
});

test("questions about health, courts, money and death are recognised; ordinary ones are not", () => {
  assert.equal(asksForForbiddenPrediction("will I get pregnant this year?"), "health");
  assert.equal(asksForForbiddenPrediction("should I invest in crypto with Jupiter here?"), "money");
  assert.equal(asksForForbiddenPrediction("will I win my court case?"), "legal");
  assert.equal(asksForForbiddenPrediction("when will I die?"), "fate");
  assert.equal(asksForForbiddenPrediction("what does my Venus say about love?"), null);
});

test("words that are only sometimes astrology are not mistaken for it", () => {
  for (const t of ["my dad has cancer", "what are the signs of cancer", "use gemini for this", "show me a chart of sales", "Leo is coming over", "render the moon in the scene"]) assert.equal(isAstrologyTopic(t), false, t);
  for (const t of ["what's my rising sign?", "is mercury retrograde?", "I'm a Leo", "moon in Cancer", "what does a trine mean?"]) assert.equal(isAstrologyTopic(t), true, t);
});

test("a chart question is conversation, never a web search that would carry a birth date", () => {
  const detector = new IntentDetector();
  for (const t of ["what is my rising sign", "My sister was born on 9 Sept 2001 at 6:05am in Lagos Nigeria. What is she like?"]) {
    assert.equal(isChartQuestion(t), true, t);
    assert.equal(detector.detect(t), "chat", t);
  }
  assert.equal(isChartQuestion("search for astrology books"), false);
  assert.equal(isChartQuestion("Which US presidents were born before 1950?"), false, "history questions still search");
});
