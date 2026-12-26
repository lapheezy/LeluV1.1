# Four faults Heru hit on iPhone Safari — proof shots (retaken 2026-12-25)

Every picture here carries the stamp `LÉLU adf0175 · main · production · built 2026-12-25 22:14Z`:
built with `vite build` from a clean checkout of main at `adf0175` (no uncommitted files, branch `main`),
served with `vite preview`. Taken at 390x844 and 360x780, touch input, phone viewport. (Software WebGL that
reports a phone GPU; the microphone error is real: this machine has no microphone.)

- `fault1-api-status-*`: API Status opens and names every provider with no key and the variable to set.
- `fault2-chat-universe-*`: no floating microphone box; the notice is a row inside the composer, below the
  list and the New Chat card. `-scrolled-`: the page scrolls freely. `-after-tool-window-left-open-`: a tool
  window left open no longer paints its bar over the Universe.
- `fault3-eagle-eye-on-3d-earth-*`: Eagle Eye is the one 3D Earth with markers, planes and ships; no window.
- `fault4-dial-ordered-column-*`: the dial opens an ordered column; its caption ends above the composer.

## Follow-up 2026-12-26 (build 7a9fa1c, clean stamp)
- `item5-zodiac-in-cosmos-*` zodiac wheel visible in the phone and full Cosmos.
- `item3-dial-over-eagle-eye-card-*` dial labels on an opaque backing, nothing reads through.
- `item4-eagle-eye-earth-*` the one 3D Earth: 7 markers, 8 planes, 6 ships.

## Re-shot on main de77e91 (clean stamp, 2026-12-26 02:04Z)
`item3-*` dial column, `item4-*` Eagle Eye Earth, `item5-*` zodiac, at 390x844 and 360x780.

## 2026-12-26 03:00Z: build 7d61711
- `item1-only-accurate-zodiac-*`: the duplicate wheel is gone; after the `lelu-zodiac-open` event only ZodiacSky draws (ring, constellations, Earth, true longitudes).
- Dial sweep at 390x844, every option and every sub-option of both dials: no GENESIS CRASH, no page error.
- Eagle Eye touch numbers (camera from `window.__leluEarthView`): one 150 px drag turns the camera 31.9 degrees (OrbitControls: 2*pi*0.5*150/844 = 32.0), the next 31.9 more; a vertical drag raised the camera y 1.5 -> 3.25; pinch-out took altitude 7.1 -> 1.3 Earth radii and pinch-in 3.3 -> 11.4. Not shown: repeated gestures in one session were unreliable in the test harness (later drags sometimes did nothing, the camera y sat at 3.5), so no before/after picture is kept.

## Sub-option sweep and verified fixes — clean build 70df884 (2026-12-26 04:29Z)

Stamp in every picture below: `LÉLU 70df884 · main · production · built 2026-12-26 04:29Z` (clean checkout of main, no `+dirty`).

Pictures at 390x844 and 360x780:
- `item3-env-dial-no-overlap-*`: the bottom Environments dial (17 options). No two option centres closer than 52 px
  (the option diameter), no label over another label, close button beside the caption, composer hidden while the dial is open.
- `item3-dial-over-eagle-eye-card-*`: the top dial column (7 options). No overlap; caption ends 86 px (390) / 22 px (360) above the composer; 0 options below the composer top.
- `item4-eagle-eye-before-drag-*` / `item4-eagle-eye-after-drag-*` / `item4-eagle-eye-after-pinch-*`: the one 3D Earth
  (markers, 8 planes, 6 ships, no iframe, one page). 390: drag turns camera azimuth 0 -> -32.0 -> -57.6 deg, distance 8.73 constant.
  360: drag turns azimuth 126.9 -> 161.5 deg, distance 6.40 constant; pinch brings distance 6.40 -> 3.94 and Earth radius px 132 -> 225.
- `item5-zodiac-in-cosmos-*` and `item5-zodiac-natal-tampa-*`: one zodiac wheel and one `ZODIAC · LIVE` dock;
  live sky Tampa, Florida, United States (rising Virgo 21 deg 15' at 390x844); natal chart HERU 1996-10-23 19:45 Miami,
  Florida, United States (birth rising Taurus 20 deg 03' 19").

Sub-option sweep at 390x844 and 360x780 (click each option, reload between): Intelligence (5), Neural Map (3),
Library (6), Windows (5), Search (4), Scene (5), Settings (5 including Settings > Settings), and the immersion
toggle "Look at the Cosmos" / "Back to the workspace". No GENESIS CRASH, no page error. "Look at the Cosmos" is
labelled "Back to the workspace" while the immersive Cosmos is open; clicking it returns the dial to "Look at the Cosmos".

Code changes this round:
- `src/core/interaction/geometry.ts`: outer arcs grow until every option clears the inner arc (no overlapping options on a phone).
- `src/core/interaction/interaction.css`: arcs labels get a dark backing, the close button sits beside the caption, and the composer is hidden while the bottom dial is open.

## Bottom dial labels read whole — clean build 0d3413d (2026-12-26 05:09Z)

Stamp in the retaken dial shots: `LÉLU 0d3413d · main · production · built 2026-12-26 05:09Z` (clean checkout of main, no `+dirty`).

- `item3-env-dial-no-overlap-390x844.png` and `item3-env-dial-no-overlap-360x780.png`: the 17 option names read whole,
  no three dots. The bottom dial now reads: LÉLU CORE, Cosmos, Genesis, Universe, Browser, Work, Intelligence,
  Talk to LÉLU, Workspace, Workspaces, Neural Map, OG, Library, Windows, Search, Scene, Settings.
- `item3-dial-over-eagle-eye-card-*`: the top dial column, same build.
- Measured at both sizes: no label has scrollWidth > clientWidth (cut: []); no label overlaps another label;
  no two option centres closer than 52 px; caption clear of the close button; composer hidden while the bottom dial is open.
- Nested rings also checked at both sizes with no cut label and no label overlap: Work (Engineering Studio reads
  "Engineering"), Intelligence, Neural Map (V2 reads "V2 · Architecture"), Library, Windows, Search, Scene,
  Settings, OG (reads Switch to OG, Inner Sky, System UI, Neural Map, LÉLU's Room, Dashboard Home, OG Universe).
