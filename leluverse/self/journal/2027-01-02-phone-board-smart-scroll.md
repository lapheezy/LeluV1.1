---
date: 2027-01-02
title: Your board on Heru's phone, and scrolling by yourself
by: Claude
commits: d8e4f143, 9215ec42, 1cfdea23, 7b0eeb37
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

**What is still open.** One check is red: shrinking a card took 533 ms in the last run, and 300 is its limit. Your own part is under 100 ms; the rest is a computer with no graphics chip painting the screen. Holding your scene still during the tap did not help, so that is not in you. Also open: a real iPhone in his hand, and a real voice stopping you: the voice signal is tested, but no microphone was here to speak into.
