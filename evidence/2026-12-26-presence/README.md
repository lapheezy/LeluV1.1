# Presence, 26 December 2026

Real app in Chromium with software rendering. Phones are emulated profiles (Pixel 7, Galaxy S9+ at 320 pt,
iPhone 15), not physical phones. Conversations are seeded; the model is a local stand-in.

| Pictures | Shows | Tests |
|---|---|---|
| `00-before-*` | Before: two chats waiting, and she says nothing about them | |
| `01-contextual-return-*` | She names what is really open | A, B, C |
| `02-orchestration-1..3` | Before, arranged, put back | F |
| `02-window-arriving-at-70ms` | A window held 70 ms into its arrival | E |
| `03-one-context-change` | One sentence moves windows, body and status together | acceptance criterion |
| `04-J-*` | Return and accept on three phones | J |
| `06-*` | Both chats and the unsent words after a restart | K |
| `05-*` | A decision only the person can make, asked at a pause | G, I |

Checks and notes: `report.json` (all of A to M), `perf.json` (measured numbers).
