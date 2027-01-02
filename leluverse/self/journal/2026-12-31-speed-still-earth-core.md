---
date: 2026-12-31
title: A still Earth and Core when the world canvas is skipped
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — show the Earth and the Core without WebGL

**What was done.** When `GenesisScene` skips the 3D world canvas (software
renderer or no WebGL), the home now shows `StillEarthCore` instead of an empty
DOM sky with a transparent tap target. `StillEarthCore`
(`src/app/scene/genesis/home/StillEarthCore.tsx`) is one button at the old tap
target centre (50% x, 42% y): a lit Earth still, the Core halo, and the four
Core orbital rings drawn as one static SVG. The Earth still is baked from the
repo's own map — `earthSurfacePixels(512)` and `cloudPixels(512)` in
`render/PlanetTextures.ts`, the same map the 3D Earth uses — projected onto a
sphere with the `GenesisCoreMaterial` daylight, cloud and blue atmosphere rim
formulas. It is saved as a 23 KB WebP (`earthStillGlobe.webp`) and imported
with Vite `?inline`, so the first screen needs no WebGL, no worker and no
extra request. The ring colours are the `CoreOrbitalRings.RING_SEEDS` colours
(`#7df9ff`, `#38bdf8`, `#c084fc`, `#f472b6`) and the halo uses the Core
palette (`#009CFF`, `#4BD9FF`). The rings are static SVG ellipses and a
radial-gradient halo — no CSS blur, no animation.

**Why.** Heru looked at the round-4 phone pictures: the home was an empty blue
gradient with only the small companion orb. The speed win was real, but it had
hidden the Earth and the Core. The repo's Earth map is procedural, not a
satellite image; it is the map the 3D `GenesisCore` and the Eagle Eye Earth
already use.

**What went wrong before.** The 3D canvas was the only thing that drew the
Core body and rings, so skipping it removed the whole picture. A plain DOM
tap target kept the tap working but gave the person nothing to look at.

A first-UI probe then caught a second fault: the still is ready before the
Chat Universe listener loads, so a tap at the very first frame sent the open
event to nobody and nothing opened. The button now also sets the shared
`setUniverseOpen(true)` flag; `GenesisInterface` and `ChatUniverse` read it
when they mount, so the same first tap opens the Universe.

**How to redo it.** Keep the still behind the same `CoreHoldGesture` and make
the picture itself the button, with `data-lelu-core-tap` and
`data-lelu-still-earth`, so tap opens Chat Universe and hold reaches voice.
Bake the globe once from the existing map instead of generating noise on the
phone at boot (512² took ~108 ms on the cloud host before throttling; a 4x
phone would pay several times that). Use SVG gradients, not CSS `filter`, so
a software rasteriser does not paint a blur on the first frame. Verify with
the 390x844 and 360x780 phone shots (Earth and rings visible, tap opens Chat
Universe, still 2 canvases, 0 errors) and measure the 4x-slower profile again
to record the cost of the still.

**Measurements (cloud browser only, not a real phone).** Clean build
`307a09d`, profile 390x844 cloud Chromium, SwiftShader software GL, CPU 4x
slower, 1.6 Mbps / 150 ms RTT, cold cache.

- Cost of the still: the inline WebP grew the `index` chunk by 33.3 KB decoded
  (751.4 → 784.7 KB). Cold first UI was 2589 ms (previous `after-c5` 2504 ms;
  the first run after the change was 2846 ms), still under 4 s. Warm first UI
  was 1791 ms in the final run and 528 ms in the first run; the shared host was
  noisy.
- Cold TBT was 258 ms in the final quiet-host run (2901 ms in the first run,
  2644 ms before the still). Cold last long task was 3673 ms final (25789 ms
  first run, 20539 ms before). Cold FCP was 512 ms and LCP 2616 ms. 231 JS
  requests, 2 canvases, 53.6 fps software, 0 errors.
- First-screen proof (`still-first-ui-390x844.json`): at boot time the button
  was present, the 512×512 globe was complete, and the globe centre was the
  button. A tap there on that first frame opened Chat Universe in 5.2 s
  (its chunk loads after the tap), with 3 cards and 0 errors.
- Slowest remaining step (`after-still-marks-390x844.json`): the brain load
  and bootstrap. First UI at 2869 ms, then `APP_START` 9987 ms,
  `PROVIDER_READY` 13045 ms, `BOOTSTRAP_DONE` 13334 ms; the longest single
  task was 678 ms at 10948 ms (AIService chunk 448 KB). The first screen is
  under 4 s; the brain on this slow 4x cloud profile is not.
