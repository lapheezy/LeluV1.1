# Part 27 fourth window — full suite on final head f7390bc7

Clock: started 2026-12-19T01:17:45Z, hard stop 2026-12-19T01:42:45Z.

- `npm test` on head `f7390bc7` (after `622ebc1e` and `67b722c4`): **4272 tests, 4225 pass, 14 fail, 33 skipped, exit 1** (log `logs/part27-w4-full.txt`).
- All 14 failures are exactly the inherited set from `docs/missions/h1.21h-part20/README.md`; no new failure. The 2 new tests are from `tests/h1-21h-part26-empty-diff-approval.test.ts` (4270 -> 4272).
- Probes at 01:26Z: OpenRouter HTTP 200 `"Hello!"` (779 ms); Groq `openai/gpt-oss-120b` HTTP 200 `"Hello!"` (243 ms). Raw bodies in `logs/part27-w4-probe-*.txt`.
