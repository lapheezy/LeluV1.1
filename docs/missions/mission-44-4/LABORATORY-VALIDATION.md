# Mission 44.4 — Self-Development Laboratory

Measured in the app: the Evolution window opened through the command palette (⌘K → “Open Evolution —
self-development engine”), then the **Laboratory** tab, then **Development**, then back.

## 1. What was on screen

`[data-lab="root"]` mounted, 1,377 characters of content, visible. Repository panel
(`[data-lab="repository"]`) read, verbatim:

```
Remote https://github.com/lapheezy/LeluV1.1.git
Branch mission/44-4-post-reconciliation-validation
github reachable · lapheezy/LeluV1.1 · mission/44-4-post-reconciliation-validation @ e2b581e1
105 branches · 88 remote heads · 11 uncommitted
```

Every number there is checkable and correct for the moment it was read: HEAD is `e2b581e9`
(`e2b581e1` is its short form), the remote is the real remote, and “11 uncommitted” was this mission's
own working tree at that moment.

Also present: the experiment selector
(`exp-engineer-ops · open`, `exp-work-queue-check · abandoned · a6d1e45`, `exp-verification-honesty-v2 · verified · c7a1f2e`, …),
the scheduler (`daily cycle running · daemon · 10 cycle(s) · next …`), the tool chips
(`[data-lab="chat-tools"]`: “show me the exact diff”, “what did you discover today”, “run ver…”), and the
view strip `Repository / Editor / Diff / Timeline / Research / Preview / Verification`.

## 2. Tabs

| Check | Result |
| --- | --- |
| Overview / Laboratory / Development / Architecture / Capabilities / Diagnostics tabs exist | **VERIFIED** — six buttons in the Evolution window's tab strip |
| Laboratory selects and renders | **VERIFIED** — `[data-lab="root"]` mounts |
| Development selects and renders | **VERIFIED** — the record shows “Current learning objective · No study has run yet in this session · Background model allowance: 3/10 used today · next call later today” |
| Back to Laboratory | **VERIFIED** — content returns identically (1,377 chars) |

Note: the tabs are `<button>`s with a CSS active class, not `role="tab"`; a screen reader gets no
`aria-selected` from them. Accessibility observation, not a functional failure.

## 3. The distinction the mission insists on

The panel is honest about what is static and what is executed:

* Repository, branch, commits, experiment ledger: **static analysis of real state**, and it says so.
* Pressing an action that needs the engineering service produced:
  `✗ Cross-origin laboratory requests are not permitted.` — a refusal, not a fake success.
* On this host the engineering runtime token is not set, so no run could be executed. The lab mounted in
  its static/reporting form and reported the boundary instead of pretending.

So: **static-only information is labelled and execution is refused when unavailable — VERIFIED.**
Verified *execution* through `/api/engineer` was **NOT VERIFIED** (no `LELU_ENGINEER_TOKEN` on this host;
`tests/self-development-lab.test.ts` covers the execution contract at the code level and passes).

## 4. Does it stay connected?

| Event | Result |
| --- | --- |
| Theme volcano → retro-terminal while the lab is open | root stays mounted, same 1,377 characters |
| Layout split → stack while the lab is open | root stays mounted and visible, same content |
| Leave the Laboratory tab and come back | remounts (lazy chunk) and returns the same content — ~2 s the first time |
| Switch windows | the Evolution window keeps its `evolution` module id |

**VERIFIED.** The lab is a module window like any other, so it participates in layout, theming and the
window host instead of owning a second shell.

## 5. SOURCE and LIMITS disclosures

The mission asks for SOURCE and LIMITS disclosures. Measured: there is no literal “SOURCE” or “LIMITS”
heading anywhere in the panel (`grep -n "SOURCE|LIMITS"` over
`GenesisSelfDevPanel.tsx`, `GenesisSelfDevelopmentLab.tsx`, `DevelopmentRecordTab.tsx` returns nothing).
What exists is semantic: provenance is shown as the GitHub/branch/commit line and the experiment ledger,
and limits are shown as the cross-origin refusal, the static-only status, and scheduler state.

**Classification: PARTIALLY VERIFIED** — provenance and refusal are disclosed, but not as labelled
SOURCE/LIMITS sections.

## 6. Reproduce

`verify-phases.mjs` → `phaseLab(page)`. It opens the palette with the keyboard, clicks
“Open Evolution”, clicks Laboratory, reads the repository line and the tab set, clicks Development,
returns, then changes theme and layout and re-reads the root.
