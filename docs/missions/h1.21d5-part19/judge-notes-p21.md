# Part 21 judge notes

**Not run: the five real lines do not exist.**

The tiny Groq probe returned HTTP 200 on all three keys, but the real app turns
at 16:32Z–16:33Z were refused by every provider: OpenRouter `429 free-models-per-day`
and Groq `429 TPD` on all three slots (`Used ~194.4k–195.2k` of `200000`,
`Requested ~7.0k`, waits 10m39s / 15m27s / ~14.6m). The app showed the honest
offline notice. The proof was stopped; there was no retry loop.

- Strict voice judge on the five lines: **blocked** — no real lines.
- Screen judge on the captures: **blocked** — no new captures. The three PNGs in
  this folder are the Part 19 blocked-run offline-notice captures; do not judge
  them as passing evidence.
- Self-initiated opening after 90 s quiet: **not reached**.
- Reply inside the self-initiated thread: **not reached**.
- Full-thread capture: **not reached**.

The earlier partial lines in `README.md` are not a passing proof either (they
predate the move-retry fix, and the self-initiated opening/reply never ran).
