# 08 Screens, buttons, actions — iPhone 16e profile 390x844

Cloud browser (Chromium, software GL) with iPhone 16e profile: viewport 390x844, DPR 2/3 for proof shots, touch, iPhone UA. Desktop 1440x900 used once as secondary example.

## Palette (the app's own list: 70 entries)
- **69 of 70 opened with no error** (all 34 screens/actions, all 33 layout themes, "Close active panel").
- 1 skipped on purpose: "Clear conversation history" (destructive; not pressed without Heru).
- On every opened screen the first **up to 5 safe visible controls** were pressed: **0 page errors, 0 unreachable, 0 page stops**. (Cap by time, not a full press of every control — see open items.)
- 33 layout entries all changed the interface, 0 errors.
- Raw rows: `data/ui-sweep-iphone.json` (80 entries, 77 confirmed OK, 0 failures).
- Screenshots: `shots/screens/*.png` (79 pictures): one per opened screen/layout, plus desktop home.

Screens opened (examples): chat, Interface history, Undo, Genesis v2 Transformation Lab, conversation history, Projects, reasoning & planning, Cognition, Engineering sandbox, Engineering Command, Software Studio, Evolution, Evolution Observatory, Move the Cosmos, Self Engineering, Genesis Studios (bare + Sketch/Render/Avatar/Spatial), Earth Core, Show aircraft / earthquakes / satellites, knowledge & agents, memory, API status, device capabilities, engine diagnostics, execution logs, Video workspace, Settings, Browser, Neural Map, Knowledge providers, Go to Genesis Core / Research Lab / Creation Studio.

## Home controls (10)
| Control | Result |
|---|---|
| Eagle Eye card | clicked, screen changed, no error |
| Filter activity | clicked, changed, no error |
| Minimize Genesis | clicked, changed, no error |
| Command Palette (top-bar button) | clicked, palette opened, no error |
| Enter fullscreen | clicked, changed, no error |
| Cosmos controls | clicked, changed, no error |
| Environments | clicked, changed, no error |
| Chat controls (+) | clicked, changed, no error |
| Talk to LÉLU (cosmos-core) | clicked, changed, no error |
| Send to LÉLU | disabled while the input is empty (correct), no error |

## Desktop secondary
1440x900 home: 8 buttons, no error; `shots/screens/desktop-1440x900-home.png`.

## Verdict
- **Used and working in this browser:** 69 palette entries + home controls, no crashes.
- **Skipped by rule:** Clear conversation history.
- **Not fully pressed:** every control on every screen (only 5 per screen locally); exhaustive press is the job of `.github/workflows/full-proof.yml` ui-sweep shards — that workflow's last run failed 5 jobs and was not re-run yet.
- **Speed note:** top-bar Command Palette button appeared at 11.9 s once on cold load while other buttons were ready at ~3.0 s (see 18).
