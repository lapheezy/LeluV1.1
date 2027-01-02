# 16 Connected services

| Service | Account | Used by this pass | Verdict |
|---|---|---|---|
| GitHub | `github_pele-almud` (lapheezy) | branch read, push, PR, branch deletes, default branch change, workflow run read | **needed**, connected |
| Supabase | none connected | public publishable key only in code; curl from sandbox failed DNS | **needed for memory storage**, live state unverified (report 14) |
| Gmail | `smyles1996@gmail.com` (Freebuff account) | not used by LÉLU, not touched | connected to Freebuff, **not part of LÉLU** |
| Google Drive | connected to Freebuff | not used by LÉLU, not touched | connected to Freebuff, **not part of LÉLU** |
| AI providers (OpenAI / Anthropic / LiveKit / Contabo) | env keys, absent here | unit-tested through mocks/refusals | **needed at runtime**, keys not present in this VM |

No other third-party service was added; the project already has its own stack (Vite/React/Three.js, Bun server, Supabase, LiveKit). No LangGraph/LangChain.
