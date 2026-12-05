# REPOSITORY VALIDATION — COSMOS & CREATIVE RUNTIME

**Pass:** 2026-12-05 · **Branch:** `mission/cosmos-creative-runtime-integration` · **Base commit:** `ff2e858a7a0e0f12f3ae83d5983aed5de2176b2f`

Method: every lead in the mission brief was treated as an unverified claim. Each repository was
checked against its GitHub page (licence file, releases/commits, language, README) by four
independent research passes, then the results were folded into
[`REPOSITORY-INVENTORY.csv`](./REPOSITORY-INVENTORY.csv). Four additional entries are libraries
already installed in this repository and were verified from the installed packages themselves.

## Count

| Bucket | Count |
| --- | --- |
| Leads in the brief | 48 |
| Identity corrections required | 7 |
| Additional entries verified from `node_modules` | 4 |
| **Total accounted for** | **52** |

## Identity corrections (the brief's spelling did not resolve)

| Brief lead | Reality | Evidence |
| --- | --- | --- |
| `pencil2d/pencil2d` | **404** — canonical is `pencil2d/pencil` | GitHub repo API |
| `addyoosmani/agent-skills` | misspelling of `addyosmani/agent-skills` | owner has no such repo |
| `annonderfrenzy/SurvivalLLM` | `anonnerdfrenzy/survival-llm` | lowercase owner + hyphenated name |
| `cloudflare/security-audit` | **404** — canonical is `cloudflare/security-audit-skill` | GitHub repo API |
| `interplains/ZeroBreachToolkit` | `interplains/Zero-Breach-Toolkit` | hyphenated name |
| `danny-avila/LibreChat` | redirects to `LibreChat-AI/LibreChat` | API `full_name` |
| `block/goose` | redirects to `aaif-goose/goose` (Linux Foundation) | redirect target |

A lead that cannot be resolved is not "missing": it is **IDENTITY UNVERIFIED** until the canonical
source is established. No repository in this inventory was classified from an unresolved identity.

## Maintenance findings that change the decision

- **`RooCodeInc/Roo-Code`** — archived 2026-05-15, extension shut down. An archived agent runtime with
  shell/MCP execution is a security liability, not a reference. Rejected.
- **`Pythagora-io/gpt-pilot`** — abandoned, licence unresolved (`FSL-1.1-MIT`, source-available, not
  OSI), **and** it carried a confirmed credential-stealing worm in `core/telemetry/` between
  2025-08-24 and 2026-06-11. Rejected.
- **`plandex-ai/plandex`** — MIT since v2, but the company wound down in October 2025 and the install
  script's host is decommissioned. Rejected.
- **`SWE-agent/SWE-agent`** — superseded by `mini-swe-agent` by its own maintainers. Rejected as a
  dependency; still a useful design reference.
- **`theatre-js/theatre`** — 1.0 development moved to a private repository. The public tree is stale,
  which matters for a dependency that would be pinned. Core remains Apache-2.0; **Studio is
  AGPL-3.0-only** and must never be bundled.

## What this validation does **not** establish

- Per-asset licensing inside `OpenToonz` (`mypaint brushes`), `Synfig` artwork,
  `MoneyPrinterTurbo` stock/fonts/music, and `DeepTutor`'s `THIRD_PARTY_NOTICES.md` were **not**
  inspected file-by-file. They are recorded as unresolved and block any bundling of those assets.
- No CVE scan was run per upstream repository. Vulnerability work here covers **this** project's
  dependency tree (see `SECURITY-AND-SUPPLY-CHAIN.md`), not the 48 upstreams.
- Release dates for several repositories were read from release pages while GitHub search was rate
  limited; where a date is absent the inventory says so rather than guessing.

## Conclusion

52 sources are accounted for. 7 identities had to be corrected, 1 is archived, 2 are abandoned, and
1 carries a confirmed historical compromise. None of those facts appear in the brief.
