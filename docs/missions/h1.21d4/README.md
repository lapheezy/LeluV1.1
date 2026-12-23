# H1.21D4 — the reply check in the app, the long thread, the proofs

## Where the check lives now

`src/core/AIService.ts`, in the chat turn (`chatTurn`), after `AIRuntime.process`
returns and before the reply is emitted:

- `this.checkReplyLimit({ response, enriched, priorTurns, message, conversationId })`
  around line 1080 of `chatTurn`.
- The limit comes from `constraintBlock` of this conversation's own user
  messages, read by `limitFromConstraintBlock`. Nothing is passed in.
- `answerWithCheck` keeps the first reply, regenerates it once with the reason,
  and returns the reply that is emitted to the screen and recorded.
- `AIService.getLastReplyCheck(conversationId)` returns both replies, both
  verdicts, the correction and the block.
- No sign-in, account, session or credential is read on this path.

## The long thread

`npx tsx scripts/h1-21d4/long-thread.ts --run=off` and `--run=on`.

Twelve messages, one drifting thread, two limits (4 screens at turn 2, 90
seconds at turn 7). Eleven replies are measured against the limit in force.

| Run | Replies that hold the limit | Calls |
| --- | --- | --- |
| check off (directive only) | 6 of 11 | 12 |
| check on (one regeneration) | 11 of 11 | 17 |

Record: `docs/missions/h1.21d4/long-thread.json`.

## The app, in a browser

`node scripts/h1-21d4/ui-chat.mjs` with `npm run dev` on port 5173. It reads the
reply-check record from the running page through
`import("/src/core/AIService.ts")`. Images: `ui-turn-1.png`, `ui-turn-2.png`;
record: `ui-record.json`.

## Her commit is reachable

- The full patch is in `commit-f1885f94.patch` (26 lines). `git apply --reverse --check` against the current tree returns 0, so the patch matches the commit exactly.
- `f1885f94` is merged into the branch, so `git log` from the branch shows it.

## How the images were taken without root

Chromium needed 23 shared libraries that this machine does not have, and
`apt-get` cannot run as a normal user. The libraries were unpacked into the
home folder:

1. `python3` read `Packages.gz` from `archive.ubuntu.com` (noble, noble-updates)
   and listed the `.deb` for each missing library.
2. Each `.deb` was downloaded and unpacked with `dpkg-deb -x` into `~/libs`.
3. `ldd` named two more (`libXi.so.6`, `libxcb-randr.so.0`); they were fetched
   the same way, until `ldd` showed no `not found`.
4. No fonts were installed, so the first image had borders and no text.
   `fonts-dejavu-core` and `fonts-liberation` were unpacked, their `.ttf` files
   copied to `~/.fonts`, and `FONTCONFIG_FILE` pointed at a one-line config.

```
export LD_LIBRARY_PATH="$HOME/libs/usr/lib/x86_64-linux-gnu:$HOME/libs/lib/x86_64-linux-gnu"
export FONTCONFIG_FILE="$HOME/fonts.conf"
npx playwright screenshot --browser=chromium --full-page --viewport-size=1280,900 \
  "file://$PWD/docs/missions/h1.21d4/proof.html" docs/missions/h1.21d4/proof.png
node scripts/h1-21d4/ui-chat.mjs
```

`chrome-headless-shell --version` → `Google Chrome for Testing 151.0.7922.34`.

## The check

`src/core/identity/voice/ReplyChecks.ts`.

- `limitHeld(answer, limit)` — the number and the unit must appear in the first
  two sentences.
- `jokeFirstSentenceAnswers(answer)` — a first sentence that opens with advice,
  a summary or a review of the joke is a miss.
- `limitFromConstraintBlock(block)` — the last `LIMIT:` line of the block.
- `answerWithCheck` — one reply, at most one regeneration, both kept.

The check calls no model. The regeneration uses the same provider as the reply.
