/**
 * H1.21G repair — WP05 signed-in-state live click, at a real 1440x900.
 *
 * This drives the real interface in Chromium: her panel, a real mouse click on
 * "Yes, Restore", a page reload, and a second restore. It reads the stored
 * conversation state (localStorage) between every step and writes it as JSON
 * next to the screenshots.
 *
 * It does not fabricate a session. It reports the session the app itself has:
 * whether the sign-in card is on screen, and whether a Supabase auth token
 * exists in local storage (key names only, never values).
 *
 * Run:
 *   npx tsx docs/missions/h1.21g/repair/wp05-signed-click.mjs
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const HERE = "docs/missions/h1.21g/repair";
const URL_APP = process.argv[2] ?? "http://127.0.0.1:3000/";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});

const report = { url: URL_APP, at: new Date().toISOString(), steps: [], errors };
const shot = async (name) => {
  await page.screenshot({ path: `${HERE}/${name}.png`, fullPage: false });
  report.steps.push({ name, at: new Date().toISOString() });
  return `${HERE}/${name}.png`;
};
const measure = () =>
  page.evaluate(() => {
    const rect = (element) => {
      if (!element) return null;
      const r = element.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return null;
      return {
        left: Math.round(r.left),
        top: Math.round(r.top),
        right: Math.round(r.right),
        bottom: Math.round(r.bottom),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    };
    const panel = document.querySelector('[data-testid="previous-work-restore"]');
    const signin = document.querySelector("[data-lelu-signin]");
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      panel: rect(panel),
      panelText: panel ? (panel.textContent ?? "").slice(0, 600) : null,
      panelFits:
        panel === null
          ? null
          : (() => {
              const r = panel.getBoundingClientRect();
              return r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight;
            })(),
      signinCard: rect(signin),
      buttons: panel
        ? [...panel.querySelectorAll("button")].map((button) => ({
            label: (button.textContent ?? "").trim(),
            rect: rect(button),
            disabled: button.disabled,
            clipped: button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1,
          }))
        : [],
      horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });

/** What the app itself says about the session. Key names only. */
const sessionState = () =>
  page.evaluate(() => {
    const keys = Object.keys(localStorage);
    return {
      signinCardOnScreen: document.querySelector("[data-lelu-signin]") !== null,
      supabaseTokenKeys: keys.filter((key) => /^sb-.*-auth-token$/.test(key)),
      storageKeyCount: keys.length,
    };
  });

/**
 * The stored conversation record, read two ways:
 *   live — what the running MultiChatStore holds (what the interface shows);
 *   raw  — the bytes in localStorage, which is what a reload must read back.
 * The snapshot is an envelope (`{ schema, version, payload }`), so the payload
 * is unwrapped before the conversations are listed. Never assumes a shape.
 */
const storedState = () =>
  page.evaluate(async () => {
    const { default: MultiChatStore } = await import("/src/core/multichat/MultiChatStore.ts");
    const store = MultiChatStore.getInstance();
    const project = (conversation) => ({
      id: conversation.id,
      title: conversation.title,
      messages: (conversation.messages ?? []).map((message) => ({
        id: message.id,
        role: message.role,
        provider: message.provider ?? null,
        text: message.text,
      })),
      continuationIds: (conversation.messages ?? [])
        .filter((message) => typeof message.id === "string" && message.id.startsWith("h121f-cont-"))
        .map((message) => message.id),
    });

    const snapshotKey = "lelu.persistence.multichat.workspace.v1";
    const journalKey = "lelu.persistence.multichat.journal.v1";
    const parse = (raw) => {
      if (!raw) return null;
      try {
        return JSON.parse(raw);
      } catch {
        return { unparsable: true };
      }
    };
    const envelope = parse(localStorage.getItem(snapshotKey));
    const payload = envelope?.payload ?? envelope;
    const rawConversations = Array.isArray(payload?.conversations) ? payload.conversations : [];
    const journal = parse(localStorage.getItem(journalKey));
    const journalPayload = journal?.payload ?? journal;
    const ledger = parse(localStorage.getItem("lelu.persistence.h1.21e.continuity.v1"));

    return {
      live: {
        activeId: store.getActiveId(),
        conversations: store.listAll().map(project),
      },
      raw: {
        key: snapshotKey,
        present: Boolean(envelope),
        envelopeKeys: envelope && typeof envelope === "object" ? Object.keys(envelope) : [],
        revision: envelope?.revision ?? null,
        activeId: payload?.activeId ?? null,
        conversations: rawConversations.map(project),
      },
      journal: {
        present: Boolean(journal),
        entries: Array.isArray(journalPayload?.entries) ? journalPayload.entries.length : null,
      },
      ledger: ledger ? { keys: Object.keys(ledger) } : null,
      evidence: (window.__H121F_EVIDENCE__ ?? []).map((call) => ({
        purpose: call.purpose,
        conversationId: call.conversationId,
        provider: call.provider,
        ok: call.ok,
        at: call.at,
      })),
    };
  });

