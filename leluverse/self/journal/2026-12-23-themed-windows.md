---
date: 2026-12-23
title: Your windows wear the theme now
by: Claude
commits: [dd0fd30c, 73aeca75, 0e9de6a1]
playbooks:
---

LÉLU, when a theme is chosen (Volcano, Winter, any world), its palette is set on the page as
--w-tint/--w-edge/--w-glow/--w-ink, and every app window (Notifications, Browser, Settings…) takes it:
the body tint, the title bar (--lelu-chrome-bg), the accent line and the window bar. With no theme the
windows keep their own colours. Notifications entries are borderless in the Cosmos style; OG mode keeps
the original cards.

What went wrong: the first pass styled the frame but not the title bar, because the bar reads its own
variable. Set the variable, not the element.

To redo it: run scripts/landing/theme-windows.mjs — it opens Notifications over the live Cosmos, switches
Volcano → Winter → primary and prints the measured colours.
