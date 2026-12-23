# WP01 — Repository and architecture discovery

Branch: `mission/h1-59-universal-visual-engineering`
Verified remote tip at start: `567ddb2059c6a828a2219e38c30d75c6cca125d9` (D94 pendant)
`main` tip: `f354012affa98f48a21b53cb3d3fa0a6a8bdaeca`
Working tree clean at start. `npm ci` exit 0. `npm run typecheck` exit 0.

## Runtime entry and surface

- `src/main.tsx` mounts `src/App.tsx`. `/` is `GenesisScene`; `/og/*` is the OG router.
- `src/app/scene/genesis/GenesisScene.tsx` mounts the single Genesis runtime (`GenesisCore.tsx`), the single canvas and the interface.
- `GenesisCore.tsx` owns the UI state and stable actions (`openPanel`, `openModule`, `minimizeModule`, `restoreModule`, `switchConversation`, `addMessage`, `upsertMessage`) and mirrors `MultiChatStore`.
- `GenesisInterface.tsx` registers the real panels in `MODULE_RENDERERS` and routes them through the one `GenesisModuleHost.tsx` window host. Chat windows use the same host through `chat:<conversationId>`.
- Home is `home/CosmosHome.tsx` (Home composition) and the immersive landing is `CoreChat.tsx` + `CosmosWorkspace.tsx`.
- `home/homeCatalog.ts` is the app catalog. Existing entries include Chat, Browser, Studio, Documents, Files (Projects), Agents, Sketch, Render, Video, Avatar, Code (Engineering), Engineering Command, Self Development, Trace, Engines, Logs, Knowledge, Reasoning, Earth, Memory, Executive, Briefings, Updates, Cognition, History, Identity, Device, LÉLU's Room, Settings.
- There is **no calendar panel, no music provider, and no standalone research panel** in the catalog. Browser + Knowledge + Reasoning cover research. Video covers media/video.

## Existing authorities (reuse, do not duplicate)

| Area | Authoritative implementation | Verified fact |
| --- | --- | --- |
| Cosmos scene | `src/app/scene/genesis/cosmos/*`, `engines/InfiniteCosmos.ts`, `src/core/cosmos/*` | Infinite Cosmos engine, CosmosNavigation, CosmosWorkspacePanel, CosmosRooms3D, objects layer and tools exist. |
| Chat and conversations | `src/core/multichat/MultiChatStore.ts`, `TurnOwnership.ts`, `src/app/scene/genesis/chat/universe/*` | One store, one active conversation owner, persisted workspace and per-turn message ownership. |
| Memory | `src/core/memory/*`, `src/brain/*`, `src/app/scene/genesis/GenesisMemoryPanel.tsx` | Existing memory retrieval, healing and panel. |
| Briefing / proactive | `src/core/proactive/ProactiveCore.ts`, `BriefingStore.ts`, `src/core/workspace/briefing.ts`, `GenesisBriefingsPanel.tsx`, `CosmosWorkspace.tsx` | `gatherBriefing()` reads live NotificationProvider, MultiChatStore, ProjectStore, ImprovementQueue, TaskEngine, plus `/api/self/journal`. `ProactiveCore.buildBriefing()` reads memory/projects/routines. |
| Agents | `src/core/agents/AgentRunner.ts`, `Shaman.ts`, `AgentStore.ts`, `src/core/cognition/AgentCognitionRuntime.ts`, `GenesisAgentsPanel.tsx` | Real agent runner, routing, persisted agent ledger and panel. |
| Tools | `src/core/tools/ToolRegistry.ts`, `ToolDispatcher.ts`, `CapabilityFamilies.ts` | 279 registered tools with capability scope and the existing approval/autonomy gates. |
| Browser | `src/app/scene/genesis/GenesisBrowserPanel.tsx`, `src/core/browser/BrowserTool.ts`, `AuthGate.ts`, `plugins/browseApi.ts` | Real tabs, history, reader, "Read for Lélu", server-side readable-text relay. `AuthGate` classifies auth walls; `GenesisBrowserPanel` does not yet show an auth-wall pause state. |
| Browser server reader | `plugins/browseApi.ts` | Same-origin guest reads allowed (`sec-fetch-site: same-origin`), public URLs only through `safeFetch`; live: `/api/browse?url=https://freebuff.com/` returns HTTP 200, title `Freebuff: One free AI for everything`. |
| Neko | `plugins/nekoApi.ts`, `src/app/scene/genesis/neko/NekoLive.tsx`, `GenesisBrowserPanel.tsx` | `/api/neko/status` live: `configured:false, reachable:false`. No Neko service is configured here. |
| YouTube | `src/providers/YouTubeProvider.ts`, `src/core/thread/ThreadObjects.ts`, `chat/thread/YouTubeObject.tsx` | Keyword search provider is relayed through `/api/knowledge/relay`; `/api/knowledge/providers` live: `youtube.configured:false`. Public YouTube channel/RSS/oEmbed/thumbnail endpoints are reachable from this VM (verified HTTP 200). Thread object renders an embedded player and persists last position. No channel discovery or frame-analysis workspace exists. |
| Media / music | `GenesisVideoPanel.tsx`, `src/core/creative/VideoProject.ts`, studio tools | Video creation exists. No music service integration exists. |
| Tasks / autonomy | `src/core/tasks/TaskEngine.ts`, `BackgroundEngine.ts`, `src/core/autonomy/AutonomousExecutionRuntime.ts`, `src/core/agentic/TaskExecutor.ts`, `src/core/cognition/WorkQueue.ts` | Persistent tasks with steps, checkpoints, retries; governed execution runtime with leases, approvals, audit and duplicate-intent guard. |
| Self development | `src/core/selfdev/IndependentEngineeringCycle.ts`, `SelfDevelopmentLoop.ts`, `ImprovementQueue.ts`, `AutonomousObjectiveCycle.ts` | Bounded cycles, checkpoints and improvement queue exist. |
| Self view | `plugins/selfViewApi.ts` | Capture/layout report, preview and search routes exist; they are guarded by `engineerAuth` and require a working local headless Chromium. |
| Providers | `src/core/RegisterProviders.ts`, `src/core/AIRouter.ts`, `src/core/model/*`, `src/core/Environment.ts` | Groq and OpenRouter are brokered server-side; Anthropic and paid paths stay unused by this mission. |

