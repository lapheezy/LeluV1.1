// Kept as the record of that mission. The popup it checks was replaced by the "Your work" sheet: run scripts/verify-operational-ux.mjs instead.
/**
 * H1.21F — the real browser, measured.
 *
 * This script drives LÉLU's actual interface in Chromium. It does not stub the
 * conversation, the ledger, the model or the layout: it types a real sentence,
 * lets the ledger record the open work, switches to a new chat, and reads what
 * the interface actually rendered.
 *
 * It produces:
 *   • rectangles and collision areas at 1440×900, 1024×768, 390×844, 375×812;
 *   • screenshots before and after each interface change;
 *   • her avatar's rectangle while the offer is shown and after it is gone
 *     (the adaptive-positioning proof — a static screenshot cannot show it);
 *   • the Yes path: conversation switch, model continuation, evidence record;
 *   • the No path: dismissal, no deletion, no repeat after a restart.
 *
 * Run: npx tsx scripts/h121f-ui-verify.ts
 * The dev server must already be on 127.0.0.1:3000.
 */

import { chromium, type Page } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = "http://127.0.0.1:3000/";
const OUT = "docs/missions/evidence";
const WORKSPACE_KEY = "lelu.persistence.multichat.workspace.v1";
const LEDGER_KEY = "lelu.persistence.h1.21e.continuity.v1";

interface Shot {
  name: string;
  at: number;
  viewport: { width: number; height: number };
  measure: Measure;
}

interface Measure {
  viewport: { width: number; height: number };
  offer: RectLike | null;
  composer: RectLike | null;
  signin: RectLike | null;
  avatar: RectLike | null;
  otherFloating: RectLike[];
  collisions: Array<{ a: string; b: string; area: number }>;
  overflowRight: number;
  overflowBottom: number;
  fits: string | null;
  anchor: string | null;
  opening: string | null;
  provider: string | null;
  model: string | null;
  avatarPlacement: string | null;
  avatarPresence: string | null;
  horizontalScroll: boolean;
  touchTargets: Array<{ id: string; width: number; height: number; ok: boolean }>;
}

interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

const rect = (el: Element | null): RectLike | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return null;
  return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
};

function log(...parts: unknown[]): void {
  console.log(new Date().toISOString(), ...parts);
}

async function readState(page: Page) {
  return page.evaluate(
    ({ workspaceKey, ledgerKey }) => ({
      workspace: JSON.parse(localStorage.getItem(workspaceKey) ?? "null"),
      ledger: JSON.parse(localStorage.getItem(ledgerKey) ?? "null"),
      evidence: (window as unknown as { __H121F_EVIDENCE__?: unknown[] }).__H121F_EVIDENCE__ ?? [],
    }),
    { workspaceKey: WORKSPACE_KEY, ledgerKey: LEDGER_KEY },
  );
}

