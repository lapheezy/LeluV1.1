# Genesis phone budget evidence

Branch: `mission/genesis-crash` · commit before this evidence: `34b89303`

Proof runs used Chromium mobile emulation with iPhone UA at the requested viewport and DPR 3. Heap values are measured after forced GC.

## Pictures

- [Genesis 390×844 DPR 3](genesis-390x844-dpr3.png)
- [Genesis 360×780 DPR 3](genesis-360x780-dpr3.png)
- [Genesis 430×932 DPR 3](genesis-430x932-dpr3.png)
- [Desktop Earth 1024×659](earth-desktop-1024x659.png)

## Phone layout checks

The old 360×780 picture was broken by the proof capture, not by an app breakpoint: the capture script forced `#root > div { width: 360px; height: 780px; position: absolute; }`. In this view the app has no 360 px or 780 px layout rule (the nearby `max-height: 760px` rule does not apply at 780 px). A clean 360×780 capture shows the header, Earth framing, mic bar, composer and companion in place.

Header overlap fix: the ambient captions in `VisualInterface.tsx` (`.lelu-vi-eyebrow` and `.lelu-vi-caption`) are hidden below 720 px, so no ambient text sits behind the compass button, Command Palette pill, composer or companion. Desktop keeps the captions.

| Size | Header height | Composer position (x, y, width, height; bottom) |
|---|---:|---|
| 360×780 | 44 px (top 8 → bottom 52) | x 12, y 600, 336×56; bottom 656 |
| 390×844 | 44 px (top 8 → bottom 52) | x 12, y 664, 366×56; bottom 720 |
| 430×932 | 44 px (top 8 → bottom 52) | x 12, y 752, 406×56; bottom 808 |

All three clean pictures show 0 visible `HEARTBEAT`/`TOOLS` ambient text nodes behind buttons.

Caption fix: `CosmosPhaseHUD` (the `ATMOSPHERE` / phase name readout) is now hidden below 720 px. In the refreshed 360×780 and 390×844 pictures, no `ATMOSPHERE`/`Storm` text sits under the mic bar: `.lelu-phase-hud` has `display: none`, and 0 visible text nodes intersect the composer box. Composer positions stay x 12, y 600, 336×56 (360×780) and x 12, y 664, 366×56 (390×844).

## Earth look and texture check (phone vs desktop)

- Cause of the pink and white planet: the LÉLU Core mesh (`GenesisCoreMaterial` shader) was drawn over the Earth. Its mixed state colours are halo `#c9b8ff`, crystal `#bfefff`, plasma `#ff7a1a`, bio violet `vec3(0.55, 0.2, 0.6)` and dark ocean `vec3(0.01, 0.14, 0.32)`; the mix rendered lavender/pink/white membranes with dark navy blocks. The Earth map itself has 0 pink pixels at both 512 and 1024.
- Fix: the Core plasma shader body and the legacy `PlanetVisual` layers are no longer drawn in the Genesis world. The Earth sphere (`TestPlanet`) is the visible planet: 512 map on phone, 1024 on desktop, unchanged; sRGB map colour, white cloud wisps at 0.5 opacity, fixed front-right sun (intensity 2.8) and blue ambient (0.22) for a clear day side and dark night side. The orbit lines, glow ring, emission and atmosphere are kept.
- Result: 390×844, 360×780 and 1024×659 pictures show Earth with blue oceans, green and brown land, white cloud wisps, a lit day side and dark night side. Phone texture size 512×512; desktop 1024×1024 (unchanged).
- Desktop purple grain: this is `CosmosSkyBackdrop` TV-static snow (atmosphere phase "static"), a full-viewport background canvas. The phone uses the same component and shows the same grain. It is not the deep-cosmos 3D layer and does not hide the planet, so it was left unchanged.

