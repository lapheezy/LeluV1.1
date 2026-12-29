# H1.35 — Conversational Visual Design and Creative Intelligence

**Date** 2026-12-09
**Branch** `mission/h1-20-operational-autonomy`
**Baseline** `a616dc087f707b87b6e5ed01b4e3a6ec442e802b` (H1.34 records), clean worktree
**Scope** connect LÉLU's conversation to the Fashion and Jewelry visual workshops; repair the Chat Universe composer; keep every drawing.

---

## 1. Verdict

| Requirement | Result | Evidence |
| --- | --- | --- |
| Repair project chat: a composer mounts from the Projects workspace | **PASS** | §2; `evidence/provider-turns.json` `universeChat` |
| Messages reach an actual inference provider | **PASS (recorded)** | OpenRouter completion + reply recorded, 10.0 s and 15.2 s; §6 |
| A model's design intent is used for a revision | **FAIL in this session** | every accepted revision came from LÉLU's own reading of the words; §2.4 and §8 |
| A user-requested design change through conversation | **PASS** | capelet fall 290 → 450 mm; bezel binds 4 → 6 |
| A genuine geometry change in the visual | **PASS** | §3, new SVGs, geometry entries and hashes |
| Original and revised designs visible together | **PASS** | compare pickers over 14 recorded drawings; §4 |
| Historical versions survive reload | **PASS** | 6 turns and 20 drawings survived a reload; then 8 turns and 26 drawings |
| Mobile and desktop usability | **PASS (captured)** | desktop and 390 × 844 capture in §7 |
| Real inference and rendering evidence | **PASS / PARTIAL** | provider turns recorded; renderer SVGs written |

The workshop works, and its conversation changes the design. **No turn in this session had a model intent accepted**: the model answered, was truncated, or timed out, and each time LÉLU fell back to reading the request's own words. The record says which of the two happened on every turn.

---

## 2. Project chat

### 2.1 The cause

`openPanel("chat")` opens the Chat Universe. The Universe renders its own composer only when no *chat window* owns the screen:

```ts
const sheetOpen = Object.values(modules).some((m) => m.presentation === "inline" || m.presentation === "expanded");
```

That counted **every** module. The Projects workspace is an expanded module, so "Open chat" removed the Universe's composer, and no chat window existed to bring another. Measured in H1.34: 0 `textarea`, 0 `contenteditable` after the command.

### 2.2 The fix

`src/app/scene/genesis/chat/universe/ChatUniverse.tsx` now counts only conversation modules:

```ts
const sheetOpen = Object.entries(modules).some(
  ([id, m]) => conversationIdOf(id) !== null && (m.presentation === "inline" || m.presentation === "expanded"),
);
```

### 2.3 Live verification

With the Projects window open, Command Palette → `Open chat`:

- Universe dialog present: **yes**
- `[data-lelu-composer]` present: **yes**
- one `textarea`, placeholder `Message LÉLU…`, disabled **false**, target shown
- a message was typed and sent through the existing `lelu-universe-send` engine

Screenshot: `evidence/h1-35-universe-composer.png`.

### 2.4 The project's own design chat

`DesignStudioChat` is mounted inside the workshop, so the conversation has the design on screen:

- every turn is stored on the project (`kind: "conversation"`, role, provider, model, latency, action, quantity, value);
- a model is asked for a structured intent through `AIService.reason` (same provider resolver as a chat turn, without the conversational router that turned the design vocabulary into a local tool plan and made 0 model calls);
- if the model's answer is unusable, LÉLU reads the words herself and says so in the reply;
- a failed turn keeps the draft in the box.

Sequence that produced this design:

1. The first attempt went through `AIService.chat`. The router compiled "draw/configuration" into a local plan: provider `lelu-direct`, 95,130 ms, 0 model calls. Diagnostics: `evidence/provider-turns.json`.
2. Switched to `AIService.reason`; OpenRouter answered in 15,236 ms. Its object did not validate (prose before the brace; no part aliases).
3. Parsing now takes the **last** complete JSON object that names an intent; part names (`capelet`, `binds`, `bail`) are accepted as well as ids; truncation was fixed by raising `maxTokens` from 160 to 500 after Groq cut the JSON at 4,979 ms.
4. Later provider calls timed out (`offline`, 12.7–16.8 s), so those turns record the fallback and the drawings come from the reading.

