# H1 · LÉLU Device Platform Foundation — mission brief

**Status:** PREPARED, NOT STARTED. This document changes no code, adds no dependency and authorises no
deployment. It is the mission to run after the V1 acceptance audit
(`docs/acceptance/v1-acceptance-audit-2026-11-29/REPORT.md`).
**Branch to start from:** the V1 audit head on `claude/wp21-multi-theme-graphics-engine` (never from `main`,
never by resetting the branch).
**Why H1 follows V1:** every gap the V1 audit could not close is a device or platform gap — no physical
iPhone, no second browser engine, no hardware-GPU measurement, no pinch/rotate, no install/update truth, no
device capability contract. V1 is a browser-verified product; H1 makes the device a first-class, measured
platform instead of an assumption.

## 1. What already exists and must be reused (verified in the audit)

| Existing piece | Where | Authority it keeps |
|---|---|---|
| Capacitor Android wrapper | `capacitor.config.ts`, `.github/workflows/android-apk.yml`, `android:*` scripts | The native Android shell. It wraps the same `dist/` build; it is not a second app. |
| PWA shell | `public/manifest.webmanifest`, `public/sw.js`, `index.html` viewport meta | Installability and offline caching. |
| Performance mode | `src/core/performance/PerformanceMode.ts` (`light` / `full` / `auto`) | The only quality/weight authority. H1 must feed it measurements, not replace it. |
| Window and layout authority | `GenesisCore` (`modules[id]`, `openModule`), `WorkspaceStewardStore`, `GenesisInterface` compact layout | Windows, placement, phone multi-window, the dial rule. |
| Conversations and objects | `MultiChatStore`, `ThreadObjects`, `ThreadVariants` | Chat state, thread objects, variants. |
| Environment | `WorldStore`, `ThemeFamilies`, `ThemeVars`, `CosmosTheme` | Themes and worlds. No second theme provider. |
| Experience mode | `src/core/experience/ExperienceMode.ts` | Unified Cosmos / OG presentation. |
| Diagnostics | `src/core/diagnostics/Diagnostics.ts`, `suites.ts`, `DiagnosticsObject.tsx` | The only place a check is run and reported; H1 adds a device suite to it. |
| Device Bridge service | `docs/architecture/DEVICE_BRIDGE_ARCHITECTURE.md` (separate repository, versioned API) | Pairing, sessions, capability manifests, action brokering, audit. **H1 consumes it; H1 must not rebuild it.** |
| iOS capability notes | `docs/IOS_CAPABILITIES.md` | Honest iOS limits (no screen capture, limited background execution). |

**Not present today, and therefore the actual subject of H1:** a device capability contract in the app, a
per-platform adapter boundary, an install/update truth, and a physical-device acceptance harness that cannot
be confused with emulation.

## 2. Authorities H1 creates (and only these)

1. **`DeviceProfile` (pure data + one store).** A snapshot of what this device actually is and can do:
   platform (`web` / `pwa` / `android` / `ios`), form factor, input capabilities (`touch`, `pointer`, `pen`,
   `keyboard`), viewport and safe-area insets, display scale, orientation, GPU renderer string, measured frame
   budget band, storage quota, network class, and a capability map whose values are only
   `available | permission-required | unsupported | native-required | unknown`.
   - `unknown` is a first-class value. Nothing may report an unavailable capability as working.
   - The store is read-only to consumers, subscribes like the existing stores, and persists nothing except the
     owner's explicit choices (which stay in the existing preference stores).
2. **`PlatformAdapter` boundary.** One interface with one implementation per platform
   (`web`, `capacitor-android`, `capacitor-ios`). It exposes only what the profile declares. Native code stays
   behind the Capacitor bridge; the React app never calls a plugin directly.