async function measure(page: Page): Promise<Measure> {
  return page.evaluate(() => {
    const rectOf = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return null;
      return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
    };
    const areaOf = (a: ReturnType<typeof rectOf>, b: ReturnType<typeof rectOf>) => {
      if (!a || !b) return 0;
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      return w > 0 && h > 0 ? Math.round(w * h) : 0;
    };
    const offer = document.querySelector('[data-testid="previous-work-restore"]');
    const composer = document.querySelector("[data-lelu-composer]");
    const signin = document.querySelector("[data-lelu-signin]");
    const avatar = document.querySelector('[data-testid="lelu-companion"]');
    const others = Array.from(document.querySelectorAll("[data-lelu-floating]")).filter((el) => el !== offer);
    const offerRect = rectOf(offer);
    const composerRect = rectOf(composer);
    const signinRect = rectOf(signin);
    const avatarRect = rectOf(avatar);
    const pairs: Array<[string, ReturnType<typeof rectOf>, string, ReturnType<typeof rectOf>]> = [
      ["offer", offerRect, "composer", composerRect],
      ["offer", offerRect, "signin", signinRect],
      ["offer", offerRect, "avatar", avatarRect],
      ["avatar", avatarRect, "composer", composerRect],
      ["avatar", avatarRect, "signin", signinRect],
    ];
    const collisions = pairs
      .map(([a, ar, b, br]) => ({ a, b, area: areaOf(ar, br) }))
      .filter((entry) => entry.area > 0);
    const buttons = Array.from(
      document.querySelectorAll('[data-testid="previous-work-restore"] button, [data-lelu-composer] button, [data-lelu-signin] button'),
    );
    return {
      viewport: { width: innerWidth, height: innerHeight },
      offer: offerRect,
      composer: composerRect,
      signin: signinRect,
      avatar: avatarRect,
      otherFloating: others.map((el) => rectOf(el)).filter((r): r is NonNullable<typeof r> => Boolean(r)),
      collisions,
      overflowRight: offerRect ? Math.max(0, Math.round(offerRect.right - innerWidth)) : 0,
      overflowBottom: offerRect ? Math.max(0, Math.round(offerRect.bottom - innerHeight)) : 0,
      fits: offer?.getAttribute("data-placement-fits") ?? null,
      anchor: offer?.getAttribute("data-placement-anchor") ?? null,
      opening: document.querySelector('[data-testid="previous-work-opening"]')?.textContent?.trim() ?? null,
      provider: offer?.getAttribute("data-opening-provider") ?? null,
      model: offer?.getAttribute("data-opening-model") ?? null,
      avatarPlacement: avatar?.getAttribute("data-placement") ?? null,
      avatarPresence: avatar?.getAttribute("data-presence") ?? null,
      horizontalScroll: document.documentElement.scrollWidth > innerWidth,
      touchTargets: buttons.map((button) => {
        const r = button.getBoundingClientRect();
        return { id: button.textContent?.trim().slice(0, 30) || "button", width: Math.round(r.width), height: Math.round(r.height), ok: r.width >= 40 && r.height >= 40 };
      }),
    };
  });
}

async function boot(page: Page): Promise<void> {
  await page.goto(BASE, { waitUntil: "commit", timeout: 120_000 });
  await page.waitForSelector("textarea[aria-label='Message LÉLU']", { timeout: 180_000 });
  log("app mounted");
}

async function sendToLelu(page: Page, text: string): Promise<{ reply: string | null; latencyMs: number }> {
  const started = Date.now();
  const input = page.locator("textarea[aria-label='Message LÉLU']").first();
  await input.fill(text);
  await input.press("Enter");
  // Her reply lands in the landing bubble; the provider may need up to ~40 s.
  await page.waitForFunction(
    () => {
      const el = document.querySelector(".ccx-last .ccx-her");
      return Boolean(el && (el.textContent ?? "").trim().length > 8);
    },
    { timeout: 150_000 },
  );
  const reply = await page.locator(".ccx-last .ccx-her").first().textContent();
  return { reply: reply?.trim() ?? null, latencyMs: Date.now() - started };
}

async function makeNewActive(page: Page, id: string, title = "New chat"): Promise<void> {
  await page.evaluate(
    ({ workspaceKey, id, title }) => {
      const raw = localStorage.getItem(workspaceKey);
      if (!raw) throw new Error("workspace is not persisted yet");
      const parsed = JSON.parse(raw);
      const payload = parsed.payload ?? parsed;
      const now = Date.now();
      payload.conversations.push({
        id,
        title,
        messages: [],
        createdAt: now,
        updatedAt: now,
        pinned: false,
        archived: false,
        linkedIds: [],
        projectId: null,
      });
      payload.activeId = id;
      localStorage.setItem(workspaceKey, JSON.stringify(parsed));
    },
    { workspaceKey: WORKSPACE_KEY, id, title },
  );
}

async function reloadToOffer(page: Page): Promise<void> {
  await page.goto(BASE, { waitUntil: "commit", timeout: 120_000 });
  await page.waitForSelector('[data-testid="previous-work-restore"]', { timeout: 180_000 });
  // Let the opening line and the measured placement settle.
  await page.waitForTimeout(1200);
}