const writeJson = (name, value) => {
  writeFileSync(`${HERE}/${name}.json`, JSON.stringify(value, null, 2));
};

/** Wait until a conversation holds `expected` messages, or time out honestly. */
const waitForMessages = async (conversationId, expected, timeoutMs) => {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const counts = await page.evaluate(async (id) => {
      const { default: MultiChatStore } = await import("/src/core/multichat/MultiChatStore.ts");
      return MultiChatStore.getInstance().get(id)?.messages.length ?? 0;
    }, conversationId);
    if (counts >= expected) return { reached: true, waitedMs: Date.now() - started, count: counts };
    await page.waitForTimeout(500);
  }
  const count = await page.evaluate(async (id) => {
    const { default: MultiChatStore } = await import("/src/core/multichat/MultiChatStore.ts");
    return MultiChatStore.getInstance().get(id)?.messages.length ?? 0;
  }, conversationId);
  return { reached: false, waitedMs: Date.now() - started, count };
};

await page.goto(URL_APP, { waitUntil: "domcontentloaded", timeout: 60_000 });
await page.waitForTimeout(8_000);
report.session = await sessionState();
await shot("wp05-00-app-before-click");

/* Seed one real unfinished conversation, then stand on a different one. */
report.seeded = await page.evaluate(async () => {
  const { default: MultiChatStore } = await import("/src/core/multichat/MultiChatStore.ts");
  const { default: ContinuityLedger } = await import("/src/core/conversation/ContinuityLedger.ts");
  const store = MultiChatStore.getInstance();
  const ledger = ContinuityLedger.getInstance();
  const work = store.create("Greenhouse calibration");
  const text = "We still need to recalibrate the greenhouse humidity sensor; it reads twelve percent too high.";
  store.addMessage(work.id, { id: `u-${Date.now()}`, role: "user", text, timestamp: Date.now(), source: "local" });
  ledger.observeUserTurn({ prompt: text, conversationId: work.id });
  const other = store.create("Bakery logo proof");
  const wanted = new Set([work.id, other.id]);
  const remove = () => {
    for (const conversation of store.listAll()) {
      if (!wanted.has(conversation.id)) store.remove(conversation.id);
    }
  };
  remove();
  return { workId: work.id, otherId: other.id, active: store.getActiveId(), open: ledger.open(work.id).map((item) => item.text) };
});

await page.reload({ waitUntil: "domcontentloaded" });
let panelAppeared = false;
try {
  await page.waitForSelector('[data-testid="previous-work-restore"]', { timeout: 90_000 });
  panelAppeared = true;
} catch {
  panelAppeared = false;
}
report.panelAppeared = panelAppeared;
await page.waitForTimeout(2_500);

report.beforeClick = await measure();
report.stateBefore = await storedState();
writeJson("wp05-state-before-click", report.stateBefore);
await shot("wp05-01-before-click");

/** Record what the panel itself reported when it continued. */
const listenContinued = () =>
  page.evaluate(() => {
    window.__H121G_CONTINUED__ = [];
    window.addEventListener("lelu-previous-work-continued", (event) => {
      window.__H121G_CONTINUED__.push(event.detail);
    });
  });
const continuedEvents = () =>
  page.evaluate(() => (window.__H121G_CONTINUED__ ?? []).map((detail) => ({
    conversationId: detail?.conversationId ?? null,
    ok: detail?.ok ?? null,
    alreadyPresent: detail?.alreadyPresent ?? null,
    messageId: detail?.messageId ?? null,
    provider: detail?.provider ?? null,
    text: detail?.text ?? null,
    problems: detail?.problems ?? null,
  })));

await listenContinued();

let clicked = null;
if (panelAppeared) {
  /* A real mouse press at the centre of the real button. Record what was on
     top of that point, so a blocked press is reported, not hidden. */
  const target = await page
    .evaluate(() => {
      const button = document.querySelector('[data-testid="previous-work-restore-yes"]');
      if (!button) return null;
      const r = button.getBoundingClientRect();
      const x = Math.round(r.left + r.width / 2);
      const y = Math.round(r.top + r.height / 2);
      const top = document.elementFromPoint(x, y);
      return {
        x,
        y,
        label: (button.textContent ?? "").trim(),
        topElement: top ? `${top.tagName.toLowerCase()}${top.getAttribute("data-testid") ? `[data-testid=${top.getAttribute("data-testid")}]` : ""}` : null,
        topIsButton: top === button || Boolean(top && button.contains(top)),
      };
    })
    .catch(() => null);
  report.pressTarget = target;
  if (target) {
    await page.mouse.click(target.x, target.y);
    clicked = target.topIsButton;
  }
}
report.clickedThrough = clicked;
report.afterClickWait = await waitForMessages(report.seeded.workId, 2, 30_000);
report.firstContinuationEvents = await continuedEvents();
await page.waitForTimeout(8_000);

report.afterClick = await measure();
report.stateAfterClick = await storedState();
writeJson("wp05-state-after-click", report.stateAfterClick);
await shot("wp05-02-after-click");