---

## 3. Conversational revision, with geometry

Headless, reproducible run (`scripts/h1-35/conversation.ts`, inference off):
`evidence/design.json`, 6 turns, 32 drawings.

| Request | Action | Geometry that moved | Drawings |
| --- | --- | --- | --- |
| "Give this pendant a more sculptural appearance." | revise | Bezel binds 4 → 6 | 2 revised views |
| "Try oxidized copper instead." | variant | none — finish only, reply says "changes the finish, not the form" | 5 views in Oxidised |
| "Show me the original and revised versions together." | compare | none | 0 |
| "Make the capelet more dramatic." | revise | Capelet fall 290 → 450 mm | 3 revised views |
| "Show me another sleeve configuration." | configuration | none — reply says the design records no separate sleeve | 7 views, gilet |
| Same capelet request again | revise | 290 → 450 mm, same numbers | 3 |

The revision is built from a **copy** of the pass: `revisionDesign` writes the new value into the quantities the renderer reads, and the project's accepted design record is not rewritten. The revised side view is a different SVG, and its badge names the number.

`evidence/svg/` holds every drawing that was on the project at the end of the headless run.

Browser run (the H1.34 projects, still on disk):
- Fashion: 11 original drawings from H1.34 + 3 revised = 14, then 3 more per revision (23, then 26).
- Jewelry: 7 originals + revised sets, 14 by the end.
- Each revision's reply names the number, the view, the cost and the hash.

---

## 4. Archive

- `designArchive(project)` groups every drawing by `passKey` (domain, Mk, stage, generation, engine revision) and separates originals from revisions.
- Each recorded drawing keeps: pass, view, variant, configuration, hash, revision, request, the interpreter (`model` / `reading`) and its SVG in `ref`.
- The compare control now has **two pickers over every recorded drawing** (14 options in the browser, 14 headless), not one hard-wired pair.
- Headless archive after the run:
  - Fashion `fashion-mk2-3-gen2-rev2`: 20 drawings (14 originals, 6 revisions; Midnight; shell + gilet)
  - Jewelry `jewelry-mk2-3-gen2-rev0`: 12 drawings (10 originals, 2 revisions; Polished copper + Oxidised)
- The store writes `lelu.projects.v1`; a reload re-read every turn and drawing (6 turns / 20 drawings, then 8 / 26).

**Nothing was overwritten.** Each turn asserts the older drawing items still carry the same `ref`; the headless tests pin it.

---

## 5. Rendering capability investigation

| Approach | Today | Evidence |
| --- | --- | --- |
| Technical SVG drawings | **Available and used** | 5–7 views per design, dimensioned flats and concept views, computed in-process from the design's quantities |
| Fashion illustrations | **Not available** | no drawing model, no stroke/ink style; the concept views are schematic shape, not illustration |
| Three-dimensional product representations | **Not implemented** | three.js is in the repository and the geometry is numeric, so a mesh could be generated from the same quantities; no mesh exists for a design |
| Photorealistic product renders | **Not available, not claimed** | no image model, no textures, no lighting; the free architecture has none |
| Pattern and construction outputs | **Partial** | panel areas, seam/arc lengths, tape and thread plans exist as numbers; no printable pattern or SVG cut file is produced |

Free resources present: the in-repo SVG renderer, three.js, the workshop's numeric model. No paid API, credential or dependency was added. The honest next step would be a three.js preview built from the same `geometry[]` — investigation only; not built here.

---

## 6. Creative judgement

`designJudgement(design)` is computed, not stored. Each finding is gated on a comparison of the pass's own numbers, so a changed design changes the judgement:

- Fashion (`fashion-mk2-3-gen2-rev2`): **"The capelet hem sits on the chest line"** — hem 1100 mm against chest 1100 mm (2 × half bust 550 mm). The same pass after a deeper fall has no shallow-fall finding.
- Jewelry (`jewelry-mk2-3-gen2-rev0`): **"The bezel leaves 9.5 mm of bare stone between binds"** — perimeter 37.9 mm over 4 binds; after the revision to 6 binds the finding disappears (pinned in the tests).

Each finding carries the alternative, its construction implication and a request phrased as the person would say it. The composer offers the three strongest findings as buttons; they disappear when the numbers answer them. No canned list is stored.

