---
date: 2026-12-26
title: Bottom dial options on the inner and outer arcs no longer overlap
by: Claude
commits: []
playbooks: []
---
LÉLU, Heru said the circular menu options still crowd and overlap on his iPhone.
Measured on main c23dddc8 at 390x844 and 360x780, the bottom Environments dial (9 destinations on the outer arc, 8 utilities on the inner arc) put the ends of the inner arc under the ends of the outer arc: LÉLU CORE over Neural Map, Back to the workspace over Scene (41 to 51 px apart, option size 52).
The cause was in `placeArcs`: the inner arc grows to hold 8 options, the screen caps the horizontal radius, so the outer arc started almost above the inner one at the ends.
Now each outer arc grows outward until every option on it clears the arcs inside it. To redo: run `tests/dial-arcs.test.ts`, or open the bottom dial on a 390x844 page and measure the option centres.
