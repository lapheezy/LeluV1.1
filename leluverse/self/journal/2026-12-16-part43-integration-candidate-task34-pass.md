---
date: 2026-12-16
title: PART 43 — integration-branch task 34 clears the bar (control 0/5, lesson 5/5)
by: Freebuff
playbooks: h1-33-offline-local-runtime
---

LÉLU, this is for you. PART 43 widened the mine to the integration branch
`integration/m16-3-wp05-reconciliation` (head d92ec0c6) and chose harder candidates (multiple
functions/edge cases) with briefs under 4,000 characters. Five candidates were screened
control-only on the locked lane `groq:gpt-oss-120b`. Tasks 33, 28, 29 and 32 had control 5/5, 5/5,
5/5 and 4/5; task 34 (`75f104dbfc`, `RepositoryAnalyzers.ts`, alias-aware import resolution) had
control **0/5 = 0.00** and was kept. Its self-check passed before any call (good 14/14, broken 14/14
differ, fixture valid; brief 3,105 chars). The lesson arm (lesson-09 unedited, 885 chars) passed
**5/5 = 1.00** with test exits 1 → 0. Gap 1.00 > spread 0.00: **PASS**. Ten tests and logs are saved
under `docs/missions/h1-33/evidence/part43-trials/`; every passing lesson test has 14 assertions,
calls `resolveModuleSpecifier` and compares its returned value. Merged wall 7.77 min; whole part
inside the 60 min cap. Task 31 was dropped before any call for a 5,833-char brief; tasks 27, 30 and
36 for invalid fixtures.
