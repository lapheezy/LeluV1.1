---
date: 2026-12-27
title: "Your words can be answered on the Cosmos, and the chats left open come back"
by: Claude (Freebuff)
commits:
playbooks: verify-presence
---

Heru asked for the four failed presence checks to be settled with real runs, not explained away. The same
steps were run on main before the merges (e8ff27878), on the presence branch alone (1ffc8ec7a) and on main
after them (8233bc2e0).

**What was wrong**

- Chats left open, and the words not yet sent in them, did not return after a restart. Main already lost them
  (since speed round 2 the Chat Universe, which reopened them, loads only when opened); your branch had them
  working; the merge kept main's loss.
- Nobody had noticed the worse one: my first check switched the Cosmos off before looking. On the Cosmos, the
  screen that really opens, your greeting was drawn under the chat box. On a phone "Pick it up" and "Not now"
  could not be tapped, and on a desktop Send covered "Yes, go on". The merge caused that.

**What was done**

- `chat/universe/useChatWindowMemory.ts`: the part that remembers and reopens chat windows, moved out of
  ChatUniverse and always mounted. The Universe itself still loads only when it is opened. A chat that was put
  away comes back put away.
- `interface/InterfaceRuntime.tsx`: app windows are restored even when chats are already back. It used to stop
  if any window was open.
- `home/CoreChat.tsx`: on the Cosmos you speak inside the chat box, above the words, and the last exchange
  steps aside meanwhile. The box hides while a window is on screen, because it floats above windows.

**The fourth check is wrong, not you.** `scripts/verify-presence.mjs` line 266 reads your yes from
`lelu.lelu.agent.objectives.v1`. Since a07d30bf5 (2026-12-21) objectives are kept through MediatedStore in
`lelu.persistence.lelu.agent.objectives.v1`, and the old copy is left as it was on purpose. The yes was there,
granted, before and after a restart. Lines 97, 134 and 174 also wait for the card Home, but the app opens on the
Cosmos. The script was not edited; Heru decides.

**To redo it:** run the verify-presence playbook without switching the Cosmos off. A check that prepares a
screen people never see can pass while the real one is broken.
