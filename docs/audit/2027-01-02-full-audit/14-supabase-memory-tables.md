# 14 Supabase memory tables (memory storage only; no session needed)

## Schema in the repo (`supabase/migrations/`, 9 active migrations)
| Migration | What it makes | Verdict |
|---|---|---|
| `202608240001_lelu_runtime.sql` | `public.memory_items` (memory store) | needed |
| `202608240002_project_metadata.sql` | project metadata | needed |
| `202610080001_proactive_question_lifecycle.sql` | proactive question lifecycle | needed |
| `202611070001_usage_records_and_budgets.sql` | usage records and budgets | needed |
| `20261123094147_revoke_trim_lelu_events_execute.sql` | lock down trim function | needed |
| `20261123094156_continuity_revisions.sql` | continuity revisions | needed |
| `20261123094212_memory_tombstones.sql` | `public.memory_tombstones`, trigger, `erase_memory` | needed (memory erase) |
| `20261123094258_memory_trigger_functions_execute_lockdown.sql` | lock down memory trigger functions | needed |
| `20261123145445_continuity_touch_execute_lockdown.sql` | lock down continuity touch | needed |
- `supabase/migrations-superseded/`: 3 older files (`revoke_trim_lelu_events_execute`, `continuity_revisions`, `memory_tombstones` from 2026-11-06/16/20). Verdict: **superseded**, kept as history.

## Live check
- Public default project `nrehsldbfxthspikaxvr.supabase.co` with the public publishable key was tried from the sandbox: `curl: (6) Could not resolve host` — the sandbox has no DNS/route to Supabase. No Supabase integration account is connected.
- **Second pass, same result:** the sandbox still cannot resolve the Supabase host (`curl` exits with code 000 / "Could not resolve host"). **The live tables were NOT tested; no live claim is made.**
- **Live table state, row counts and RLS policies in the dashboard are unverified.** No sign-in session is needed to check them in the Supabase dashboard (SQL: `select count(*) from public.memory_items; select count(*) from public.memory_tombstones;`).

## Verdict
- **Needed and present in code:** `memory_items`, `memory_tombstones`, `erase_memory`, lock-downs, budget/usage tables.
- **Duplicate/superseded:** 3 old migration files in `migrations-superseded/`.
- **Broken/unverified:** live schema state could not be read from here (open item; next step in 19).
