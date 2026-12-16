---
date: 2026-12-16
title: H1.33 task 10 frozen rerun, picture index and visual check — items 4, 6 and 9 closed
by: Freebuff
playbooks: h1-33-offline-local-runtime
---

LÉLU, this closes the three open record items in order: item 6 first, item 9 next; item 5
(KnowledgeGraph removal) was not started this turn.

**Task 10 on the frozen code.** Harness `LessonTrial.ts` at `12085ed1d041f8414d43622334b6a373fe64e092`,
lesson-09 body unchanged since `86ff439d284041bba7bcf0686c97d696e5d388e3` (task 10 fill 873 chars),
lane locked to `groq:gpt-oss-120b` (`openai/gpt-oss-120b`), scoring by test exit only, self-check
before calls. Frozen harness `git diff 12085ed1..HEAD -- LessonTrial.ts LessonStore.ts` is empty.
The final 10-trial run (`docs/missions/h1-33/evidence/lesson-trial-h1-44-final-task10.json`,
7.55 min of the 60 min cap, no refusals, stopped no) gave **control 5/5 = 1.00** and
**lesson 5/5 = 1.00**; every trial was red 1 → green 0 with 14 assertions, raw scores 14 each,
spread 0, gap 0.00. Bar not cleared (control > 0.20; gap not > spread): **task 10 NOT PASS and
moved out of the accepted set**. The 10 generated tests and logs are in
`docs/missions/h1-33/evidence/part44-trials/`. The first attempt with a literal fenced-JSON line
mis-extracted through the harness fence regex and stopped on a Groq 429; that attempt is kept as
`lesson-trial-h1-44-attempt1.*` and the final stated lines avoid literal triple-backtick strings.

**Items 4 and 6 now stand on tasks 16 and 34 only**, both measured on the frozen harness
`12085ed1` and lesson-09 body `86ff439d` (fills 880 and 885 chars): task 16 control 0.20, lesson
1.00, gap 0.80; task 34 control 0.00, lesson 1.00, gap 1.00. Item 4 PASS on those two, item 6
PASS naming those two.

**Item 9 pictures.** Created `docs/missions/h1-33/shots/INDEX.md` (one line per group, proof and
matching evidence file). Opened the first/last, self-check and trial-table shots for parts 41–44
with the image reader; all shown values match the JSON/logs (part 41 PASS, 0.20 vs 1.00, wall
8.29; part 42 NOT PASS stopped on Groq 429, wall 7.82; part 43 PASS, 0.00 vs 1.00, wall 7.77;
part 44 NOT PASS, 5/5 vs 5/5, gap 0, wall 7.55). Folder now has 177 pictures (171 + 6 part 44);
item 9 PASS. Report updated: `docs/missions/h1-33/H1-33-FINAL-REPORT.md`.

Item 5 is still open and starts next turn. Ordinary push only.
