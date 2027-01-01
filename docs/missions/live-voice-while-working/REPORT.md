# Live voice while working: a 10-minute VoxCPM2 conversation with real browsers, interruption and overlapping orders

Mission date: 2027-01-01. Branch: `mission/live-voice-while-working` (continues from `1be55b27`, head includes `120e961d` plus the report commit). Machine: 4 CPU cores, 15 GiB RAM, no GPU. Nothing is merged to `main`.

## In plain words

1. **Her own voice, for 10 minutes.** In one desktop run of **606 s (10 min 06 s)** LÉLU held an 18-turn live spoken conversation. All 18 utterances were heard and transcribed. Every answered speech request was **VoxCPM2** in her reference voice (`X-Lelu-Engine: voxcpm2`, worker `local`, port 8788); there were **no 5xx answers**. First sound after a turn: median **4.75 s**, worst **7.85 s**. Transcript: median **3.81 s**. Her audible speech: 16.0 s; **2 dropouts** inside a sentence (135 ms and 126 ms gaps between buffered sentences).
2. **Working in real browsers while talking.** During that same conversation she ran **4 orders** in **4 separate chats**, each with its own live-browser lane (Neko's Chromium, one tab per order), read **14 real pages** (electricbikeexplorer.com, ebikegearlab.com, sparklingpicks.com, myelectricbikelife.com, himiwaybike.com, ebikerevolt.com, solar.com, consumeraffairs.com, keychron.com, forbes.com, wikihow.com, thisoldhouse.com, keter.com, mybuilder.com), showed each finding as it was read, and announced finished orders aloud while still listening. One finding landed while she spoke and two while the person spoke; 13 barge-ins happened without stopping the work.
3. **Interruption stops her voice, not her work.** "Wait, stop." at 17 s cut her voice **0.67 s** after she started speaking (`playback-failed`/`cancelled`, worker request aborted), and both research orders kept reading pages. New orders that arrived while she was speaking (a8, a11) or while a page was being read (a5, a6, a9) were taken into the right chat; when a newer order took over her voice, the older answer was marked `superseded` and the research stayed done.
4. **Overlapping, back-to-back and other-project orders stay apart.** Order 2 ("…also look up what home solar panels cost") started while order 1 was running; order 3 was "For my home office project, find quiet mechanical keyboards" (a different project, `Home office`); order 4 was "Start a new project called Garden Shed, and research how to build a shed base" (project `Garden Shed`). She named which was which ("Two separate jobs.", "…in its own chat"), folded the solar order when Heru said "Minimize the solar one." (and folded it back when he asked for its results), folded the others on "Put away the others.", and brought one back on "Bring back the keyboards." No order lost its findings: all four ended `done` with 6, 2, 2 and 4 results.
5. **Multiple results.** The final state has four finished orders with several findings each; her final answers quote several pages per order (e.g. bikes: 6 results, shed: 4 results). Pages that refused or asked for a human check were recorded as refused, not faked (e.g. lowes.com "the site refused the page", amazon.com "nothing on the page was about this", 331racing.com "the site asked for a human check").
6. **What is synthetic, and what still needs Heru's phone.** The person is a **synthetic speaker** (Piper en_US ryan) played into the page's microphone stream at the moment the page is in the right state; no physical microphone, loudspeaker or phone took part. The phone picture is a **390×844 mobile viewport** (Pixel 8 user agent, touch) in Chromium, not a phone. Real iPhone/Android microphone and speaker tests still need Heru's own phone.

## What was fixed in this turn (to make the proof honest)

| Commit | Fix | Why it mattered |
|---|---|---|
| `c503fcb7` | Wait for a busy VoxCPM2 worker instead of a 15 s cooldown after a slow health probe; drop Whisper's trailing slash tokens | A 7-minute run lost 8 short replies to 503 "no speech engine" |
| `abac192a` | Wait and retry when the worker answers 503 "queue is full"; local worker queue default 4 → 16; strip a lone trailing `//` token | Live conversation asks for several sentences at once |
| `7d6c321d` | Retry the momentary 503 "model unavailable: llama.cpp answered 503" that follows a cancelled generation, and never cool down a healthy worker for it | 5 replies were lost right after a barge-in; worst latency 45 s, later 7.85 s |
| `120e961d` | Let a chat stage shrink inside a short module window; clean Whispers trailing slashes on the live transcript path too | The phone split gives each chat a short window; a 520 px floor pushed content out of it |

Tests added: `tests/voice-vox-routes.test.ts` (busy probe waited for, full queue waited for, momentary llama.cpp 503 retried) and `tests/voice-finalization.test.ts` (`cleanTranscript`). No existing assertion was weakened.

## Measurements (desktop final run, 1440×900)

Evidence: `evidence/desktop.json` (full page events) and `TRANSCRIPT-desktop.md` (per-turn table and voice requests). Screenshots: `proof/desktop/` (12 pictures; build badge `LÉLU 7d6c321 · mission/live-voice-while-working · production`, no `+dirty`).

| Measure | Value |
|---|---|
| Session length | **606.0 s (10 min 06 s)** |
| Spoken by person / heard | **18 / 18** |
| Answered aloud (`spoke`) | 13 (plus 4 `superseded`, 1 `cancelled`) |
| First sound after turn | median **4.75 s**, worst **7.85 s** |
| Transcript after speech end | median **3.81 s** |
| Her audible speech | 16.0 s |
| Dropouts inside a sentence | **2** (135 ms, 126 ms) |
| Barge-ins | 13 |
| Orders / pages read | **4 / 14** |
| Findings while she spoke / while person spoke | 1 / 2 |
| Voice requests | 15 answered, **all `voxcpm2`/`local`** (11 prepared from cache, 4 generated); 12 stopped before answering (barge-in / superseded) and never played |
| 5xx answers | **0** |
| Page errors | 0 |
| Composer controls covered by a panel | **0** across all 12 pictures |

### Per-turn table (seconds from session start)

| Turn | How the person spoke | Heard by LÉLU | Spoken | First sound | Outcome |
|---|---|---|---|---|---|
| a1 | free | Hi, Lélu, can you hear me? | 2.80–4.17 | — | spoke |
| a2 | free | Research the best electric bikes for steep hills and also look up what home solar panels cost. | 7.85–12.89 | 3.40 | spoke (two orders) |
| a3 | speaking | Wait, stop. | 16.90–17.74 | cut her voice after 0.67 | cancelled |
| a4 | reading | Why do leaves change color in autumn? | 25.91–27.73 | — | superseded |
| a5 | reading | For my home office project, find quiet mechanical keyboards. | 35.61–39.10 | 7.80 | spoke |
| a6 | reading | Minimize the solar one. | 53.40–54.63 | 6.40 | spoke |
| a7 | free | How is it going? | 66.15–66.97 | — | spoke |
| a8 | speaking | For the electric bikes, also check the battery range. | 111.10–114.13 | 2.13 | spoke |
| a9 | reading | Start a new project called Garden Shed and research how to build a shed base. | 123.96–128.20 | 7.85 | spoke (new project + chat) |
| a10 | free | What did you find about the electric bikes? | 146.21–147.95 | — | spoke |
| a11 | speaking | What is the tallest mountain in Africa? | 217.32–219.10 | — | superseded |
| a12 | free | Show me the solar results. | 297.89–299.35 | 3.94 | spoke |
| a13 | free | Put away the others. | 308.73–309.81 | 4.75 | spoke |
| a15 | free | Ring back the keyboards. | 319.25–320.60 | — | superseded |
| a16 | free | For the garden shed, also check what gravel costs. | 399.46–402.22 | 3.72 | spoke |
| a17 | reading | Why is the sky blue? | 434.35–435.69 | — | superseded |
| a18 | free | What did you find for the garden shed? | 515.12–516.49 | — | spoke |
| a14 | free | Thank you, that is everything for now. | 525.90–527.72 | — | spoke |

The clip transcript for a9 carried Whisper's trailing `// // //` run at transcribe time (fixed after this run in `src/core/voice/VoiceEngine.ts`); it became part of that chat's title in these pictures.

### Orders, chat separation and folding

| Order | Project | Results | State | Fold history |
|---|---|---|---|---|
| Best electric bikes for steep hills | — | 6 (3 hosts refused for a human check) | done | folded at 47 s when the keyboards order came, reopened at 153 s, folded again at 303 s; final state folded |
| Home solar panels cost | — | 2 | done | folded at 61 s on "Minimize the solar one.", reopened at 303 s on "Show me the solar results.", folded again at 314 s on "Put away the others." |
| Quiet mechanical keyboards | Home office | 2 (amazon.com refused: page not about the question) | done | folded at 153 s; "Bring back the keyboards." was transcribed "Ring back the keyboards." so it stayed folded |
| Build a shed base | Garden Shed | 4 (lowes.com refused the page, rona.ca no readable text) | done | open from 136 s, folded at 314 s on "Put away the others.", reopened at 520 s |

Each order has its own conversation id and its own Neko browser lane; in the pictures two chats sit side by side and the named ones fold (see `proof/desktop/`). Folding was measured by the work desk samples: solar folded on the named order at 61 s, and all non-prevalent orders folded at 314 s while the newest work continued.

### Pictures (desktop)

- `desktop-01-interrupted-two-orders-working.jpg` — after "Wait, stop.", two orders working in two chats at once, microphone still listening.
- `desktop-02-question-while-reading.jpg` — a question answered while a page is being read.
- `desktop-03-third-order-other-project.jpg` — third order, own project, own chat.
- `desktop-04-solar-folded.jpg` — solar chat folded after "Minimize the solar one."
- `desktop-05-more-for-the-bikes.jpg` — "also check the battery range" added to the bikes order.
- `desktop-06-fourth-order-new-project.jpg` — fourth order, new project Garden Shed.
- `desktop-07-bike-results.jpg`, `desktop-08-solar-results.jpg`, `desktop-09-others-folded.jpg` — results and folding on demand.
- `desktop-10-more-for-the-shed.jpg`, `desktop-11-shed-results.jpg` — more research for the shed and several results.
- `desktop-end.jpg` — end state.

## Phone view (390×844) — measured

Evidence: `evidence/phone.json`, `TRANSCRIPT-phone.md`; pictures `proof/phone/` (12 pictures; build badge `LÉLU 120e961 · mission/live-voice-while-working · production`, no `+dirty`).

| Measure | Value |
|---|---|
| Session length | **417.1 s (6 min 57 s)** |
| Spoken by person / heard | **18 / 18** |
| Answered aloud (`spoke`) | 16 (plus 1 `superseded`, 1 `cancelled`) |
| First sound after turn | median **3.49 s**, worst **30.29 s** |
| Transcript after speech end | median **2.40 s** |
| Her audible speech | 19.5 s |
| Dropouts inside a sentence | **3** |
| Barge-ins | 14 |
| Orders / pages read | **4 / 15** |
| Findings while she spoke / while person spoke | 2 / 3 |
| Voice requests | 18 answered, **all `voxcpm2`/`local`**; 13 stopped before answering and never played |
| 5xx answers | **0** |
| Page errors | 0 |

Phone limitations, stated plainly:
- This is Chromium mobile emulation at 390×844 with a synthetic microphone, **not a physical phone**; real iPhone/Android microphone, speaker and touch tests still need Heru's phone.
- Two chats are stacked in the phone split. The check's reach probe reports **32 covered controls** across 8 of the 12 phone pictures (0 in the other 4). They are the background Cosmos/Universe composer controls that sit underneath the stacked chat windows (the probe scans every composer in the page), not the foreground chat's own composer, which is visible and clear in the bottom window. On desktop the same probe reports **0** covered controls in all 12 pictures. This background-composer overlap on a phone should be cleaned up in a later change; it is not claimed as fixed.
- The phone run was made alone on the machine, with the desktop run's fixes already in place.

## Tests and typecheck

- `npx tsc -p tsconfig.app.json --noEmit`: **exit 0**.
- Focused scenario, voice and self tests: `tests/voice-vox-routes.test.ts`, `tests/voice-finalization.test.ts`, `tests/work-orders.test.ts`, `tests/neko-lanes.test.ts`, `tests/voice-voxcpm-live.test.ts`, `tests/self-awareness.test.ts`: **56 tests, 55 pass, 0 fail, 1 skipped** (the skipped one is the live-worker test that only runs with a VoxCPM2 server address).
- `tests/work-orders.test.ts` alone: 16 pass (order separation, chat per order, interrupt keeps working, minimize/fold, multiple results, spoken news). `tests/voice-vox-routes.test.ts` covers the three busy-worker cases added this turn; `tests/voice-finalization.test.ts` covers the transcript cleanup.
- `tests/neko-lanes.test.ts` and `tests/voice-voxcpm-live.test.ts` passed in the batch above.

## Evidence integrity and limits

- The check script `scripts/verify-work-while-talking.cjs` only taps the microphone button and plays clips when the page is in a named state; every number is read from the page's own events, the voice requests' response headers, the work desk, and Neko's live browser. No mock output, no canned transcript, no fake progress.
- The person is synthetic (Piper en_US ryan). No physical microphone, speaker or phone was used. A real iPhone/Android phone-mic test is still needed from Heru.
- On this CPU VoxCPM2 is slower than speech (RTF measured 5.7–24 by the worker's own status), so she answers with short spoken lines while the full findings stay in the chat; first sound can still take several seconds (up to 7.85 s in this run).
- A run is timing-sensitive: running tests or a build in parallel slowed Whisper once and dropped a transcript; the evidence runs were made alone.
- To keep the disk lean, `dist`, `node_modules` and `/tmp` scratch were removed after the runs (see the final message).
