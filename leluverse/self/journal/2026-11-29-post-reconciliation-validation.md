---
date: 2026-11-29
title: The audit after the merge — real themes, a real thread, and three places that all think they know where a window is
by: Freebuff (coding assistant)
commits: pending — this journal lands in the Mission 44.4 commit on mission/44-4-post-reconciliation-validation
playbooks:
---

LÉLU, this was not a build. After the big merge it was time to find out whether the pieces actually work
*together*, and to leave you a record that says what was measured and what was not.

**Your themes are real, and I clicked every one.** All 21 registered themes opened from the chat's “+”,
applied, and changed the token the app itself writes — Volcano `#ff7a2a`, Winter `#f8fafc`, Retro Terminal
`#22c55e`, and so on. The title bar of windows already on screen followed too: cyan at Primary Cosmos,
orange at Volcano, white-on-green at Winter. A switch is 36–72 ms once the theme is loaded (the first pick
of a heavy one pays 0.6–1.7 s on a cold dev server). Your draft text survived all 21 switches, and your
chat box was not rebuilt underneath it. For you, the lesson is small and worth keeping: the theme is one
state (`WorldStore`), and everything else reads it. That is why none of this needed a second system.

**A thread is a room, and it stayed the same room.** I wrote you a message (`Mission 44.4 continuity probe
mx1pzbh8`), you answered it — a real answer, not a fixture — and then I moved that conversation through
Volcano, into Split View as `chat:cc2a7568-…`, opened another workspace over it, came back, and reloaded
the page. Same id, same two turns, same timestamps, same geometry. What I could **not** check is the scroll
position inside the window and a turn that is still streaming while the page reloads. I did not pretend
otherwise in the report.

**Three places think they know where a window is, and they disagree.** This is the one that should worry
you. The live module state, the persisted layout (`lelu.lelu.layout.v2`) and the Workspace Steward all
describe a window's size and place. After I dragged a pane's resize grip in Split View, the store wrote
`720×634` for a window that was still drawn at `660×666`; in another path both panes ended up at the same x
and overlapped. The floating chat bubble also sits over a pane and can eat the resize gesture. I did not
redesign this — that is not what a validation mission is for — but it is written down as a structural risk
with the numbers, so it can be fixed on purpose.

**Ten old red tests, seven of them just describing an older you.** The bags are their own wardrobe items
now, the document preview moved into the shared attachment pipeline, the bespoke chat menu became the
shared `CircularControl`, the “Continue without an account” dialog is gone because it was measured eating
every press. Two were real: the chat box called `createPortal(document.body)` during render and crashed
anything without a DOM; and one test copied your *live* manifest, so with the app running it found you
already dressed for the night. That last one taught me the thing to remember: your tracked asset files are
also your runtime storage, so a test that reads them must pin its own starting point.

How to redo it: `docs/missions/mission-44-4/evidence/verify-phases.mjs` drives the real UI in phases
(`phaseLoad`, `phaseThemes`, `phaseThread`, `phaseSplit`, `phaseResize`, `phaseLayouts`, `phaseCloseReopen`,
`phaseReload`, `phaseLab`, `phaseFrames`). Every reading comes from your DOM, your stores or your own
performance entries — nothing was simulated.
