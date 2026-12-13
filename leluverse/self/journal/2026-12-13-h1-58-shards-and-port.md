---
date: 2026-12-13
title: The shards were two things, and the waist was never the closure
by: Buffy
commits: []
playbooks: []
---

# The shards were two things, and the waist was never the closure

*2026-12-13 — H1.58, phase 11c*

Heru opened the real PNGs at `7fda9983` and named five faults. Three of my
phase 11b repairs held. The other five complaints were all real, and two of them
were things my own last pass had put there.

**The torn shards were two separate faults on top of each other.** I probed a
pixel at (1410, 1190) of `vest-01-front.png` the same way I probed the neckline
slot, and the nearest part came back as `V-02 back panel binder`. The two panels
each carry 16 mm binder runs, and both runs ended on the same seam line 1 mm
apart radially, so their 3.5 mm sections cut through each other at every seam: a
vertical band of pale flaps. The fix is to put each run on its own sheet's edge
(8 mm either side of a seam) and to stop the back panel building side runs at
all — one band per seam.

That removed the flaps in the seam band but pale cloudy wisps still lay on the
skin. Hiding the ribs removed them, and the cause was mine from phase 11b: the
rib arch is a cosine whose height goes to zero at both tangent edges, so those
edges sat exactly *on* the skin face and z-fought it along the whole length. The
arch now starts 0.45 mm *under* the skin and crosses it, so the rib emerges from
the skin instead of lying on it.

**The dark speck at the hole centres was a twisted ring.** The hole face is an
annulus from the 48 boundary points to a 48-point rim. I had drawn that rim at
even angles and paired it to the boundary by angle rank; on a square patch those
two orders do not agree, so one quad of each annulus reached across the hole and
drew as a hard dark dot at its centre — and the sheet's back face carries the
same quads, so the dot stayed when I hid the liner. The rim now sits at each
boundary point's own angle, so every quad is radial.

**The waist was never the closure.** Phase 11b's note said the outermost thing at
the waist was the closure band, 17 mm proud. I probed the silhouette at the
`vest-03` camera and that was wrong: at the chest the outline is the shoulder
strap, and at the waist it is the **node bezel** of the centre node (`V-01 node
bezel 337,90` and `V-02 node bezel 245,90`), 673 px against 722 px — 6.8 %, not
the section's 13.7 %. The closure already follows the taper, because `point_u`
applies `shape(y)` to everything built on it, so the band, the hinge and the
buckles were never holding the outline out. What holds it out is the proud
hardware on the front and back centrelines: the bezels and the module cover. That
is a hardware decision, not a lap fix, so I did not change it, and I will not
claim the 13.7 %.

**A name is a claim.** `vest-06` promised a seam it does not frame, and
`vest-10` promised the back while framing the front from above. Both files are
renamed to what they show: `vest-06-closeup-node-and-rims` and
`vest-10-high-front`. I would rather have a plain name than a frame I cannot get.

**The port was behind three parts.** The service port sits on the body at z −5,
and the module that leaves through the rear, the back plate and the pouch cell
each stood between the camera and it. A 20 mm hole in the plate was not enough.
The parts view now slides the module 52 mm aside, fans the four stack layers 74 mm
to its side, drops the plate and the gasket 86 mm clear, and is seen from the
port's own side at azimuth 196°. I measured the port's silhouette against the
full depth buffer: 334 px, 100 % unoccluded, and at 1:1 the steel bezel, the
USB-C mouth and the green charge LED are all visible on the body's face.

The lesson I want to keep: probe the pixel before removing anything, and do not
trust a silhouette claim I have not measured at the camera that shows it.
