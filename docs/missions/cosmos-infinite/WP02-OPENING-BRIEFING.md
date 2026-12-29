# WP02 — Context-aware initialization and opening briefing

**State: PASS (opening briefing implemented and shown in the real app).**

## What changed
- Added `src/core/workspace/openingBriefing.ts`, a read-only ranking layer over the existing `gatherBriefing` result. It does not duplicate stores.
- Ranking uses urgency (`critical` > `high` > `normal` > `low`), section relevance and recency, with a visible reason and score per item.
- Every line is labelled `confirmed` (from notification history, conversation store, project store, task engine, improvement queue, journal) or `assumed` (one clearly labelled inferred current focus that is not written to memory).
- Missing capabilities are named instead of invented: calendar (not implemented), music (not implemented), YouTube keyed search (blocked without `YOUTUBE_API_KEY`) and news (blocked without configured news key) when `/api/knowledge/providers` reports them unconfigured.
- `CosmosWorkspace.tsx` fetches the existing journal and knowledge-provider status alongside `gatherBriefing`, builds the briefing and renders it above the workspace formats.
- CSS fix: the briefing starts below the workspace composer. Before the fix, the composer covered the fourth row.

## Real-app evidence (cloud browser, 1024×659, dev server :3002)
- `evidence/wp02/01-opening-briefing.png` — first open before briefing data finished loading: workspace shows "LÉLU is gathering it…" above the Cosmos composer.
- `evidence/wp02/03-before-composer-overlap.png` — defect probe: after data loaded, the composer overlapped the fourth briefing row ("Capability gap: Browser tool (partial)").
- `evidence/wp02/04-opening-briefing-after-fix.png` — after CSS offset fix: measured briefing top 451 px, composer bottom 444 px; the briefing starts below the composer and shows the header, 8 confirmed / 1 assumed / 4 missing, and first rows. No overlap at open.
- `evidence/wp02/05-opening-briefing-scrolled.png` — scrolled view showing ranked confirmed rows and all four missing integration lines (Calendar, Music, YouTube keyed search, Current news) with their honest reasons. The composer remains a floating overlay over scrolling content (pre-existing behaviour).

## Observed in the running app
- Header: "Opening briefing", summary "8 confirmed, 1 assumed, 4 missing integrations".
- First rows: "LÉLU has a question" (question · notification history · score 33.97), "Complete capability: Video projects", "Complete capability: Render", "Capability gap: Browser tool (partial)", "Capability gap: UI evolution (experimental)".
- Missing lines visible: "No calendar store, provider or panel exists…", "No music service or account integration exists…", "YouTube search is unconfigured on the server (needs YOUTUBE_API_KEY…)", "The news knowledge provider is unconfigured (needs NEWS_API_KEY…)".
- The assumed item is below the top-5 preview in the panel and is counted as `1 assumed` in the header; its full line is in the JSON/format output.

## Tests
- `tests/cosmos-infinite-opening-briefing.test.ts`: 4 tests pass (ranking; confirmed/assumed/missing separation; configured providers not reported missing; empty workspace honesty).
- `npm run typecheck`: exit 0.
