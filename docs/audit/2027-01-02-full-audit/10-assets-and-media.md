# 10 Assets and media

Tracked media: png 7,546, jpg 1,505, stl 838, wav 254, svg 236, glb 206 (plus images inside `leluverse/` 2.0 GB and `docs/` proof images).
Largest asset folders: `leluverse/assets/` (2.0 GB; characters 63.2 MB duplicate share), `docs/missions/h1-59` 1.4 GB, h1-58 945 MB, m15-home 857 MB, artifacts/foundry/m25c 14.6 MB duplicates.

## Duplicate analysis
- 8,767 files larger than 20 KB hashed.
- **286 duplicate groups, 426 redundant files, 369.6 MB.**
- Top: mission h1-59 248 MB, `leluverse/assets/characters` 63.2 MB, `artifacts/foundry/m25c` 14.6 MB.

## Verdict
- **Used:** character/models for avatar/Earth/scene (`glb`, `stl`), UI `svg`/`png`, audio `wav` for voice, reference photos, proof pictures.
- **Duplicate:** 426 redundant copies (369.6 MB) — candidate for deletion after a reference check. **Not deleted in this pass.**
- **Heavy historical:** mission screenshots and exports in docs/missions; kept as proof, not used at runtime.
- **Broken:** none found in the assets loaded by the 69 screens (0 page errors; Earth and avatars rendered in boot shots).
