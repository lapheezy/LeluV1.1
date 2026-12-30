/**
 * ==========================================================
 * LÉLU — CHAT AND COSMOS ARE SIBLING SURFACES
 *
 * CATEGORY: unit. Pure surface resolution and measurement; reads
 * the real source tree for the structural assertions.
 *
 * Why this exists. On a phone, chat was a full-screen window over a
 * live 3D world: the canvas, the sky backdrop, the phase HUD and the
 * overview all kept rendering behind it. Measured at 390×844 with
 * chat open and idle: 2 frames a second and ~8.6 s of native WebGL
 * work per 8 s; a tap on the composer timed out after 20 s. After the
 * separation, same page and viewport: 61 fps, no long tasks during a
 * streamed reply, a composer tap in 56 ms.
 *
 * And four lifecycle faults that the separation exposed:
 *   - the AI bridges lived inside the v1 scene, so leaving that scene
 *     (Gen V2, System — or, now, a phone chat) stopped replies being
 *     written back;
 *   - every keystroke set the GLOBAL dialogue phase to "typing",
 *     re-rendering the whole tree, energising the 3D Core, and — typed
 *     during a reply — overwriting "processing";
 *   - closing chat unmounted it mid-turn, so the reopened chat had no
 *     Stop control and a turn queue that did not know a turn was
 *     running;
 *   - a thrown `undefined` left the error boundary re-rendering the
 *     child that threw.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { resolveSurface } from "../src/app/scene/genesis/surface/Surface";
import { chatFillsScreen } from "../src/app/scene/genesis/chat/chatLayout";
import { measure } from "../src/core/ui/Workspace";
import { thrownMessage } from "../src/app/scene/genesis/thrownMessage";

const code = (path: string) => readFileSync(path, "utf8");

/** The surface for a viewport and a panel, the way useSurface() builds it. */
function surfaceAt(width: number, height: number, activePanel: string, extra: { minimized?: boolean; openModuleCount?: number } = {}) {
  return resolveSurface({
    activePanel,
    minimized: extra.minimized ?? false,
    openModuleCount: extra.openModuleCount ?? 0,
    compact: chatFillsScreen({ width, height }),
  });
}

/* ------------------------------ surfaces ------------------------------ */

const PHONES: Array<[string, number, number]> = [
  ["iPhone portrait", 390, 844],
  ["iPhone landscape", 844, 390],
  ["small Android portrait", 360, 740],
  ["small Android landscape", 740, 360],
];

test("on every phone viewport, open chat owns the screen and Cosmos is not rendered", () => {
  for (const [name, width, height] of PHONES) {
    const surface = surfaceAt(width, height, "chat");
    assert.equal(surface.mode, "chat", name);
    assert.equal(surface.chatOwnsScreen, true, `${name}: chat owns the screen`);
    assert.equal(surface.cosmosRendered, false, `${name}: no Cosmos under the chat`);
  }
});

test("Cosmos is Home: closing chat on a phone renders it again", () => {
  for (const [name, width, height] of PHONES) {
    const surface = surfaceAt(width, height, "none");
    assert.equal(surface.mode, "home", name);
    assert.equal(surface.cosmosRendered, true, name);
  }
});

test("a desktop or tablet chat is a window over Cosmos, not the whole screen", () => {
  for (const [width, height] of [[1440, 900], [820, 1180]]) {
    const surface = surfaceAt(width, height, "chat");
    assert.equal(surface.mode, "chat");
    assert.equal(surface.chatOwnsScreen, false);
    assert.equal(surface.cosmosRendered, true);
  }
});

test("the modes are explicit: home, chat, workspace, agent, notifications", () => {
  assert.equal(surfaceAt(390, 844, "none").mode, "home");
  assert.equal(surfaceAt(390, 844, "chat").mode, "chat");
  assert.equal(surfaceAt(390, 844, "memory").mode, "workspace");
  assert.equal(surfaceAt(390, 844, "none", { openModuleCount: 1 }).mode, "workspace");
  assert.equal(surfaceAt(390, 844, "agents").mode, "agent");
  assert.equal(surfaceAt(390, 844, "history").mode, "notifications");
  // Minimized is the chip over Cosmos, whatever panel was open.
  const minimized = surfaceAt(390, 844, "chat", { minimized: true });
  assert.equal(minimized.mode, "home");
  assert.equal(minimized.cosmosRendered, true);
});

