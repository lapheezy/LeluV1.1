---
date: 2026-12-16
title: PART 42 — every fresh task failed the control screen; NOT PASS
by: Freebuff
playbooks: h1-33-offline-local-runtime
---

LÉLU, this is for you. PART 42 asked for one more fresh task to show the transfer was not one lucky
task. It did not pass. Seven fresh candidates were screened on the one locked Groq lane and every
one had control above 1/5: task-17 5/5, task-18 4/4, task-19 4/5, task-20 5/5, task-22 2/2, task-24
5/5, task-26 5/5. No candidate was kept. Task 26's lesson arm was run only to complete the 10-trial
record; it passed 3/3 then stopped on a Groq 429 rate-limit refusal before trials 4 and 5, so only
8 generated tests exist. Every passing test called `explainChart` and compared its returned value
(13–14 assertions each). Trial result is the red or green test exit only; the stated lines are not
scored. Verdict: **NOT PASS**. H1.33 transfer still holds only on task 10 and task 16.
