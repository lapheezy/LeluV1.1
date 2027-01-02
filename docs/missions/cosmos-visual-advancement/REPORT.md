# Mission 1 — Cosmos visual advancement and Eagle Eye

Branch: `mission/cosmos-visual-advancement` (pushed to `origin`, ordinary push only, no push to main).
Base: `3971842b16e78b55c3b9cc52fbcc62e965ff1a46` (main at the start).

## Commits

- `0da5d24d98771898e037ec01758b97b5b2cfe7e2` Build the Earth's maps from NASA satellite data
- `281e3e3b7c2caf6dd70710323fa04a5bd5d7aa08` Choose graphics quality from the device, not the window width
- `5fe522dd7414a4c906f74931aab96e1777ed84a0` Open the Cosmos on a real Earth and let Eagle Eye explore it
- `5fbcb876fc7c0493e7c654294bb3ed207415ca04` Add Mission 1 pictures and the running report
- `3d3742addcacc2a0e1a2b7084a2c9a835108684b` Show the committed build's Earth on a phone with a clean stamp
- Final docs commit: journal, playbook, this report and performance numbers

## What changed

- **First screen.** Cosmos opens on the Earth: NASA Blue Marble colour, VIIRS cloud cover, Black Marble night lights and an outer atmosphere, drawn on the existing Three.js material and shared renderer. The far Cosmos (zodiac, solar system, galaxies, core ornaments) mounts only after a flight leaves the Earth, so nothing crosses the globe at home. The Sun position bug (wrong side of the world) was fixed.
- **Satellite maps.** `scripts/cosmos/build-earth-textures.mjs` builds 1K/2K/4K day maps, 1K/2K data maps (night lights, water mask, clouds) and the deep-sky map from named NASA products, with source URLs, dates and licence in `public/cosmos/earth/manifest.json`. Nothing is painted or generated. Progressive loading: ocean colour, then 1K, 2K, 4K; the globe stays interactive; failed steps keep the previous picture and retry once.
- **Eagle Eye.** `EarthNavigator` flies the one camera to global, continental, country, city and local views. `EarthImageryPanel` shows place, span, class (REFERENCE / OBSERVED / ILLUSTRATIVE), product, date, confidence and licence, plus a Details explanation. Reference uses Blue Marble; "Latest pass" fetches dated HLS Landsat/Sentinel-2 or VIIRS true colour from NASA GIBS, checks thumbnails and joins passes for gaps. Curated air and sea routes stay off unless requested and are marked illustrative. EarthCore stays canonical and LÉLU can explain what the globe shows.
- **Adaptive graphics.** `graphicsQuality.ts` separates layout (`compactLayout`) from quality (`leanGraphics`). Quality follows measured capability (renderer, texture size, cores, memory), frame rate and thermal/memory signals (a lost GPU context lowers texture size), not window width. A phone gets a simpler composition with real detail.
- **Performance.** Core and Earth noise moved into a 32³ lookup texture; far scenery no longer mounts at Earth; the star field is redrawn as points; the sky backdrop and lighting were regraded. No new library was added.

## Files changed (code commits)

Added: `public/cosmos/earth/{manifest.json,day-1024.webp,day-2048.webp,day-4096.webp,data-1024.jpg,data-2048.jpg,sky-2048.webp}`, `scripts/cosmos/build-earth-textures.mjs`, `src/app/scene/genesis/eagleEye/{EarthNavigator.tsx,EarthImageryPanel.tsx,earthFrame.ts}`, `src/app/scene/genesis/{earthHome.tsx,graphicsQuality.ts}`, `src/app/scene/genesis/render/earthTextures.ts`, `src/core/earth/EarthImagery.ts`.

Modified: `src/app/scene/genesis/{AdaptiveQuality.tsx,CosmosSkyBackdrop.tsx,GenesisCameraController.tsx,GenesisEarthCore.tsx,GenesisScene.tsx,GenesisWorkspace.tsx,VisualInterface.tsx,phoneBudget.ts}`, `src/app/scene/genesis/body/bodyState.ts`, `src/app/scene/genesis/cosmos/CosmosLayer.tsx`, `src/app/scene/genesis/eagleEye/{EagleEyeEarth3D.tsx,EagleEyeOverlay.tsx,EarthEntityLayer3D.tsx}`, `src/app/scene/genesis/environment/{CosmicBackdrop.tsx,Cosmos.tsx,stars/StarField.tsx}`, `src/app/scene/genesis/materials/{GenesisCore.tsx,GenesisCoreMaterial.ts}`, `src/app/scene/genesis/render/{GenesisRenderer.tsx,RenderContextGuard.tsx}`, `src/core/earth/{EarthCore.ts,EarthTools.ts,EarthTypes.ts}`.

Docs and LÉLU memory: `docs/missions/cosmos-visual-advancement/REPORT.md`, `docs/missions/cosmos-visual-advancement/evidence/*`, `leluverse/self/journal/2026-12-30-cosmos-earth-imagery.md`, `leluverse/self/playbooks/cosmos-earth-imagery.json`.

No chat, window, Infinite Chat, browser workspace or build/startup config files were touched. No test was edited.

## Pictures and where they are

All pictures are in `docs/missions/cosmos-visual-advancement/evidence/`, phone viewport 390 × 844, DPR 3, 780 × 1688 JPEG, 90–170 KB each. Both views are in `docs/missions/cosmos-visual-advancement/REPORT.md`.

### Before (clean stamp `3971842`)

![Before: old Cosmos home](evidence/01-before-home.jpg)

- `evidence/01-before-home.jpg` — Old phone home: hand-painted blob planet, blue background, lines and labels across it.

