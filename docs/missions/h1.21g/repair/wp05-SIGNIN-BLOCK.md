# H1.21G WP05 — the sign-in block, recorded exactly

The mission asked for a live continuation click in a **signed-in** session.
The click was captured. The session was **not signed in**. This file records
that block and does not dress the session up as something it was not.

## What the browser reported (`repair/wp05-1440x900.json`, `session`)

```json
{
  "signinCardOnScreen": true,
  "supabaseTokenKeys": [],
  "storageKeyCount": 33
}
```

- `supabaseTokenKeys: []` — no `sb-*-auth-token` key exists in local storage,
  so the app has no Supabase session.
- `signinCardOnScreen: true` — the app itself shows its "LÉLU · cloud
  identity" card, which is the signed-out state (`LeluSignInGate.tsx` renders
  it only when `authState.session` is null).

## Why it cannot be finished here

`LeluSignInGate` signs in with `SupabasePersistence.signInWithEmail(email,
password)` — a real Supabase account. `SUPABASE_URL` and
`SUPABASE_PUBLISHABLE_KEY` are present in `.env.local`, so Supabase is
configured; what is missing is the account.

The repository has no test account. This has been recorded repeatedly:
`docs/acceptance/mission-performance/REPORT.md` ("Authenticated
(signed-in) chat | UNTESTED | no test account credentials"),
`docs/missions/mission-14/...` ("without fabricating a session, which the
mission forbids"), `docs/missions/mission-44-6/REMAINING-BLOCKERS.md`.

A session token cannot be invented: a fabricated JWT is not a signed-in
session, and the mission forbids faking the state. The credential is the
owner's to give.

## To unblock

Heru supplies **one** of these, and nothing else is needed:

1. an email address and password for an isolated Supabase test account (sent
   through the project's Secrets, never typed into a file or the chat), or
2. permission to create such an account in the project LÉLU already uses.

Then this command repeats the same proof with a real session:

```
export LD_LIBRARY_PATH=$(find /tmp/chromedeps/root -name "*.so*" -type f | xargs -n1 dirname | sort -u | tr '\n' ':') \
       FONTCONFIG_FILE=/tmp/chromedeps/fonts.conf
npx tsx docs/missions/h1.21g/repair/wp05-signed-click.mjs
```

## What the click still proves while signed out

The restore panel and the continuation runtime do not read the auth session.
The click, the appended message, the reload and the repeat were all real. The
`session` field in the JSON shows what was true, and the frames show the
sign-in card on screen at the same time.
