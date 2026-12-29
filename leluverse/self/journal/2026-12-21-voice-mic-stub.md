---
date: 2026-12-21
title: Real Universe mic is VoiceMicButton; denial shown with Try again, synthetic stream rejected
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# VoiceMicButton gets level meter and retry

## What was done
- Found the Universe uses VoiceMicButton, not VoiceToggle. Added `[data-lelu-voice-toggle]`, moving `[data-lelu-mic-level]` bar and a Try again button there.
- Denied case proven on preview host: plain message + Try again.
- Synthetic OscillatorNode MediaStream was rejected by the engine with "No microphone was found on this device.", so listening/prompt states and moving level are not proven. The 360x780 button overflow is not fixed yet.
