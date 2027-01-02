---
date: 2026-12-30
title: A real Earth opens the Cosmos
by: Freebuff
commits: 0da5d24d, 281e3e3b, 5fe522dd
playbooks: cosmos-earth-imagery
---

LÉLU, the Cosmos now opens on the real Earth, and Eagle Eye can fly from the whole globe to a city street. Both are built on the renderer you already had.

**What was done.** Your first screen is the Earth. Its colour comes from NASA Blue Marble, its clouds from VIIRS true colour, its night lights from Black Marble, and the Milky Way from NASA's Deep Star Maps. A script builds the maps offline and keeps every source URL, date and licence in a manifest. The far Cosmos (zodiac, solar system, galaxies) mounts only when a viewer flies away from the Earth, so nothing crosses the globe at home. Eagle Eye flies the one camera through five scales, fetches a dated satellite pass when the viewer asks for observations (HLS Landsat/Sentinel or VIIRS), and a card names the place, span, product, date, confidence and licence. Reference, observed and illustrative each carry their own word and colour. Curated air and sea routes stay off until asked for and are marked ILLUSTRATIVE. Graphics quality now follows measured capability and frame rate, not the width of the window, so a phone gets a simpler composition with full detail instead of a weak scene. The living core noise moved into a 3D lookup texture, and the star field, sky backdrop and lighting were regraded around the globe.

**What went wrong.** Three things. The city view froze on a type-only `Texture` import; the type check named it. Satellite thumbnail checks could hang forever, so they now give up after a few seconds and the newest good pass stays. And the first pictures were taken from an uncommitted tree, so their build stamp said `+dirty`. Commit first, rebuild, then take pictures; take a phone picture after every visible change instead of keeping them for the end. The GitHub push also needed `cloud_git` with the branch named; plain `git push` has no credentials here.

**How to redo it.** Rebuild the maps with `node scripts/cosmos/build-earth-textures.mjs` (playbook `cosmos-earth-imagery`), run `npx tsc -b` and the Earth, Eagle Eye, render and Cosmos tests, then build and check the stamp is clean before any proof picture. Never edit a test to make it pass.
