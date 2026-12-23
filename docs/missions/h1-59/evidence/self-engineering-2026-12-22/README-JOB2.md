# Job 2 — self-engineering change immediately visible (no model, no reload)

Path used (existing, not rebuilt): chat → `DirectCompiler` (rule) →
`DirectResolver` → `ToolDispatcher` → `theme.set` (`src/core/worlds/ThemeTools.ts`)
→ `setTheme("volcano")` → `WorldStore.activate/createWorld` → live scene.
The message was **"switch the cosmos to the volcanic core theme"** typed in
LÉLU's own composer. No provider was used: the reply says "Done, directly (no
model involved)." and lists `✓ theme (theme.set)`.

| | 390x844 | 1024x659 |
|---|---|---|
| Before: active world | none (Primary Cosmos) | none (Primary Cosmos) |
| After: active world | `world-volcano`, families `["volcano"]` | `world-volcano`, families `["volcano"]` |
| Theme tool record (`lelu.lelu.toolstats.v1`) | theme.set runs 1, succeeded 1, failed 0, 21 ms | theme.set runs 1, succeeded 1, failed 0, 18 ms |
| Reload needed? | no; the scene changed in the same view | no |
| Reply shown | "The Cosmos and every chat variant are now in the Volcanic core theme." | same |

Raw data: `job2-theme.json`. Pictures: `job2-before-390x844.png`,
`job2-after-390x844.png`, `job2-before-1024x659.png`,
`job2-after-1024x659.png`.

Change record: the tool record above in LÉLU's execution stats, her reply in
the chat, and the journal entry she can read through `/api/self/changes`:
`leluverse/self/journal/2026-12-22-cosmos-theme-volcanic.md`.

Status: the theme change itself needs no provider. The wider engineering
workflow (`/api/self/engineering/*`) stays disabled here (503, no token and
no identity authority) and was not used for this change.
