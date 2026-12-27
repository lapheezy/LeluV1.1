/**
 * LÉLU — SHE STUDIES ASTROLOGY ON HER OWN
 *
 * CATEGORY: integration. The REAL SelfStudyEngine, router, practice, concept memory and ledgers; no model. What
 * must be true: her own loop picks the lessons, each session records concepts and a test against the computed
 * sky, a rule that fails is replaced, the conclusion and the record are readable, and it costs nothing.
 */
import assert from "node:assert/strict";
import test from "node:test";

if (typeof globalThis.window === "undefined") (globalThis as Record<string, unknown>).window = globalThis;
if (typeof localStorage === "undefined") {
  const store: Record<string, string> = {};
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => { store[key] = value; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { for (const k of Object.keys(store)) delete store[k]; },
    get length() { return Object.keys(store).length; },
    key: (i: number) => Object.keys(store)[i] ?? null,
  };
}

import AIService from "../src/core/AIService";
import SelfStudyEngine from "../src/core/cognition/SelfStudyEngine";
import StudyObjectives from "../src/core/cognition/StudyObjectives";
import KnowledgeLibrary from "../src/core/cognition/KnowledgeLibrary";
import ObjectiveLearning from "../src/core/cognition/ObjectiveLearning";
import LearningLedger, { summarizeDevelopment } from "../src/core/conversation/LearningLedger";
import ConceptMemory from "../src/core/learning/ConceptMemory";
import CapabilityRegistry from "../src/core/selfdev/CapabilityRegistry";
import CognitiveStateResolver from "../src/core/router/CognitiveStateResolver";
import type RouterContext from "../src/core/router/RouterContext";
import ExecutionLogger from "../src/core/ExecutionLogger";
import { ASTROLOGY_FIELD, LESSONS, dueAt, nextLesson, ruleTerm, studyRecord } from "../src/core/astro/curriculum";
import { studyLesson } from "../src/core/astro/practice";
import { stopBackgroundCognition } from "./support/isolation";

await stopBackgroundCognition();

const memory = ConceptMemory.getInstance();
const rule = (id: string) => memory.studiedConcept(ASTROLOGY_FIELD, ruleTerm(id));

test("her own loop picks up every lesson, among her other questions, without a model for any of them", { timeout: 300_000 }, async () => {
  const engine = SelfStudyEngine.getInstance();
  const ai = AIService.getInstance() as unknown as { reason: (...args: unknown[]) => Promise<unknown> };
  const real = ai.reason;
  const asked: string[] = [];
  ai.reason = async (prompt: unknown) => { asked.push(String(prompt)); return { text: "", provider: "offline", model: "offline", processingTime: 0, metadata: { success: false } }; };
  const domains: string[] = [];
  try {
    for (let i = 0; i < 60 && studyRecord(memory).lessons.length < LESSONS.length; i += 1) {
      const report = await engine.runCycle();
      domains.push(report.objective?.domain ?? "none");
      if (report.objective?.domain !== "astrology") continue;
      assert.equal(report.objective.origin, "field-study");
      assert.equal(report.tool, "astrology-practice");
      assert.equal(report.provider, null, "practice spends nothing");
      assert.equal(report.conclusion?.verdict, "no-change");
      assert.equal(report.conclusion?.category, "applied");
      assert.match(report.evidence[1], /fresh cases against the computed sky: \d+ right, \d+ wrong/);
      assert.ok(report.derived.length === 0, "a wrong answer in practice is not a fault in her code");
    }
  } finally { ai.reason = real; }

  console.log(`[astro-study] ${domains.length} cycles, ${domains.filter((d) => d === "astrology").length} astrology: ${domains.join(" ")}`);
  assert.equal(studyRecord(memory).lessons.length, LESSONS.length, "every subject was studied");
  assert.ok(domains.some((d) => d !== "astrology"), "her other questions still get their turn");
  assert.ok(!domains.some((d, i) => d === "astrology" && domains[i + 1] === "astrology" && domains[i + 2] === "astrology"), "it never takes over the loop");
  assert.ok(!asked.some((p) => /astrology\//.test(p)), "no model call was made about a lesson");
});

test("what she learned and got wrong is on record where her other learning is", () => {
  const record = studyRecord(memory);
  assert.ok(record.concepts >= 60, `${record.concepts} concepts`);
  const corrected = record.lessons.filter((l) => l.corrected.length > 0);
  assert.ok(corrected.length >= 5, "the shortcuts everyone uses failed against the sky and were replaced");
  for (const l of corrected) assert.ok(l.lastMiss && /I said .* the sky says/.test(l.lastMiss), "with the case that proved it wrong");

  const entries = KnowledgeLibrary.getInstance().listByDomain("astrology");
  assert.equal(entries.length, LESSONS.length, "one library entry per lesson, not a pile");
  assert.ok(entries.every((e) => e.category === "applied"));
  assert.ok(StudyObjectives.getInstance().conclusions().some((o) => o.conclusion?.subject.startsWith("astrology/")));
  assert.ok(ObjectiveLearning.getInstance().lessons().some((l) => /In astrology, do not go by/.test(l.lesson)));

  const events = LearningLedger.getInstance().events().filter((e) => e.type.startsWith("study-check"));
  assert.ok(events.length >= LESSONS.length);
  const summary = summarizeDevelopment(events);
  assert.equal(summary.events, 0, "practice is not counted as something that happened with a person");
  assert.equal(summary.collaborationScore, null);
});

test("what the user taught her is kept apart from what she taught herself", () => {
  assert.ok(memory.taughtByUser().every((c) => c.origin !== "self-study"));
  assert.equal(memory.briefingFor("what does Aries mean?"), null, "her own notes are never presented as the user's teaching");
});

test("asked what she has learned, she answers from the record; and she knows it is an ability of hers", async () => {
  const result = await new CognitiveStateResolver().execute({ request: { prompt: "What have you learned about astrology?" }, started: Date.now(), logger: new ExecutionLogger() } as unknown as RouterContext);
  assert.equal(result.handled, true);
  assert.match(result.response!.text, /8 of 8 subjects/);
  assert.match(result.response!.text, /I used to go by:/);
  assert.equal(CapabilityRegistry.getInstance().get("astrology")?.status, "available");
});

test("a missed lesson comes back within the hour, a clean one further and further apart", () => {
  const fresh = ConceptMemory.create({ get: () => null, set: () => true } as never);
  const start = Date.parse("2026-12-01T00:00:00Z");
  studyLesson("signs", { memory: fresh, at: start });
  const held = () => fresh.studiedConcept(ASTROLOGY_FIELD, ruleTerm("signs"))!;
  assert.ok(held().checks!.at(-1)!.misses.length > 0, "the horoscope-column dates fail somewhere");
  assert.equal(dueAt(held()), start + 3_600_000);
  assert.notEqual(nextLesson(start, fresh)!.lesson.id, "signs", "a new subject comes first");
  studyLesson("signs", { memory: fresh, at: dueAt(held()) });
  assert.equal(held().checks!.at(-1)!.misses.length, 0, "the replacement rule holds");
  const first = dueAt(held()) - held().checks!.at(-1)!.at;
  studyLesson("signs", { memory: fresh, at: dueAt(held()) });
  assert.ok(dueAt(held()) - held().checks!.at(-1)!.at > first);
  assert.ok(rule("signs"), "and the real record is untouched by this copy");
});
