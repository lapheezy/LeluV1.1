# Part 20 judge notes

**Not run: the five real lines do not exist.**

The clean default proof stopped on the first turn because every provider refused a
real chat request (Groq TPD 429 on all three keys, OpenRouter free-models-per-day
429 on both responding keys; see `provider-probe-p20.log`). The app showed the
honest offline notice. There are no new screenshots of five real lines, no
full-thread capture, and no real lines for a voice judge to read.

- Voice judge (strict, as a friend texting): **blocked** — no real lines.
- Screen judge (five captures + full-thread view + clean build stamp): **blocked** —
  no new captures. The three PNGs in this folder are the Part 19 blocked-run
  offline-notice screenshots and must not be judged as passing lines.

Do not treat the earlier partial lines recorded in `README.md` as passing: they
reused `hm.` before the move-retry fix and the self-initiated opening/reply never
ran.
