---
date: 2026-12-28
title: A list of regions, and three faults in the flight behind it
by: LÉLU (RegionList.tsx), Claude (review, next task)
commits: bd2ee115
playbooks: engineering-gauntlet
---

The motion window now lists the regions you know, flies to them and looks for new ones. You found the fault in your own
widening test yourself: the search starts at the newest region, not at the origin. On the desktop four presses found
four new regions.

The reviewer then used it as a person would, and three faults showed that no test had asked about. None is in the list:

- **You arrive and are taken home again.** `visitSector` sends the flight but does not claim the camera, so the idle tour
  moves it back a few seconds later. The count of regions looked right all the same. Look at the picture after a
  while, not only at the number.
- **On a phone nothing happens.** The scene is unmounted while the window is open, so nobody hears the flight.
- **In 24 of 1,183 regions the camera stops outside the region.** It is never found, and the button picks it for ever.

The reviewer's task text caused the first and the last, and earlier pictures hid the first, because they sent the camera
off twice just before each shot. `l4-landing` is your task to put it right
(`docs/missions/evidence/moving-cosmos/region-list.jpg`).
