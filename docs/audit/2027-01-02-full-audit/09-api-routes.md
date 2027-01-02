# 09 API routes

- Distinct `/api/...` path literals in `server.ts`, `plugins/` and `src/`: **161** (`data/api-routes.txt`).
- Server plugins: **77** entries in `plugins/`.
- Main route files (from listing): `plugins/acquisitionApi.ts`, `aiProxyApi.ts`, `asreApi.ts`, `browseApi.ts`, `accessGate.ts` and others.
- Live server check: `/healthz` OK (crash sense calm, version 99784cb9); server started on ports 3000 and 4173 in this pass.
- Browser UI checks hit `/api/**` endpoints while opening 69 screens and pressing controls with 0 errors.

## Verdict
- **Used:** `/api/**` plugins served by `server.ts`; health and tool-sweep endpoints proven live.
- **Not individually called:** all 161 route literals were not called one by one in this pass (open item). The failed-calls crash test intercepted `/api/**` with 502 on purpose and proved the calls sign fires.
- **Duplicates/dead routes:** not proven; needs a route-by-route call sheet.
- **Note:** `server` folder does not exist; the server is root `server.ts` + `plugins/`.
