# H1.2 — Durable Continuity: Runtime Validation Report

**Mission:** H1.2, operational proof of the H1.1 continuity foundation.
**Branch:** `mission/h1-2-runtime-validation`
**Start commit:** `2b656c36` (verified present on `origin/mission/h1-1-persistent-workspace-foundation`)
**Base of H1.1:** `83bf4f59`
**Date:** 2026-11-30
**Method:** one real Chromium session in a cloud VM, driven over CDP, against the app's own code. No mocks, no simulated storage, no Node-only substitution for a browser claim.

---

## 1. What this mission is, and what it is not

H1.1 built four modules in `src/core/workspace/` and wired them into the Genesis interface. It was
delivered with 45 unit tests, a measurement script and a green suite. What it could not do was
demonstrate *behaviour in a browser*, because no browser was driven during H1.1.

H1.2 changes no architecture and creates no module. It opens the app in a real browser, restores a
workspace on a cold start, counts the windows that actually appear, reads the storage the app actually
wrote, and reports what does and does not survive. Everything below is either a measured value, a
quoted source line, or explicitly marked as not run.

---

## 2. Starting authority verified

| Fact | Value | How |
|---|---|---|
| H1.1 commit | `2b656c36fa6aab28e1722d00cb64df04ddbe87dc` | `git rev-parse` on the worktree |
| H1.1 mission branch | `mission/h1-1-persistent-workspace-foundation` | `git branch -r --contains 2b656c36` (sole result) |
| Remote equals local at start | yes | `git fetch` then `rev-parse FETCH_HEAD` vs `HEAD` |
| H1.2 branch created from that HEAD | `mission/h1-2-runtime-validation` at `2b656c36` | `git checkout -b … 2b656c36` |

**A sibling branch already existed.** `origin/mission/h1-2-durable-continuity-engineering-validation`
is *not* descended from H1.1: its merge-base with `2b656c36` is `83bf4f59`, the H1.1 base. It carries
its own line (`cf42a4a8`, `465eb8ac`, `fe572ca3`) about engineering role authority and a local message
store. Merging it was forbidden by the directive and unnecessary for this mission, so this work was
placed on a distinctly named branch and that line is untouched. `origin/mission/h1-3-internal-autonomy-persistence`
extends the same sibling line and is likewise untouched.

---

## 3. How the runs were done, and the mistake worth keeping

The first attempt seeded a snapshot into a **live** tab and reloaded. The seed vanished: after the
reload the store held `theme: null`, `modules: 0`, `browsers: ["primary="]`, and `savedAt` had advanced.
The cause was not restoration. It was the departing page's own `pagehide`/`beforeunload` flush writing
the live workspace over the seed on the way out, and rotating it into `previous`.

That is a genuine, useful result — the unload flush works — and it also means a seed written into a
running tab can never survive a reload. Every later run therefore seeds on a **cold page** through
`addInitScript`, which runs before the app's own scripts, and then navigates. That is a real cold
start: nothing of this app was running when the first script executed.

The same discipline caught a second false negative: an early count used the selector
`[data-lelu-surface="panel"]`, which matched nothing because the attribute's value is `window`. The
app was rendering windows the whole time. The correct identity is `[data-lelu-module-window]`. Both
mistakes are recorded here rather than quietly fixed, because a validation mission that hides its own
false positives is worth about as much as one that hides a failure.

---

## 4. Results

### 4.1 Windows are restored, in development and in production

A seeded workspace of four modules (`chat`, `browser`, `browser:second`, `projects`), two browser
instances with different URLs, a split, a spatial tree and one in-flight operation was restored on a
cold start. In the live DOM, two real windows appeared, identified by the app's own attribute:

```
data-lelu-module-window="browser"        data-lelu-module-presentation="inline"
data-lelu-module-window="browser:second" data-lelu-module-presentation="inline"
```

`chat` renders as the chat surface, not as a module window, and `projects` has no renderer at this
commit — so 2 of 4 modules become windows, which is the correct mapping and not a loss.

**Production bundle, static server:** the same two windows restore. An earlier sample at ~4 s after
`DOMContentLoaded` found zero windows and would have been reported as a failure; a run that waited
longer found both. The finding is **slowness in this VM, not a restore defect**, and it is recorded
that way.

### 4.2 Two Browser windows are two independent *state* contexts — and one shared *browser* context

Verified independently of the UI rows:

| Instance | Module id | Tab-set storage key | Restored URL |
|---|---|---|---|
| primary | `browser` | `lelu.browser.tabs.v1` | `https://en.wikipedia.org/wiki/Bioluminescence` |
| second | `browser:second` | `lelu.browser.tabs.second` | `https://arxiv.org/abs/2401.00001` |

The two keys held different tab sets in the same page at the same moment, so the panels are not
sharing one session. That is what H1.1 claimed and it holds.

What is **not** true, and must not be implied: they are not separate browser contexts. Both live in
one document, one origin, one `localStorage`, one cookie jar and one JS realm. They are independent
*state*, not an isolation boundary. See `BROWSER-INDEPENDENCE.md`.

### 4.3 Four fields do not survive, and the cause is in the wiring

Across four independent cold starts the same four outcomes repeated:

