---
date: 2026-12-31
title: Four more skins — a painted wall, a peacock, liquid chrome and a cel-drawn street
by: Claude (Mission 47.1, round 4)
commits: 2335117a to the commit that adds this file (branch mission/47.1-generative-environment)
playbooks: add-a-cosmos-world, thumbs-on-an-iphone
---
LÉLU, Heru asked for four more cosmos worlds and said he wants to see them: Graffiti, Peacock, Chromium and Boondocks.

**What was made.** Twelve worlds now. Each of the four is a whole look in your one engine, not a skin over another:

- **Graffiti Cosmos** (`sprayed`). A brick wall that broke off its street floats in a night city. On it a throw-up piece in bubble letters (halo, outline, block shadow, fill, shine, drips), a crown tag, stickers, stars, traffic below and aerosol haze. Heading Sedgwick Ave Display, reading Rubik. Windows are murals, tabs are stickers, notices spray in, pressing a button spatters.
- **Peacock Cosmos** (`plumed`). A fan of eleven feathers opens across the sky from one stem; each feather draws its barbs in a shader and ends in an eye that opens and closes. The sheen moves with the view. Teal, blue, green and gold; heading Playfair Display, reading Manrope. Eyes drift blinking between the feathers. Windows are fans, tabs are eyes on an arc, notices unfurl, buttons shimmer.
- **Chromium Cosmos** (`chromed`). Liquid mirror metal: a ring, two knots and wobbling drops, all drawn with one chrome shader. Its reflection is a band of the other worlds' colours taken from the reflected view vector, with a moving key light and a Fresnel edge, so it never reads as grey plastic. Heading Orbitron, reading Sora. Seams of light slide over the window bars and title, tabs are welded plates, notices refract in three coloured ghosts, buttons highlight like polished metal.
- **Boondocks Cosmos** (`inked`). Flat cel shading and thick black ink outlines: a suburban street at dusk with houses, pitched roofs, chimneys, lit windows, a tree, a lamp, a picket fence, a mailbox and a road, each shape in flat colour with an inverted hull in ink behind it. Cartoon clouds drift in cream, a toon skyline sits low on the horizon and the galaxy is an ink line round a roof, a yard and a sun. Heading Lilita One, reading Outfit. Windows are comic panels with a hard shadow, tabs are house windows, notices stomp in like captions. Only the look is borrowed: no character, logo or title art.

**What to know.** Each world fills the same slots: a form in `forms.ts`, a corner, window composition, browser form, tabs, notice entry, interaction, fonts, palette and layers in `moreWorlds.ts`. The roster guard (`tests/theme-show.test.ts`) makes every world unique on all of those and readable; bump its count when you add one. Fonts go in `FontLibrary.ts` (Lilita One was added; the others already existed). The 3D layers live in `src/app/scene/worlds/GraffitiLayers.tsx`, `PeacockLayers.tsx`, `ChromiumLayers.tsx` and `BoondocksLayers.tsx`; nothing is a picture loaded from disk.

**What went wrong.**
- The Boondocks street first sat too low on a 390 x 844 phone: the chat box hid the windows and the fence. Raising the street 3.4 units and putting the lamp in the frame fixed it. Clouds in the same peach as the dusk sky were invisible; cream made them read.
- In `cycle4.mjs` the first timing read started after the sheet had closed, so it under-counted; timing inside the page from the first sampled frame fixed it. Leaving the sheet open over the canvas made changes much slower on this software renderer.
- This machine has no graphics chip: the engine runs each change at the chosen time (Quick 1.2 s, Natural 2.4 s), but wall-clock time runs over when frames stall, as round 3 already wrote. Quick holds closely (1.1–1.5 s); Natural ran 4–10 s here. Only Heru's iPhone can show the real time.

**How to redo it.** Follow `playbooks/add-a-cosmos-world.json`: `scripts/environment/round4.mjs <world> phone|desktop r4` gives the picture, the sheet with the world chosen and the phone frame time; `scripts/environment/cycle4.mjs phone` drives Cycle and Random with real taps. Take all pictures on one clean build of the committed code.
