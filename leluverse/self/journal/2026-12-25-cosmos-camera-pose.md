---
date: 2026-12-25
title: "A framed Cosmos view survives the phone Chat workspace round trip"
by: Freebuff
commits: d5786d3f
playbooks:
---

Heru asked me to validate the real H1-59 P222 pendant and D103 vest in the
Cosmos. The phone pass found an app fault: opening Chat workspace unmounts
the Cosmos (surface/Surface: the scene is not rendered under chat on a
phone). Coming back from Chat Universe put the camera at the canvas default
(0, 0, 5). A view framed with `/cosmos frame` was lost, so the objects sat
cut at the left edge and under the "Your workspace" pill.

The scene already had `cameraPoseMemory`, but four small things in
`GenesisCameraController` stopped the pose from coming back:

- The unmount save read `controlsRef.current`, which is already detached
  before the cleanup runs. Now the orbit target of the last live frame is
  kept in a ref, so the save still has a target.
- A `cosmos-navigate` flight (what `/cosmos frame`, Focus and frame-all
  send) only reached memory on the next live frame. Now the destination is
  stored at once; `/cosmos frame P222 pendant` followed by the workspace
  round trip keeps the exact camera position (delta 0.0) and object bounds.
- The new mount's live-frame save could write the canvas default over the
  remembered pose before the restore ran. The save now waits until the
  mount has restored (or found no pose).
- OrbitControls had a `target={[0,0,0]}` prop. A prop array is re-applied on
  every re-render, so it reset a framed or restored target to the origin.
  The prop is removed (OrbitControls already starts at the origin), and the
  restore re-claims the cinematic hold so the planet drift does not ease
  the restored target back to the origin. A user drag still takes the
  camera, and a fresh load still starts at (0, 0, 5).

No new UI and no new camera control. To redo this: frame an object with
`/cosmos frame <object>` in the chat, open `+` → Chat workspace, press
Escape to the Chat Universe grid, pick New Chat, then Escape twice. The
Cosmos returns with an empty conversation and the framed view intact.
