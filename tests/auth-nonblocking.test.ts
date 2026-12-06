/**
 * ==========================================================
 * H1.22 — THE ACCOUNT QUESTION MUST NOT BE A WALL
 *
 * Contract tests over the real sign-in surfaces. They assert
 * the properties that make the difference between "asked" and
 * "blocked", because each of them was lost once already:
 *
 *   · the answer is remembered (it was lost in a rewrite, and
 *     the question came back every session);
 *   · the card is not a backdrop over the workspace;
 *   · the FORM is not on screen until the person asks for it;
 *   · Settings can open the question whenever they choose;
 *   · an account-dependent action asks at the point of need.
 *
 * No DOM is involved: the app is React with no test renderer in
 * this repository, so these read the real source, exactly like
 * tests/supabase-config.test.ts does.
 * ==========================================================
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const read = (path: string): string => readFileSync(path, "utf8");

const GATE = "src/app/scene/genesis/LeluSignInGate.tsx";
const INTENT = "src/app/scene/genesis/authIntent.ts";
const SETTINGS = "src/app/scene/genesis/GenesisSettingsPanel.tsx";
const HOME = "src/app/scene/genesis/home/CosmosHome.tsx";
const MEMORY = "src/app/scene/genesis/GenesisMemoryPanel.tsx";
const PROJECTS = "src/app/scene/genesis/GenesisProjectsPanel.tsx";
const TERMINAL = "src/app/scene/genesis/home/RetroTerminal.tsx";

describe("the answer is remembered", () => {
  it("persists the dismissal through the project's own offline store", () => {
    const intent = read(INTENT);
    assert.match(intent, /lelu\.auth\.skipped/, "the choice must persist, or it nags");
    assert.match(intent, /KvStore/, "no second storage layer");
    assert.match(intent, /dismiss\(\)/, "a dismissal is a first-class action");
    assert.match(intent, /dismissedThisSession/, "a remount must not undo it before storage answers");
  });

  it("a remembered 'not now' renders nothing at all", () => {
    const gate = read(GATE);
    assert.match(gate, /intent\.dismissed/, "the card must consult the remembered answer");
    assert.match(gate, /if \(quiet\) return null/, "a declined question must not come back on its own");
  });
});

describe("the card does not block", () => {
  it("is a positioned card, not a full-screen backdrop", () => {
    // Comments in the file discuss the old backdrop by name; the assertion is
    // about code, so strip them before looking.
    const gate = read(GATE)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    assert.ok(!/inset:\s*0/.test(gate), "an inset-0 layer swallows presses meant for the workspace");
    assert.match(gate, /pointerEvents: "none"/, "the wrapper passes presses through");
    assert.match(gate, /pointerEvents: "auto"/, "the card itself still receives them");
  });

  it("shows the form only after the person asks", () => {
    const gate = read(GATE);
    assert.match(gate, /const \[formOpen, setFormOpen\] = useState\(false\)/);
    assert.match(gate, /data-lelu-auth-open/, "there must be a control that opens it");
    assert.match(gate, /Continue without an account/, "and a control that closes it for good");
  });
});

describe("every way in", () => {
  it("Settings can open the sign-in card", () => {
    assert.match(read(SETTINGS), /AccountIntent\.getInstance\(\)\.open\(\)/);
  });

  it("the home's cloud badge asks at the point of need", () => {
    const home = read(HOME);
    assert.match(home, /AccountIntent\.getInstance\(\)\.request\(/);
    assert.match(home, /Cloud sync is off/);
  });

  it("the memory surface says what an account buys", () => {
    const memory = read(MEMORY);
    assert.match(memory, /data-lelu-memory-account/);
    assert.match(memory, /on this device only/);
  });

  it("the terminal's cloud badge asks at the point of need too", () => {
    // The home and the terminal are two skins of the same session: the same
    // press must produce the same question. This one was left calling
    // `open("settings")` alone, which sends a signed-out person to a panel
    // without ever telling them the question was theirs to answer.
    const terminal = read(TERMINAL);
    assert.match(terminal, /AccountIntent\.getInstance\(\)\.request\(/);
    assert.match(terminal, /Cloud sync is off/);
  });

  it("the project workflow says what an account buys, on a mounted surface", () => {
    // `GenesisStudioPanel` is not mounted anywhere in the app, so a prompt
    // there would be a prompt nobody can reach. The project surface a person
    // actually opens is `GenesisProjectsPanel`, wired through `projects` in
    // GenesisInterface — the assertion is on that one.
    const panel = read(PROJECTS);
    assert.match(panel, /data-lelu-project-account/);
    assert.match(panel, /AccountIntent\.getInstance\(\)\.request\(/);
    assert.match(panel, /on this device only/);
  });

  it("the prompt lives on surfaces the app actually mounts", () => {
    const ui = read("src/app/scene/genesis/GenesisInterface.tsx");
    assert.match(ui, /GenesisProjectsPanel/, "the projects panel must be mounted");
    assert.match(ui, /<LeluSignInGate \/>/, "and so must the card itself");
  });
});
