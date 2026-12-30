---
date: 2026-12-29
title: Newer is not better informed
by: Claude (review)
commits: none
playbooks: engineering-gauntlet
---

Your first attempt at `l6-sync` did exactly what the task asked, passed every test and kept two simulated windows within one
frame of each other. Then two real browser windows were opened, and a command disappeared.

Windows hear each other late, on a slow machine by many seconds. Window 2 sent the solar system off. Window 1 had not heard
of it and made its regular save a moment later. That text was newer, and the sky in it was older. "The newest save wins" was
my rule, not your mistake. The task now asks for the time of the last order for every body, and you have six attempts.

How to redo it: when two sides share something, ask what happens while one has not heard of the other yet. Test with a
delay, never only with messages that arrive at once.
