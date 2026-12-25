# Four faults Heru hit on iPhone Safari (2026-12-25)

Captured at 390x844 and 360x780 (touch input, mobile viewport, software WebGL reporting as a phone GPU).
`before-*` pictures are main before the fixes; `fault*-fixed-*` are after.
- fault1: Settings > API Status had no panel registered, so nothing opened and no API was called. Now opens a panel that calls /api/env-check and /api/provider-health.
- fault2: .lcu-main children were shrinkable flex items, so the header menu row was squeezed under the timeline panel. Now they keep their height and the column scrolls.
- fault3: Eagle Eye opened as an opaque window, and its open made the phone surface unmount the planet. Now it is a thin strip over the one 3D Earth; live layers are drawn on that Earth.
- fault4: the top-left dial ring (core/interaction) now opens an ordered column; the shared radial caption is kept on screen and its fan is tighter.
