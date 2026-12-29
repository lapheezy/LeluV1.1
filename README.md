## Live voice stack — one-line restart

```
setsid nohup bash scripts/live-voice-stack.sh > /tmp/lelu-live-voice/stack.log 2>&1 & echo $!
```

This starts (detached, survives the end of the terminal) MOSS-TTS-Nano on cores 2–3 (port 8789), local Whisper STT on port 8790, the app on cores 0–1 with `VOXCPM_BASE_URL=http://127.0.0.1:8789` and `STT_BASE_URL=http://127.0.0.1:8790` (port 4173), and a Pinggy HTTPS tunnel; it restarts a dead worker, app or tunnel. PIDs are in `/tmp/lelu-live-voice/pids`, logs in `/tmp/lelu-live-voice/stack.log`, and the public link is at `curl -s http://127.0.0.1:4173/api/public-link` (also `/tmp/lelu-live-voice/public-url.txt`). Health: `curl -s http://127.0.0.1:4173/api/voice/status`.

Quality voice (one fixed VoxCPM2 speaker, same app, STT and link):

```
setsid nohup env VOICE_ENGINE=voxcpm2 VOXCPM_TIMESTEPS=6 bash scripts/live-voice-stack.sh > /tmp/lelu-live-voice/stack.log 2>&1 & echo $!
```

In this mode the supervisor runs VoxCPM2 on port 8788 on all 4 cores and stops MOSS-TTS-Nano (VoxCPM2 needs the memory). On this 4-core CPU VoxCPM2 is slow: RTF 19–26 measured (one second of speech takes 19–26 seconds to make). STT (`distil-small.en`, 1.5 s for a 3.6 s clip) and the same `/api/voice/stt` route are unchanged. The page waits up to 10 minutes for a sentence whose worker reports RTF above 5 (`plugins/voxApi.ts` `speechTimeoutMs`).

---

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Android (Capacitor) build

The web app is wrapped in a Capacitor Android shell (see
`capacitor.config.ts`). The build happens entirely in the cloud via
GitHub Actions — no local computer or Android Studio required.

1. Push to `main`, or run **Actions → "Build Android APK" → Run workflow**.
2. When the run completes, download **`LELU-Android-debug.apk`** from the
   run's **Artifacts** section.
3. On your phone, allow "Install unknown apps" for your browser/files app
   and open the APK to install it.

Pipeline (`.github/workflows/android-apk.yml`):
`bun install` → `bun run build` → `cap add android` → `capacitor-assets`
(launcher icon + splash) → `scripts/prepare-android.mjs` (runtime
permissions + SDK path) → `cap sync` → `./gradlew assembleDebug` →
upload the APK artifact.

Local equivalents (after `bun install`): `bun run android:add`,
`bun run android:assets`, `bun run android:sync`, `bun run android:apk`.
