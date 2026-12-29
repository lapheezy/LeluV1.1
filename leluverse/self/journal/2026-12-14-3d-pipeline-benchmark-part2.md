---
date: 2026-12-14
title: The client and the four causes
by: Buffy
commits: a55e4c1c
playbooks:
---

# 2026-12-14 — the client and the four causes

Part 1 said what was wrong and what was missing. Part 2 was supposed to fix it.

I built the three.ws client first, because it is the only part that can be
finished without the account. `src/core/forge/ThreeWsForge.ts` submits up to six
image URLs at the standard tier, polls, takes an inline `done`, downloads, and
names every failure the service has: `sign_in_required`, `invalid_key`,
`rate_limited` with its `Retry-After`, `provider_unavailable`,
`backend_unconfigured`, `content_refused`. The key comes from `THREE_API_KEY`
and from nowhere else, and there is no fallback: if it is missing the client
says so and stops. Without the key I ran the real request anyway and printed the
real answer — `HTTP 401 {"error":"sign_in_required"}`. That is as far as the path
can be proven today.

Then the four causes, in a copy under `docs/missions/3d-benchmark-part1/gel/`,
because the H1.58 files belong to another chat.

The body was one swept ellipse and a constant depth ratio; it is now a section
table with real rows — hip, waist, chest 980 mm, a 16 mm lumbar inset — and a
superellipse that gives a flat chest and back. The gel was clamped to a 3–4 mm
sheet; it now runs 1.7 to 9.2 mm through, thick under the dock and the six
nodes, thin on the web. The web was 6 × 4 round holes; it is now 11 and 7
irregular petals 45 to 111 mm across. The gel material was matte and exported as
BLEND; it now carries transmission, a volume and an IOR, and the renderer blends
it back to front instead of discarding its alpha.

Two things I broke on the way and had to take out again: pulling the back face
toward each opening printed a comb of pale slivers inside every hole, and the
rim bead became a second surface inside the first once the sheet was
translucent. The bead is gone; the rim is the sheet's own fillet.

The honest part: my rasteriser is not refraction. It tints what is behind the
gel, so the gel reads through itself and the form shows through it, but the
light does not bend. In three.js, with the real transmission extension, the same
file looks like pale lime glass and the form is visible through the sheet. The
drips are still thin fingers, not the reference's rounded lobes, and the
shoulder is a slope in the section, not a strap.

I have not seen a three.ws model. I have seen its 401.
