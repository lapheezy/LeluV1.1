# 03 Packages and dependencies

`package.json`: name `lelu`, **45 scripts**, **44 dependencies**, **14 devDependencies**.
Install: `bun install --frozen-lockfile` exit 0, **958 packages**, `node_modules` 993 MB.

## Runtime dependencies (44)
`@anthropic-ai/sdk`, `@capacitor/core`, `@excalidraw/excalidraw`, `@radix-ui/react-alert-dialog`, `@radix-ui/react-dialog`, `@radix-ui/react-label`, `@radix-ui/react-separator`, `@radix-ui/react-slot`, `@radix-ui/react-toggle`, `@radix-ui/react-tooltip`, `@react-three/drei`, `@react-three/fiber`, `@supabase/supabase-js`, `@tailwindcss/vite`, `@tanstack/react-query`, `@vly-ai/integrations`, `@xyflow/react`, `astronomy-engine`, `class-variance-authority`, `clsx`, `docx`, `exceljs`, `framer-motion`, `gsap`, `jszip`, `livekit-client`, `livekit-server-sdk`, `lucide-react`, `mediabunny`, `mermaid`, `openai`, `pdf-lib`, `pptxgenjs`, `react`, `react-dom`, `react-markdown`, `react-router-dom`, `remark-gfm`, `sonner`, `tailwind-merge`, `tailwindcss`, `three`, `tw-animate-css`, `zustand`.

## Verdicts
- **Used and needed:** React, Three.js (`three`, `@react-three/fiber`, `@react-three/drei`), Zustand, React Query, Radix UI, Tailwind, Lucide, Supabase JS, LiveKit, AI SDKs (`openai`, `@anthropic-ai/sdk`), document/media libs, Excalidraw, React Flow, astronomy-engine.
- **Forbidden frameworks check:** `langchain` and `langgraph` are absent from `package.json` (grep false). Rule kept.
- **Duplicate packages:** no second React or second state library found in the manifest.
- **Dead/unused:** not proven per package in this pass (tree-shaking and imports not audited one by one) — open.
- `bun run typecheck` exit 0, `bun run build` exit 0 with these packages.