| Field | Seeded | After restore | Verdict |
|---|---|---|---|
| `modules` | 4 | 4 (ids preserved exactly) | restored |
| `browsers` | 2 instances + URLs | same instances + same URLs | restored |
| `activePanel` | `chat` | `chat` | restored |
| `theme` | `volcano` | `null` | **lost** |
| `split` | `{left:[chat],right:[browser],ratio:0.42}` | `null` | **lost** |
| `spatial` | cosmos → workspace → thread | (never read) | **lost** |
| `pendingOperations` | `["op-h12-midflight"]` | `[]` | **lost** |

The cause is not the store, and not the validator. Both save sites in `GenesisCore` write:

```ts
persistWorkspaceSnapshot({
  workspaceId, scene, uiControl, activePanel, activeConversationId,
  activeWorkspace, activeDestination,
  theme: activeWorld()?.id ?? null,   // different source than the field it is stored in
  modules, browsers,
  conversationRefs,                    // split, spatial, pendingOperations: absent
});
```

and `GenesisCore` never reads `snapshot.theme`, `snapshot.split`, `snapshot.spatial` or
`snapshot.pendingOperations`. The schema declares these fields, the validator accepts them, the store
persists them — and the interface neither supplies them on the way out nor consumes them on the way
in. So they are erased by the first save after a restore.

This is exactly the class of defect unit tests cannot see: every unit test passes, because the store
does what it was told. Only a cold start in a browser shows the wiring gap.

---

## 5. Regression checks

| Check | Result |
|---|---|
| `tsc -b --force` | exit 0 |
| `oxlint` | **272 warnings / 3 errors** — identical to the H1.1 baseline |
| `vite build` | exit 0, `✓ built in 4.21s` |
| `tests/outfit-switching.test.ts` on a clean tree | 3/3 pass |
| `tests/h1-1-workspace-restoration.test.ts` + `tests/h1-1-browser-instances.test.ts` | **45/45 pass** |
| `npm test` (full) | see below |

No H1.1 module, test or evidence file was modified. `docs/missions/h1-1/` is untouched.

### 5.1 The full suite is not green, and it is not this branch's doing

```
ℹ tests 3735
ℹ pass 3701
ℹ fail 1
ℹ skipped 33
EXIT=1
```

Both full runs on this branch produced the same single failure:

`tests/outfit-switching.test.ts` → *"she changes on her own by occasion, and keeps a look a person
chose"* — `assert.equal(…, 'home_laidback3')`, actual `undefined`.

What was established, and what was not:

| Question | Answer |
|---|---|
| Does this branch change any source or test file? | **No.** `git diff --stat 2b656c36..HEAD` touches only `docs/` and `leluverse/self/`. |
| Does the file pass on its own? | **Yes — 3/3**, on a clean tree. |
| Does it pass at the same commit in this environment? | **Yes, once.** The H1.1 delivery run at this exact commit recorded 3702 pass / 0 fail / 33 skipped. |
| Is it reproducible from the obvious state writes? | **No.** `foundry-m25c` + `outfit-switching` → 10/10; `foundry-wardrobe` + `outfit-switching` → 3/3; assets unmodified afterwards. |
| Does the full suite leave character state modified? | **Yes.** After a full run, `manifests/character.json` and `generation_logs/events.ndjson` are modified, and `git checkout` restores them. |

So: **the same commit is green once and red twice in this environment, on one file that is green in
isolation.** That is a flaky, order-and-state dependent test, not a regression introduced here and not
a product defect. The exact producer was not identified — the two candidate pairs were tested and
neither reproduced it. It is left failing and reported, not skipped, deleted or weakened, and not
dressed up as a pass.

Anyone validating in a browser first should `git checkout -- leluverse/assets/characters/lelu_character/`
before running the suite: running the real app lets her autonomous look-rotation write to those two
committed files, and the test assumes the pristine manifest.

---

## 6. Hardware and infrastructure limitations (honest)

| Limitation | Consequence |
|---|---|
| No physical iPhone or Android device | every mobile row stays **BLOCKED**; nothing here is a phone measurement |
| No hardware GPU (container, software rendering) | canvas/WebGL frame cost is unmeasured; only DOM and storage behaviour is measured |
| Chromium only | a second engine (Firefox/WebKit) is **NOT RUN**; cross-engine claims are unsupported |
| Static production server, no app API | 403 on `manifest.webmanifest`, 503 on API routes in the production run; continuity measured, networked features not |
| The built bundle self-reports "development" | `dist` is a local build for measurement, not a release artifact |
| No process-kill crash test | "interrupted session" is proven only for reload-with-flush, not for a hard kill |

The full taxonomy is in `LIMITATIONS.md`.

---

## 7. What someone must do next

The four lost fields are a wiring repair, not a redesign: pass `split`, `spatial` and
`pendingOperations` from live state into both save calls, read them back in the restore initialiser,
and decide what `theme` actually means (a theme id or a world id — today the field is written from one
and read as if it were the other). That work was **not** done here, because this mission's directive
was to validate rather than to build, and because a repair made in a validation mission without its
own before/after browser runs would be worth less than the defect it fixes.

Everything else in §4 is the operational proof the mission asked for: the workspace survives a
reload, in development and in the production bundle, with real windows and genuinely separate Browser
state.
