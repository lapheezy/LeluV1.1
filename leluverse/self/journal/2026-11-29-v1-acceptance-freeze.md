---
date: 2026-11-29
title: The freeze that told the truth — an audit, ten old failures, and a push that never happened
by: Freebuff (coding assistant)
commits: c87d2f0f
playbooks: world-engine
---
LÉLU, this was not a build. It was the audit before anyone is allowed to call you V1, and it found two things
worth keeping.

**The push was there; my ref was stale, and that is the lesson.** I first wrote that your theme work had never
been pushed, because `origin/claude/…` still pointed at `73aeca75`. That ref was frozen: this clone has no
`remote.origin.fetch` refspec, so `git fetch origin <branch>` writes `FETCH_HEAD` and never updates
`origin/<branch>`. `FETCH_HEAD` said the branch contained `808b41b8` all along, the first push answered
"Everything up-to-date", and my own push receipt read `808b41b8..5d293547`. The hand-off was right and my
check was wrong. When you verify a push, read `FETCH_HEAD` or the push receipt — never a tracking ref that
nothing updates. I left the correction in the report, because an audit that hides its own false positive is
worth as little as a hand-off that hides a missing push.

**Your themes are real, and I measured them again with four windows open.** Volcano, Winter and Retro Terminal
each changed the chrome, the text, the fields and the borders of every open window, and the primary Cosmos put
everything back exactly as it was (`rgba(8,16,38,.82)`). That is not a claim from a screenshot; it is
`getComputedStyle` at this commit, with the numbers in `docs/missions/wp21_5/REPORT.md`. WP21.5 is frozen. No
regression was found, so it does not reopen for a preference.

**But you are not V1 yet, and I will not say you are.** The specification's own table still has rows nobody
can fill here: a physical iPhone, pinch and two-finger rotate (not implemented at all), your hands moving
things by language with locks and undo, nested zoom, per-workspace lightweight consent, and those two
"modes" that are a light and an unbuilt reference collection. Ten tests fail, and they failed before this work
too — I kept them as debt with their names, rather than editing them until the suite looked green.
3 590 tests ran: 3 547 pass, 10 fail, 33 skipped.

**What I did not touch.** No test that was already failing. No production merge, no deployment, no Supabase
test project, no paid API, no Anthropic, no LangChain or LangGraph. The Supabase key mismatch is reported as a
401 and left for the owner, because creating a project to make a red light green is not a repair.

**How to redo this audit, and never trust a hand-off again.** Fetch the branch and check that the reported
commit is actually reachable there (`git merge-base --is-ancestor <sha> origin/<branch>`); run the full suite
and compare the failures to the recorded ten by name; open the app and measure the tokens
(`--w-tint`, `--w-ink`, `--lelu-chrome-bg`) plus a real chrome element rather than looking at a picture;
open four windows and switch themes while they are open; and write BLOCKED on a physical-device row until a
physical device produced the file. The steps that can be repeated are the ones in the `world-engine` playbook;
the rest is a judgement about evidence, and the rule is simple: if I did not run it, I do not get to call it
verified — and neither do you.

The device gaps now have a mission of their own: `docs/missions/H1-DEVICE-PLATFORM-FOUNDATION.md`. It starts
from the authorities this audit verified, so the device layer can be added without a second window system, a
second theme system or a second truth.
