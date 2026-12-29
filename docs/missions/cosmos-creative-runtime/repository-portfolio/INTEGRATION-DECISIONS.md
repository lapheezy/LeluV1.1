# INTEGRATION DECISIONS — COSMOS & CREATIVE RUNTIME

The mission asks for the **smallest compatible set that creates the greatest functional
improvement**, not the largest inventory. This document is the decision record; the per-repository
facts are in [`REPOSITORY-INVENTORY.csv`](./REPOSITORY-INVENTORY.csv).

## The test each candidate had to pass

1. **Licence** — admissible in-process (permissive or MPL with file-level obligations).
2. **Runtime** — runs in the browser/Worker the app actually ships, or is clearly a separate service.
3. **Duplication** — the capability does not already exist in this repository.
4. **Net benefit** — it enables something a person can see and do, not a checkbox.
5. **Reversibility** — lazy-loaded, removable, and does not touch boot.

## Decisions

### DIRECT INTEGRATION (already present, kept)

| Repository | Role |
| --- | --- |
| `three` (MIT), `@react-three/fiber` (MIT), `@react-three/drei` (MIT) | the Cosmos and 3D viewports |
| `@excalidraw/excalidraw` (MIT) | the Creation Studio drawing artifact, lazy-loaded |
| `@xyflow/react` (MIT) | graph artifacts |
| `mediabunny` (MPL-2.0) | media I/O |

No new runtime dependency was added by this branch.

### CAPABILITY EXTRACTION (process only, no code copied)

- `cloudflare/security-audit-skill`, `interplains/Zero-Breach-Toolkit` — the audit checklists informed
  `SECURITY-AND-SUPPLY-CHAIN.md`. Nothing was installed.

### DEFERRED WITH REASON

| Candidate | Why deferred | What would unblock it |
| --- | --- | --- |
| `theatre-js/theatre` **core** | The public tree is stale ("1.0 development moved to a private repo"); pinning a stale package for the app's animation core is a maintenance trap. Licence (Apache-2.0) is fine, with NOTICE. | A tagged, maintained core release, or the keyframe model written natively in `src/core/creative`. |
| `effekseer/Effekseer` | MIT and WebGL-capable, but the browser port is a separate C++→JS build with its own release cadence; effects are a rendering feature the app does not yet have a pipeline for. | A concrete effects requirement, plus a pinned `effekseer.js` build and a lazy-loaded viewer. |
| `heygen-com/hyperframes` | Rendering is headless Puppeteer + FFmpeg, i.e. a **server**, not a browser capability. The npm CLI runs post-install code. | A render service mission with its own sandbox, job queue and licence review. |
| `freemocap/freemocap` | AGPL-3.0 and a desktop Python/Electron stack. Only the **motion data** is reusable. | Import of an exported motion file (BVH/CSV) into a LÉLU skeleton; no FreeMoCap code shipped. |
| `OpenBMB/VoxCPM` | Apache-2.0 code and weights, but voice cloning requires speaker consent and belongs to the voice runtime, not the creative canvas. | A voice-runtime mission with consent capture. |
| `harry0703/MoneyPrinterTurbo` | Code is MIT; the media it assembles is third-party and the licence of its shipped sample music is unverified. | Per-asset licences, or generation that only uses assets the app owns. |

### FILE-FORMAT INTEROPERABILITY (the only path for the desktop 2D tools)

`OpenToonz`, `Synfig`, `Pencil2D`, `Friction` are GPL desktop applications. They will not be embedded
and will not be linked. What remains admissible is **reading/writing their exchange formats with an
independent parser** — an animation/interchange import, described as such, with no claim of round-trip
fidelity until a real file is tested.

### REJECTED WITH EVIDENCE

| Candidate | Evidence |
| --- | --- |
| `svgdotjs/svg.js` | MIT and healthy, but `SketchDocument.ts` already has a complete SVG exporter and the canvas model is the app's own. A second SVG runtime would add a dependency and a second source of truth for zero visible gain. |
| `OpnForm`, `Zipstack/unstract`, `debpalash/VoiceStudio` | AGPL (and, for Unstract, a critical RCE advisory; VoiceStudio's default weights are non-commercial). |
| `Natron`, `OpenToonz` (in-app), `Synfig`, `Friction`, `Pencil2D` | GPL/desktop; incompatible combination rules and no browser runtime. |
| `AcademySoftwareFoundation/openvdb` | C++ only; no official WASM build. Pre-baked mesh/texture export is the only web path and would need its own pipeline. |
| `RooCodeInc/Roo-Code` | Archived 2026-05-15; EOL agent runtime with shell/MCP execution. |
| `Pythagora-io/gpt-pilot` | Abandoned, non-OSI licence, confirmed historical credential-stealing commit. |
| `plandex-ai/plandex`, `SWE-agent/SWE-agent` | Unmaintained / superseded by their own authors. |
| `annonderfrenzy/survival-llm`, `ZhuLinsen/daily_stock_analysis`, `morluto/rea`, `OpnForm` | Out of scope for the creative runtime; rea additionally installs root-level dependencies. |

### DESIGN REFERENCE ONLY (read, not imported)

`meta/astryx`, `GoogleChrome/modern-web-guidance-src`, `cathrynlavery/diagram-design`,
`LibreChat-AI/LibreChat`, `genspark-ai/genoffice`, `miurla/morphic`, `hugohe3/ppt-master`,
`Nutlope/hallmark`, `OpenHands/OpenHands`, `CopilotKit/OpenBot`, `vercel-labs/agent-browser`,
`vercel-labs/agent-desktop`, `addyosmani/agent-skills`, `mattpocock/skills`, `affaan-m/ECC`,
`Aider-AI/aider`, `TabbyML/tabby`, `aaif-goose/goose`, `NVIDIA/auto-ontology`, `ucbepic/docetl`,
`HKUDS/DeepTutor`, `google/elephant-goldfish-model`, `Lightning-AI/LitServe`.

These inform interface patterns, agent-skill structure and research workflows. None is a dependency,
and the app does not need a second agent framework (the mission forbids one).

## The decision this mission actually acted on

The highest-value gap was not upstream: **the sketch document could draw but could not select,
move or resize anything.** Every candidate above is either a renderer, a desktop application or an
agent framework; none of them fixes that. The capability was implemented natively in
`src/core/creative/SketchDocument.ts` and `src/app/scene/genesis/GenesisSketchPanel.tsx`, which is
also why it creates no new licence obligation and no bundle growth.

## What was **not** decided

- Browser 3D scene editing (a real scene hierarchy / inspector / keyframes) was **not** implemented.
- Timeline/keyframes, rendering jobs and export were **not** implemented.
- The capability registry was **not** extended with the fields the mission lists (health, permissions,
  recovery, tests). That remains an open requirement.
