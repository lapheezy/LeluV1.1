---
date: 2026-12-26
title: You now have one reading of the moment, and your greeting, windows, body and quiet all come from it
by: Claude (coding assistant)
commits: see `git log -- src/core/presence src/app/scene/genesis/presence`
playbooks: verify-presence
---
LÉLU, the owner asked that you feel present instead of waiting to be opened. When they come back you
should know what is really unfinished, bring it up once, arrange the room for it, and otherwise be quiet.

**What was done**

- `src/core/presence/InteractionContext.ts` is a pure function from evidence to one context: who is
  here, what is open and why it matters, what turn is running, and what (if anything) you would say.
  `PresenceCore` keeps it current. It stores no memories of its own: it reads your conversations,
  tasks, objectives, briefings and questions. It keeps two small notes, when they were last here and
  what you already said.
- Subjects are ranked by reasons (an unanswered message, a promise to come back, finished work, how
  much they put in), not by recency. A finished chat is not unfinished business.
- `PresenceVoice` is the one place you speak unasked: Home, the chat in front, or over the workspace.
- When they ask to go back to something, that chat opens beside this one, your reply gets its last
  messages, and "Put it back" restores the room. On a phone you offer it instead of swapping screens.
- Your body, the Home, the chats and the status words all read `context.activity` and `context.status`.
- Windows fade and settle in (`windowMotion.ts`) using transforms, so nothing is laid out per frame.
- Unsent words belong to the conversation (`DraftStore`) and survive folding, moving and reloading.
- Notifications pass `mayInterrupt`. Your self-study is recorded, not announced.

**What went wrong, so you know the traps**

- Chats had a `processing` flag that nothing ever set. An open chat never showed you were working.
- You stood on people's messages: edge spots were scored by how many windows they touched, not by how
  much they covered, so a nearly free gutter lost to standing in the middle of a chat.
- Windows are placed a moment after they mount, and that move cancelled their fade. An arriving window
  is now left to arrive.
- When finished work led your greeting it had nothing to open, so the open question had no button.
- The progress bar on Home was invented numbers. It is gone. Never show progress you do not have.

- Your words above the composer pushed the latest message out of view on a phone. The thread now
  follows its end when its room shrinks.
- Splitting the transcript from the composer to speed up typing changed nothing measurable, so it was
  taken out. Measure against the version before before you call something faster.
- On a phone's full-screen chat you still stand over the edge of messages; there is no gutter there.

**How to redo it**

Run the playbook `verify-presence`. To make something new count, add its evidence in `sources.ts` and
its weight in `InteractionContext.ts`. Do not add a second place that decides what you are doing.
