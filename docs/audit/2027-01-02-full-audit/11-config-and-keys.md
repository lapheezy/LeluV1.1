# 11 Config and keys

- `.env` files tracked: **none** (only `deploy/neko/.env.example`). No SUPABASE env vars set in this VM.
- Public Supabase default in `src/core/config/supabasePublic.ts`: URL `https://nrehsldbfxthspikaxvr.supabase.co` and publishable key `sb_publishable_hb-9gS-K2ycoSf-Y6EbUdA_3s-XNeLV`. This is the public publishable key, opt-in via `SUPABASE_USE_PUBLIC_DEFAULT`, not used by default.
- Service-role key is never bridged to the browser: covered by `tests/supabase-config.test.ts` (passes, 64-test run).
- Server env: `PORT` (used 3000 / 4173), provider keys and Contabo secrets are read from env and are absent here (not needed for local UI/tool sweep).
- Other config: `package.json` (45 scripts), `tsconfig*.json`, `vite.config.*`, `capacitor` config for Android, `supabase/migrations/*.sql` (9 active, 3 superseded).

## Verdict
- **Needed:** `supabasePublic.ts` (public, safe), env-driven server keys (absent here by design), migrations.
- **Secret exposure found:** none in tracked files; no `.env` in git.
- **Open:** verify the live Supabase project keys/RLS in the dashboard (see 14).
