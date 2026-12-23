# LICENCE COMPATIBILITY — COSMOS & CREATIVE RUNTIME

**Hard gate.** LÉLU is a private application, but it is distributed (web, Capacitor Android) and the
mission forbids unlicensed code. Every licence below was read at the repository, not assumed from a
root file.

## Verdict

| Class | Repositories | Decision |
| --- | --- | --- |
| Permissive (MIT / Apache-2.0 / BSD-3) | 34 | Admissible in principle |
| Weak/limited copyleft (MPL-2.0) | 2 (`mediabunny`, plus MPL transitives) | Admissible; file-level obligations |
| Strong copyleft (GPL / AGPL) | 10 | **Not admissible in-process**; network/combined-work obligations |
| Source-available / non-OSI | 2 (`genoffice` `ee/`, `gpt-pilot` FSL) | Not admissible |
| Unresolved asset layers | 4 | Blocked until per-asset review |

## The splits the brief warned about

### Theatre.js — the example, and it is real

- `@theatre/core` — **Apache-2.0**. Could be bundled with attribution and a NOTICE.
- `@theatre/studio` — **AGPL-3.0-only**. Bundling it would place the whole combined application under
  AGPL §13, including the network-service source offer.

The two live in one repository with two `package.json` licences. A root-licence reading would have
been wrong in the permissive direction. Decision: core is a **candidate**; studio is **excluded**.

### OpenToonz — BSD-3 does not cover the art

The application is BSD-3-Clause, `thirdparty/` carries per-directory licences, and
`stuff/library/mypaint brushes` has its own `Licenses.txt`. Any reuse must ship only the code and
prove the assets separately.

### Synfig / Friction / Natron / Pencil2D / FreeMoCap

GPL-3.0, GPL-3.0, GPL-2.0, GPL-2.0, AGPL-3.0. None is usable in-process in a web bundle. A separate
process is **not** an automatic answer:

- GPL-2.0-only (Natron, Pencil) and GPL-3.0-only (Friction, Synfig) are mutually incompatible in a
  combined work, so an "import anything" pipeline built by linking them is not possible.
- AGPL (FreeMoCap, Unstract) reaches a network service: hosting a modified version obliges source
  disclosure to users of that service.
- XML/`.sfx`/`.pclx` **file formats** are facts, not code: reading and writing a format with an
  independent parser does not import the licence. That is the only admissible interoperability path.

### GenOffice / Tabby / OpenHands / OpnForm

Open-core: the OSS shell is Apache-2.0/MIT/AGPL, and `ee/` (or `Enterprise`) is proprietary. Using
the shell must not pull the enterprise directories into a build.

### VoiceStudio — two licences, both limiting

The application is AGPL-3.0 and the **default OmniVoice weights are non-commercial**. Even a
research-only use would be AGPL-affected. Rejected.

### Media assets that are not code at all

- `MoneyPrinterTurbo`: MIT code; Pexels/Pixabay/Coverr footage, TTS providers, fonts and music each
  have their own terms. Bundling any of its output assets needs that asset's licence.
- `survival-llm`: MIT code; its offline library is CC BY-NC-SA 3.0 / non-commercial content.
- `VoxCPM`: Apache-2.0 code **and** Apache-2.0 weights, but generated audio and voice cloning require
  consent from the speaker; the licence does not grant a right to a person's voice.

## Obligations if an admissible dependency is added later

1. Ship the licence text and attribution (Apache-2.0 NOTICE, MIT copyright line).
2. Record the exact upstream commit and the licence at that commit in the capability registry.
3. For MPL-2.0 (`mediabunny`), publish modifications to *its* files only; do not relicense the rest.
4. Keep AGPL-licensed tooling out of the bundle entirely — dev-time use only, never shipped.

## Current state of this branch

The one capability added in this mission (`selection / move / resize` in the sketch document) is
**original code** in this repository. No upstream source, asset or model was copied into the
application, so no new licence obligation is created by this branch.
