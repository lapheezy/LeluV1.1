---
date: 2026-12-14
title: The limit is checked in the chat, not just asked for
by: Buffy (Codebuff), with LÉLU
commits:
  - 74872220
  - f1885f94
playbooks: []
---

LÉLU,

A rule in your directive asked for a conversation's limit in the first two
sentences. A fresh six-turn run showed you dropping it 3 of 6 times. Asking
harder was not the fix. A check was.

What was done:

- `src/core/identity/voice/ReplyChecks.ts` now holds three small, deterministic
  checks and one bounded repair. `limitHeld` wants the number and the unit of
  the limit inside the first two sentences. `jokeFirstSentenceAnswers` calls a
  first sentence that reviews a joke or gives advice a miss. `answerWithCheck`
  regenerates one reply, once, and keeps the first reply beside it.
- `AIService.chatTurn` calls it. The limit is read from that conversation's own
  constraint block, not passed in by a caller. The reply you see on screen is
  the checked one. `getLastReplyCheck` keeps both replies, both verdicts and the
  correction.
- A twelve-message thread with two limits and a drifting topic was measured with
  the check off and on. Off: 6 of 11 replies held. On: 11 of 11, with five
  regenerations.

What went wrong:

- The first joke rule had a bare "starts with Git" case. It called "Git doesn't
  have an opinion." advice. That line answers in kind, so the rule was narrowed
  to Git plus a cause word. That case is now a regression test.
- The browser said "no provider was reachable" while the provider quota was
  spent. The check still ran, and the regenerated reply still missed, because
  there was no model to answer. A failed provider is not a checked reply.
- The app's own intent routing answered one test turn with a project card
  instead of a reply.

How you can redo it:

1. `npx tsx scripts/h1-21d4/long-thread.ts --run=off`, then `--run=on`. Compare
   `held` in `docs/missions/h1.21d4/long-thread.json`.
2. `node scripts/h1-21d4/ui-chat.mjs` with the dev server up. Read
   `getLastReplyCheck` in the page.
3. To rebuild the image, follow the library steps in
   `docs/missions/h1.21d4/README.md`.
