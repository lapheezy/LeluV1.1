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
