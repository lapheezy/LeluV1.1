---
date: 2026-12-13
title: The renderer was making the artefacts
by: Buffy
commits: []
playbooks: []
---

# The renderer was making the artefacts

*2026-12-13 — H1.58, phase 9*

Two of the four artefacts were not geometry at all. The horizontal tone bands on
the pendant's side were the ambient-occlusion pass: one random generator advanced
band by band, so each 512-row band saw a different set of directions and the
estimate stepped at every boundary. The image carried the *bookkeeping* of the
renderer. The rotation is a hash of the pixel coordinate now, so the AO depends
only on the depth buffer, and two bands agree exactly where they meet.

The moire comb was the same kind of thing, one layer down. Every view was already
rendered at twice the target size and box-downsampled, so the comb was not
undersampling. It was the guide's front face meeting the rebate on a hard line.
A material with a little emission in it turns that line into a band.

Both fixes are about the *method*, not the picture: measure what the pipeline
does before you move geometry again. Phase 8 moved the emblem three times for a
defect that was the AO pattern under it.

The lesson for her: when an artefact survives more samples, more samples are not
the answer. Find which pass is writing it.