async function shoot(page: Page, shots: Shot[], name: string): Promise<Measure> {
  const measure = await measure(page);
  const viewport = measure.viewport;
  await page.screenshot({ path: `${OUT}/${name}.png` });
  shots.push({ name, at: Date.now(), viewport, measure });
  log("shot", name, JSON.stringify({ offer: measure.offer, collisions: measure.collisions, overflowRight: measure.overflowRight, avatar: measure.avatar, placement: measure.avatarPlacement }));
  return measure;
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  // The VM ships the full Chromium build, not the separate headless shell.
  // Point at it explicitly; headless:true then drives the real browser.
  const browser = await chromium.launch({
    headless: true,
    executablePath: chromium.executablePath(),
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage", "--no-sandbox"],
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });

  const shots: Shot[] = [];
  const record: Record<string, any> = { mission: "H1.21F", startedAt: new Date().toISOString(), base: BASE };

  await boot(page);
  const first = await sendToLelu(page, "We still need to finish the phone layout check.");
  log("first real turn", JSON.stringify(first));
  record.firstTurn = first;

  const stateAfterSend = await readState(page);
  record.afterSend = {
    activeId: (stateAfterSend.workspace as { payload?: { activeId?: string }; activeId?: string })?.payload?.activeId,
    conversations: ((stateAfterSend.workspace as { payload?: { conversations?: Array<{ id: string; title: string; messages: unknown[] }> } })?.payload?.conversations ?? []).map((c) => ({ id: c.id, title: c.title, messages: c.messages.length })),
    openItems: (stateAfterSend.ledger as { items?: Array<{ text: string; status: string; conversationId: string }> })?.items?.filter((item) => item.status === "open"),
  };
  log("ledger after send", JSON.stringify(record.afterSend));

  const unfinished = await page.evaluate(() => {
    const raw = localStorage.getItem("lelu.persistence.multichat.workspace.v1");
    const parsed = JSON.parse(raw ?? "null");
    const payload = parsed?.payload ?? parsed;
    return payload.conversations.find((c: { messages: unknown[] }) => c.messages.length > 0)?.id ?? null;
  });
  if (!unfinished) throw new Error("no conversation with a turn was persisted");
  record.unfinishedConversationId = unfinished;

  await makeNewActive(page, "h121f-verify-new-chat");
  await reloadToOffer(page);
  record.opening = await page.evaluate(() => {
    const offer = document.querySelector('[data-testid="previous-work-restore"]');
    return {
      text: document.querySelector('[data-testid="previous-work-opening"]')?.textContent?.trim(),
      provider: offer?.getAttribute("data-opening-provider"),
      model: offer?.getAttribute("data-opening-model"),
      state: offer?.getAttribute("data-opening-state"),
    };
  });
  log("opening", JSON.stringify(record.opening));

  /* ---- responsive measurements: offer visible, composer, sign-in, her ---- */
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(1200);
  await shoot(page, shots, "h1.21f-ui-03-desktop-1440-offer");

  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(1200);
  await shoot(page, shots, "h1.21f-ui-04-narrow-desktop-1024-offer");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1400);
  await shoot(page, shots, "h1.21f-ui-05-mobile-390-offer");

  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(1400);
  await shoot(page, shots, "h1.21f-ui-06-mobile-375-offer");

  /* ---- Yes: restore, then a real model continuation ---- */
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(1200);
  const beforeYes = await measure(page);
  const yesStarted = Date.now();
  await page.locator('[data-testid="previous-work-restore-yes"]').click();
  await page.waitForFunction(
    ({ id }) => {
      const raw = localStorage.getItem("lelu.persistence.multichat.workspace.v1");
      const parsed = JSON.parse(raw ?? "null");
      const payload = parsed?.payload ?? parsed;
      const conversation = payload.conversations.find((c: { id: string }) => c.id === id);
      return Boolean(payload.activeId === id && conversation?.messages.some((m: { id: string }) => m.id.startsWith("h121f-cont-")));
    },
    { id: unfinished as string },
    { timeout: 150_000 },
  );
  await page.waitForTimeout(1200);
  const afterYes = await measure(page);
  shotYes: {
    await page.screenshot({ path: `${OUT}/h1.21f-ui-07-after-yes-continuation.png` });
  }
  const continued = await readState(page);
  record.yes = {
    latencyMs: Date.now() - yesStarted,
    avatarBefore: beforeYes.avatar,
    avatarAfter: afterYes.avatar,
    avatarMoved: Boolean(beforeYes.avatar && afterYes.avatar && (beforeYes.avatar.left !== afterYes.avatar.left || beforeYes.avatar.top !== afterYes.avatar.top)),
    offerGone: afterYes.offer === null,
    activeId: (continued.workspace as { payload?: { activeId?: string } })?.payload?.activeId,
    messages: ((continued.workspace as { payload?: { conversations?: Array<{ id: string; messages: Array<{ id: string; role: string; text: string; provider?: string }> }> } })?.payload?.conversations ?? [])
      .find((c) => c.id === unfinished)
      ?.messages.map((m) => ({ id: m.id, role: m.role, text: m.text, provider: m.provider ?? null })),
    evidence: (continued.evidence as unknown[]).slice(-2),
  };
  log("yes", JSON.stringify(record.yes));

  /* ---- No: dismissal only, work intact, no repeat after a restart ---- */
  const second = await page.evaluate(() => {
    const raw = localStorage.getItem("lelu.persistence.multichat.workspace.v1");
    const parsed = JSON.parse(raw ?? "null");
    const payload = parsed.payload ?? parsed;
    const conversation = payload.conversations.find((c: { messages: unknown[] }) => c.messages.length > 0);
    return { id: conversation.id as string, before: conversation.messages.length as number };
  });
  await page.evaluate(
    ({ ledgerKey, conversationId }) => {
      const raw = localStorage.getItem(ledgerKey);
      const ledger = raw ? JSON.parse(raw) : { version: 1, items: [], active: {}, dismissed: {} };
      const now = Date.now();
      ledger.items = [
        ...(ledger.items ?? []),
        { id: `verify-no-${now}`, kind: "objective", text: "check the desktop input size", status: "open", conversationId, createdAt: now, updatedAt: now, deferred: false },
      ];
      localStorage.setItem(ledgerKey, JSON.stringify(ledger));
    },
    { ledgerKey: LEDGER_KEY, conversationId: second.id },
  );
  await makeNewActive(page, "h121f-verify-no-chat", "New chat · decline");
  await reloadToOffer(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(1200);
  await shoot(page, shots, "h1.21f-ui-08-second-offer-before-no");
  const beforeNo = await measure(page);
  await page.locator('[data-testid="previous-work-dismiss"]').click();
  await page.waitForTimeout(1200);
  const afterNo = await measure(page);
  await page.screenshot({ path: `${OUT}/h1.21f-ui-09-after-no.png` });
  const noState = await readState(page);
  record.no = {
    offerGone: afterNo.offer === null,
    avatarBefore: beforeNo.avatar,
    avatarAfter: afterNo.avatar,
    conversationId: second.id,
    messagesBefore: second.before,
    messagesAfter: ((noState.workspace as { payload?: { conversations?: Array<{ id: string; messages: unknown[] }> } })?.payload?.conversations ?? []).find((c) => c.id === second.id)?.messages.length,
    dismissed: (noState.ledger as { dismissed?: Record<string, number> })?.dismissed,
  };
  log("no", JSON.stringify(record.no));

  await page.reload({ waitUntil: "commit", timeout: 120_000 });
  await page.waitForSelector("textarea[aria-label='Message LÉLU']", { timeout: 180_000 });
  await page.waitForTimeout(2500);
  const afterRestart = await measure(page);
  record.no.afterRestartOffer = afterRestart.offer !== null;
  record.no.afterRestartMessages = ((await readState(page)).workspace as { payload?: { conversations?: Array<{ id: string; messages: unknown[] }> } })?.payload?.conversations?.find((c) => c.id === second.id)?.messages.length;
  log("no-restart", JSON.stringify(record.no));

  record.shots = shots;
  record.errors = errors.slice(0, 40);
  record.finishedAt = new Date().toISOString();
  writeFileSync(`${OUT}/h1.21f-ui-verification.json`, JSON.stringify(record, null, 2));
  await browser.close();
  log("done", `${OUT}/h1.21f-ui-verification.json`);
}

main().catch((error) => {
  console.error("H1.21F UI verification failed:", error);
  process.exit(1);
});
