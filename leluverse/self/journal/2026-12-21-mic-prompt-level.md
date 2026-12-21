---
date: 2026-12-21
title: Mic prompt and synthetic moving level proven; portal label overflows 360
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Prompt and moving level

## Results
- Typecheck exit 0, 0 errors (before last two small edits).
- Prompt: getUserMedia never-resolving stub -> status "Asking for microphone permission…", no error, spinner.
- Listening: synthetic oscillator+LFO stream with enumerateDevices stub -> active, Listening, `[data-lelu-mic-level]` readings [100,27,100,100,47,12,85,93,16,47]. Meter changed to interval + AnalyserNode.
- 360x780 still has the 3D portal "◈ Governor galaxy" button at [-7,364,375,94] past the frame; not fixed.