/* Reload: the conversation and the continuation must survive it, once. */
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(9_000);
report.afterReload = await measure();
report.stateAfterReload = await storedState();
writeJson("wp05-state-after-reload", report.stateAfterReload);
await shot("wp05-03-after-reload");

/* A second restore, through the panel again.
   The offer is only made for a conversation that is NOT the active one, so
   stand on the other conversation first. After a reload the panel must offer
   the very same work again; pressing "Yes, Restore" a second time must add
   nothing. If the panel is not offered, the same runtime entry point the
   panel calls is used instead, and that is recorded as not-a-click. */
report.secondPrep = await page.evaluate(async (otherId) => {
  const { default: MultiChatStore } = await import("/src/core/multichat/MultiChatStore.ts");
  const store = MultiChatStore.getInstance();
  store.switchActive(otherId);
  return { active: store.getActiveId() };
}, report.seeded.otherId);
await page.reload({ waitUntil: "domcontentloaded" });

let secondPath = "panel-click";
let panelAgain = false;
try {
  await page.waitForSelector('[data-testid="previous-work-restore"]', { timeout: 60_000 });
  panelAgain = true;
} catch {
  panelAgain = false;
}
report.panelOfferedAgain = panelAgain;
await page.waitForTimeout(2_500);
if (panelAgain) {
  report.secondOffer = await measure();
  await shot("wp05-04-second-offer-1440x900");
  await listenContinued();
  const target = await page
    .evaluate(() => {
      const button = document.querySelector('[data-testid="previous-work-restore-yes"]');
      if (!button) return null;
      const r = button.getBoundingClientRect();
      const x = Math.round(r.left + r.width / 2);
      const y = Math.round(r.top + r.height / 2);
      const top = document.elementFromPoint(x, y);
      return { x, y, topIsButton: top === button || Boolean(top && button.contains(top)) };
    })
    .catch(() => null);
  report.secondPressTarget = target;
  if (target) await page.mouse.click(target.x, target.y);
} else {
  secondPath = "runtime-call";
  report.secondRestore = await page.evaluate(async (workId) => {
    const { default: MultiChatStore } = await import("/src/core/multichat/MultiChatStore.ts");
    const { default: ContinuationRuntime } = await import("/src/app/scene/genesis/conversation/ContinuationRuntime.ts");
    const store = MultiChatStore.getInstance();
    const runtime = ContinuationRuntime.getInstance();
    const before = store.get(workId)?.messages.length ?? 0;
    const result = await runtime.continueAfterRestore(workId);
    return {
      before,
      after: store.get(workId)?.messages.length ?? 0,
      alreadyPresent: result.alreadyPresent,
      messageId: result.messageId,
      provider: result.provider,
      text: result.text,
      problems: result.problems,
    };
  }, report.seeded.workId);
}
report.secondRestorePath = secondPath;
await page.waitForTimeout(10_000);
report.secondContinuationEvents = await continuedEvents();

report.afterSecondRestore = await measure();
report.stateAfterSecondRestore = await storedState();
writeJson("wp05-state-after-second-restore", report.stateAfterSecondRestore);
await shot("wp05-05-after-second-restore");

report.final = await measure();
report.sessionEnd = await sessionState();
report.errors = errors.slice(0, 30);
writeJson("wp05-1440x900", report);
console.log(
  JSON.stringify(
    {
      session: report.session,
      panelAppeared,
      viewport: report.beforeClick.viewport,
      panel: report.beforeClick.panel,
      panelFits: report.beforeClick.panelFits,
      pressTarget: report.pressTarget,
      clickedThrough: report.clickedThrough,
      counts: {
        before: report.stateBefore.live.conversations.map((c) => [c.id, c.messages.length]),
        afterClick: report.stateAfterClick.live.conversations.map((c) => [c.id, c.messages.length]),
        afterReload: report.stateAfterReload.live.conversations.map((c) => [c.id, c.messages.length]),
        afterSecondRestore: report.stateAfterSecondRestore.live.conversations.map((c) => [c.id, c.messages.length]),
      },
      rawAfterClick: report.stateAfterClick.raw.conversations.map((c) => [c.id, c.continuationIds]),
      rawAfterReload: report.stateAfterReload.raw.conversations.map((c) => [c.id, c.continuationIds]),
      journal: { afterClick: report.stateAfterClick.journal, afterReload: report.stateAfterReload.journal },
      afterClickWait: report.afterClickWait,
      continuations: report.stateAfterSecondRestore.live.conversations.map((c) => [c.id, c.continuationIds]),
      secondRestorePath: report.secondRestorePath,
      panelOfferedAgain: report.panelOfferedAgain,
      secondPressTarget: report.secondPressTarget ?? null,
      firstContinuationEvents: report.firstContinuationEvents ?? null,
      secondContinuationEvents: report.secondContinuationEvents ?? null,
      secondRestore: report.secondRestore ?? null,
      rawAfterSecondRestore: report.stateAfterSecondRestore.raw.conversations.map((c) => [c.id, c.continuationIds]),
      errors: report.errors.slice(0, 5),
    },
    null,
    2,
  ),
);
await browser.close();