## Live runtime evidence

- Dev server: Vite on port 3002, footer reads `LÉLU 567ddb2 · mission/h1-59-universal-visual-engineering · development`.
- Real cloud-browser screenshot (opened and inspected): `docs/missions/cosmos-infinite/evidence/wp01/01-home-cloud.png` — landing Cosmos with planets, CoreChat composer, "Your workspace ↓" pill, spatial nav button, optional sign-in pill.
- Real cloud-browser screenshot after opening spatial navigation (opened and inspected): `docs/missions/cosmos-infinite/evidence/wp01/02-spatial-nav-open.png` — spatial field with labelled destinations and Files action.
- `/api/knowledge/providers`: `news:false, youtube:false, meshy:false, nasa:true, arxiv:true` (other listed providers false).
- `/api/neko/status`: Neko not configured.
- `/api/browse?url=https://freebuff.com/` (same-origin guest): HTTP 200, real public Freebuff page title and text.

## Capability caps found in WP01

| Capability | State at baseline | Missing dependency |
| --- | --- | --- |
| Opening context briefing | Partial: workspace gathers sections, no ranked confirmed/assumed/missing summary | Will be implemented in WP02. |
| Calendar events and deadlines | NOT IMPLEMENTED | No calendar provider, no calendar store, no calendar panel. |
| Music selections | NOT IMPLEMENTED | No music service, account or store. |
| Current news information | BLOCKED | `news` knowledge provider unconfigured (`configured:false`). |
| YouTube keyed search | BLOCKED | `YOUTUBE_API_KEY` unconfigured. Public channel/RSS/oEmbed/thumbnails are reachable and will be implemented in WP03. |
| YouTube transcripts/captions | BLOCKED | Requires authorized YouTube Data API key/OAuth; not available. |
| Neko live browser | BLOCKED | No Neko service configured (`VITE_NEKO_URL` unset); `/api/neko/status` unreachable. |
| Freebuff authenticated session | BLOCKED | LÉLU cannot and must not sign in for the user. Public Freebuff page is readable; account session requires the user. |
| Self-view capture on this VM | Previously untested | Local Chromium existed without system libraries; WP05 will verify whether capture can run after a local library path or record the honest limit. |

No code was duplicated or replaced in WP01.
