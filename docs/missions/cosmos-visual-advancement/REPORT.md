# Mission 1 — Cosmos visual advancement and Eagle Eye

Status: **in progress**. The code is committed on `mission/cosmos-visual-advancement`.
The pictures named `wip` were taken before the commit, so their build stamp
shows `3971842+dirty`. The `clean-*` pictures are from the committed build
`5fbcb87` and have a clean stamp.

## Commits so far

- `0da5d24d` Build the Earth's maps from NASA satellite data
- `281e3e3b` Choose graphics quality from the device, not the window width
- `5fe522dd` Open the Cosmos on a real Earth and let Eagle Eye explore it

## Pictures (phone viewport, 390 × 844, DPR 3)

### Before (clean stamp `3971842`)

![Before: old Cosmos home](evidence/01-before-home.jpg)

- `evidence/01-before-home.jpg` — Old phone home: hand-painted blob planet, blue background, lines and labels across it.

![Before: old Earth](evidence/02-before-earth.jpg)

- `evidence/02-before-earth.jpg` — Old Earth: flat cartoon map, planes drawn as white X marks, no clouds, night side or named imagery.

### After work in progress (stamp `3971842+dirty`; replaced by clean-stamp pictures later)

![After WIP: Earth home on phone](evidence/03-wip-after-earth-home.jpg)

- `evidence/03-wip-after-earth-home.jpg` — New phone home: NASA Blue Marble Earth, real clouds, thin atmosphere rim, dark star field, no clutter.

![After WIP: Earth 2](evidence/04-wip-after-earth-2.jpg)

- `evidence/04-wip-after-earth-2.jpg` — New Earth with the Eagle Eye panel open: place, span, product, date, confidence and zoom buttons.

![After WIP: Earth 3](evidence/05-wip-after-earth-3.jpg)

- `evidence/05-wip-after-earth-3.jpg` — New Earth after the panel is closed: globe stays interactive.

![After WIP: Cairo observed pass](evidence/06-wip-after-cairo-observed.jpg)

- `evidence/06-wip-after-cairo-observed.jpg` — Cairo at city scale: dated Sentinel-2 (HLS) pass marked OBSERVED, with date and confidence.

![After WIP: Cairo continental](evidence/07-wip-after-cairo-continental.jpg)

- `evidence/07-wip-after-cairo-continental.jpg` — Egypt and the Nile at continental scale: Blue Marble reference map marked REFERENCE.

![After WIP: Cairo local](evidence/08-wip-after-cairo-local.jpg)

- `evidence/08-wip-after-cairo-local.jpg` — Cairo at local scale: sharp HLS pass, OBSERVED, high confidence.

![After WIP: Core look](evidence/09-wip-after-core.jpg)

- `evidence/09-wip-after-core.jpg` — Core look on the phone: the living core body keeps its look; it is still rough and not the focus of this mission.

![After WIP: Merge look](evidence/10-wip-after-merged.jpg)

- `evidence/10-wip-after-merged.jpg` — Merge look on the phone: Earth surface with the core glow reading through, labelled MERGED.

![After WIP: illustrative routes](evidence/11-wip-after-illustrative-routes.jpg)

- `evidence/11-wip-after-illustrative-routes.jpg` — Example air and sea routes shown only on request, labelled ILLUSTRATIVE, with “not live”.

![After WIP: observed pass](evidence/12-wip-after-observed-pass.jpg)

- `evidence/12-wip-after-observed-pass.jpg` — Earlier observed pass check on the phone: VIIRS true colour marked OBSERVED.

### After, clean stamp `5fbcb87` (committed build, phone 390 × 844, DPR 3)

![Clean after: phone home](evidence/clean-home.jpg)

- `evidence/clean-home.jpg` — Clean-stamp phone home: NASA Earth with clouds and atmosphere rim, star field and chat bar clear of the globe.

![Clean after: Eagle Eye Earth panel](evidence/clean-earth.jpg)

- `evidence/clean-earth.jpg` — Clean-stamp Earth with the Eagle Eye panel: place, span, REFERENCE product, date, confidence and scale buttons.

![Clean after: continental view](evidence/clean-cont.jpg)

- `evidence/clean-cont.jpg` — Clean-stamp continental view (3,387 km across): Blue Marble reference map, not live, with controls in reach.

## Still open

- Clean-stamp after pictures from the committed build and desktop checks.
- Full typecheck, build, test run and measured startup, frame time and memory on a phone-size viewport.
- Journal entry for LÉLU.
