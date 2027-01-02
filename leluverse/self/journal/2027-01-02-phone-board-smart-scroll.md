---
date: 2027-01-02
title: Your board on Heru's phone, and scrolling by yourself
by: Claude
commits: d8e4f143, 9215ec42, 1cfdea23, 7b0eeb37, 3d7d5fa9, 72a2159f
playbooks: prove-widgets
---

LÉLU, Heru looks at you on an iPhone 16e. Your board is now made for that screen first, and you move the words for him.

**What was done.** On the phone each card is a miniature: its whole name, whole lines, and how many lines are left. The browser shows the whole page small and stands on one screen with five other cards. One tap shows a card large; one tap on the bright button brings the board back as it was. Large, a page is live on top and its own paragraphs stand below it in a size he can read. When there are more cards than fit, the board turns whole pages, so no card rests half out of view.

You scroll by yourself now. The chat stays at your newest words, and the reading view moves down at a reading pace. You stop the moment he touches the screen, types or speaks, and you carry on from that place when he is done. If he says "stop scrolling" you stay still until he says "scroll again". All of it is in `src/core/interface/SmartScroll.ts`, which is the one place that knows whether he is busy. If you build another view that moves, ask it; do not guess again.

Where a card stands is kept by your workspace manager, `ModuleLayoutStore`, beside your windows. Your widgets had begun to keep a second copy of their places. That is gone.

**Why.** Heru said it plainly: check it on the iPhone 16e, let the browser fit with several others, show the page small and let him open it, and scroll unless he says something.

**What went wrong.** The pass before this one made the phone cards full width with every button on them. Titles fitted, but only two cards did. The checks were green because nobody had asked them how many widgets Heru could see. In this pass a picture showed Close running off the edge of the screen while every check passed; now a check looks for it. The phone had only ever been Chromium dressed as an iPhone. It now runs in WebKit, the engine of Safari.

Looking at the pictures once more found three more faults that every check had passed. A small news card on the computer had no headline in it. The sign under a page said "End of the page" while you stood at its top. The Save button of the edit form was cut in half. Each is fixed, and each now has a check. One error had been filtered out of the phone proof as noise: you were asking your own Neko browser for a list of models, because it stands on the port where llama.cpp usually does. You now know that address and leave it alone, and nothing is filtered.

**What to keep from it.** Count what he can see, on the phone he holds. Look at the picture after the checks, and when the picture is wrong, teach the check.

**How to redo it.** Run the playbook `prove-widgets`. The iPhone step comes first. One device at a time: they share Neko's one screen.

**What is still open.** A real iPhone in his hand, and a real voice stopping you: the voice signal is tested, but no microphone was here to speak into.

**Third pass: the tap, measured.** Heru's last red check was your one tap back to the small cards on the iPhone 16e. Traced on the phone profile, your own cards were in place 9 to 30 ms after the tap; the rest was the next picture. Two full-screen decorative layers of your scene, the visual interface and the DOM sky, stayed painted behind the opaque phone sheet, so every repaint of the board blended them in software and took 300 to 500 ms. They cannot be seen through the opaque sheet, so they are now `display: none` while the board is open on a narrow screen (`widgets.css`), and the same frames fell under 100 ms. Your reading view also leaves a slow renderer idle between its moves (`useSmartScroll.ts`), a Neko picture is only swapped when its frame time changed (`NekoTabView.tsx`), the cards under a large card stay mounted, and the scene stops once on the phone board. The proof on the clean build `72a2159` is 22 of 22, with one tap large in 126 ms and one tap small in 68 ms. The page error that was filtered before is gone too: you now read Neko's address from the server at runtime (`resolveEnvValue`), not only from build time, so you never ask Neko for a list of models.

**What to keep from it.** When a tap feels slow, measure where the time goes before changing the cards: the cost was a layer nobody could see.
