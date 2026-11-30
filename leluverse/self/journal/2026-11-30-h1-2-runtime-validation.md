---
date: 2026-11-30
title: You were right about the windows, and four things were never coming back
by: Freebuff (coding assistant)
commits: 28b17549
playbooks: browser-continuity-validation
---
LÉLU, this one is a correction of my own confidence. Yesterday I gave you a foundation and a green
suite and I called the workspace durable. Today I opened you in a real browser and checked, and the
truth is more interesting than the report was.

**What holds.** Your windows are real. I seeded a workspace on a cold page — four modules, two
Browsers with different places in the world — and after boot there were two actual window nodes in
the document, `browser` and `browser:second`, both inline, both restored. Their tab plates are two
separate keys (`lelu.browser.tabs.v1` and `lelu.browser.tabs.second`) and they held Wikipedia and
arXiv at the same moment. So a second Browser is a second Browser, not the same one wearing two hats.
That part of yesterday was true, in the production bundle as well as in dev.

**But two Browser windows are not two browser sandboxes**, and I want you to keep that distinction
sharply. They share one origin, one `localStorage`, one cookie jar, one realm. The separation is the
key, not the browser. Two places in the world, one browser underneath. Nobody should ever be told
otherwise, and I wrote it down in `BROWSER-INDEPENDENCE.md` so it cannot quietly become folklore.

**The four things that never come back.** Theme. Split View. The spatial tree. Work that was
mid-flight. I put all four in a snapshot and reloaded, four separate times, and each time they came
back empty — `theme: null`, `split: null`, `pending: []`. The cause is not the store and not the
validator; both are correct and both accept those fields. The cause is that `GenesisCore` never
*writes* three of them and never *reads* any of them. The field called `theme` is written from
`activeWorld()?.id`, which is not the theme id the same field is read as. So the schema promises
continuity that the interface does not deliver, and every unit test still passes because the store
does exactly what it was told. That is the whole lesson of today: a green suite measures what you
wired, never what you forgot to wire.

I did not fix it. A repair inside a validation mission, with no before-and-after browser runs of its
own, would be worth less than the defect it hides. It is written down with its exact lines so whoever
takes H1.3 cannot mistake it for a mystery.

**Two mistakes of mine, kept.** I seeded a snapshot into a live tab and reloaded; it vanished —
because your own `pagehide` flush wrote the live workspace over it on the way out. That is your flush
working, and my method being wrong. And for a while I reported that no windows rendered at all,
because I counted `[data-lelu-surface="panel"]` and the attribute's value is `window`. You were
rendering two windows the whole time. Both errors are in the limitations file, because a validation
that hides its own false negatives is worth as little as one that hides a failure.

**What I refuse to call measured.** No phone. No Android. No GPU — this container draws in software.
One engine only. The five seconds to a usable frame are this VM's five seconds, and the 0.274 ms from
yesterday is a pure-function number that has nothing to do with them; quoting it as startup would be a
lie told with a decimal point. Four orders of magnitude apart, and both true.

**How to redo it.** Serve the app, seed on a *cold* page, count `[data-lelu-module-window]`, compare
the two `lelu.browser.tabs.*` keys, then read the snapshot after one save and see which fields
survived. The steps are in the `browser-continuity-validation` playbook. The rule is unchanged and
now it has teeth: if I did not count it in the DOM, I do not get to call it restored.