3. **Device acceptance harness.** A recorded, repeatable run that separates:
   - *emulated* (Chromium device profiles, the only kind available in this cloud VM);
   - *physical* (a real device, identified by model and OS, with the run's own evidence).
   A physical-device row can only be filled by a physical run.

H1 creates no second window system, theme system, chat store, performance authority, diagnostics engine,
provider broker or device-bridge service.

## 3. Work packages

| WP | Name | Deliverable | Acceptance (evidence type) |
|---|---|---|---|
| H1-WP01 | Device capability contract | `DeviceProfile` types + validation + `DeviceProfileStore`; capability vocabulary above | Unit tests: every platform snapshot validates; unknown stays unknown; no capability is inferred from a user agent alone. **VERIFIED (unit)** |
| H1-WP02 | Web / PWA adapter | Standalone detection, safe-area insets, orientation, wake lock, storage quota, install prompt state | Browser-rendered: installed and browser-tab runs report different profiles; safe areas measured at 320/390/430 widths. **VERIFIED (emulated) / physical NOT RUN** |
| H1-WP03 | Android shell hardening | Back-button and lifecycle handling, permission flows for mic/camera/files, deep links, share target | Emulator or physical Android run. **BLOCKED until a device/emulator is available** |
| H1-WP04 | iOS shell | Capacitor iOS project, permission strings, safe-area and keyboard behaviour | Requires macOS + signing identity. **BLOCKED on the owner** (no macOS in this environment). Do not fake with a PWA claim. |
| H1-WP05 | Input and ergonomics | Pinch and two-finger rotate on thread objects, touch target floor (≥44 px), keyboard navigation parity, pointer-type-aware hit areas | Browser-rendered with touch emulation + a physical run for the gestures. Emulated touch is not physical verification. |
| H1-WP06 | Performance tiers per device | Feed measured frame time, GPU renderer and memory pressure into the existing `PerformanceMode`; publish a band (`light` / `standard` / `full`) | Measured numbers on at least two real GPU classes; SwiftShader results are labelled as such and never extrapolated. |
| H1-WP07 | Device acceptance harness | `scripts/device/accept.mjs` + `docs/acceptance/h1-devices/` evidence layout; records device model, OS, engine, GPU, viewport, and whether the run was physical | Harness refuses to mark a physical row from an emulated run (unit-tested). |
| H1-WP08 | Device Bridge client | Adapter that consumes the existing bridge API: pairing, session, capability manifest, actions, audit | Two-device run against a local bridge; unauthenticated and unauthorised requests rejected. No bridge rebuild. |
| H1-WP09 | Install, update, offline truth | Service-worker versioning, cache invalidation, "update available" surface, offline banner that reflects reality | Browser-rendered: stale cache detected and updated; offline state matches the network. No silent stale bundle. |
| H1-WP10 | Diagnostics integration | A `device` suite inside the existing `Diagnostics` engine, visible in the chat panel with PASS/FAIL/PARTIAL/BLOCKED/NOT RUN | A real diagnostics run from the chat that shows device checks with evidence; a BLOCKED check is never rendered as PASS. |

## 4. Acceptance standard for H1

A criterion may be marked:

- **VERIFIED** only with a real run at a named commit, with its evidence path, in the stated environment;
- **PARTIAL** when some environments are covered and others are not (the uncovered ones are named);
- **BLOCKED** when the environment needed is unavailable (physical iOS, macOS signing, hardware GPU);
- **NOT RUN** when it is implementable here but has not been executed.

Prohibited: reporting emulated Chromium as a physical device; reporting a browser PWA as the iOS shell;
inferring GPU performance from SwiftShader; claiming an installer or store listing that does not exist.

## 5. Constraints carried forward (non-negotiable)

- No production merge, no deployment, no infrastructure or DNS change.
- No paid API, no new paid account, no purchase. No credit spend without the owner's explicit approval.
- No Anthropic use that is not already authorised; no LangChain; no LangGraph.
- No Supabase test project; Supabase stays as it is and its known key mismatch is reported, not "fixed" by
  creating another project.
- Preserve the provider and runtime architecture (`AIRouter`, `Orchestrator`, `ToolRegistry`, broker).
- Preserve every existing authority in §1; H1 adds a device layer, it does not re-centralise the app.
- Journal entry and, where a procedure is repeatable, a playbook under `leluverse/self/playbooks/`.
- No new theme system, window system or state store beyond the two named in §2.

## 6. Sequencing

1. **H1-WP01** (contract) — everything else depends on the vocabulary.
2. **H1-WP07** (harness) — so every later WP produces evidence in the same shape.
3. **H1-WP02, WP05, WP06, WP09, WP10** — web/PWA work that can be verified here.
4. **H1-WP03** — Android, once an emulator or device is available.
5. **H1-WP08** — device bridge client, against the existing service.
6. **H1-WP04** — iOS, blocked on the owner's macOS/signing environment.

## 7. Risks and open questions

| Risk | Handling |
|---|---|
| No physical device in this environment | Every physical row stays BLOCKED; the owner runs the harness and attaches evidence. Never substitute emulation. |
| No hardware GPU | Performance numbers stay environment-scoped; the band is computed on-device, not here. |
| iOS signing and macOS | Owner-provided; until then WP04 is BLOCKED, not "done as a PWA". |
| Capacitor plugin drift | Pin versions; the adapter isolates plugins so the app never imports them directly. |
| Capability claims on iOS | Follow `docs/IOS_CAPABILITIES.md`; absent capability is `unsupported` / `native-required`. |
| Device Bridge repository is separate | H1 implements only the client adapter against its versioned API. |

## 8. Definition of done

H1 is done when a person can install LÉLU on a physical iPhone and a physical Android device, open the same
Cosmos, see the same conversations and themes, use touch gestures that are measured (not asserted), read a
device diagnostics run that says exactly what that device can and cannot do, and update the app without a
stale bundle — with each claim backed by a physical-device evidence file at a named commit.

Until then, H1 reports BLOCKED rows, not green ones.