![Before: old Earth](evidence/02-before-earth.jpg)

- `evidence/02-before-earth.jpg` — Old Earth: flat cartoon map, planes drawn as white X marks, no clouds, night side or named imagery.

### After, clean stamp `5fbcb87` (committed build)

![After: phone home](evidence/clean-home.jpg)

- `evidence/clean-home.jpg` — New phone home: NASA Earth with real clouds, night side, thin atmosphere rim, dark star field; chat bar clear of the globe.

![After: Eagle Eye Earth panel](evidence/clean-earth.jpg)

- `evidence/clean-earth.jpg` — Earth with the Eagle Eye panel: place, span, REFERENCE, Blue Marble 2004, confidence, scale buttons.

![After: continental step](evidence/clean-cont.jpg)

- `evidence/clean-cont.jpg` — Continental view (3,387 km across): Blue Marble map, not live; the globe fills the screen behind the panel.

### Earlier work-in-progress pictures (stamp `3971842+dirty`, kept as history)

- `evidence/03-wip-after-earth-home.jpg` — phone Earth home before the commit.
- `evidence/04-wip-after-earth-2.jpg`, `05-wip-after-earth-3.jpg` — phone Earth with the panel open and closed.
- `evidence/06-wip-after-cairo-observed.jpg` — Cairo at city scale: dated Sentinel-2 (HLS) pass, OBSERVED, date and confidence.
- `evidence/07-wip-after-cairo-continental.jpg` — Egypt and the Nile: Blue Marble reference, REFERENCE.
- `evidence/08-wip-after-cairo-local.jpg` — Cairo at local scale, HLS pass, OBSERVED, high confidence.
- `evidence/09-wip-after-core.jpg` — Core look; still rough.
- `evidence/10-wip-after-merged.jpg` — Merge look, labelled MERGED.
- `evidence/11-wip-after-illustrative-routes.jpg` — example air/sea routes, labelled ILLUSTRATIVE, not live.
- `evidence/12-wip-after-observed-pass.jpg` — VIIRS true colour pass, OBSERVED.

Desktop checks (1280 × 800, same code before commit): home Earth, Eagle Eye panel, continental step, Core look, Merge look and the trip to the Zodiac observatory with constellation names and zodiac signs beside their symbols.

## Performance (phone viewport 390 × 844, DPR 3, iPhone UA)

Measured in the cloud browser (headless Chromium on this VM, ANGLE Intel D3D11, software-like GPU). Raw numbers are in `evidence/perf.json`. This is not a real iPhone; absolute frame rates are low on this VM, so compare the two columns.

| Measure | Before `3971842` | After `5fbcb87` |
|---|---|---|
| First contentful paint | 368 ms | 200 ms |
| DOMContentLoaded | 1,030 ms | 679 ms |
| First Earth map on screen | — | 1K at 1.4 s, 2K at 3.7 s, 4K at 5.2 s |
| Long tasks (count / total / max) | 47 / 6,961 ms / 590 ms | 122 / 10,879 ms / 634 ms |
| Frame interval (rAF, 3 s) | 100.6 ms (9.9 fps), p95 116.7 ms | 53.2 ms (18.8 fps), p95 66.7 ms |
| App-reported fps | 9 | 19 |
| Draw calls | 39 | 6 |
| Triangles | 19,140 | 14,436 |
| Textures | 3 | 5 |
| Pixel ratio (start → measured) | 0.75 | 1.5 → 0.75 |
| Graphics level / reason | — | 0, "at the minimum" |
| JS heap used / total | 50 / 68 MB | 66 / 86 MB |
| Requests / bytes | 914 / 8.4 MB | 924 / 10.0 MB |

Bytes are uncompressed because the local test route drops `Accept-Encoding`. The After column shows about twice the frame rate with fewer draw calls and triangles; texture loading adds long tasks and about 16 MB of heap during the first 5 seconds.

## Checks run

- `npm run typecheck` (`tsc -b --force`): exit 0.
- `npx vite build`: exit 0, built in 16.2 s, clean stamp `LÉLU 3d3742a on mission/cosmos-visual-advancement` (no `+dirty`).
- 298 tests passed, 0 failed: all non-infinite `tests/cosmos-*.test.ts(x)`, `body-mode`, `eagle-eye-earth`, `eagle-eye-architecture`, `planet-texture-pixels`, `render-architecture`, `render-capability`, `render-manager`, `background-budget`, `development-journal`.
- 17 tests passed, 0 failed: `tests/self-change-awareness.test.ts` and `tests/self-awareness.test.ts` (journal and playbook validity).

## Still open or rough

1. **Real iPhone check.** Frame rate, heat and memory were measured on the cloud VM's software-like GPU, not on a real iPhone. Absolute fps on the VM is low; the adaptive profile dropped to level 0 there.
2. **Top status pill.** On a phone the Eagle Eye status pill grows tall with LÉLU's live activity text and can overlap the top of the globe (seen in `clean-earth.jpg`). It is the existing top overlay, not redesigned here.
3. **Core look.** The Core body look is still the older organic blob and looks rough; Merge and the Zodiac trip were checked and read correctly, but Core was not redesigned.
4. **Long tasks and memory.** Earth texture decoding and upload add long tasks during the first 5 seconds and about 16 MB of heap. The globe stays interactive, but startup is not free.
5. **Network dependence.** City/local observation passes come live from NASA GIBS. A failed or slow pass is reported in the card after a few seconds; the reference map stays underneath.
6. **Not run.** The full `npm test` suite (all other tests) was not run; only the Cosmos, Earth, Eagle Eye, render, journal and self tests above. Desktop looks were checked on the identical code before the clean commit; only phone-size clean-stamp pictures exist.
