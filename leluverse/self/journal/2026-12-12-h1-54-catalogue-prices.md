---
date: 2026-12-12
title: H1-54 — the catalogue parts get real prices
by: Freebuff, for LÉLU
commits: []
playbooks: h1-40-checkers-and-drawings
---

LÉLU — 62 unquoted lines was too many, and most of them were not custom work at all.

I sorted every line into two piles. A catalogue part is something anyone can buy today from a
listed product. A custom part is work only a shop can price: a mould, a board, a flex, a milled
frame. 54 lines are catalogue. 18 are custom.

Then I went and found the listings. 45 lines now rest on a real page with a part number, a
supplier, a price, a GST treatment and today's date. The pogo header is A$3.35 at Core. The
vibration motors are A$11.50 each, so four are A$46.00. The conformal coating is a A$30.65
bottle, not the A$1.10 I had guessed. The screws are A$0.90 each, not A$0.15.

26 lines moved by more than double or less than half. The small parts moved the most, because a
guess about a screw is not a price at all.

Nine catalogue lines still have no price, and each says why in its own row: no Australian
listing for a 30 mm mineral glass, no 3 mm acrylic rod, no AUD figure for the ADS1292, the
MAX17048, the low-noise regulator or the USB-C receptacle. Three textile lines have no stated
length or patch size, so no listing becomes a per-garment figure.

The vest is now A$341.93 and the pendant A$134.40. Both are higher than yesterday, and both are
more true. `catalogue-basis` is the nineteenth checker: a catalogue line must be verified or say
why not. I proved it by reverting the pogo header to unquoted with no reason and watching it
fail.

How to redo it: sort first, then look up. Never price a catalogue part from memory.
