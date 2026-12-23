/**
 * Backup round trip, phase 1: build real state through the app UI, capture
 * the moment of the backup, then export a backup from Settings.
 * Uses a persistent Chromium profile so phase 2 sees the same device state.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";

const BASE = "http://127.0.0.1:4173/";
const OUT = "docs/missions/h1-59/evidence/self-engineering-2026-12-22";
const PROFILE = "/tmp/lelu-backup-profile";
mkdirSync(OUT, { recursive: true });
rmSync(PROFILE, { recursive: true, force: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const out = { steps: [], errors: [] };
const LAUNCH = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  acceptDownloads: true,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info"],
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
};
let ctx = await chromium.launchPersistentContext(PROFILE, LAUNCH);
let page = ctx.pages()[0] ?? (await ctx.newPage());
async function attach(p) {
  page = p;
  page.on("pageerror", (e) => out.errors.push(String(e)));
}
await attach(page);
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6500);
async function openFresh() {
  await ctx.close().catch(() => {});
  ctx = await chromium.launchPersistentContext(PROFILE, LAUNCH);
  const fresh = ctx.pages()[0] ?? (await ctx.newPage());
  await attach(fresh);
  await fresh.goto(BASE, { waitUntil: "domcontentloaded" });
  await fresh.waitForTimeout(6500);
}

const readState = () =>
  page.evaluate(async () => {
    const local = {};
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith("lelu.")) local[k] = localStorage.getItem(k);
    }
    const memories = await new Promise((resolve) => {
      const req = indexedDB.open("lelu-memory", 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains("memories")) req.result.createObjectStore("memories", { keyPath: "id" });
      };
      req.onerror = () => resolve({ error: String(req.error) });
      req.onsuccess = () => {
        const db = req.result;
        try {
          const tx = db.transaction("memories", "readonly");
          const all = tx.objectStore("memories").getAll();
          all.onsuccess = () => {
            resolve(all.result ?? []);
            db.close();
          };
          all.onerror = () => {
            resolve({ error: String(all.error) });
            db.close();
          };
        } catch (e) {
          resolve({ error: String(e) });
          db.close();
        }
      };
    });
    return { local, memories };
  });

async function esc() {
  for (let i = 0; i < 2; i++) await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(250);
}
async function closeWindows() {
  await esc();
  for (let i = 0; i < 4; i += 1) {
    const close = page.locator('button[aria-label="Close window"]:visible').first();
    if (await close.count()) {
      await close.click({ force: true }).catch(() => {});
      await page.waitForTimeout(550);
      continue;
    }
    const min = page.locator('button[aria-label="Minimize Genesis"]:visible').first();
    if (await min.count()) {
      await min.click({ force: true }).catch(() => {});
      await page.waitForTimeout(550);
      continue;
    }
    break;
  }
  const collapse = page.locator('button[aria-label="Collapse creative objects"]:visible').first();
  if (await collapse.count()) {
    await collapse.click({ force: true }).catch(() => {});
    await page.waitForTimeout(500);
  }
}
async function radial(top, child) {
  let orb = null;
  for (let i = 0; i < 5; i += 1) {
    const close = page.locator('button[aria-label^="Close "]:visible').first();
    if (await close.count()) { await close.click({ force: true }).catch(() => {}); await page.waitForTimeout(700); continue; }
    const enh = page.locator('button[aria-label^="Environments"]:visible').first();
    if (await enh.count()) { orb = enh; break; }
    const core = page.locator('button[data-testid="lsn-orb"]:visible').first();
    if (await core.count()) { orb = core; break; }
    const min = page.locator('button[aria-label="Minimize Genesis"]:visible').first();
    if (await min.count()) { await min.click({ force: true }).catch(() => {}); await page.waitForTimeout(550); continue; }
    const back = page.locator('button[aria-label="Return to the core"]:visible').first();
    if (await back.count()) { await back.click({ force: true }).catch(() => {}); await page.waitForTimeout(1500); continue; }
    break;
  }
  if (!orb) return { ok: false, why: "no orb", labels: await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => b.getAttribute("aria-label")).filter(Boolean).slice(0, 25)) };
  await orb.click({ force: true });
  await page.waitForTimeout(900);
  let item = page.locator(`[data-lelu-radial-menu] button[aria-label="${top}"]:visible`).first();
  if (!(await item.count())) item = page.locator(`[data-lelu-radial-menu] button[aria-label^="${top}"]:visible`).first();
  if (!(await item.count())) return { ok: false, why: `no radial ${top}` };
  await item.click({ force: true });
  await page.waitForTimeout(850);
  if (child) {
    let sub = page.locator(`[data-lelu-radial-menu] button[aria-label="${child}"]:visible`).first();
    if (!(await sub.count())) sub = page.locator(`[data-lelu-radial-menu] button[aria-label^="${child}"]:visible`).first();
    for (let i = 0; i < 10 && !(await sub.count()); i += 1) {
      await page.waitForTimeout(300);
      sub = page.locator(`[data-lelu-radial-menu] button[aria-label="${child}"]:visible`).first();
      if (!(await sub.count())) sub = page.locator(`[data-lelu-radial-menu] button[aria-label^="${child}"]:visible`).first();
    }
    if (!(await sub.count())) {
      await page.screenshot({ path: `${OUT}/phase1-radial-fail.png` });
      return { ok: false, why: `no radial child ${child}`, radial: await page.evaluate(() => [...document.querySelectorAll("[data-lelu-radial-menu] button")].map((b) => b.getAttribute("aria-label") || b.innerText.trim().slice(0, 20)).filter(Boolean)) };
    }
    await sub.click({ force: true });
    await page.waitForTimeout(1600);
  }
  return { ok: true };
}
async function ensureCoreChat() {
  let ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  if (await ta.count()) return true;
  await radial("Cosmos", null);
  await page.waitForTimeout(1800);
  ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  return (await ta.count()) > 0;
}

// ---------- 0. Initial ----------
const initial = await readState();
out.steps.push({ step: "initial", keys: Object.keys(initial.local).length, memories: initial.memories.length });
log("initial", out.steps[0]);

// ---------- 1. Base creative object (Chair) on the landing CoreChat ----------
await page.locator('button[aria-label="Chat controls"]:visible').first().click({ force: true });
await page.waitForTimeout(900);
await page.locator('button[data-open="creative"]:visible').first().click({ force: true });
await page.waitForTimeout(2500);
const dockActions = await page.evaluate(() => [...document.querySelectorAll("[data-lelu-action]")].map((b) => b.getAttribute("data-lelu-action")));
await page.evaluate(() => document.querySelectorAll('[data-lelu-action="build-chair"]').forEach((b) => b.click()));
await page.waitForTimeout(4500);
const creativeBase = await page.evaluate(() => {
  const raw = localStorage.getItem("lelu.creative.objects.v1");
  const parsed = raw ? JSON.parse(raw) : null;
  const objects = (parsed?.objects ?? []).map((o) => ({ id: o.id, name: o.name, parts: o.parts?.length, location: o.location }));
  return { keyPresent: !!raw, objects };
});
out.steps.push({ step: "creative-base", dockActions: dockActions.slice(0, 8), ...creativeBase });
log("creative-base", JSON.stringify(creativeBase).slice(0, 220));
await page.screenshot({ path: `${OUT}/backup-0-creative-base.png` });

// ---------- 2. Base chat message ----------
const inChat = await ensureCoreChat();
log("in chat:", inChat, "textarea count:", await page.locator('textarea[aria-label="Message LÉLU"]:visible').count());
if (inChat) {
  const ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  await ta.click({ force: true });
  await ta.fill("BACKUP-BASE-CHAT-4471");
  await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
  await page.waitForFunction(() => (document.body.innerText || "").includes("BACKUP-BASE-CHAT-4471"), { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(5000);
}
out.steps.push({ step: "chat-base", inChat, contains: (await page.locator("body").innerText()).includes("BACKUP-BASE-CHAT-4471") });
log("chat-base", out.steps.at(-1));
await page.screenshot({ path: `${OUT}/backup-1-chat-base.png` });

// The chat view hides the radial dial; a normal page load brings back the landing core.
await openFresh();

// ---------- 3. Base project ----------
const rWork = await radial("Work", "Workspace");
await page.waitForTimeout(2500);
let projectBase = { radial: rWork, found: false };
if (await page.getByText(/Create project/i).first().count()) {
  const inp = page.locator('input[placeholder="Project name"], input[type=text]:visible').first();
  await inp.fill("BACKUP-PROJ-BASE-11").catch(() => {});
  await page.waitForTimeout(400);
  await page.getByText(/Create project/i).first().click({ force: true });
  await page.waitForTimeout(2800);
  const projectsRaw = await page.evaluate(() => localStorage.getItem("lelu.projects.v1") || "");
  projectBase.found = projectsRaw.includes("BACKUP-PROJ-BASE-11");
  projectBase.projects = await page.evaluate(() => JSON.parse(localStorage.getItem("lelu.projects.v1") || "[]").map((p) => ({ id: p.id, name: p.name })));
}
out.steps.push({ step: "project-base", ...projectBase });
log("project-base", JSON.stringify(projectBase).slice(0, 260));
await page.screenshot({ path: `${OUT}/backup-2-project-base.png` });

// ---------- 4. State at the moment of the backup ----------
const s1 = await readState();
const creativeParsed = JSON.parse(s1.local["lelu.creative.objects.v1"] || "null");
out.before = {
  keys: Object.keys(s1.local).length,
  memories: s1.memories.length,
  memoryIds: s1.memories.map((m) => m.id),
  chatHasBase: (s1.local["lelu.persistence.multichat.workspace.v1"] ?? "").includes("BACKUP-BASE-CHAT-4471"),
  projectHasBase: (s1.local["lelu.projects.v1"] ?? "").includes("BACKUP-PROJ-BASE-11"),
  creativeIds: (creativeParsed?.objects ?? []).map((o) => ({ id: o.id, name: o.name, location: o.location })),
};
log("before backup", JSON.stringify(out.before).slice(0, 300));
writeFileSync(`${OUT}/backup-state-before.json`, JSON.stringify({ local: s1.local, memories: s1.memories }, null, 1));

// ---------- 5. Settings -> Export backup ----------
const rSet = await radial("Settings", "Settings");
const settingsOpen = (await page.locator("[data-settings-section]").count()) > 0;
const dataNav = page.getByRole("button", { name: /^\s*Data\s*$/i }).first();
if (settingsOpen && (await dataNav.isVisible().catch(() => false))) {
  await dataNav.click({ force: true });
  await page.waitForTimeout(600);
}
out.steps.push({ step: "settings", radial: rSet, open: settingsOpen });
log("settings", rSet, settingsOpen);
await page.screenshot({ path: `${OUT}/backup-3-settings-data.png` });

const backupPath = `${OUT}/backup-export.json`;
if (await page.locator("button:has-text('Export backup')").count()) {
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 15000 }),
    page.locator("button:has-text('Export backup')").first().click({ force: true }),
  ]);
  await download.saveAs(backupPath);
  const exported = JSON.parse(readFileSync(backupPath, "utf8"));
  out.backup = {
    format: exported.format,
    version: exported.version,
    createdAt: exported.createdAt,
    counts: exported.counts,
    checksum: exported.checksum,
    localKeys: Object.keys(exported.local).length,
    memories: exported.memories.length,
    memoryIds: exported.memories.map((m) => m.id),
    hasBaseChat: (exported.local["lelu.persistence.multichat.workspace.v1"] ?? "").includes("BACKUP-BASE-CHAT-4471"),
    hasBaseProject: (exported.local["lelu.projects.v1"] ?? "").includes("BACKUP-PROJ-BASE-11"),
    hasBaseCreative: (exported.local["lelu.creative.objects.v1"] ?? "").includes("Oak side chair"),
  };
  out.steps.push({ step: "backup-made", status: await page.locator("[data-lelu-backup-status]").innerText().catch(() => null) });
  log("backup made", out.backup.counts, out.backup.checksum);
} else {
  out.steps.push({ step: "backup-made", error: "no export button" });
  log("NO EXPORT BUTTON");
}
await page.screenshot({ path: `${OUT}/backup-4-exported.png` });
writeFileSync(`${OUT}/backup-phase1.json`, JSON.stringify(out, null, 2));
log("PHASE1 DONE");
await ctx.close();
