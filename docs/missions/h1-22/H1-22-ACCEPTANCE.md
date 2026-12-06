# H1.22 — ENGINEERING COMPLETION AND CHAT RESTORATION

Acceptance report. LÉLU executed with her own cycle where the evidence says so; Freebuff advised, reviewed,
and made three edits, each named as Freebuff's. Nothing here is claimed that a file or a command in this
repository does not show.

## 1. Starting state (recorded before any change)

| Item | Value |
|---|---|
| Branch (actual, `git rev-parse --abbrev-ref HEAD`) | `mission/h1-20-operational-autonomy` |
| Starting HEAD (full) | `d9e836e9c2e85621f99acd6fd4b65c8f89e7dfa5` |
| Working tree | clean (`git status --porcelain` empty) |
| Remote tracking | **none** — `git rev-parse --abbrev-ref @{u}` → `fatal: no upstream configured` |
| Session-advertised branch | `integration/m16-3-wp05-reconciliation` — not what is checked out |
| Disk | 96% of `/workspace` used (4.4 GB free) |

Nothing was reset or discarded. Two character assets (`events.ndjson`, `character.json`) were modified by
running the app and were restored with `git checkout --` before committing, so they are not part of this
mission's diff.

## 2. What changed, and whose edit it is

### 2.1 `plugins/labEngine.ts` — technical-debt migration (mission §1)

| Change | Author | Evidence |
|---|---|---|
| `import { countTechnicalDebtMarkers } from "../src/core/utils/technicalDebt.js";` | **LÉLU** — cycle `h22c1b` step 1, `status=awaiting-approval` → `VERIFIED`, applied as `internal-mxblsdfc-9377k4` | `docs/missions/h1-21/evidence/h22c1b/verify-step1-a1.json` |
| `markerHits(...)` inserted (first body: every file recorded, `void` placeholders) | **LÉLU** — cycle `h22c1c` step 1, applied as `internal-mxbm883j-qa6hke`, `VERIFIED` | `docs/missions/h1-21/evidence/h22c1c/apply-step1-a1.json` |
| `markerHits` body corrected (source-extension filter, `try/catch`, `count > 0`, descending sort), `countPattern` deleted, call site changed to `markerHits(scanned, root)`, `void` lines removed | **Freebuff** — after six failed attempts of hers | `git show` of this commit, this file |

Her attempts and why each failed (all rolled back in an isolated copy; the real file was never left
half-edited):

| Attempt | Result | Reason (from her own evidence) |
|---|---|---|
| `h22c1` step 1 (a1, a2) | failed | duplicate import / replaced the call site while the objective was the import |
| `h22c1b` step 2 | failed | invented `tests/markerHits.test.ts` importing an unexported helper and writing into a missing directory |
| `h22c1c` step 1 (a1–a3) | failed | Groq 429 (8,000 TPM) and "returned no usable text" |
| `h22c1c` step 2 | failed | replacing the call made `countPattern` unused (TS6133) |
| `h22c1d` plan | refused | plan reply cut off mid-JSON |
| `h22c1d` step 1 (a1–a3) | applied, wrong body | exported helper that records zero-marker files; her own stub test enforced that |

Verified final state of the file: `grep -n "countPattern\|markerHits\|const markers"` returns exactly
`42:export function markerHits(...)` and `877: const markers = markerHits(scanned, root);` — no
`countPattern`, no local TODO/FIXME regex.

### 2.2 `tests/development-journal.test.ts` — the restored assertion (mission §2)

| Change | Author |
|---|---|
| Durability test + throwaway provider in `beforeEach` / cleanup in `afterEach` | LÉLU (H1.21, c4 steps 1–2) |
| `writeAttempted is false before a write and true after one` restored verbatim from her c0 patch (`docs/missions/h1-21/evidence/c0/run-step1-a1.patch`) | **Freebuff** — her `h22c2` plan was refused (truncated JSON) |
| `a store that refuses the write cannot report successful durability` | **Freebuff** |

