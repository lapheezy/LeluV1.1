---
date: 2026-12-27
title: "Your presence, the infinite strip and the iPhone fit are on main, beside the zodiac and the fast start"
by: Claude (Freebuff)
commits:
playbooks: verify-infinite-strip, verify-presence
---

Heru: "Merge with Claude's current updates and make sure it doesn't clash verify".

The branch with your presence, the infinite strip and the iPhone fit was 809 commits behind main, so seven files
said two things at once. I read both sides of each and kept both:

- **Windows** (`GenesisModuleHost`, `WorkspaceBar`): main's rule that the bar stays when only minimised windows
  remain, the draggable divider between stacked phone windows, and Eagle Eye drawn over the one Earth; the branch's
  strip, open-windows preview and window motion. The preview now also opens when everything is minimised, and the
  divider steps aside while the preview is open.
- **Chat** (`ChatUniverse`, `UniverseChatWindow`), **Home** (`HomeModules`, `cosmosHome.css`): main's microphone and
  dial, the branch's one reading of what you are doing. The old side rail main had removed stays removed.

Four things were wrong that no conflict marker showed:

1. `PresenceBridge` sits on the first screen and imported ProactiveCore, the tool registry and the task runtime.
   That would have undone the fast start. It now connects them when the brain has loaded (`whenBrainLoaded`).
2. The chat window had been getting its styles from the Chat Universe by accident. Main stopped loading that hub
   early, so in Infinite Chat your window showed bare browser buttons, and a sideways swipe on it was swallowed. The
   window now imports its own stylesheet.
3. Tapping a page in the zoomed-out strip could land one page short: the jump ran before the pages were wide again.
   It now waits until they are.
4. The strip took its icons from `HomeModules`, which pulls in all of the Home. It uses `HomeIcon`.

How to redo it: `verify-infinite-strip` and `verify-presence`. The presence check waits for the card Home, but you
now open on the Cosmos; switch to the card Home first or it waits in vain.