test("no surface but phone chat takes Cosmos away", () => {
  for (const panel of ["none", "memory", "agents", "history", "cosmos", "self-evolution"]) {
    assert.equal(surfaceAt(390, 844, panel).cosmosRendered, true, panel);
  }
});

/* ------------------------- the router and scene ------------------------ */

test("the router renders no scene while chat owns the screen", () => {
  const scene = code("src/app/scene/genesis/GenesisScene.tsx");
  const router = scene.slice(scene.indexOf("function GenesisWorkspaceRouter"));
  // The scene switch begins with the surface gate, so V1 (canvas, sky,
  // HUD), the System scene and Gen V2 are all inside it. M22.3 added the
  // development-only `?scene=off` switch to the same gate (its own pure
  // test asserts production cannot honour it).
  assert.match(router, /const sceneRendered = surface\.cosmosRendered && !sceneOff;/);
  const gate = router.indexOf("!sceneRendered ?");
  assert.ok(gate > 0, "the scene switch is gated on the surface");
  for (const scenePart of ["<GenesisV2Workspace", "<LivingSystemUI", "<GenesisV1Workspace"]) {
    assert.ok(router.indexOf(scenePart) > gate, `${scenePart} sits behind the gate`);
  }
  // Mission 17: the Cosmos chrome also steps aside while an interface
  // composition is open (the composition has its own jump bar).
  assert.match(router, /surface\.cosmosRendered && !v2Active && !systemActive && !compositionOpen && \(\s*<Suspense fallback=\{null\}>\s*<CosmosOverview/);
});

test("the AI bridges belong to the app, not to the v1 scene", () => {
  const scene = code("src/app/scene/genesis/GenesisScene.tsx");
  const v1 = scene.slice(scene.indexOf("const GenesisV1Workspace"), scene.indexOf("function GenesisV2Workspace"));
  const router = scene.slice(scene.indexOf("function GenesisWorkspaceRouter"));
  for (const bridge of ["<GenesisBridge />", "<ProactiveBridge />", "<VoiceBridge />"]) {
    assert.ok(!v1.includes(bridge), `${bridge} must not unmount with the scene`);
    assert.equal(router.split(bridge).length - 1, 1, `${bridge} is mounted once, in the router`);
    assert.ok(router.indexOf(bridge) < router.indexOf("!sceneRendered"), `${bridge} is outside the scene gate`);
  }
});

test("the interface leaves out Cosmos chrome while chat owns the screen", () => {
  const ui = code("src/app/scene/genesis/GenesisInterface.tsx");
  assert.match(ui, /surface\.chatOwnsScreen \|\| showHome \? null : <VisualInterface \/>/);
  // On a phone in the Cosmos the same controls live in the Core sheet instead of the top row.
  assert.match(ui, /const chromeInSheet = surface\.chatOwnsScreen \|\| showHome \|\| /);
  assert.match(ui, /\{chromeInSheet \? null : \(\s*<div/, "the top chrome is not drawn over the chat header");
  /*
   * A conversation that owns the phone screen keeps the dial — in the
   * reserved slot its header holds — instead of losing navigation or painting
   * it over the composer (WP15 §3).
   */
  assert.match(
    ui,
    /const navSlotMode = [^;]*surface\.chatOwnsScreen \|\| surface\.workspaceOwnsScreen\)[^;]*!phoneMultiWindow\);/,
    "a phone surface that owns the screen must not take the dial with it",
  );
  /*
   * …but a slot belongs to ONE surface. With several windows open on a phone the
   * dial was portalled into the top window's header and covered it, so the
   * multi-window case keeps the dial in its corner instead (WP21.5).
   */
  assert.match(
    ui,
    /const phoneMultiWindow = [^;]*openModuleWindows > 1;/,
    "several open windows must be recognised before the dial is put in a header",
  );
  assert.match(ui, /slotMode=\{navSlotMode\}/, "the dial is not mounted into the conversation's reserved slot");
  assert.match(
    readFileSync("src/app/scene/genesis/GenesisChat.tsx", "utf8"),
    /\{isFullMobile \? <span className="lelu-cc-nav-slot" data-lelu-nav-slot \/> : null\}/,
    "the phone conversation does not reserve the navigation slot in its header",
  );
  assert.match(
    ui,
    /const dialOnly =[\s\S]{0,400}?surface\.workspaceOwnsScreen/,
    "a window that owns the phone screen must collapse the navigation to its dial",
  );
  assert.match(
    ui,
    /state\.activePanel !== "none"[\s\S]{0,160}?window\.innerWidth < 720/,
    "an open application window must also collapse the phone navigation",
  );
  assert.match(ui, /dialOnly=\{dialOnly\}/, "the spatial navigation ignores the dial-only state");
});

/* ------------------------------ the chat ------------------------------ */

test("typing is the composer's own state, never a global dialogue phase", () => {
  const chat = code("src/app/scene/genesis/GenesisChat.tsx");
  assert.ok(!/setDialogue\("typing"\)/.test(chat), "no keystroke or attachment sets the global phase");
  const onChange = chat.slice(chat.indexOf("onChange={(event) => {", chat.indexOf("<textarea")), chat.indexOf("onKeyDown=", chat.indexOf("<textarea")));
  assert.ok(onChange.length > 0);
  assert.ok(!/setDialogue/.test(onChange), "the composer's onChange does not touch the Core");
  assert.match(onChange, /setInput\(event\.target\.value\)/);
});

test("closing chat hides it; the send engine outlives the minimised Cosmos", () => {
  const ui = code("src/app/scene/genesis/GenesisInterface.tsx");
  // The send engine stays mounted (always hidden — the Chat Universe is the
  // chat). It must ALSO survive `state.minimized`, which hides the Cosmos and
  // not the interface: the core chat box keeps its composer on screen, and
  // that composer's send is an event this engine is the only handler for.
  // Until H1.23 it was unmounted there, so a send from a minimised scene
  // cleared the draft and delivered nothing (measured in the browser).
  assert.match(
    ui,
    /<ChatErrorBoundary onLeave=\{handleExitChat\}>[\s\S]{0,200}<GenesisChat hidden \/>/,
    "the send engine must be mounted",
  );
  assert.ok(
    !/\{state\.minimized \? null : \(\s*<ChatErrorBoundary/.test(ui),
    "the send engine must not unmount when the Cosmos is minimised",
  );
  const chat = code("src/app/scene/genesis/GenesisChat.tsx");
  assert.match(chat, /display: hidden \? "none" : "flex"/);
  assert.match(chat, /if \(hiddenRef\.current\) return;/, "a hidden chat does not take Escape or keystrokes");
  assert.match(chat, /!hidden && shownQuestion\?\.status === "pending"/, "a question is not marked seen while hidden");
  // Re-showing does not reset a turn that is still running.
  assert.match(chat, /if \(!liveTurnsRef\.current\.has\(MultiChatStore\.getInstance\(\)\.getActiveId\(\)\)\) \{\s*setDialogueRef\.current\("listening"\);/);
});

test("a composer clears its draft only when the send engine took the words", () => {
  // H1.23: a send with no mounted handler resolved like any other dispatch, so
  // every composer erased what the person typed and delivered nothing. The
  // engine now cancels the event once it has accepted the turn, and the
  // composers send through one helper that reports whether it was accepted.
  const universe = code("src/app/scene/genesis/chat/universe/ChatUniverse.tsx");
  // The helper moved to universeEvents.ts so CoreChat can send without
  // importing the Universe bundle; ChatUniverse still re-exports it.
  const universeEvents = code("src/app/scene/genesis/chat/universe/universeEvents.ts");
  assert.match(universe, /export \{[^}]*dispatchUniverseSend[^}]*\} from "\.\/universeEvents"/, "the Universe re-exports the shared send helper");
  assert.match(universeEvents, /export function dispatchUniverseSend\(/, "one shared send helper");
  assert.match(universeEvents, /new CustomEvent\(UNIVERSE_SEND_EVENT, \{ detail, cancelable: true \}\)/, "the send event must be cancelable to report delivery");
  assert.match(universeEvents, /return event\.defaultPrevented;/, "delivery is what the engine cancelled");

  const chat = code("src/app/scene/genesis/GenesisChat.tsx");
  assert.match(
    chat,
    /universeFilesRef\.current = files;\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*event\.preventDefault\(\);\s*\n\s*retry\(/,
    "the engine accepts the turn before it can be reported as delivered",
  );
  assert.ok(
    !/if \(detail\?\.conversationId && MultiChatStore\.getInstance\(\)\.getActiveId\(\) !== detail\.conversationId\) return;/.test(chat),
    "a message for another conversation is routed to it, never dropped",
  );
  assert.match(chat, /switchConversation\(detail\.conversationId\);/, "the named conversation is the destination");

  for (const file of [
    "src/app/scene/genesis/home/CoreChat.tsx",
    "src/app/scene/genesis/chat/universe/UniverseChatWindow.tsx",
  ]) {
    const src = code(file);
    assert.match(src, /if \(!dispatchUniverseSend\(\{[^}]*\}\)\) (\{\s*setNotice\(|return;)/, `${file} must not clear a message no engine received`);
  }
});

test("the phone chat is edge to edge: no dock inset, 100vw × 100dvh, keyboard-aware", () => {
  const chat = code("src/app/scene/genesis/GenesisChat.tsx");
  assert.ok(!/useDockInset|dockInset/.test(chat), "nothing pushes the full-screen chat over");
  assert.ok(!/export function useDockInset/.test(code("src/app/scene/genesis/chat/chatLayout.ts")));
  assert.match(chat, /left: 0,\s*right: 0,\s*top: workspace\.keyboardOpen \? workspace\.visibleTop : 0,\s*width: "100vw",\s*height: workspace\.keyboardOpen \? workspace\.visibleHeight : "100dvh",/);
  assert.match(chat, /paddingTop: isFullMobile \? "calc\(env\(safe-area-inset-top, 0px\) \+ 10px\)"/, "safe areas are padding inside the sky");
});

test("an open keyboard is measured: visible height and where the visible area starts", () => {
  const closed = measure(390, 844, { visibleHeight: 844 });
  assert.equal(closed.keyboardOpen, false);
  assert.equal(closed.visibleTop, 0);
  const open = measure(390, 844, { visibleHeight: 508, visibleTop: 290 });
  assert.equal(open.keyboardOpen, true);
  assert.equal(open.visibleHeight, 508);
  assert.equal(open.visibleTop, 290, "iOS scrolls the visible area up under a keyboard");
  assert.equal(measure(390, 844, { visibleTop: -4 }).visibleTop, 0, "rubber-band overscroll is not an offset");
  // Address bar collapse/expand is browser chrome, not a keyboard.
  assert.equal(measure(390, 844, { visibleHeight: 780 }).keyboardOpen, false);
  assert.match(code("src/core/ui/Workspace.ts"), /Math\.round\(next\.visibleTop\) === Math\.round\(current\.visibleTop\)/, "a visibleTop change is published");
});

/* --------------------------- notifications ---------------------------- */

test("nothing is toasted over a phone chat; it goes to the Chats panel's notifications", () => {
  const center = code("src/app/scene/genesis/GenesisNotificationCenter.tsx");
  assert.match(center, /if \(chatOwnsScreen\) return null;/);
  assert.match(center, /provider\.notify\(\{[\s\S]{0,200}silent: true/, "recorded in the inbox, without a toast");
  assert.match(center, /dismissNotification\(notification\.id\)/);
});

/* ------------------------------ errors ------------------------------- */

test("a thrown value is described in words — never the word undefined", () => {
  assert.equal(thrownMessage(new Error("Stream interrupted")), "Stream interrupted");
  assert.equal(thrownMessage("Provider unavailable"), "Provider unavailable");
  for (const thrown of [undefined, null, new Error(""), "   ", 42, {}]) {
    const text = thrownMessage(thrown);
    assert.ok(text.length > 0);
    assert.ok(!/undefined|null|\[object Object\]/.test(text), `${String(thrown)} → ${text}`);
  }
});

test("a boundary that caught `undefined` stays caught instead of re-rendering the child", () => {
  const boundary = code("src/app/scene/genesis/GenesisErrorBoundary.tsx");
  assert.match(boundary, /if \(this\.state\.failed\)/);
  assert.match(boundary, /failed: true,/);
  const chat = code("src/app/scene/genesis/chat/ChatErrorBoundary.tsx");
  assert.match(chat, /console\.error\("\[LÉLU chat\] render error", error, info\.componentStack\)/, "the real error is logged");
  assert.match(chat, /Reopen the conversation/);
  assert.match(chat, /generation: current\.generation \+ 1/, "reopen is a fresh mount");
});

/* ------------------------ phone: workspaces + menu ------------------------ */

test("on a phone a visible workspace owns the screen; chat waits underneath", () => {
  const withModule = resolveSurface({ activePanel: "chat", minimized: false, openModuleCount: 1, visibleModuleCount: 1, compact: true });
  assert.equal(withModule.workspaceOwnsScreen, true);
  assert.equal(withModule.chatOwnsScreen, false, "the chat must not cover the module");
  assert.equal(withModule.cosmosRendered, false);
  const minimized = resolveSurface({ activePanel: "chat", minimized: false, openModuleCount: 1, visibleModuleCount: 0, compact: true });
  assert.equal(minimized.workspaceOwnsScreen, false);
  assert.equal(minimized.chatOwnsScreen, true, "minimizing the module brings the chat back");
  const desktop = resolveSurface({ activePanel: "chat", minimized: false, openModuleCount: 1, visibleModuleCount: 1, compact: false });
  assert.equal(desktop.workspaceOwnsScreen, false, "on a desktop module windows float beside the chat");
  // The old browser-style chat tab strip is gone; the Chat Universe is the chat.
  assert.doesNotMatch(code("src/app/scene/genesis/GenesisInterface.tsx"), /<MultiChatTabs\b/);
});

test("the LÉLU menu sheet sits above its own backdrop", () => {
  // Measured: backdrop within("navigation", 1) = 201 over the sheet at 200,
  // so every tap on an item hit the backdrop and closed the menu.
  const dock = code("src/app/scene/genesis/GenesisDock.tsx");
  const backdrop = dock.match(/onClick=\{\(\) => setMenuOpen\(false\)\}[\s\S]{0,200}?zIndex: within\("navigation", (\d+)\)/);
  const sheet = code("src/app/scene/genesis/GenesisMobileMenu.tsx").match(/zIndex: within\("navigation", (\d+)\)/);
  assert.ok(backdrop && sheet, "both layers are on the navigation scale");
  assert.ok(Number(sheet[1]) > Number(backdrop[1]), `sheet ${sheet[1]} must be above backdrop ${backdrop[1]}`);
});

test("framed panels scroll with one finger at 1×; pinch zoom still works", () => {
  const pinch = code("src/app/scene/genesis/PinchZoomContainer.tsx");
  assert.match(pinch, /\.\.\.\(zoomed \? \{ overflow: "hidden" \} : \{ overflowX: "hidden", overflowY: "auto" \}\)/);
  assert.match(pinch, /touchAction: zoomed \? "none" : "pan-y"/);
  assert.ok(!/overflow: zoomed \? "hidden" : undefined/.test(pinch), "no undefined shorthand next to its long-hands");
  assert.match(code("src/app/scene/genesis/GenesisWindowFrame.tsx"), /\) : narrow \? \(\s*\/\/[\s\S]{0,200}overflowY: "auto"/);
});

/* ------------------------- phone: the Browser ------------------------- */

test("LÉLU reading a page for a chat never opens the Browser over it", () => {
  // This used to open the Browser module full screen on a phone, and the
  // person had to find their way back to what they were reading. The page
  // now arrives in the conversation (the activity card's browser view) on
  // every screen, so nothing else may take the screen while she reads.
  const controller = code("src/app/scene/genesis/GenesisSurfaceController.tsx");
  assert.doesNotMatch(controller, /openModule\("browser"\)/, "no module is opened for her research");
  assert.doesNotMatch(controller, /chatFillsScreen\(/, "the phone is not a special case any more");
  assert.match(code("src/app/scene/genesis/chat/ChatActivity.tsx"), /data-lelu-browser-stack/, "the pages render in the conversation");
});

test("the chat is one tap away from a phone workspace", () => {
  const host = code("src/app/scene/genesis/GenesisModuleHost.tsx");
  assert.match(host, /aria-label="Back to chat"\s*onClick=\{\(\) => \{\s*minimizeModule\(id\);\s*openPanel\("chat"\);/);
  assert.match(host, /const compactScreen = chatFillsScreen\(/);
});

test("the chat is never counted as a module window", () => {
  // openPanel("chat") records "chat" in `modules`; counted, it made opening
  // chat on a phone read as "a workspace owns the screen" and hid the chat.
  assert.match(code("src/app/scene/genesis/surface/useSurface.ts"), /\.filter\(\(\[id\]\) => id !== "chat"\)/);
});

test("a panel inside a module window is a body, not a second window", () => {
  // Measured on a phone: the panel's own fixed 587px sheet rose over the
  // 560px window's title bar, so ◎ Chat / — / ✕ could not be touched. On
  // desktop the same panel drew a second full glass frame (border, shadow,
  // its own "Exit Core") inside the host window — one window, two chromes.
  const host = code("src/app/scene/genesis/GenesisModuleHost.tsx");
  assert.equal(host.split("<InModuleWindow.Provider value={true}>").length - 1, 2, "both window shapes mark their panel");
  const frame = code("src/app/scene/genesis/GenesisWindowFrame.tsx");

  // ONE rule for both widths: inside the host the frame is a plain body.
  assert.match(
    frame,
    /const frameStyle: CSSProperties = inModuleWindow\s*\?\s*\{[\s\S]{0,400}position: "relative",[\s\S]{0,200}boxSizing: "border-box",/,
    "no viewport-dependent chrome inside a module window",
  );
  assert.match(frame, /background: "transparent",\s*border: "none",/, "no second glass pane inside the window");
  assert.match(
    frame,
    /\{inModuleWindow \? \(\s*\/\*[\s\S]{0,400}data-lelu-panel-heading/,
    "identity and counts stay; the window controls do not",
  );
  assert.match(frame, /\{resizable && !narrow && !inModuleWindow \? \(/, "the window has the resize handle, not the panel");
  assert.match(frame, /\{narrow && resizable && !inModuleWindow \? \(/, "the sheet handle too");
});

test("nothing is toasted over a full-screen phone workspace either", () => {
  // Measured: an "I read that" toast lay over the Browser's title bar and
  // swallowed the tap on "◎ Chat".
  assert.match(
    code("src/app/scene/genesis/GenesisNotificationCenter.tsx"),
    /const chatOwnsScreen = surface\.chatOwnsScreen \|\| surface\.workspaceOwnsScreen;/,
  );
});

/* ---------------- Phase 2: the Chat Universe owns the phone ---------------- */

test("an open Chat Universe (workspace mode) owns a phone screen: no Cosmos, no Home", () => {
  const universe = resolveSurface({ activePanel: "none", minimized: false, openModuleCount: 0, visibleModuleCount: 0, compact: true, universeOwnsScreen: true });
  assert.equal(universe.chatOwnsScreen, true);
  assert.equal(universe.cosmosRendered, false);
  // Floating mode keeps the live Cosmos behind the windows, by design.
  const floating = resolveSurface({ activePanel: "none", minimized: false, openModuleCount: 0, visibleModuleCount: 0, compact: true, universeOwnsScreen: false });
  assert.equal(floating.cosmosRendered, true);
  // A desktop Universe never takes the screen.
  const desktop = resolveSurface({ activePanel: "none", minimized: false, openModuleCount: 0, visibleModuleCount: 0, compact: false, universeOwnsScreen: true });
  assert.equal(desktop.chatOwnsScreen, false);
  assert.equal(desktop.cosmosRendered, true);
  // Minimizing the whole interface returns Home even with the Universe open.
  assert.equal(resolveSurface({ activePanel: "none", minimized: true, openModuleCount: 0, compact: true, universeOwnsScreen: true }).cosmosRendered, true);
});

test("the surface reads the Universe's open state from one shared store", () => {
  const surface = readFileSync("src/app/scene/genesis/surface/useSurface.ts", "utf8");
  assert.match(surface, /useUniverseOpen\(\)/);
  assert.match(surface, /universeOpen && cosmosMode !== "floating"/);
  const universe = readFileSync("src/app/scene/genesis/chat/universe/ChatUniverse.tsx", "utf8");
  assert.match(universe, /const open = useUniverseOpen\(\)/, "the Universe uses the shared store, not a private useState");
});

test("Home and the spatial nav leave the tree (not hidden) while a conversation owns the phone", () => {
  const ui = readFileSync("src/app/scene/genesis/GenesisInterface.tsx", "utf8");
  assert.match(ui, /const showHome = [^;]*!surface\.chatOwnsScreen && !surface\.workspaceOwnsScreen;/);
  assert.match(
    ui,
    /\{state\.minimized \? null : \(\s*<SpatialNav/,
    "the navigation is mounted in every screen state except a minimised interface",
  );
});

test("on a phone a conversation window is the full visual viewport; one composer; apps above the chat panel", () => {
  const host = readFileSync("src/app/scene/genesis/GenesisModuleHost.tsx", "utf8");
  // The Workspace Steward decides sheets for EVERY window on a phone (apps
  // too, not only chats); the legacy rule remains for unplaced windows.
  assert.match(host, /const phoneSheet = placement \? stewardSheet : compactScreen && chatWindow;/);
  assert.match(host, /top: viewport\.offsetTop,\s*width: viewportWidth,\s*height: viewportHeight,/, "follows the keyboard-shrunk visual viewport");
  assert.match(host, /env\(safe-area-inset-bottom/);
  assert.match(host, /Math\.max\(APP_WINDOW_Z, mod\.zIndex \?\? APP_WINDOW_Z \+ cascadeIndex\)/);
  const universe = readFileSync("src/app/scene/genesis/chat/universe/ChatUniverse.tsx", "utf8");
  assert.match(universe, /\{sheetOpen \? null : \(/, "the Universe composer leaves while a conversation sheet owns the screen");
});

test("a phone sheet owns the screen and the Universe stays one tap away (no stacked headers)", () => {
  // Before: the sheet started 88px below the Universe header, under its own
  // title bar and an in-window title — three headers on a 393px screen (the
  // owner's iPhone screenshot). Now the sheet is the whole visual viewport and
  // its single bar carries every open window as a tab plus a way back to the
  // Universe; the windows keep running when it is used.
  const host = readFileSync("src/app/scene/genesis/GenesisModuleHost.tsx", "utf8");
  assert.match(host, /const universeOpen = useUniverseOpen\(\);/, "the host reads the one Universe open store");
  assert.match(host, /\.\.\.\(stewardSheet\s*\?\s*\{\s*left: 0,\s*top: viewport\.offsetTop,\s*width: viewportWidth,\s*height: viewportHeight,/, "a steward sheet is the full visual viewport");
  assert.match(host, /const header = stewardSheet && sheetBar \? sheetBar : chrome;/, "one bar, not a title bar plus a header");
  const bar = readFileSync("src/app/scene/genesis/layout/WorkspaceBar.tsx", "utf8");
  assert.match(bar, /aria-label="Back to the Universe — windows keep running" onClick=\{\(\) => \{ hideAll\(\); setUniverseOpen\(true\); \}\}/);
  assert.match(bar, /const hideAll = \(\) => \{\s*for \(const id of ids\) actions\.minimizeModule\(id\);/, "back minimizes (keeps running), never closes");
});

test("Step 3 (revised M15.3): under a phone sheet LÉLU's single presence stays mounted and LIVE; she rests on a still only on a measured light device (no unmount, no hidden WebGL)", () => {
  // Phase 2 unmounted her window under phone sheets (a hidden canvas stalled
  // the GPU). Step 3 kept ONE presence but PAUSED her beside every phone sheet
  // on every device, and stopped her whenever the Cosmos was occluded — the
  // "she freezes on other screens" defect M15.3 was asked to fix. M15.3
  // measured (393×852, SwiftShader) that the stall is the software compositor
  // (her canvas hidden but drawing: 42 fps; any visible animating canvas,
  // even a plain 2D one: 2–7 fps), so the rest on a still is kept ONLY for a
  // device the render manager measured as "light". The invariants of Step 3
  // stand: never unmounted under a sheet, and in a world view hidden AND
  // paused — never a hidden canvas that keeps drawing.
  const companion = readFileSync("src/app/scene/genesis/avatar/LeluCompanion.tsx", "utf8");
  assert.doesNotMatch(companion, /return null;\s*\/\/ Where she belongs/, "no unmount under a sheet");
  // WP11 adds one more hidden-and-paused state: "away", while a full-screen
  // surface (the standalone Neural Map) covers everything.
  assert.match(companion, /paused=\{inWorld \|\| lowPowerRest \|\| place === "away"\}/, "paused only when hidden in a world, away behind a full-screen surface, or in the measured low-power rest");
  assert.match(companion, /const lowPowerRest = restsOnStill\(\{ besidePhoneSheet: underSheet, renderProfile \}\);/, "the rest is the measured light-device rule, not every phone");
  assert.match(companion, /visibility: inWorld \|\| place === "away" \? "hidden" : "visible"/, "hidden only in a world (where she stands in the scene) or behind a full-screen surface — never because windows crowd");
  assert.match(companion, /underSheet \? CHAT_WINDOW_Z \+ 10/, "above the sheet, not hidden behind it");
  assert.match(companion, /const underSheet = compact && !surface\.cosmosRendered;/);
  const profile = readFileSync("src/app/scene/genesis/avatar/presentationProfile.ts", "utf8");
  assert.match(profile, /return input\.besidePhoneSheet && input\.renderProfile === "light";/);
  const character3d = readFileSync("src/app/scene/genesis/avatar/LeluCharacter3D.tsx", "utf8");
  assert.match(character3d, /if \(paused\) return;/, "she stops drawing only when her own presence pauses her");
  assert.doesNotMatch(character3d, /mode === "paused" \|\| paused/, "a covered Cosmos no longer freezes her (she is drawn above what covers it)");
});


test("Universe replies render markdown with the shared renderer and never overflow the conversation", () => {
  const window = readFileSync("src/app/scene/genesis/chat/universe/UniverseChatWindow.tsx", "utf8");
  assert.match(window, /m\.role === "assistant" \? <ChatMarkdown text=\{m\.text\} \/> : <p>\{m\.text\}<\/p>/, "the same ChatMarkdown as the classic transcript, not a second renderer");
  const css = readFileSync("src/app/scene/genesis/chat/universe/chatUniverse.css", "utf8");
  // Measured on iPhone 13: thread scrollWidth 360 === clientWidth 360, 0 elements past its edges.
  assert.match(css, /\.lcu-thread \{ overflow-x: hidden; \}/);
  assert.match(css, /\.lcu-msg \{ min-width: 0; \}/);
  assert.match(css, /\.lcu-bubble \{ min-width: 0; max-width: 100%; overflow-wrap: anywhere; \}/);
});

test("LÉLU's shared model fits its textures once at parse (the 2048² fit measured 240 → 96 MB per mount on iPhone 13; the budget is now 1024²)", () => {
  const body = readFileSync("src/app/scene/genesis/avatar/LeluBody.tsx", "utf8");
  /*
   * 1024², not 2048². The model ships 4096² textures and the fit exists to
   * stop every mount uploading all of them; 2048² was still a quarter of the
   * file on the main thread, and she is drawn at a few hundred CSS pixels on
   * a phone. The structural half of this test — parse once, fit once, cached
   * per buffer — is what makes "once" true, and it is asserted below.
   */
  assert.match(body, /export const SHARED_TEXTURE_LIMIT = 1024;/);
  assert.match(body, /new GLTFLoader\(\)\.parseAsync\(bytes, ""\)\.then\(async \(gltf\) => \{\s*const resized = await fitTexturesTo\(gltf\.scene, SHARED_TEXTURE_LIMIT\);/);
});
test("expand() restores the first-screen chat panel and preserves conversation identity", () => {
  const core = code("src/app/scene/genesis/GenesisCore.tsx");
  // 1. expand() uses activePanel: "none" (not "chat") for first-screen chat mount
  assert.match(core, /expand\([\s\S]{0,1000}?activePanel:\s*"none"/, "expand restores panel=none");
  assert.doesNotMatch(core, /expand\([\s\S]{0,1000}?activePanel:\s*"chat"/, "expand does not hardcode chat");
  // 2. At 1024x768 with panel=none, surface resolves to home with cosmos rendered
  const surface = surfaceAt(1024, 768, "none");
  assert.equal(surface.mode, "home");
  assert.equal(surface.cosmosRendered, true);
  // 3. minimize() and expand() agree on the panel; expand spreads ...current
  assert.match(core, /minimize\([\s\S]{0,1000}?activePanel:\s*"none"/, "minimize uses panel=none");
  assert.match(core, /expand\([\s\S]{0,1000}?setState\([\s\S]{0,200}\.\.\.current/, "expand spreads current state");
  // 4. Neither minimize nor expand writes conversation identity fields
  assert.doesNotMatch(core, /minimize\([\s\S]{0,1500}?activeConversationId/, "minimize does not write activeConversationId");
  assert.doesNotMatch(core, /minimize\([\s\S]{0,1500}?conversations:/, "minimize does not write conversations");
  assert.doesNotMatch(core, /minimize\([\s\S]{0,1500}?messages:/, "minimize does not write messages");
  assert.doesNotMatch(core, /expand\([\s\S]{0,1500}?activeConversationId/, "expand does not write activeConversationId");
  assert.doesNotMatch(core, /expand\([\s\S]{0,1500}?conversations:/, "expand does not write conversations");
  assert.doesNotMatch(core, /expand\([\s\S]{0,1500}?messages:/, "expand does not write messages");
});
