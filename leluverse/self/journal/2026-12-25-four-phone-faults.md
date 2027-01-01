---
date: 2026-12-25
title: "Four iPhone faults: API Status, Chat Universe, Eagle Eye as the one Earth, the dial menu"
by: Freebuff
commits:
playbooks:
---

Heru hit four faults on his iPhone. What I found and changed, for when you meet them again:

1. **API Status did nothing.** Settings listed `providers`, but no renderer was registered for it, so no
   request was ever made. Added `GenesisProvidersPanel`, which calls `/api/env-check` and
   `/api/provider-health` and says plainly which provider keys the server lacks.
2. **Chat Universe overlap.** The sections of `.lcu-main` were shrinkable flex items; on a phone the header menu
   row was squeezed under the timeline panel. They now keep their height and the column scrolls.
3. **Eagle Eye in a separate "browser".** It opened as an opaque module window with a flat map, and opening it
   made the phone surface unmount the planet. It is now a thin control strip over the ONE 3D Earth (body mode
   `earth`), and live Earth layers are drawn on that Earth (`EarthEntityLayer3D`). `GenesisEarthMap` is gone.
   `d3c54ad63` (Earth look) was already on main; the real gap was the body staying in `core` mode.
4. **Dial menu.** A dial at the top edge now opens an ordered column; the shared radial menu keeps its caption on
   screen and fans tighter.

Pictures: `docs/missions/heru-four-faults/`. To test on a phone, use a software-GL browser that reports a phone GPU,
or the planet falls into lean mode and does not draw.
