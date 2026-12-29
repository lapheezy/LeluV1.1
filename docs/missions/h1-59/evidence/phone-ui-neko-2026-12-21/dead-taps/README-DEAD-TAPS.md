# Dead sheet taps — fixes in progress (2026-12-21 ~20:24–20:30 UTC)

## Cause found
- The sheet handlers did close the sheet and mount the view: the first frame 3 s after tapping "Chat workspace" was too early, and a later frame showed the Chat workspace with variant tabs and its chat window. The real missing piece was the log: the app switches views by state, not URL, so no route entry followed a tap and no mount entry existed.
- Prepatch proof is in `../neko-taps/08-ui-log-chat-workspace-frame.jpg` (early frame) and `00-current-frame.jpg` here (the workspace did mount).

## Fixes written (typecheck passes)
- `src/app/scene/genesis/home/CoreChat.tsx`:
  - Chat workspace logs `mount: Chat workspace`.
  - Chat Universe logs `mount: Chat Universe`.
  - Each chat variant (Raindrop, Liquid workspace, Ribbon thread, Live workspace, Chat + browser, Freestyle) calls `setVariant` then opens the workspace and logs `mount: Chat workspace · <variant label>`.
  - Neural Map buttons log `mount: Neural Map · V1/V2/V3`.
  - Weight/theme/original buttons now close the sheet, and Weight logs `mount: Weight · <label>`.
- `src/app/scene/genesis/home/coreControls.tsx`: weight pick logs `mount: Weight · <mode>`.
- Sheet 44 px targets and layout untouched; boot screen, manifest, log endpoints unchanged.

## Proof state: not yet proven per item
- The 5 minute clock stopped the Neko pass after the fixes compiled. A Raindrop tap was sent right after HMR; `raindrop-log.json` has 0 entries and `raindrop-frame.jpg` was captured, so that tap is NOT proof (the reload from HMR likely reset the page).
- Still unproven with tap + route/mount entries and frame: Chat workspace, Chat Universe, Raindrop/other variants, Live workspace, Chat + browser, Freestyle, weight rows, and a thread row.
