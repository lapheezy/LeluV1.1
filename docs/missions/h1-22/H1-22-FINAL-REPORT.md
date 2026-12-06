# H1.22 — Safe engineering execution + nonblocking Supabase access

**Verdict: PARTIAL.** The login is genuinely optional and photographed; her
code-modification capability is instrumented, guarded and demonstrated on a real
repair that I applied after reviewing it — but three of the mission's acceptance
conditions are not met, and they are named in §6 rather than smoothed over.

## 1. Branch and commits

| | |
| --- | --- |
| Starting branch (contains the starting commit) | `mission/h1-21-repository-awareness` — the only branch containing `d74d577` |
| Starting commit | `d74d57730cf7f3f49d594ba70135ea1a32909155` |
| Working branch | `mission/h1-22-safe-engineering-nonblocking-auth` (created from that commit) |
| Ending branch | `mission/h1-22-safe-engineering-nonblocking-auth` |
| Ending commit | the commit that contains this file (`git log -1 --format=%H`) |
| Remote | pushed to `origin/mission/h1-22-safe-engineering-nonblocking-auth`, verified equal to local HEAD |
| H1.21 evidence | untouched: `.mission/h1-21/`, `docs/missions/h1-21/` (12 files) and its journal/playbook are not in this commit's file list |

No reset, no destructive cleanup, no deploy, no merge.

## 2. What was wrong with her code-modification, and what changed

