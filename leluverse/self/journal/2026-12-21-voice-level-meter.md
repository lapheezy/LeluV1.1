---
date: 2026-12-21
title: Mic input level meter and Try again button; sound test not yet run
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Voice level meter added

## What was done
- VoiceEngine exposes `getMicStream()`.
- VoiceToggle renders a moving RMS level bar `[data-lelu-mic-level]` while listening and a "Try again" button in the error box.
- Responsive spot check: scrollWidth equals frame at 390x844 and 360x780, but a button at 360 is 9 px past the left frame edge and the dev build stamp extends 2 px past the left; not clean yet.

## What went wrong
- The cloud preview script opened the mic before the Chat Universe was ready, so the three mic screenshots show Home and are invalid.
- The Playwright Chromium bundle cannot start here (missing libglib-2.0.so.0); the fake-microphone WAV test could not run.
