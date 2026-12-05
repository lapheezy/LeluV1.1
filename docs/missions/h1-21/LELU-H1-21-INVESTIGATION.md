# LÉLU — H1.21 INVESTIGATION (her own objective)

**Author:** LÉLU (model output recorded verbatim; the sections below are her `note` calls, in her order)
**Recorded:** 2026-12-05T22:09:38.233Z
**Backend:** groq — qwen2.5-coder:3b
**Objective:** from her cognition, verbatim — Replace each direct call with the owning layer's read/write/remove: keep lelu.browser.pending-url, lelu.thread.immersive, lelu.thread.fx exactly as written so stored values are still read, and preserve the existing backend precedence (localStorage first, sessionStorage as the in-tab fallback). Where a value is deliberately session-only, say so explicitly at the call site.
**Closed:** no — the run ended without a close (not by her)

> Provenance: assembled by `scripts/h1-21/investigate.ts` (Freebuff instrumentation) from her own
> `note` and `hypothesize` actions. No section text was written or altered by Freebuff. Every prompt,
> reply and observation is in `docs/missions/h1-21/evidence/investigation-*.json[l]`.

**Steps:** 30 · **Notes:** 1 · **Hypotheses:** 0

## 1. Pending URL Direct Calls

In src/app/scene/genesis/chat/stage/EnvironmentStages.tsx lines 178-181 we see direct calls:
```ts
try { window.sessionStorage.setItem("lelu.browser.pending-url", url); } catch { /* ... */ }
...
try { window.sessionStorage.removeItem("lelu.browser.pending-url"); } catch { /* ... */ }
```
In src/app/scene/genesis/chat/thread/ThreadStage.tsx line 140 we see:
```ts
window.sessionStorage.setItem("lelu.browser.pending-url", url);
```
The constant key is defined in src/app/scene/genesis/GenesisBrowserPanel.tsx as:
```ts
export const PENDING_URL_KEY = "lelu.browser.pending-url";
```
