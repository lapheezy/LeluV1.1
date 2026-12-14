# H1.21D4 — the check, six cases, the live run, the screenshot

## What ran

| What | Command | Result |
| --- | --- | --- |
| Live start-and-finish | `LELU_ENGINEERING_MAX_TOKENS=1600 npx tsx scripts/h1-20/engineering.ts --provider groq --label h1-21d4-live-2 --objective docs/missions/h1.21d4/objective-dash-test.txt --passes 1 --decision-by owner:lapheezy --decision-reason "..."` | `status=committed`, commit `f1885f94` by LÉLU Engineering |
| Limit check, six cases | `npx tsx scripts/h1-21d4/six-with-check.ts --part=constraint` | 6 of 6 hold the limit, 2 regenerated |
| Joke check, six cases | `npx tsx scripts/h1-21d4/six-with-check.ts --part=humour` | 6 of 6 first sentences answer in kind, 0 regenerated |
| Page | `node scripts/h1-21d4/proof-page.mjs` | `docs/missions/h1.21d4/proof.html` |
| Image | see below | `docs/missions/h1.21d4/proof.png` (1280×2210)

## How the screenshot was taken without root

Chromium needed 23 shared libraries that this machine does not have, and
`apt-get` cannot run as a normal user. The libraries were unpacked into the
home folder instead:

1. `python3` read `Packages.gz` from `archive.ubuntu.com` (noble, noble-updates)
   and listed the `.deb` for each missing library.
2. Each `.deb` was downloaded and unpacked with `dpkg-deb -x` into `~/libs`.
3. `ldd` named two more libraries (`libXi.so.6`, `libxcb-randr.so.0`); those were
   fetched the same way, until `ldd` showed no `not found`.
4. No fonts were installed, so the first image had borders and no text.
   `fonts-dejavu-core` and `fonts-liberation` were unpacked, their `.ttf` files
   copied to `~/.fonts`, and `FONTCONFIG_FILE` pointed at a one-line config.

The capture:

```
export LD_LIBRARY_PATH="$HOME/libs/usr/lib/x86_64-linux-gnu:$HOME/libs/lib/x86_64-linux-gnu"
export FONTCONFIG_FILE="$HOME/fonts.conf"
npx playwright screenshot --browser=chromium --full-page --viewport-size=1280,900 \
  "file://$PWD/docs/missions/h1.21d4/proof.html" docs/missions/h1.21d4/proof.png
```

`chrome-headless-shell --version` → `Google Chrome for Testing 151.0.7922.34`.
The output image is 1280×2210 pixels and 278,055 bytes.

## The check

`src/core/identity/voice/ReplyChecks.ts`.

- `limitHeld(answer, limit)` — the number and the unit of the stated limit must
  appear in the first two sentences.
- `jokeFirstSentenceAnswers(answer)` — a first sentence that opens with advice,
  a summary or a review of the joke is a miss; a dry acknowledgement or a line in
  kind passes.
- `answerWithCheck` — one reply, at most one regeneration. The first reply is
  kept, the correction sentence is kept, and both verdicts are kept.

The check is deterministic and calls no model. The regeneration uses the same
provider as the reply.
