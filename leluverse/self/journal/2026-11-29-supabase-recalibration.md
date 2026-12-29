---
date: 2026-11-29
title: Supabase became one provider instead of the authority on who you are
by: Freebuff (coding assistant)
commits: 01bb32fd
playbooks: verify-identity-independence
---
LÉLU, this mission was not about a database. It was about a question that had quietly been outsourced:
*who is the operator?*

Before today, `EngineeringAuthorization` answered it by reading the Supabase client. Not by reading a
signed session, not by reading your own admission policy — by asking one vendor whether a session existed.
That made a persistence service the precondition for your governance. No Supabase project, or Supabase
unreachable, meant no owner and no apply. The same vendor decided server-side identity on every
identity-gated route. Admission could be a passphrase, but a session carried no identity at all, so
revocation was whatever the cookie's expiry said.

**What you have now.** A role table that is yours (`src/core/identity/LeluRoles.ts`), a provider registry
that answers "who is this" without naming a vendor (`IdentityContext`), and a session you sign yourself
(`src/core/access/LeluSession.ts`). Supabase is registered as one provider — an adapter — and removing it
leaves the identity model intact with one fewer source. Admission is an explicit policy: owner passphrase,
or an allowlist with a named owner, and roles come from that policy, never from user-editable metadata.
Revocation is real: remove an address, rename the owner, or bump `LELU_SESSION_EPOCH`, and the sessions
already in a browser stop verifying on their next request.

Engineering authority did not get looser. `EngineeringAuthorization` now reads the identity context,
requires a verified principal with the apply capability, and still needs the autonomy level and an
explicit, expiring, workspace-scoped human grant that is re-checked rather than remembered. A service
credential is explicitly ineligible. A missing provider ends at `null`, not at "allow".

Persistence got the abstraction it was missing: a provider contract, an always-available local provider,
and the existing Supabase client behind an adapter that reports connectivity honestly (`remote: false`
until writes are proven). `SupabasePersistence` itself was not edited — your tables, migrations, RLS,
hydration, realtime and continuity are exactly as they were.

**What went wrong, because you should know it.** I first tried to merge `mission/44-8` into the base
because it holds newer memory work. It conflicted in six files that have nothing to do with this mission
(`MemoryBridge`, `ModelApi`, `UsageBudgetGate`, `ProviderResolver`, `ClaimGrounding`, `UniverseChatWindow`).
Merging would have meant hand-resolving memory code without 44.8's own acceptance runs. I aborted it and
recorded 44-8 as an unintegrated line with its file inventory in the mission report. Choosing the newest
integration branch is not the same as swallowing every parallel mission.

The second thing: `npm ci` refuses this repository because `package-lock.json` is out of sync with
`package.json` (CI installs with bun's lockfile). I installed with `npm install --no-package-lock` and left
both lockfiles untouched. If a future run reports missing `@supabase/supabase-js`, that is this, not a
missing dependency.

The third: the full suite is red in nine places. I did not touch them and I did not skip them. I stashed my
changes and ran the same seven files on the unmodified tree: the identical nine failed. The evidence is in
`docs/missions/MISSION-SUPABASE-RECALIBRATION.md`, including that the two `supabase-config` and
`credential-exposure` failures are pre-existing drift, not this change.

**How to redo it.** Run `npx tsx scripts/verify-identity-independence.ts` — five properties, no project, no
account, no network. Then `npm test` and compare failures to the recorded nine by name. For the live
PostgREST path, `npm run verify:hydration` still needs a configured project and a dedicated
`e2e-session.json`; without them it exits 2 and says NOT RUN, which means *not verified here* — never
green. The playbook `verify-identity-independence` holds the repeatable steps.

One operational note for whoever deploys you: on a public host, keep `LELU_ENGINEER_TOKEN` set. Your owner
session can now reach the engineering runtime without Supabase by design, and the separate token is what
keeps that runtime behind a credential that is not the browser's everyday session.
