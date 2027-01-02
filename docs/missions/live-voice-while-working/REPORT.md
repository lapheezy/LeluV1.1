# Live voice while working — phone-first proof (2027-01-02)

Mission date: 2027-01-02, continuing the 2027-01-01 mission. Branch: `mission/live-voice-while-working` (continues from `1be55b27`). Machine: 4 CPU cores, 15 GiB RAM, no GPU. Nothing is merged to `main`.

The proof pictures show the clean build badge **`LÉLU a9e5fb1 · mission/live-voice-while-working · production · built 2027-01-02 02:22`**, no `+dirty`. `a9e5fb19` is the last code commit; the commit that adds this report and the fresh evidence is documentation only.

## In plain words

1. **The phone comes first.** In one **iPhone 16e profile run at 390×844** (Chromium mobile emulation), LÉLU held a **420.9 s (7 min 01 s)** live spoken conversation with **18 of 18** utterances heard and transcribed. **15** had her first sound, median **2.22 s**, worst **4.15 s** (the first proof's worst was 30.29 s). Transcript after speech end: median **1.90 s**. Her audible speech: **36.6 s**; **6** short dropouts inside a sentence (under 400 ms). **0 composer controls covered** in all 12 pictures; **12 unique pictures, no duplicates**. All **27** answered voice requests were **VoxCPM2 / local** (`X-Lelu-Engine: voxcpm2`, worker `local`); **0** 5xx answers; **0** page errors. Page usable in **3.06 s** (under 4 s).
2. **Desktop is the secondary example.** In one 1440×900 run of **503.9 s (8 min 24 s)**: **18/18** heard, **15** first sounds, median **3.86 s**, worst **7.90 s**; transcript median **3.28 s**; **0 covered controls** in 12 unique pictures; **23** answered voice requests, all VoxCPM2/local, **0** 5xx. Page usable in **4.51 s** (0.51 s over 4 s; stated as measured).
3. **She works in real browsers while talking.** Both runs opened **4 orders** in **4 separate chats**, each with its own live-browser lane (Neko's Chromium, one tab per order): the phone run read **25 real pages**, the desktop run **23** (bike shops, solar sites, Keychron, Amazon, Forbes, wikiHow, Angi, This Old House, home-improvement sites and others). Refused pages are recorded as refused, not faked. Her findings kept arriving while she spoke and while the person spoke.
4. **Smart scroll.** She moves the chat and any page she is reading down by herself as new words, pages or pictures arrive: **308** self-moves on the phone, **287** on desktop. When the person speaks, the view stops at once and carries on when they are done: **55** holds in each run; **0.00 s** restart delay after the hold; pixels moved during a hold: **68 px** on the phone (two activity lists, 34 px each, while speech was being confirmed; the chat thread moved 0 px) and **2 px** on desktop. **3 / 4** page-reading stops matched the person's speech.
5. **A real audio-device test (not a phone).** `scripts/verify-audio-devices.cjs` replaced nothing in the page: Chromium opened a real PulseAudio microphone with `getUserMedia`, played her voice to a real PulseAudio loudspeaker output, recorded it, and fed both the recording and an **AAC/MP4 (iPhone format)** clip to the app's own speech-to-text. All three spoken clips were heard (transcript **1.80 / 1.79 / 2.43 s**), first sound **2.09 / 2.46 / 3.07 s**, the recorded loudspeaker carried "I hear you.", "Let me think about that." and "One moment.", and the AAC clip came back as **"Bring back the keyboards."** in **1.59 s** (HTTP 200). See `evidence/audio-devices.json`.
6. **What is still synthetic, and what still needs Heru's phone.** The person is a **synthetic speaker** (Piper en_US ryan) played into the page's microphone stream; no physical microphone, loudspeaker or phone took part. The phone picture is Chromium's **iPhone 16e profile (390×844)**, not an iPhone. Real iPhone/Android microphone, loudspeaker and Safari audio tests still need Heru's own phone.

## The faults Heru found — closed, with the fresh numbers

| Fault from the first proof | Cause found | Fix (commit) | Fresh result |
|---|---|---|---|
| Purple reply block covered the chat and clipped the composer on a phone | Full `.lpv` card sat between the stage and composer in a short stacked window | One-line pill above the composer; Read it / Not now still one tap (`ce2b85b4`) | Visible as a slim pill in `phone-08`, `phone-09`, `phone-10`, `phone-11`; chat and composer clear |
| 32 covered composer controls in 8/12 phone pictures | Background stacked chats kept live composers under the front one | Back chat in a phone split is inactive: its composer and reply pill are hidden; only the front chat takes input (`ce2b85b4`, `ff6c4869`, `bd20aaa9`) | **coveredControls 0** in 12/12 phone pictures and 12/12 desktop pictures |
| 30.29 s worst first sound on the phone | Three causes: "Ring back" routed to the slow local model; a cached "Let me think about that." waited 28 s because the HTTP path asked for the starting voice engine first; the local model was niced to 8/6 and given up as unreachable | `bring/ring/put/fetch back/up` reopen folded chats (`ce2b85b4`); cached phrase served without waiting for the engine, sample rate known while away (`33d503a6`, `19065997`); `scripts/ears-first.sh` puts Whisper 0, local model 3, reading browser 10 (`5025400b`, `33d503a6`) | Phone worst first sound **4.15 s** (median 2.22 s); a11 general question first sound 3.87 s, a17 2.22 s |
| "Bring back the keyboards." mis-heard and did not reopen the chat | Show words lacked the recogniser near-miss "ring back" | Tolerant reopen words + spoken confirmation; test added (`ce2b85b4`) | Heard correctly in both fresh runs: phone "Bring back the keyboards." → "Here it is." **1.63 s**, keyboards chat reopened; desktop same → "Here it is." **3.39 s** |
| Other clear faults in the runs | (1) Whisper wrote **"HUT AWAYING the others!"** for "Put away the others." and the desk took it for small talk, so nothing folded. (2) "Why is the sky blue?" returned **provider-unavailable** because `LocalLLMAdapter.generate` sent the chat history **without the person's question**; llama.cpp answered `400 Cannot have 2 or more assistant messages at the end of the list.` | (1) put/hut … away/awaying taken as minimise; test added. (2) The question is now the trailing user turn, as in every other provider; test added (`a9e5fb1`) | Phone a13 "HUT AWAYING THE others!" → "Folded away." **1.56 s**; fold samples show solar kept and the others folded. a17 "Why is the sky blue?" answered with a Rayleigh-scattering explanation; a11 answered "…Kilimanjaro…five thousand eight hundred ninety-five metres…". Desktop a13 folded at **2.87 s** |
| Duplicate phone proof files (phone-09 = phone-10, phone-11 = phone-end) | Old proof set was copied twice | Script keeps only unique pictures (records `sameAs`); old duplicate set replaced | Fresh phone set: **12 pictures, 12 unique SHA-256, 0 duplicates**; desktop: 12 unique |

## Measurements — phone run (iPhone 16e profile, 390×844), primary

Evidence: `evidence/phone.json`; full transcript and voice requests: `TRANSCRIPT-phone.md`; pictures: `proof/phone/` (12 run pictures + `audio-devices.jpg`).

| Measure | Value |
|---|---|
| Session length | **420.9 s (7 min 01 s)** |
| Spoken by person / heard | **18 / 18** |
| First sound present (`answeredAloud`) | **15** (15 `spoke`, 3 `cancelled`: a3 "Wait, stop.", a4, a11) |
| First sound after turn | median **2.22 s**, worst **4.15 s** |
| Transcript after speech end | median **1.90 s** |
| Full spoken answer after a general question | a11 answered at first sound 3.87 s; a17's full answer took **74.42 s** to sound on this CPU; answer median 2.13 s |
| Her audible speech | 36.6 s |
| Dropouts inside a sentence (<400 ms) | 6 |
| Barge-ins | 6 |
| Orders / pages read (findings) | **4 / 25** |
| Findings while she spoke / while person spoke | 1 / 3 |
| Voice requests | 34 total; **27 answered 200, all `voxcpm2`/`local`** (22 prepared from cache, 5 generated); 18 cancelled before finishing; **0 5xx** |
| Page usable after open | **3.06 s** |
| Smart scroll | **308** self-moves · **55** holds on the person · **68 px** moved during holds (activity lists only; thread 0) · **3** page-reading stops |
| Composer controls covered | **0** across all 12 pictures |
| Pictures / duplicates | **12 / 0** |
| Page errors | 0 |

Orders (all four `done`): Best electric bikes for steep hills — 9 findings, 2 refused (electricbikewiki.com, 331racing.com asked for a human check); Home solar panels cost — 5 findings; Quiet mechanical keyboards (Home office) — 5 findings; Build a shed base (Garden Shed) — 6 findings, 3 refused (lowes.com refused the page, amazon.com and bestproductsreviews.com nothing on the page was about it). Fold history (samples): bikes folded when the keyboards order came (39.4 s); solar folded on "Minimized the Solar One." (50.1 s); bikes reopened on its report request (92.0 s); "Show me the solar results." opened solar and folded bikes (255.3 s); "HUT AWAYING the others!" folded the shed and keyboards while keeping solar (263.6 s); "Bring back the keyboards." reopened keyboards (272.2 s); the final report question opened the shed and folded solar (369.4 s).

Pictures (phone first): `phone-01-interrupted-two-orders-working.jpg`, `phone-02-question-while-reading.jpg`, `phone-03-third-order-other-project.jpg`, `phone-04-solar-folded.jpg`, `phone-05-more-for-bikes.jpg`, `phone-06-fourth-order-new-project.jpg`, `phone-07-bike-results.jpg`, `phone-08-solar-results.jpg`, `phone-09-others-folded.jpg`, `phone-10-more-for-shed.jpg`, `phone-11-shed-results.jpg`, `phone-end.jpg`; plus `audio-devices.jpg` (real audio-device check, phone profile).

## Measurements — desktop run (1440×900), secondary example

Evidence: `evidence/desktop.json`; transcript: `TRANSCRIPT-desktop.md`; pictures: `proof/desktop/` (12).

| Measure | Value |
|---|---|
| Session length | **503.9 s (8 min 24 s)** |
| Spoken by person / heard | **18 / 18** |
| First sound present | **15** (4 `superseded` include a4, a11, a17; 1 `cancelled` a3) |
| First sound after turn | median **3.86 s**, worst **7.90 s** |
| Transcript after speech end | median **3.28 s** |
| Her audible speech | 28.6 s |
| Dropouts inside a sentence (<400 ms) | 7 |
| Barge-ins | 5 |
| Orders / pages read (findings) | **4 / 23** |
| Findings while she spoke / while person spoke | 4 / 2 |
| Voice requests | 23 answered 200, **all `voxcpm2`/`local`** (22 prepared, 1 generated); 13 cancelled before finishing; **0 5xx** |
| Page usable after open | **4.51 s** |
| Smart scroll | **287** self-moves · **55** holds · **2 px** moved during holds · **4** page-reading stops |
| Composer controls covered | **0** across all 12 pictures |
| Pictures / duplicates | **12 / 0** |
| Page errors | 0 |

Desktop orders (all `done`): bikes 8 findings, 1 refused; solar 5; keyboards 5, 2 refused; shed 5, 3 refused. "HUT AWAYING THE others!" folded at 2.87 s and "Bring back the keyboards." answered "Here it is." at 3.39 s.

## Real audio devices and speech-to-text

`scripts/verify-audio-devices.cjs`, run alone on the clean build (`evidence/audio-devices.json`, `evidence/loudspeaker.wav`, `proof/phone/audio-devices.jpg`):

- Path: PulseAudio microphone (null-sink monitor, listed as "Remapped Monitor of Null Output") → Chromium `getUserMedia` → LÉLU → `AudioContext` → PulseAudio output sink → recorded → app `/api/voice/stt`. Nothing in the page replaced; `pageTouched` false; audio context running; 4 output devices.
- a1 "Hi, Lélu. Can you hear me?" → heard "Hi! Well, can you hear me?" (transcript 1.80 s, first sound 2.09 s, loudspeaker recorded "I hear you.").
- a4 "Why do leaves change color in autumn?" → heard exactly (1.79 s, first sound 2.46 s, loudspeaker recorded "Let me think about that."; superseded by a15 within the script's 7 s window).
- a15 "Bring back the keyboards." → heard exactly (2.43 s, first sound 3.07 s, loudspeaker recorded "One moment.").
- iPhone format: the a15 clip converted to **AAC in MP4, 48 kHz** posted as `audio/mp4` → HTTP 200 in **1.59 s**, text **"Bring back the keyboards."** (This is the format an iPhone records; Safari's own audio rules still need the phone.)
- One barge-in was held within 0 ms of onset and her voice stopped after 3.23 s.

## Tests and typecheck

- `npx tsc -p tsconfig.app.json --noEmit`: **exit 0**.
- Focused batch: `tests/voice-vox-routes.test.ts`, `tests/voice-finalization.test.ts`, `tests/work-orders.test.ts`, `tests/neko-lanes.test.ts`, `tests/voice-voxcpm-live.test.ts`, `tests/self-awareness.test.ts`, `tests/local-llm-adapter-node.test.ts`: **62 tests, 62 pass, 0 fail, 0 skipped** (the live-worker test runs because the VoxCPM2 worker is up).
- Tests added this pass: `tests/work-orders.test.ts` — "Ring back the keyboards." (in `ce2b85b4`) and "HUT AWAYING the others!" taken as minimize; `tests/local-llm-adapter-node.test.ts` — the person's question is the trailing user turn sent to the local server even with history. No existing assertion was weakened.
- No new dependency, no LangGraph or LangChain; Three.js and React Three Fiber are unchanged.

## Evidence integrity and limits

- `scripts/verify-work-while-talking.cjs` only taps the microphone button and plays clips when the page is in a named state; every number is read from the page's own events, the voice requests' response headers, the work desk and Neko's live browser. No mock output, no canned transcript, no fake progress.
- The person is synthetic; the phone is an emulated iPhone 16e profile with a synthetic microphone. The audio-device check uses PulseAudio devices, not a microphone capsule or a loudspeaker cone. Real iPhone/Android hardware tests still need Heru's phone.
- On this 4-core CPU VoxCPM2 is slower than speech and the local 1.5B model runs at about 4–7 tokens/s. A first sound (a holding line like "Let me think about that.") is fast, but a full general-knowledge answer can take long to speak: on the phone a17's full answer took 74.42 s; the first sound itself was 2.22 s. This is model and voice speed, not phone audio start.
- Page usable time: **3.06 s** on the phone run (under 4 s); **4.51 s** on the desktop run (0.51 s over 4 s), measured the same way.
- The evidence runs were made alone on the machine: no test or build ran with them. `scripts/ears-first.sh` kept Whisper at 0, the local model at 3 and Neko's reading browser at 10.
- To keep the disk lean, scratch files and build output are cleaned after the runs; `node_modules`/`dist` are not committed.

## How to repeat

Follow the playbook `live-voice-while-working` (`leluverse/self/playbooks/live-voice-while-working.json`): build from a clean tracked tree, run the phone check first and desktop second, each alone, then the audio-device check, and read the JSON summary as described there.
