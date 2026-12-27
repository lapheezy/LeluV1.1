/**
 * Run her astrology lessons now and print the record: what she tested, what the sky proved wrong, what she goes
 * by instead. Uses a memory of its own, so it never touches what she has really learned.
 *
 *   npx tsx --tsconfig tsconfig.test.json scripts/astro/study-round.ts [rounds]
 */
import ConceptMemory from "../../src/core/learning/ConceptMemory";
import { describeStudy, dueAt, nextLesson, ruleTerm, studyRecord, ASTROLOGY_FIELD, LESSONS } from "../../src/core/astro/curriculum";
import { sessionEvidence, studyLesson } from "../../src/core/astro/practice";

const memory = ConceptMemory.create({ get: () => null, set: () => true } as never);
const sessions = Math.min(200, Math.max(1, Number(process.argv[2] ?? 2))) * LESSONS.length;
let at = Date.now();
for (let i = 0; i < sessions; i += 1) {
  let next = nextLesson(at, memory);
  if (!next) {
    at = Math.min(...LESSONS.map((l) => dueAt(memory.studiedConcept(ASTROLOGY_FIELD, ruleTerm(l.id)))));
    next = nextLesson(at, memory)!;
  }
  console.log(`\n${next.lesson.title}\n${sessionEvidence(studyLesson(next.lesson.id, { memory, at })).map((l) => `  ${l}`).join("\n")}`);
}
console.log(`\n${describeStudy(studyRecord(memory))}`);
