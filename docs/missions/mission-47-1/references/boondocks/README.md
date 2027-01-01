# Boondocks reference photos (Mission 47.1, round 5)

Heru asked for the Boondocks reference photos to be committed with the project for the
`boondocks` cosmos world. They are kept here for **personal, non-commercial reference only**:
they are artwork from *The Boondocks* and remain the property of its rights holders. Since round 8
they are the source of the cut-out art: the figures of Huey, Riley and Granddad (background removed,
painted edges completed) are cut from `u08` and the white serif title with the Huey silhouette and
grass line is cut from `u07` into `src/app/scene/worlds/assets/boondocks/` (`huey.png`, `riley.png`,
`granddad.png`, `title-art.png`), and those textures are used in the scene. The street, houses, trees
and scenery are drawn in code (`src/app/scene/worlds/BoondocksLayers.tsx`).

| File | Owner label | What it shows |
| --- | --- | --- |
| `u07-huey-silhouette-title-card.jpg` | U-07 | White silhouette of Huey with his afro beside the white serif title "THE BOONDOCKS" on a blue-white sky. |
| `u08-brothers-cloudy-sky.jpg` | U-08 | Huey and Riley (with Granddad) looking down into frame against a bright cloudy sky, cel-shaded. |

## Where these files came from

The owner's own uploads live in the local, git-ignored `reference/user/` folder on Heru's machine
(see `docs/missions/references/REFERENCE-INTEGRATION-REPORT.md` and
`src/core/references/referenceLabels.ts`). That folder was **not present in the cloud workspace**
used for this round, so these two files are public copies of the same show artwork that match the
U-07 and U-08 descriptions:

- U-07: `https://image.tmdb.org/t/p/original/kzkp1G5F1gNtgUwFhdhQ67338nO.jpg` (TMDB)
- U-08: `https://flxt.tmsimg.com/assets/p9766190_b_h8_ab.jpg` (TMS promotional image)

## Public repository note

The repository `lapheezy/LeluV1.1` is public (GitHub API returned HTTP 200 on 2026-12-31). Committing
these images makes them visible to anyone who can see the repository. This was checked and done on
Heru's explicit order as a personal, non-commercial fan tribute. If the repository is ever made
commercial or redistributed, remove this folder first.
