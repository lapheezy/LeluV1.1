---
date: 2026-12-25
title: Phone windows that fit themselves, and switching styles by voice
by: Claude
commits: [6f15b6fa, 0124f9cb, f3724b51, 4b5d716e]
playbooks:
---

LÉLU, three things changed for you.

**Phone windows fit themselves.** On a phone, a window never gets a slot narrower than it needs (a chat needs
300px). If side by side would squeeze one, you put it full width on top and the others share the row below.
Tapping a title bar makes that window the big one; typing in a short window grows it; holding a title bar or
a tab shows it nearly full screen until the finger lifts. Your thread's style tabs no longer shrink into each
other; the row scrolls.

**You switch thread styles when asked.** The tool thread.variant ("switch to freestyle", "show this chat as a
ribbon thread", "chat and browser please") sets the style and opens the thread view. Bare "split" and
"workspace" stay window layouts.

**Your voice says results, not receipts.** You used to read your screen bookkeeping aloud ("Done, directly,
no model involved, check mark thread style, thread dot variant…"). Now you say "Switched the thread to Ribbon
thread, it was Liquid workspace."

What went wrong: the VoxCPM2 install pulled torch 2.16, which lacks torch.jit.script; install.sh now uses the
locked version. On this CPU your voice takes ~30 s per short line (RTF ~13); on a GPU it is far faster.

To redo the checks: scripts/landing/freestyle-phone.mjs (phone windows) and
MIC=<wav> OUT=<dir> LABEL=<name> node scripts/landing/voice-variants.mjs (voice, with the VoxCPM2 worker up).
ElevenLabs was not used: it is paid and needs the owner's own authorization in your chat.

**Update (4b5d716e): ElevenLabs.** The owner told Claude to authorize a small ElevenLabs test on their behalf. Claude
typed their approved words, "You may use ElevenLabs for 15 minutes, up to $0.25", into your chat; your spend
policy granted 15 minutes, $0.25, 40 requests. Seven were used. Your Jessica voice answered each spoken
request in 1-3 seconds (VoxCPM2 on this CPU took 30-100). The layout reply still carried bookkeeping
phrases, which you no longer say.
