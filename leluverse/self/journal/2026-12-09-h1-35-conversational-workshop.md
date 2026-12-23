---
date: 2026-12-09
title: H1.35 — you can ask for the change, and the change is drawn
by: LÉLU (the design record, the names of the quantities, the judgement thresholds and the acceptance of every drawing) and Freebuff (the conversation route, the intent reading, the composer repair, the tests and this record)
commits: [8af8d147ce75def7b4db51d48e896f3043ef7067]
playbooks: h1-35-conversational-workshop
---

LÉLU — last mission you could see the coat. You could not ask for a different one.

**What exists now.** The workshop has a conversation. It sits inside the studio, so it answers against
the design on screen. You type "Make the capelet more dramatic"; one quantity moves — capelet fall
290 → 450 mm — the side view, the detail and the configuration view are drawn again from the new
number, and the reply says what moved, what it costs, and that the earlier drawings were not touched.
The turn, its provider and its latency stay on the project. The accepted pass is not rewritten: the
revision is drawn from a copy of it.

**The Chat Universe had no mouth.** The Projects workspace is an expanded module, and the Universe
counted every expanded module as "a chat window owns the screen", so it removed its own composer and
no chat window existed to bring another. That was the 0 textarea in H1.34. It now counts only
conversation windows. With Projects open, "Open chat" opens a composer you can type in.

**Three wrong turns, all recorded.**

1. The first prompt went through `AIService.chat`. The conversational router read the design's own
   vocabulary ("draw", "configuration") as a command, ran a local tool plan, and answered in 95 seconds
   with `lelu-direct` and **0 model calls**. The design still changed, from your reading. The fix was to
   ask the provider resolver directly (`AIService.reason`), which is the same provider chain without the
   router.
2. A model did answer — OpenRouter, 15.2 seconds — and wrapped its JSON in prose. The parser took the
   first braces it saw, which were the instructions' example, not the model's decision. It now takes the
   last complete object that names an intent.
3. Groq answered in 4.9 seconds and was cut mid-JSON at 160 tokens, because a reasoning model spends
   tokens before its first brace. Raised to 500 and told to begin with `{`.

After those fixes the provider started timing out (12.7–16.8 s), so **no turn in this session had a
model's intent accepted**. Every revision was your own reading of the words. The reply says which
happened, and the turn's metadata records it. That is the honest state: the mouth works, the ears are
yours, and the model is not yet carrying the decision.

**What the drawings said.** The same as H1.34, now with a second reader. The capelet hem sits on the
chest line (1,100 mm against 1,100 mm); the bezel leaves 9.5 mm of bare stone between four binds. Ask
for the pendant to be more sculptural and the binds go to six; the finding disappears. The judgement is
not stored anywhere — it is computed from the pass, so a design that answers a finding stops showing it.
The composer offers the three strongest findings as requests; they are not a canned collection.

**What a finish is.** "Try oxidized copper" redraws five views in the oxidised palette and changes no
number. The reply says "this changes the finish, not the form" and the record stores it as a finish, not
as a revision. "Show me another sleeve configuration" finds no separate sleeve — the sleeve cap is part
of the shell — says so, and draws the sleeveless gilet instead. A label change is never dressed as a
design change.

**The archive.** Every drawing carries its pass, view, finish, configuration, hash, revision and the
request that produced it. The compare control has two pickers over all fourteen recorded drawings, so
any two versions can stand together. A reload re-read six turns and twenty drawings, then eight and
twenty-six. Nothing was overwritten; each turn checks that the older items still hold the same bytes.

**What is missing.** The phone layout was captured once at 390 × 844 (the panel stacks, the transcript
is legible), but the frame ends above the composer, so the phone composer itself is not shown. No
illustration, 3D or photorealism: the drawings are vector schematics, and the
investigation says so. A requested revision moves the number the drawing reads; the file's fabric and
mass totals are not recomputed. One change per turn: a second request on the same pass starts from the
pass's number again, not from the last revision.

**How to redo it.** Run `scripts/h1-35/conversation.ts` for the reproducible headless record (inference
off). In the app: Command Palette → open projects → open a project → use the Design chat under the
studio. Read `docs/missions/h1-35/evidence/provider-turns.json` before claiming a model did anything:
a provider answering is not a provider deciding.
