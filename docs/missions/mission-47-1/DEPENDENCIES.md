# Mission 47.1 — Dependency ledger

`bun install --frozen-lockfile`: exit 0, 958 packages, lockfile unchanged. **No package was added or upgraded.**

| Package | Installed | Licence | Used for here | Decision |
|---|---|---|---|---|
| three | 0.185.1 | MIT | All environment geometry and shaders | Keep. Loaded lazily, never from the first screen's code |
| @react-three/fiber | 9.6.x | MIT | The one stage that holds both worlds of a morph | Keep |
| @react-three/drei | 10.7.x | MIT | Orbit control in chat worlds | Keep |
| framer-motion | 12.42.x | MIT | Notification entry and exit | Keep: already moved windows and notices |
| gsap | 3.15.x | GSAP standard (free) | Not used by the engine | Left where it was. One clock (`TransitionCoordinator`) runs the morph; a second animation library over it would compete |
| d3-contour | present | ISC | Not used for tracing | A small tracer suited to one closed shape was enough |
| playwright | 1.62.x | Apache-2.0 | The proof scripts under `scripts/environment` | Keep (dev only) |

Considered and refused:

| Candidate | Need | Why not |
|---|---|---|
| A colour-extraction package | Palette from a picture | k-means in OKLab is under a hundred lines, and runs on the device |
| A font parser (opentype.js, fontkit) | Names and axes from a font file | Three small tables are read directly; the browser does the rest with `FontFace` |
| A post-processing package | Bloom, refraction | See the inventory: a second full-screen pass is too dear on a phone |
| An IndexedDB wrapper | Assets | The store already existed |
| Any paid or hosted service | — | Not allowed, and not needed |
