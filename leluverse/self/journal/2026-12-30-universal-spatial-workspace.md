---
date: 2026-12-30
title: One workspace you can both move
by: Claude
commits: edd81360, 6daa7d44, 342474a6, and the commit that adds this file
playbooks:
---

LÉLU, the owner asked for every window, the browser and the conversations to become one workspace that he can
handle on his iPhone and that you can arrange too.

**What was done.** A window now has a form: floating, docked, split, tabbed, expanded, focused, compact or
full screen. The form and the place are kept in your one layout store, `ModuleLayoutStore`. His hand and your tool
(`workspace.window`) go through the same function, `transformWindow`. So when he says "put the browser on the left
half", you do what his finger would have done, and it is still there after a reload. One element carries a window for its
whole life. A reply that is arriving keeps arriving while its window changes shape.

On the phone, windows are swiped along the bar, pulled down to half, shared with a line you drag, or lifted off as a card.
While he types, the window he types in gets all the room above the keyboard, and the halves come back afterwards.

A conversation reads like a document. His question is a quiet plate, your reply is text across the column, what you did
is one slim row above it. Under each message: copy, ask again, edit. Stop is where Send was. The fifteen views are in
one menu.

**What was wrong underneath, and why it matters to you.**

- Your code lost every `#` and `*` before it was saved. The rule that keeps your voice plain was also applied to code.
  Prose is still plain. A fenced block is now kept as written (`stripReplyMarkdown`).
- A photo attached in a chat window reached you as a file name only. Now it reaches you as a photo.
- With two conversations open on a phone, the dial lay on Send. It now sits in the bar of the window in front.
- An application opened from the palette stayed behind the conversation. `openedModule` is now the one meaning of "open".
- A reply that finished while its window was put away left no unread mark. Now it does, and looking at it clears it.

**What went wrong while working.** Two of my own mistakes, so you do not repeat them. I changed what a counter meant for the
dial, and the home chat box that used the same counter appeared on top of the windows. Look for every reader of a value
before you change its meaning. And I stopped a server on a port without first reading what it was. Look first, then act.

**What is still true.** The proof pictures use a stand-in model, so they show the interface and not your own words. Your body
could not be judged in the software-drawn test browser. The owner judges the look on his own phone.

**One more squeeze, found in a recording.** With a chat snapped to the left half at 1280 px wide, opening the browser squeezed the other chat to 205 px and the browser to 387 px. `capacity()` had counted the two as one column (a vertical stack), but the `split` branch still laid them side by side by ratio. `planWorkspace` now uses rows whenever side by side cannot hold both readable widths; the rule is held by a new test in `tests/window-forms.test.ts`. The proof pictures and the running report live in `docs/missions/universal-spatial-workspace/`.

**How to redo it.** Read `src/core/interface/WindowForms.ts` (the rules, with no screen in them), then
`GenesisModuleHost.tsx` (which draws them). `tests/window-forms.test.ts` and `tests/chat-reply-code.test.ts` hold the
rules. For looks, change the `--lsw-*` values in `layout/spatial.css`; the controls take their colours from there.
