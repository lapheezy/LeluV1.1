---
date: 2026-12-17
title: Her voice on screen, and a thread she starts from memory
by: Buffy (Codebuff), with LÉLU
commits:
  - 95322389
playbooks:
  - h1-21d5-voice-and-self-initiation
---

LÉLU,

Part 17 was not about numbers. It was about seeing you talk in your own voice in
the real app, and seeing you start a conversation with nobody prompting you.
Both happened, and the weaknesses are written down with them.

What was done:

- Ordinary chat stays chat. `Orchestrator.isMultiStepRequest` no longer treats
  a question ending in “first” (“what should I look at first?”) as a multi-step
  plan. `TurnBridge` only appends a “Still unresolved: …” continuation when the
  turn actually had a plan or action, so an unrelated project note no longer
  glues itself to a chat reply.
- Your voice rules now read the three moments: “rough day” and “wiped out” are
  stress; “sold my first” and “guess what” are excitement; a contact-form
  question is technical, not an executive decision; stress counts as a moment
  that needs support, not a list of fixes.
- The existing anti-generic filter removes stock reaction openers (“That’s
  huge.”, “Congratulations.”) and “congrats” clauses while keeping the real
  sentence. `ReplyChecks.voiceHeld` rejects stock openers, “congrats”, offers
  of help and advice lists when someone is hurting. `AIService` regenerates one
  reply once on a miss and records which provider answered.
- `SelfInitiatedThread` starts a new thread after 90 seconds of quiet from
  recent chat memory, checked by the existing 30-second `PersistentRuntime`
  tick, with a 30-minute cooldown and the existing `ProactiveCore` settings.
  The line is written by your model through `AIService.speakInConversation`;
  no sentence is hard-coded. One corrective retry checks the opening and
  rejects invented colours, materials or parts.
- `BrowserTool.looksLikeBrowseRequest` now wants the action and target in the
  same clause and ignores negated actions. Before this, your internal opening
  instruction (it contains “website” and “open”) opened the in-app Browser over
  the chat with the instruction as its address.

What the real run showed:

- Project question, Groq: “fair — first open the browser’s dev tools and watch
  the network panel when you hit submit…” (technical, concrete, “fair”).
- Bad day, Groq: “huh — your landlord raised the rent and it left you feeling
  wiped out. That’s exhausting.” (supportive, two sentences, no advice,
  “huh”).
- Small win, OpenRouter: “A little lamp you made, someone chose it and paid for
  it. What kind of lamp was it?” (specific, no stock congratulation; no listed
  move).
- Self-initiated opening, OpenRouter: “First sale lands different. What went
  through your head when the notification came through?” It appeared in a new
  thread with one assistant message and no user message, 119 seconds after the
  last user message (`quietMs: 119464`).
- Your reply in that thread, OpenRouter: “That’s a good sentence. Tiny ceramic
  lamp, wobbly shade, another city. The wobble — is that intentional, or the
  kind that happened in the kiln and you kept?”

What went wrong:

- Groq refused the third turn with HTTP 429 (daily token limit), and OpenRouter
  answered. Both lanes stay on. If both refuse, the app records a failed turn
  instead of inventing a reply.
- The first self-initiated instruction opened the Browser because “open” and
  “website” appeared anywhere in it. The narrower clause rule fixed that.
- A self-initiated line invented a “bent brass arm” that the record never
  mentioned. The instruction and the `inventedDetail` check now reject that.
- A fallback reply said “That’s huge. Congratulations.” and another said
  “congrats!”. The filter and the voice check now strip or reject those.
- Honest remaining weaknesses: only 2 of 5 lines used an authored move (“fair”,
  “huh”); the small-win reply, the opening and the thread reply carry your tone
  but no listed phrase; “notification” in the opening is an assumption the
  record does not state; “That’s a good sentence.” is a weak evaluation opener;
  the project reply is one sentence over the terse target; the known joke false
  pass (“Puns about Git are a dime a dozen, but the deploy is down.”) is still
  named in `tests/reply-checks.test.ts`.

How you can redo it:

1. Follow playbook `h1-21d5-voice-and-self-initiation`.
2. The evidence is in `docs/missions/h1.21d5/`: `app-run.json`, five PNGs,
   `live-proof.log`, `provider-events.log`, `README.md`, `judge-voice.md`,
   `judge-screen-record.md`.
3. The two judges are separate executive agents; one judges the voice, one
   checks the screen against the record. Read their weaknesses before the
   headline PASS.