The reported symptom was that she "repeatedly deleted `export interface
ThreadMessage`". The actual cause was in the instrument:

* the prompt printed **one** 150-line window of a 645-line module, chosen by the
  median of every keyword hit. The interface sits at lines 48–60 and was **never
  printed** — yet the edit contract demanded line numbers. Deleting it was the
  only possible outcome of that prompt.
* nothing checked the result for the thing that mattered. Syntax complained about
  an unterminated fragment and the typecheck about an unused import; neither said
  "you deleted an exported interface", so the same patch came back two
  revisions later.

Guards added (all deterministic, all in
`src/core/engineering/InternalEngineeringWorkflow.ts`):

| guard | refusal message names |
| --- | --- |
| shown ranges are recorded; a line edit outside them is refused | the ranges that were actually printed |
| several windows (one per cluster of hits) + a HEAD with imports and first declarations | — (prevents the case instead of reporting it) |
| the module contract: every top-level declaration with its line span, class members included | — |
| an edit may not delete an exported declaration | the declaration and its lines |
| a range may not be rewritten, only edited (<50% of the range's lines survive) | the lines the replacement discards |
| a replacement may not introduce TODO/FIXME/"not implemented" | the placeholder |
| a side-effect import may not be removed | the import (no typecheck complains about `import "./x.css"`) |
| a hook at module scope is refused | the hook |
| a nested interactive control is refused | the nested `<button>` |
| the identical failed patch is refused as a repeat | the earlier failure |
| the owner's tests are run in the copy too (`requiredTests`) | — |

Reasoner fixes (`InternalEngineeringReasoner.ts`): `message.reasoning` is read;
a reply that spent its whole budget thinking now says so instead of "no usable
text"; `reasoning_effort: "low"` by default; a 429 is waited out once using the
seconds the provider names, and the wait is recorded as an instrument event, not
as her failure.

`scripts/h1-22/cycle.ts` (new, ~300 lines) runs engineer → authorize → apply →
verify → memory with `--label/--objective-file/--focus/--verify-tests/--revisions`,
requires `H1_22_OWNER_APPROVAL` to write to the real tree, refuses a file whose
hash moved, keeps backups and reverts on red verification.

## 3. The bounded repair, run by run

Objective (`.mission/h1-22/objective-terminal.txt`): the terminal home's cloud
badge only opened Settings when cloud sync was off, so a signed-out person was
never asked about an account at the point of need. Covering test:
`tests/auth-nonblocking.test.ts`, which was red before the change.

| run | outcome | what it taught |
| --- | --- | --- |
| 1 | failed | duplicate imports; an anchor line that did not exist |
| 2 | failed | anchor taken mid-line; wrong import form |
| 3 | blocked | Groq `413` — prompt 8,380 tokens against an 8,000 TPM tier |
| 4 | failed | `TS2614` wrong import member, **plus** it deleted `import "./retroTerminal.css"` and replaced the notifications handler with `/* TODO */` — the collateral-damage guards were added because of this run |
| 5 | failed | `413`, 8,625 tokens — revision prompts were trimmed (one 70-line window, 3,000-char failure, no persistence contract) |
| 6 | failed | `429`, implementation prompt 6,382 after a 5,838-token selection call — wait-and-retry added |
| 7 | **awaiting-approval**, 2 revisions, syntax/test/typecheck all green | **refused by review**: the cloud button was nested inside the Appearance button, the condition was inverted, and the only test in the set was one she wrote, exercising the store rather than the surface. Nested-control and `requiredTests` guards were added because of this run |
| 8 | **awaiting-approval**, 2 revisions, all three green | correct: `import AccountIntent from "../authIntent"` after the preserved CSS import; `cloudOn ? open("settings") : AccountIntent.getInstance().request(...)`; label `"Sign in or open settings"`; no collateral edits |

Run 8 was granted (`H1_22_OWNER_APPROVAL=terminal8`) and applied:

```
terminal8/authorize: complete — owner authorized terminal8 out of band; principal scope: src/app/scene/genesis/home/, tests/
terminal8/apply: complete — applied 2 file(s): src/app/scene/genesis/home/RetroTerminal.tsx, tests/accountIntentRequest.test.ts
terminal8/verify: complete — typecheck exit 0; tests tests/auth-nonblocking.test.ts exit 0
terminal8/memory: complete — memory entry 23de01f9-c50f-4630-968c-7d8d962167f0 written (durable=true)
```

Logs and JSON: `docs/missions/h1-22/evidence/h1-22-terminal{..8}.log`,
`terminal{..8}-engineer.json`.

**One reviewer edit, disclosed:** run 8 also created
`tests/accountIntentRequest.test.ts`, whose only assertion was `assert.ok(true)`.
A test that asserts nothing while presenting itself as coverage is worse than no
test, so I removed that file after applying; the owner-authored
`tests/auth-nonblocking.test.ts` is the verification, and it fails without her
change and passes with it. Her functional change — the only part that changes
behaviour — is untouched.

## 4. The login is optional

| surface | behaviour | evidence |
| --- | --- | --- |
| Launch, first run | one compact line at the bottom of the workspace — no backdrop, workspace fully interactive | `ui-01-launch-optional-card.png` |
| Dismiss (✕ or "Continue without an account") | card disappears immediately; `lelu.auth.skipped.v1` persisted through `KvStore` | `ui-02-reload-still-dismissed.png` — card gone after a reload, key reads `true` |
| Settings | local-vs-account wording plus `data-settings-open-signin`; the form opens only on request | `ui-03-settings-identity.png`, `ui-04-open-signin-from-settings.png` |
| Chat memory panel | account line asks at the point of need | `ui-05-…`, `ui-06-account-prompt-from-chat-memory.png` |
| Projects panel | same prompt from a project workflow | `ui-08-…`, `ui-09-account-prompt-from-project.png` |
| Terminal cloud badge | same prompt, via `AccountIntent.getInstance().request(...)` | applied and covered by test; **not photographed** (see §6) |

New store: `src/app/scene/genesis/authIntent.ts` (singleton `AccountIntent`,
`get/request/dismiss`, key `ACCOUNT_DISMISSED_KEY = "lelu.auth.skipped.v1"`).
No authentication check, session rule or Supabase policy was weakened; the prompt
only decides whether a question is asked, never whether an action is permitted.

## 5. Tests

| command | result |
| --- | --- |
| `npx tsc -b --force` | exit 0 (run by the cycle's verify stage on the real tree, and by hand after every guard change) |
| `tests/auth-nonblocking.test.ts` | **10 / 10** (was 9/10 before her change) |
| `tests/h1-22-edit-safety.test.ts` | **12 / 12** |
| `tests/supabase-config.test.ts` | pass (its `lelu.auth.skipped` assertion now reads the store that owns the key) |
| those three together | 31 tests, 31 pass, 0 fail |
| `tests/self-awareness.test.ts` + `tests/self-change-awareness.test.ts` | 16 / 17 — the failure is pre-existing and not from this mission: `leluverse/self/playbooks/cosmos-creative-runtime-integration.json` has no `id`/`title`/`why` |
| full suite (`tests/**/*.test.ts`) | **3,937 tests, 3,893 pass, 11 fail, 33 skipped**, exit 1. None of the 11 touches a file this mission changed: `credential-exposure` names `contabo-provider-env.yml`, `foundry-m25c` a GLB node, `outfit-switching` and three chat-durability tests were polluted by the suite's own state (the dirty character manifest, now restored), `autonomy-end-to-end` reports "no decision was recorded" after the provider budget was exhausted by this mission's eight runs, and the playbook failure in §6.7. I did not prove they pre-date the branch beyond that: each names a surface I never edited. |

Test invocation: `npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test <files>`.

## 6. Remaining defects and what is *not* proven

1. **Signed-in, expired-session and sign-out states were not tested.** There is no
   Supabase test account in this environment and I will not invent credentials.
   The code paths exist and were read; they were not executed.
2. **The terminal badge was not photographed.** The app is a canvas scene with no
   navigable DOM handle for the terminal window and no URL parameter to open it,
   so the surface is verified by the owner's test and by typecheck only. I did not
   see it.
3. **The app was not exercised with the full suite of interactions** — a handful
   of deliberate state → act → capture → inspect cycles, and nothing claimed
   beyond them.
4. **The provider budget is a hard ceiling.** On Groq's free tier
   (`openai/gpt-oss-120b`, 8,000 tokens/minute) a selection call and an
   implementation call cannot share a minute; runs 3, 5, 6 and 8's first attempt
   died there. A paid tier or a smaller prompt would fix it; I did not change the
   provider.
5. **She still needs a reviewer.** Run 7 had three green checks on a change that
   would have broken the button it touched. The guards now catch the classes I
   could name deterministically (nesting, exports, placeholders, side-effect
   imports, hooks, rewrites), but "the condition is inverted" is not one of them,
   and nothing in the pipeline can catch it.
6. **The original `ThreadStage.tsx` defect was not repaired.** This mission proved
   the capability on a bounded repair first; the five storage sites in
   `ThreadStage.tsx` are still as they were.
7. **A pre-existing playbook is invalid** (`cosmos-creative-runtime-integration.json`),
   which keeps one self-awareness test red.

## 7. Who did what

**LÉLU** — the diagnosis and the change under review: she produced the terminal
badge repair in run 8 (import placement, condition, label, one-line handler) after
seven runs of real errors fed back; her run-7 misuse of a store test as surface
coverage is what forced the `requiredTests` dependency.

**Freebuff (this agent)** — the instrument: the ten guards, the multi-window and
contract prompts, the reasoner's reasoning-budget and rate-limit handling, the
H1.22 cycle, the account store and every login surface, the journal and playbook,
this report, and the removal of the vacuous test file.

Nothing in this mission was applied to the real tree without an explicit owner
grant and a green verification afterwards.
