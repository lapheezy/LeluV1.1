# SECURITY AND SUPPLY CHAIN — COSMOS & CREATIVE RUNTIME

**Measured:** 2026-12-05 · **Base:** `ff2e858a` · commands and raw output kept in
`.mission/logs/npm-audit.json` (not committed; recreate with `npm audit --omit=dev --json`).

## This project's dependency tree

`npm ci` installed **998 packages** from the committed `package-lock.json`.

### `npm audit --omit=dev`

| Severity | Count |
| --- | --- |
| critical | 1 |
| high | 20 |
| moderate | 12 |
| low | 2 |
| **total** | **35** |

The high/critical set, with the fix npm proposes:

| Package | Severity | Fix offered |
| --- | --- | --- |
| `cross-spawn` 7.0.0–7.1.0 | critical | none |
| `@excalidraw/*`, `chevrotain*`, `langium`, `lodash-es`, `nanoid`, `dompurify` | high | downgrade Excalidraw to 0.17.6 |
| `pptxgenjs` / `image-size` | high | `pptxgenjs@4.0.0` |
| `react-router` / `react-router-dom` 7.0.0–7.18.4 | high | none |
| `vite` 8.0.5–8.1.5 | high | none |
| `undici`, `zod`, `source-map-js`, `@fastify/busboy`, `@vly-ai/integrations` | high | none |

**Reading this honestly:** 35 advisories is a large number, and "fix available: downgrade Excalidraw
to 0.17.6" is not a fix — it trades a patched Excalidraw for an older one. Many of the chain entries
are the same advisory propagated through Excalidraw's mermaid/chevrotain/lodash dependencies. This
branch **does not** change dependencies, so it neither adds nor removes any of these. Remediation is
its own mission; it must start by splitting direct from transitive findings and confirming which are
reachable in the shipped bundle (several are dev/build-time only).

### Licence hygiene of the tree

| Licence | Packages |
| --- | --- |
| MIT | 860 |
| ISC | 89 |
| Apache-2.0 | 51 |
| MPL-2.0 | 25 |
| BlueOak-1.0.0 | 13 |
| BSD-2 / BSD-3 | 12 each |
| **UNKNOWN** | **6** |
| **SEE LICENSE** | **2** |

The 8 packages without a resolvable SPDX id are a supply-chain gap: they should be identified and
either pinned by licence or replaced before any redistribution (Android APK included).

### Install scripts

`npm ci` reported two packages with install scripts not covered by an allow-list:

- `esbuild@0.28.1` — `postinstall: node install.js`
- `sharp@0.32.6` — downloads libvips or compiles it

Both are well-known, but "well-known" is not a control. Their integrity is protected by the lockfile
hash; they must stay in the lockfile, never be installed by a floating range in CI.

## Upstream risk found during portfolio verification

These are **not** in this project's tree — they are reasons not to bring them in:

| Upstream | Finding |
| --- | --- |
| `Zipstack/unstract` | `GHSA-ccvf-g5c7-hvqh`, **critical**: unauthenticated runner API + mounted `docker.sock` = host RCE (patched 0.203.0). Plus ≥7 cross-tenant IDOR/SSRF advisories. |
| `Pythagora-io/gpt-pilot` | Confirmed credential-stealing worm in `core/telemetry/` (2025-08-24 → removed 2026-06-11). |
| `LibreChat` | 2026 critical "server secrets exfiltration via MCP server URL injection" plus repeated SSRF/auth bypasses. |
| `hugohe3/ppt-master` | Two 2026 mXSS advisories via an SVG sanitizer bypass, fixed 6.3.1/6.3.2. |
| `HKUDS/DeepTutor` | v1.7.4 was an emergency key rotation after desktop release credentials leaked in CI artifacts. |
| `CopilotKit/OpenBot` | Telemetry **on by default**; default action policy allows every action. |
| `TabbyML/tabby` | Usage statistics collected by default. |
| `heygen-com/hyperframes` | Post-install code execution via its npm CLI; community "skills" are unreviewed. |
| `morluto/rea` | Installs provider dependencies as root (`pkexec`/apt) and explicitly is not a sandbox. |

## SBOM (this application, direct dependencies)

Direct runtime dependencies are declared in `package.json` and pinned by `package-lock.json`
(integrity hashes). The creative-runtime-relevant subset, verified from installed packages:

| Package | Installed | Licence |
| --- | --- | --- |
| `three` | 0.185.1 | MIT |
| `@react-three/fiber` | 9.6.1 | MIT |
| `@react-three/drei` | 10.7.7 | MIT |
| `@excalidraw/excalidraw` | 0.18.1 | MIT |
| `@xyflow/react` | 12.12.1 | MIT |
| `mediabunny` | 1.66.0 | MPL-2.0 |
| `lucide-react` | 1.43.0 | ISC |

A full machine-readable SBOM (`npm sbom --sbom-format cyclonedx`) was **not** produced in this pass.
That is a gap, not a claim of completeness.

## Secrets

No secret was read, written or committed. The dev server was started with
`LELU_ALLOWED_HOSTS=<preview host>` only; provider keys stayed in the existing `.env.local`, which is
never printed by any command used here. `plugins/accessGate.ts` correctly refuses to run a public
deployment without `LELU_ACCESS_PASSWORD` and uses a per-process random salt for constant-time
comparison (a prior hard-coded HMAC key was already fixed in the base).

## Conclusion

The application's own tree is the risk surface, not the 48 upstreams: 35 advisories, 8 packages with
unresolvable licences, 2 install scripts. None of it was changed on this branch, and none of it should
be declared "clean".
