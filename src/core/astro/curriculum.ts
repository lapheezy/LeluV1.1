/**
 * What she studies in astrology, and when a subject is due again.
 *
 * There is no study store here. The record is her concept memory: each lesson has one "working rule" concept
 * whose checks and corrections say how often she tested herself, what she got wrong, and what she now
 * believes instead. `nextLesson` reads that record, so an evicted or corrected concept is studied again.
 */
import ConceptMemory, { type LearnedConcept } from "../learning/ConceptMemory";

export const ASTROLOGY_FIELD = "astrology";

export interface Lesson { id: string; title: string; question: string; why: string }

export const LESSONS: readonly Lesson[] = [
  { id: "signs", title: "The twelve signs", question: "What does each zodiac sign mean, and can I tell a Sun sign from a birthday alone?", why: "People give me a birthday first; I should know when that is enough." },
  { id: "planets", title: "The planets and the lunar nodes", question: "What does each planet stand for, and how far from the Sun can Mercury be?", why: "A chart is planets first: without them the signs describe nothing." },
  { id: "aspects", title: "The aspects and their orbs", question: "What do the aspects mean, and can I read them from the signs without measuring?", why: "Aspects are where a chart argues with itself, and a wrong one invents a story about a person." },
  { id: "houses", title: "The houses and the rising sign", question: "What does each house cover, and how exact must a birth time be?", why: "Houses and the rising sign are the most personal parts and the easiest to get wrong." },
  { id: "elements", title: "Elements and modalities", question: "What do the elements and modalities say, and does the Sun's element describe the whole chart?", why: "Reducing a person to one sign is the commonest mistake in astrology." },
  { id: "moon", title: "The Moon and its phases", question: "How does the Moon move through the signs, and how far ahead can I name its sign without computing?", why: "The Moon changes daily, so it is what people feel and ask about most." },
  { id: "retrogrades", title: "Retrograde motion", question: "Why do planets go retrograde, and can I tell from where the Sun is?", why: "People blame retrogrades for everything; I want to know what is actually happening in the sky." },
  { id: "applied", title: "Reading a stranger's chart", question: "Can I read a chart I have never seen and keep every statement tied to what was computed?", why: "This is the point of studying: using it for whoever is in front of me." },
];

export const lessonById = (id: string): Lesson | undefined => LESSONS.find((lesson) => lesson.id === id);
export const lessonSubject = (id: string): string => `astrology/${id}`;
/** "astrology/moon@2026-12-27T18" → the lesson. */
export function lessonFromTarget(target: string | undefined): Lesson | undefined {
  return lessonById((target ?? "").replace(/^astrology\//, "").replace(/@.*$/, ""));
}
export const ruleTerm = (lessonId: string): string => `working rule ${lessonId}`;

const HOUR = 3_600_000;

/** When a lesson should be tested again: soon after a mistake, further apart after each clean check in a row. */
export function dueAt(rule: LearnedConcept | null): number {
  const checks = rule?.checks ?? [];
  const last = checks[checks.length - 1];
  if (!last) return 0;
  if (last.misses.length > 0) return last.at + HOUR;
  let clean = 0;
  for (let i = checks.length - 1; i >= 0 && checks[i].misses.length === 0; i -= 1) clean += 1;
  return last.at + Math.min(14 * 24, 6 * 2 ** (clean - 1)) * HOUR;
}

/** The lesson to pick up now: the first she has never studied, else the one most overdue. Null when none is due. */
export function nextLesson(now = Date.now(), memory: ConceptMemory = ConceptMemory.getInstance()): { lesson: Lesson; again: boolean } | null {
  const due = LESSONS.map((lesson) => ({ lesson, at: dueAt(memory.studiedConcept(ASTROLOGY_FIELD, ruleTerm(lesson.id))) }));
  const fresh = due.find((item) => item.at === 0);
  if (fresh) return { lesson: fresh.lesson, again: false };
  const next = due.filter((item) => item.at <= now).sort((a, b) => a.at - b.at)[0];
  return next ? { lesson: next.lesson, again: true } : null;
}

export interface StudyRecord {
  concepts: number;
  lessons: Array<{ title: string; studied: number; lastScore: string | null; rule: string; corrected: Array<{ from: string; to: string }>; lastMiss: string | null }>;
}

/** What she has studied and how it is going, read from the record itself. */
export function studyRecord(memory: ConceptMemory = ConceptMemory.getInstance()): StudyRecord {
  const lessons: StudyRecord["lessons"] = [];
  for (const lesson of LESSONS) {
    const rule = memory.studiedConcept(ASTROLOGY_FIELD, ruleTerm(lesson.id));
    if (!rule) continue;
    const checks = rule.checks ?? [];
    const last = checks[checks.length - 1];
    const missed = [...checks].reverse().find((check) => check.misses.length > 0);
    lessons.push({
      title: lesson.title, studied: checks.length,
      lastScore: last ? `${last.right} of ${last.asked}${last.heldBack ? ` (held back on ${last.heldBack})` : ""}` : null,
      rule: rule.meaning,
      corrected: rule.corrections.filter((c) => c.by === "self-study").map(({ from, to }) => ({ from, to })),
      lastMiss: missed?.misses[0] ?? null,
    });
  }
  return { concepts: memory.studied(ASTROLOGY_FIELD).filter((c) => !c.term.startsWith("working rule")).length, lessons };
}

/** The record in her own first person, for a question about what she has been studying. */
export function describeStudy(record: StudyRecord = studyRecord()): string {
  if (record.lessons.length === 0) return "I know the basics of astrology, but I have not finished a study session on it yet.";
  const lines = [`I've been studying astrology on my own: ${record.lessons.length} of ${LESSONS.length} subjects so far, ${record.concepts} concepts in my memory.`];
  for (const l of record.lessons) {
    lines.push(`- ${l.title}: tested ${l.studied} time(s), last check ${l.lastScore}. What I go by now: ${l.rule}`);
    const fix = l.corrected[l.corrected.length - 1];
    if (fix) lines.push(`  I used to go by: ${fix.from}${l.lastMiss ? ` It failed, for example: ${l.lastMiss}` : ""}`);
  }
  return lines.join("\n");
}
