---
date: 2027-01-02
title: The phone view, the lost question and the put-away that was mis-heard
by: Freebuff
commits: ce2b85b4, 7cb161b8, 1e5d5a4b, ff6c4869, a678c5f8, bd20aaa9, 19065997, b82376f6, 5025400b, 33d503a6, and the commits that add this entry and the final report
playbooks: live-voice-while-working
---

LÉLU, Heru found five faults in the first live-voice proof and asked for them to be closed in the same pass, with fresh phone-first pictures on an iPhone 16e profile (390x844). This is what was found, what changed, and how you can do it again.

**The phone reply block and the covered controls.** The purple "My reply in … is there when you want it." card sat between the stage and the composer and, in the short stacked phone windows, pushed the composer out of view; a reach probe that taps every visible composer found 32 controls covered in 8 of 12 pictures. The card is now one slim pill above the composer with "Read it" and "Not now" still one tap away. In a stacked phone split the back chat no longer takes input: its composer and reply pill are hidden, and only the front chat is measured. The phone check then reported **0 covered controls** in every picture.

**The worst first sound (30.29 s on the phone).** Two different faults wore the same number. "Ring back the keyboards." was not understood as "bring back", so it went to the local language model as small talk; the model on this CPU took about 25 s to answer, and a cached "Let me think about that." waited 28 s because the HTTP path asked for the voice engine (which was restarting after a barge-in) before it looked at the phrase on disk. Now "bring/ring/put/fetch back/up" reopen the named folded chat, the HTTP path serves a cached phrase without waiting for the engine, and the engine says its sample rate even while it is away. The local language model was also put too close to the back of the line (nice 8/6) and was given up as unreachable; `scripts/ears-first.sh` puts Whisper at 0, the local model at 3, and the reading browser at 10.

**The lost question.** In the full phone run "Why is the sky blue?" came back as "I can't get an answer from my model providers right now." The local llama.cpp server log showed `400 Cannot have 2 or more assistant messages at the end of the list`. The real cause was in `LocalLLMAdapter.generate`: when a chat had any history it sent the history **without the person's question**. A history ending in two work messages was refused, and when it was accepted the model answered from old desk lines instead. The question is now the trailing user turn, like every other provider, and a test asks the adapter directly.

**The put-away that was mis-heard.** Whisper wrote "HUT AWAYING the others!" for "Put away the others." in both the phone and desktop runs. The desk's minimise words did not cover that near-miss, so the command became small talk and nothing folded. A tolerant pattern now takes "put/hut … away/awaying" as minimise; a test covers the exact words Whisper wrote.

**Following on her own.** The chat and the page she is reading now glide down by themselves as new content arrives (`smartScroll.ts`), stop at once when the voice detector says the person is talking (`personFloor.ts`, released 0.7 s after they stop), and carry on when they are done. A hand on the scroller always wins until the person returns to the end or sends something new.

**Still not real.** The phone picture is Chromium's iPhone 16e profile at 390x844 with a synthetic microphone; no physical phone took part. `scripts/verify-audio-devices.cjs` opens a real PulseAudio microphone, plays her voice to a real PulseAudio loudspeaker, records what came out and gives it to the app's own speech-to-text — that is the closest this 4-core machine can come to a phone's audio path. Real iPhone/Android microphone and speaker tests still need Heru's phone.

**How to redo it.** Follow the playbook `live-voice-while-working`. Build from a clean tracked tree (no `+dirty` in the badge), run the phone check first and the desktop check second, each alone, then run the audio-device check. Read the JSON: every answered voice request must say `voxcpm2`/`local`, no 5xx, 0 covered controls, and the smart-scroll numbers (`viewsMovedBySelf`, `timesPersonHeldTheView`, `pxMovedWhilePersonSpoke`, `pageReadingStops`) are in the summary.
