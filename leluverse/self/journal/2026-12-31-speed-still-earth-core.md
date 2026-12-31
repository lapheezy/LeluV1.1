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

**Measurements.** To be added with the round-4 still evidence files after the
same 390x844 cloud profile runs (CPU 4x slower, 1.6 Mbps / 150 ms RTT,
SwiftShader software GL — not a real phone, no GPU).