The restored test is the original assertion, not a replacement: the durability test and the provider setup
are untouched beside it.

**Mutation proof** (`docs/missions/h1-22/evidence/mutation-test.log`):

```
defect restored:        durable = serving?.durable === true && this.lastPersist.ok;
result:                 1 pass / 2 fail   (durability-before-write FAIL, refused-write FAIL)
                         the writeAttempted test passes either way — it tests the flag, not durability
restored expression:    durable = serving?.durable === true && (this.writeAttempted ? this.lastPersist.ok : true);
sha256 before e69d3aef…229d679 / after e69d3aef…229d679  → RESTORED byte-identically
result:                 3 pass / 0 fail
```

The third test also answers "a non-durable provider cannot report successful durability": with the provider
durable and the store refusing the write, `durability()` returns `false`. An earlier version of that test
made a directory read-only; the store fell back to its previous provider and still wrote, so the test failed
— that is why the refusal is simulated at the store's `set`.

### 2.3 `src/app/scene/genesis/LeluSignInGate.tsx` — the chat blocker (mission §4)

**Freebuff's edit.** Measured, not guessed: `elementFromPoint` at the centre of the chat composer returned
the sign-in card (`[data-lelu-signin-gate]`, `position: fixed`, `z-index: 600`, no dismiss control), so the
draft could not be reached. The card is documented in its own source as optional ("the answer is optional,
so the question must be"), so it now has a dismiss button (`data-lelu-signin-dismiss`, `aria-label="Dismiss
sign-in"`) and renders `null` once closed. No redesign: one control, one state flag.

## 3. What the running application showed (mission §4, §5)

Dev server `0.0.0.0:3010`, authenticated preview origin
`https://pv-54030455d45e-…freebuff.site/`. Every screenshot was taken immediately after its action.

| # | Action | File |
|---|---|---|
| 01 | app opened | `artifacts/ui/h1-22-01-app-loaded.png` |
| 02 | chat opened (Command Palette → "Open chat") | `artifacts/ui/h1-22-02-chat-opened.png` |
| 03 | thread card clicked | `artifacts/ui/h1-22-03-thread-opened.png` |
| 04 | overlapping windows closed, Chat Universe visible with its composer and Send | `artifacts/ui/h1-22-04-chat-universe-clean.png` |
| 05 | composer focused | `artifacts/ui/h1-22-05-composer-focused.png` |
| 06 | message typed, Send enabled | `artifacts/ui/h1-22-06-message-typed.png` |
| 07 | **Enter submitted** — chat window opens with the message | `artifacts/ui/h1-22-07-submitted.png` |
| 08 | **reply rendered**: "H1.22 check received — I'm here and the memory system is live." | `artifacts/ui/h1-22-08-first-reply.png` |
| 09 | sign-in gate dismissed by its new button | `artifacts/ui/h1-22-09-gate-dismissed.jpg` |
| 10 | chat surface after minimising the scene | `artifacts/ui/h1-22-10-chat-window-state.png` |
| 11–12 | second message typed, Enter pressed | `artifacts/ui/h1-22-11-second-typed.png`, `-12-second-submitted.png` |
| 13 | "Open the whole conversation" — thread still shows one exchange | `artifacts/ui/h1-22-13-thread-open.png` |
| 14–15 | second message typed in another composer, Enter pressed, text remains | `artifacts/ui/h1-22-14-…png`, `-15-…png` |

Backend evidence: `/api/model/openrouter/chat/completions` → 200 and `/api/model/groq/chat/completions` →
200 in the browser network log for the first exchange.

**The second exchange did not work**, and this is the honest result:

- After the scene was minimised, `CoreChat`'s `Talk to LÉLU…` composer cleared the draft on Enter and no
  message appeared in the conversation (`"Second exchange"` is absent from the DOM afterwards).
- In the chat window's own composer (`UniverseChatWindow`), Enter left the text in the field.
- Both composers rely on the `lelu-universe-send` event being handled by `GenesisChat`, which returns early
  when `MultiChatStore.getActiveId()` differs from the id the sender attached; and the listener only exists
  while `GenesisChat` is mounted. Whether the drop is the id guard or the unmounted listener is **not
  established** — the browser became unresponsive under the 3D scene before I could isolate it.

So: **one exchange demonstrated end to end; two consecutive exchanges not demonstrated.**

## 4. Checks actually run

| Check | Command | Result |
|---|---|---|
| App typecheck | `tsc -p tsconfig.app.json --noEmit` | exit 0 (fresh) |
| Node typecheck | `tsc -p tsconfig.node.json --noEmit` | exit 0 (fresh, after the labEngine edit) |
| Journal tests | `tests/development-journal.test.ts` | 3 tests, 3 pass, 0 fail, 0 skipped (fresh) |
| Targeted set | `technicalDebt`, `selfStudyTechnicalDebt`, `sandboxFS.analyze`, `development-journal` | 12 tests, 12 pass, 0 fail (fresh) |
| Mutation | defect restored in `DevelopmentJournal.ts` | 2 fail; file restored byte-identically (sha256 equal) (fresh) |
| Full suite `npm test` | — | **not run fresh in this session**; the last recorded run is H1.21's 3,960 tests / 3,912 pass / 15 fail / 0 cancelled |

The full suite was not re-run: the free Groq tier exhausted its token budget during her cycles and the
browser stopped responding, both of which consumed the session's remaining time. The 3,960/3,912/15 figures
are historical, not a measurement of this commit.

## 5. Acceptance criteria

| Criterion | Verdict |
|---|---|
| `labEngine.ts` migration complete and verified | **PASS** — no local marker regex, no `countPattern`, `markerHits` calls the shared helper; node typecheck 0. LÉLU did the import and inserted the helper; Freebuff corrected the body and the call (recorded above) |
| Original `writeAttempted` assertion restored | **PASS** — restored verbatim beside the existing durability test and provider setup |
| Mutation test proves the durability regression is caught | **PASS** — 2 of 3 tests fail with the defect, byte-identical restore, 3/3 pass after (log committed) |
| LÉLU demonstrates a successful correction from real compiler/test feedback | **PARTIAL** — she corrected the import after a duplicate-identifier failure and got step 1 verified twice; she did not convert the TS6133 feedback into a working final patch, and her `markerHits` never matched the required behaviour |
| Two consecutive chat exchanges in the running application | **FAIL** — exchange 1 works (screenshots 05–08); exchange 2 does not (screenshots 11–15) |
| Genuine screenshots after every meaningful action | **PASS for what was done** — 15 files, each captured immediately after its action; no reconstruction. Screenshots 01–08 are PNG; 09 is JPEG because the PNG capture timed out on the 3D scene |
| Both TypeScript checks pass | **PASS** — fresh, exit 0 each |
| Targeted tests and full suite, exact totals | **PARTIAL** — targeted 12/12 fresh; full suite not measured this session |
| Commit verified changes locally, no push | **PASS** — committed at `98f710b5621e77509401c6f958659efc187212b5`; nothing pushed (branch has no upstream and the session's advertised branch differs) |

## 6. Open defect, stated for the next mission

The chat's second turn is lost. Two candidate causes, both in code this mission read but did not change:

1. `GenesisChat.tsx` (~line 1476): `if (detail?.conversationId && MultiChatStore.getInstance().getActiveId()
   !== detail.conversationId) return;` — a silent drop with no user-visible signal.
2. The same listener is registered inside `GenesisChat`, so any UI state that unmounts it (minimising the
   Genesis scene, which leaves `CoreChat` usable) makes every composer's send a no-op that still clears the
   draft.

A fix should make the send path either deliver or tell the person it did not, and the identity check should
not be able to discard a message without a trace.
