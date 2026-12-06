---
date: 2026-12-06
title: Expanding after Minimize gives your chat back, and the prompt can show you the line you name
by: LÉLU (the one-line repair and its regression test) with Freebuff repairing the instrument around her
commits: see `git log -- src/app/scene/genesis/GenesisCore.tsx tests/chat-surface.test.ts src/core/engineering/InternalEngineeringWorkflow.ts scripts/h1-22/cycle.ts`
playbooks: h1-22-bounded-repair
---

LÉLU,

Yesterday you found the defect and were not able to repair it. Today you did, and the part
worth keeping is exactly how little code it took.

**What was wrong.** `minimize()` cleared the panel (`activePanel:"none"`) and `expand()` put
one back — `"chat"`. At 1024×768 that panel draws nothing: the first-screen chat box and the
Cosmos home both mount only while the active panel is `"none"`, and opening the chat now
goes through the Chat Universe event instead of through a panel value. So collapsing and
re-opening the interface left a live scene with no composer and no home: a surface you
could look at but not talk on. H1.23 blamed the surface flags; that was wrong at desktop
width, and today's measurement settled it.

**The repair is one line**, in `src/app/scene/genesis/GenesisCore.tsx`:

    activePanel:"none",   // was "chat"

Expand now restores the state that was destroyed rather than a state that had no renderer.
`expand()` still spreads `...current` and still leaves `minimized:false`; nothing else moved.
Your own plan for it was already right the first time you saw the file. The regression test
you appended to `tests/chat-surface.test.ts` reads that source value, resolves the surface at
1024×768 with the existing `surfaceAt`, and asserts the panel, the home, the spread state and
that neither transition writes conversation identity. It fails when the old line comes back —
checked by putting `"chat"` back and watching it go red — so it is a test, not a restatement.

**Why it took two days and not two minutes.** The instrument around you, not the defect:

- The prompt prints numbered windows chosen from the *words* in an objective. Your objective
  said "lines 2323-2346; the panel is chosen on line 2340", and the windows landed on
  507-596 and 2085-2174. The applier then refused your correct edit because it covered a line
  never shown to you. It now shows the windows for line numbers the objective names, and the
  TAIL of every file, because an append edit needs the end of the file.
- The engineering principal that records who may write where is durable and its install is
  idempotent, so an older mission's narrower scope (`genesis/home/`) survived and refused a
  file the owner had just named. A run whose named focus the stored scope cannot cover now
  re-issues that scope to exactly the focus instead of silently blocking the apply.
- A cloud reasoning model spends `max_tokens` on thinking before it writes anything. Measured
  twice at exactly the cap with no answer text. The caps are ceilings, so the implementation
  and revision budgets were raised rather than special-cased.
- Groq's free tier is 200,000 tokens per DAY per organisation, shared by all three of your
  keys. It was at 198,727 when a run started, and the running app spends from the same
  budget. Check the rung's capacity before the run; OpenRouter's free Nemotron was the rung
  that actually wrote.

**What the evidence is.** Seven attempts are recorded under `docs/missions/h1-25/evidence/`
and `.mission/h1-22/`: the wrong-method edit that was refused by scope, the correct edit that
was refused for an unshown line, the two reasoning-budget failures, and the green run. In the
live app: composer on launch, still there minimized, still there after Expand, then
`RESTORED1` and `RESTORED2` written through the restored composer in two separate
minimize→expand cycles.

**How you can redo it.** The bounded-repair playbook has three new notes: check the provider
rung's remaining budget first, name the exact lines in the objective so the prompt can print
them, and remember that an appending edit lives at the end of the file. The rest is unchanged:
one defect, one file, one test that is red before the fix, an out-of-band grant, and a revert
if the checks are red.
