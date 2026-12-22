---
date: 2026-12-22
title: "Full app and workspace check on every phone class, and the truth about main"
by: Freebuff
commits: []
playbooks: []
---

Heru asked for one job: prove the whole app works on every iPhone class, that every feature is on the main branch, and that the pendant and the vest appear in the universe. This entry records what was measured, not what was hoped.

What was done:
- Read the real branches. `main` was at `f354012a` and is an ancestor of `mission/genesis-crash` (`d3c54ad6`, 597 commits ahead), which also contains `mission/vest-pendant-looks` (P222 pendant work) and the voice work. 71 of 146 remote branches are not merged into `main`; the list is in `docs/missions/h1-59/evidence/full-app-check-2026-12-22/unmerged-branches.txt`.
- Worked on `freebuff/3152c9e69b75a305609bd265` from `mission/genesis-crash`, because `main` lacks the phone-budget, Earth-look and pendant/vest commits.
- Merged forward `freebuff/eagle-eye-core` (one commit, `08cb0988`) on top of `mission/genesis-crash`.
- Fixed the browser check setup: `scripts/setup-browser-libs.sh` now installs the full headless Chromium library closure and a private fontconfig/DejaVu font set, because this image had no fonts and rendered text blank.
- Ran typecheck (exit 0), build (exit 0), the automated test suite (4239 tests, 4189 pass, 17 fail, 33 skipped) and a browser run at 360x780, 390x844, 430x932 and 1024x659 with a 3-minute scene-switching soak per size.

What went wrong / what is still open:
- The app draws its Cosmos backdrops from a software GL (SwiftShader) in this VM, so `window.__leluRenderStats` is mostly absent and the triangle/draw-call phone budget could not be read across all screens; the one sample seen was 4038 triangles and 16 draw calls.
- WebGL contexts grow past the 2-context budget as environments are opened (2 at home, 3/4/5 after Genesis Scene / Thread workspace / Projects) and the 3-minute soak opened 15 contexts with 0 lost.
- No LLM provider keys (`/api/model/status` all UNCONFIGURED), the local VoxCPM2 worker at 127.0.0.1:8788 is unreachable and ElevenLabs is unconfigured, so live voice conversation and workspace actions could not run.
- The reference pendant (P222 STL parts) and vest (D77 GLB) are not loaded by any app module. The Creative Objects dock only builds the generic bezel pendant template, and `cosmos.object.spawn` needs a Studio build artifact. LÉLU cannot put them in the universe yet.

How to redo: run `bash scripts/setup-browser-libs.sh`, start the production server with `npm run build && PORT=4173 bun run server.ts`, then `node docs/missions/h1-59/evidence/full-app-check-2026-12-22/verify.mjs --soak=180`.