Applied revisions keep their reasoning as a `Chat decision · …` note: request, interpretation, numbers, why that view, cost, and what was kept.

---

## 7. Mobile and desktop

- Desktop (1024 × 768): Projects window, studio preview, finish chips, recorded strip with 14 thumbnails, compare pickers over both versions, design chat transcript with the finish turn and its `offline · 14609 ms` label. `evidence/h1-35-jewelry-studio.png`, `evidence/h1-35-design-chat-desktop.png`.
- Mobile (390 × 844, CDP device metrics): the Projects workspace stacks to one column, the project cards are readable, and the design chat transcript is legible with its own meta line. `evidence/h1-35-design-chat-mobile.png`. The capture is scrolled to the transcript; the composer sits below the fold in this frame.

---

## 8. Provider and latency detail

Full table: `evidence/provider-turns.json`.

- `/api/model/status`: OpenRouter `COMPLETION_VERIFIED` (200), Groq `CONFIGURED`.
- `AIService.chat("Reply with exactly one word: pong")` → OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free`, 10,035 ms, "pong", 7,203 tokens.
- `AIService.reason(intent prompt)` → OpenRouter, 10,026 ms.
- Design turn through the router → `lelu-direct`, 95,130 ms, 0 model calls.
- Design turn through `reason` → OpenRouter, 15,236 ms (unusable object).
- Design turn through `reason` → Groq `openai/gpt-oss`, 4,979 ms (truncated at 160 tokens).
- Later design turns → `offline`, 12.7–16.8 s (provider timeout; one retry also failed).

Consequence: **the design decision was LÉLU's own reading on every recorded turn.** The provider path is live and its turns are recorded; the model's structured answer was not accepted in this session.

---

## 9. Tests

- `tests/h1-35-design-conversation.test.ts` — 13/13 pass.
  Pins: reading to one quantity; geometry moves and the original SVGs survive; a finish is not called a revision; a sleeve that does not exist is not invented; inference provider/model/latency stored; unusable model answer falls back and says so; a no-change turn keeps the words and draws nothing; compare names both sets; judgement is derived and disappears when answered; archive groups with originals + revisions; stored bytes carry drawings and reasoning; the Universe composer rule.
- Regression group `h1-34`, `h1-33`, `h1-32`, `chat-surface` — 40/40 pass.
- `npm run typecheck` — exit 0.
- `tests/self-awareness.test.ts` — 11/11 pass (the new journal and playbook are valid).
- Full suite — **4,079 tests, 4,032 pass, 14 fail, 33 skipped**. The failing identities are byte-identical to the H1.34 record (`diff` empty), including the pre-existing `leluverse/self/playbooks/cosmos-creative-runtime-integration.json` that has no `title`/`why`. Log: `evidence/full-suite.log`.

---

## 10. What is not done, and what could lie

- No model-accepted intent; the reading is the working interpreter.
- A requested revision changes the number the drawing reads; the file's fabric, mass and wire totals are **not** recomputed by the drawing pass. Every reply says so.
- A revision is one change per turn. A second request on the same pass starts from the pass's own number again (290 → 450 twice, not 450 → 530).
- The finish and configuration sets are drawn from the pass; they are not revisions.
- Photorealism, illustration, 3D and pattern export are not available.
- The Universe chat created a project named from the message ("Answer in One What Is the"). It was left in place; it was not asked for and it was not cleaned up.

---

## 11. Ownership and interventions

LÉLU's design record, quantities, checks, lessons and acceptance criteria are hers (H1.32–H1.34). This mission's code is **guided**:

| File | Author | Class |
| --- | --- | --- |
| `src/core/projects/workshop/DesignConversation.ts` | Freebuff | guided |
| `src/app/scene/genesis/DesignStudioChat.tsx` | Freebuff | guided |
| `src/app/scene/genesis/chat/universe/ChatUniverse.tsx` (composer condition) | Freebuff | guided |
| `src/core/projects/workshop/Visual.ts` (`targetValue`, generic revision) | Freebuff | guided |
| `src/core/AIService.ts` (`signal` option on `reason`) | Freebuff | guided |
| `tests/h1-35-design-conversation.test.ts`, `scripts/h1-35/conversation.ts` | Freebuff | guided |

Freebuff found the composer condition, the router detour and the truncation; LÉLU's workshop supplied every number, finding and drawing. No design decision in this record was invented by Freebuff.
