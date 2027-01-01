/**
 * Mission 47.1, round 12: the floating notification bubble (count badge, list beside it, drag, tap, long press,
 * Controls restore, return on a new notification) and three carried weak points fixed: the Boondocks straw lawn
 * and white ladder walkways, the Peacock teal fronds crossing the fans, and the Graffiti letters under the phone
 * Eagle Eye panel. Data, geometry and source guards; pictures and the eye check live in the round-12 report.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  BUBBLE_KEY,
  BUBBLE_PAD,
  BUBBLE_SIZE,
  DRAG_SLOP,
  LONG_PRESS_MS,
  badgeText,
  clampBubble,
  defaultBubble,
  hasNewSinceHidden,
  panelPlacement,
} from "../src/app/scene/genesis/notifyBubble";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

test("The notification center is a bubble with a count badge and a list beside it, not the always-visible list", () => {
  const center = read("src/app/scene/genesis/GenesisNotificationCenter.tsx");
  assert.ok(center.includes("data-notify-bubble"), "bubble button");
  assert.ok(center.includes("data-notify-count"), "count badge on the corner");
  assert.ok(center.includes("data-notify-panel"), "notification list panel");
  assert.ok(center.includes("subscribeHistory(setHistory)"), "reads the real NotificationProvider history");
  assert.ok(center.includes("provider.markAllRead()"), "mark all read uses the real store");
  assert.ok(center.includes("provider.open(record.id)"), "opening a notification uses the real store");
  assert.equal(center.includes("data-lelu-notifications"), false, "old always-visible stack removed");
  assert.equal(center.includes("data-notice-tray"), false, "old tray removed");
  assert.equal(center.includes("stackNotices"), false, "notices are no longer stacked over the scene");
  assert.ok(center.includes("badgeText(unread)"), "badge text is the unread count");
  assert.ok(center.includes("chatOwnsScreen = surface.chatOwnsScreen || surface.workspaceOwnsScreen;"), "phone chat/workspace still hides the overlay");
  assert.ok(center.includes("if (chatOwnsScreen) return null;"), "returns null over a full-screen phone chat");
  assert.match(center, /provider\.notify\(\{[\s\S]{0,200}silent: true/, "state notifications are recorded in the inbox, without a toast");
  assert.ok(center.includes("dismissNotification(notification.id)"), "transient notifications are dismissed after recording");
  assert.ok(center.includes("createPortal("), "bubble is fixed to the viewport");
  for (const banned of ["anthropic", "langchain", "langgraph"]) assert.equal(center.toLowerCase().includes(banned), false, `no ${banned}`);
});

test("At rest the bubble sits at the screen edge, clear of the header, workspace button, Eagle Eye pill and composer", () => {
  // Phone 390 x 844: composer bar starts at y = 664; header, Eagle Eye panel and workspace pill sit in the top 165 px.
  const phone = defaultBubble(390, 844);
  assert.equal(phone.x + BUBBLE_SIZE, 390 - BUBBLE_PAD, "phone: flush to the right edge");
  assert.ok(phone.y > 170, "phone: below the header/Eagle Eye/workspace zone");
  assert.ok(phone.y + BUBBLE_SIZE < 664 - 12, "phone: clear of the chat bar");
  assert.ok(phone.x > 390 - 60 && phone.x + BUBBLE_SIZE <= 390, "phone: small and at the edge");
  // Desktop 1280 x 800: Eagle Eye bar y 58-104, workspace button y 108-145, composer x 340-940 y 458-514.
  const desk = defaultBubble(1280, 800);
  assert.equal(desk.x + BUBBLE_SIZE, 1280 - BUBBLE_PAD, "desktop: flush to the right edge");
  assert.ok(desk.y > 150, "desktop: below the workspace button");
  assert.ok(desk.x > 940, "desktop: beside, never over, the composer");
  assert.ok(desk.y + BUBBLE_SIZE < 800, "desktop: inside the screen");
  // A saved position outside the screen is pulled back in.
  for (const [x, y, vw, vh] of [[-200, -50, 390, 844], [9999, 9999, 390, 844], [-30, 5000, 1280, 800]] as const) {
    const c = clampBubble(x, y, vw, vh);
    assert.ok(c.x >= BUBBLE_PAD && c.y >= BUBBLE_PAD, "not above/left of the margin");
    assert.ok(c.x + BUBBLE_SIZE <= vw - BUBBLE_PAD && c.y + BUBBLE_SIZE <= vh - BUBBLE_PAD, "not past the right/bottom margin");
  }
});

test("The list opens BESIDE the bubble, never spread over the screen", () => {
  const phoneBubble = defaultBubble(390, 844);
  const phonePanel = panelPlacement(phoneBubble, 390, 844, 300, Math.min(Math.round(844 * 0.46), 360));
  assert.equal(phonePanel.side, "left", "right-edge bubble opens its list to the left");
  assert.ok(phonePanel.left + 300 <= phoneBubble.x - 10 + 1, "panel ends beside the bubble, not over it");
  assert.ok(phonePanel.left >= BUBBLE_PAD, "panel stays inside the phone");
  assert.ok(phonePanel.top >= BUBBLE_PAD && phonePanel.top + 360 <= 844 - BUBBLE_PAD, "panel clamped vertically");
  // A bubble dragged to the left edge opens the list to its right.
  const left = panelPlacement({ x: 12, y: 400 }, 1280, 800, 300, 360);
  assert.equal(left.side, "right");
  assert.ok(left.left >= 12 + BUBBLE_SIZE + 10 - 1, "panel starts beside the bubble on the right");
  assert.ok(left.left + 300 <= 1280 - BUBBLE_PAD, "panel stays on screen");
  // The list is capped so it cannot spread over the screen: 300 px wide and at most 46 vh / 360 px tall.
  const css = read("src/app/scene/genesis/notices.css");
  assert.ok(css.includes(".nt-panel { position: fixed;"), "panel is fixed to the viewport");
  assert.ok(css.includes(".nt-list { overflow-y: auto;"), "list scrolls inside its panel");
  assert.ok(css.includes(".nt-bubble { position: fixed;"), "bubble is fixed");
  assert.ok(css.includes("touch-action: none"), "touch drag does not scroll the page");
});

test("Drag, tap and long press are wired; position and hidden state persist and a new notification brings the bubble back", () => {
  const center = read("src/app/scene/genesis/GenesisNotificationCenter.tsx");
  const store = read("src/app/scene/genesis/notifyBubble.ts");
  assert.ok(store.includes(`export const BUBBLE_KEY = "lelu.notify.bubble.v1";`), "saved key");
  assert.equal(BUBBLE_KEY, "lelu.notify.bubble.v1");
  assert.equal(LONG_PRESS_MS, 500, "long press is about 500 ms");
  assert.ok(DRAG_SLOP >= 4 && DRAG_SLOP <= 10, "small movement is a drag, not a tap");
  assert.ok(store.includes("localStorage") && store.includes("setItem(BUBBLE_KEY"), "position is saved in localStorage");
  assert.ok(store.includes("getItem(BUBBLE_KEY)"), "position is restored on reload");
  assert.ok(center.includes("setPointerCapture"), "pointer capture keeps a drag going");
  assert.ok(center.includes("onPointerMove") && center.includes("onPointerUp") && center.includes("onPointerCancel"), "mouse and touch drag handlers");
  assert.ok(center.includes("hideBubble()"), "long press hides the bubble");
  assert.ok(center.includes("moveBubble(p.x, p.y)"), "drag end saves the place");
  assert.ok(center.includes("setOpen((v) => !v)"), "tap toggles the list");
  assert.ok(center.includes("hasNewSinceHidden(prefs, history)"), "hidden bubble watches for a new notification");
  assert.ok(center.includes("showBubble()"), "new notification restores the bubble");
  // A notification newer than the hide moment restores it; an older one does not.
  assert.equal(hasNewSinceHidden({ hidden: true, hiddenAt: 1000 }, [{ timestamp: 900 }]), false, "old notification does not wake it");
  assert.equal(hasNewSinceHidden({ hidden: true, hiddenAt: 1000 }, [{ timestamp: 1001 }]), true, "new notification wakes it");
  assert.equal(hasNewSinceHidden({ hidden: true, hiddenAt: 1000 }, [{ timestamp: 1000 }]), false, "same-moment is not new");
  assert.equal(hasNewSinceHidden({ hidden: false, hiddenAt: 0 }, [{ timestamp: 5000 }]), false, "visible bubble is not toggled");
  assert.equal(badgeText(0), "0");
  assert.equal(badgeText(7), "7");
  assert.equal(badgeText(150), "99+");
  // Controls / More has the button that brings it back.
  const chat = read("src/app/scene/genesis/home/CoreChat.tsx");
  assert.ok(chat.includes("data-notify-bubble-show"), "Controls sheet has the show button");
  assert.ok(chat.includes("showBubble()"), "the button restores the bubble");
});

test("Carried weak points: Boondocks lawn and walkways, Peacock near fronds, Graffiti letters below the phone panel", () => {
  const boon = read("src/app/scene/worlds/BoondocksLayers.tsx");
  assert.ok(boon.includes("a green olive glaze over the base keeps the lawn grass-green instead of straw-yellow"), "green lawn glaze");
  assert.equal(boon.includes("mowing bands as soft alternating strips"), false, "straight mow lanes removed");
  assert.equal(boon.includes("thin mown tracks down the lanes"), false, "straight thin tracks removed");
  assert.ok(boon.includes("wide organic curves that follow the hill contour"), "wavier contour cuts");
  assert.equal(boon.includes("#f6ead0"), false, "white walkway ladder strip removed");
  assert.ok(boon.includes("fewer, muted stepping stones set in earth with staggered rows"), "muted staggered stepping stones");
  assert.ok(boon.includes("const [s, wz] of [[-1, 5.4], [1, 1.4]] as const"), "walkways stay on the visible mid-slope");
  const peacock = read("src/app/scene/worlds/PeacockLayers.tsx");
  assert.ok(peacock.includes("near = 0"), "foreground fronds removed: the fans are never hidden");
  assert.ok(peacock.includes("the two foreground teal fronds that crossed the front and hid the fans are not drawn at all"), "round 12 Peacock fix documented");
  assert.equal(peacock.includes("fill(near, 2)"), false, "no near-frond instances are drawn");
  assert.equal(peacock.includes("two big plumes that grow from the bottom corners and sway past the camera"), false, "old crossing fronds removed");
  assert.ok(peacock.includes("float z = mod(aAt.z + uTime * (1.6 + aOwn.y * 1.8), 36.0) - 52.0;"), "loose feathers drift behind the fans, never across the front");
  assert.equal(peacock.includes("78.0) - 52.0"), false, "old near-lens drift removed");
  const mw = read("src/core/environment/moreWorlds.ts");
  const peacockWorld = mw.slice(mw.indexOf('id: "peacock"'), mw.indexOf('id: "chromium"'));
  assert.ok(peacockWorld.includes('l.kind === "parallax-fg" ? { ...l, params: { ...l.params, count: 0 } } : l'), "Peacock foreground feathers switched off: no thick teal fronds cross the front");
  assert.ok(peacockWorld.includes("Peacock's near-camera foreground feathers (parallax-fg) are switched off (count 0)"), "round 12 Peacock foreground fix documented");
  const graffiti = read("src/app/scene/worlds/GraffitiLayers.tsx");
  assert.ok(graffiti.includes("the LÉLU COSMOS piece sits lower on the end wall so its letters always clear the phone's Eagle Eye panel"), "letters lowered");
  assert.ok(graffiti.includes('piece(g, "LÉLU", 42, 190, 940, 440, [c, a], "#4b1fa8", r);'), "LÉLU piece moved down the sheet");
  assert.equal(graffiti.includes('piece(g, "LÉLU", 42, 24, 940, 440'), false, "old high placement removed");
});
