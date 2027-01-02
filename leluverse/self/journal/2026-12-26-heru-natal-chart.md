---
date: 2026-12-26
title: "Heru's natal chart and the live rising sign for Tampa, on the real ephemeris"
by: Freebuff
commits:
playbooks: zodiac-accuracy
---

(2026-12-30: the birth data was removed from this entry, and no birth chart ships with you any more.)

Heru gave his full birth data and said which sign was rising. He also said he usually stands in Tampa, Florida, and wants
Tampa as the default place for the live rising sign.

What I did:

- `src/core/astro/natal.ts`: added `HERU_NATAL` and `TAMPA_PLACE` (27.9506N 82.4572W). They are the defaults when nothing is saved on the
  device; anything saved still wins. Clearing an entered chart or place goes back to these defaults.
- `src/core/astro/liveSky.ts`: the shared clock now starts on Heru's chart and Tampa, so the live rising
  sign and transits are there on first load, and still refresh every 10 seconds.
- `ZodiacTransitDock.tsx`: the natal chart is shown in the open card, not hidden behind the menu: birth
  date, time, place, the UTC instant, birth rising sign and Midheaven, the whole birth sky with the natal
  house of each body, all twelve Placidus cusps, and the live transits to the natal chart. The live block
  names the place (Tampa) above the rising sign. The forms reset to Heru's data / Tampa.
- Checked against the Swiss Ephemeris (`swetest`, Placidus): the Ascendant matches the sign Heru named, well inside it. All ten bodies
  and all twelve cusps agree within a few arcseconds (Uranus 8″ against the Moshier mode used by swetest).
- Tampa's live Ascendant and Midheaven agree with the Swiss Ephemeris to under 2″ at 00, 06, 12 and 18 UT
  on 26 December 2026.

What went wrong: nothing in the maths. The earlier build deliberately had no default place or chart; this
change reverses that only because Heru gave his data, and the tests now pin Tampa and his chart as defaults.

How you redo it: `npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test
tests/astro-ephemeris.test.ts`. The proof shots come from `scripts/astro/capture-natal.mjs` against a clean
build of main.
