/**
 * ==========================================================
 * LÉLU — DIRECT RESOLVER (tools without a model)
 *
 * Runs a compiled tool plan (creative/kit/DirectCompiler) through
 * the real dispatcher. Two entry points in AIRouter:
 *
 *   1. explicit commands ("/scene forest", "/film tides") — always,
 *      whatever the providers' state;
 *   2. natural-language creative/data requests — only when NO model
 *      provider can answer (none available, or the chain failed and
 *      returned the offline notice). The work is then done anyway
 *      and the reply says plainly that no model was used.
 *
 * Every step is a real dispatchToolCall: same AutonomyGate, same
 * events, same chat cards as a model's tool call. Nothing here
 * calls a model, so nothing here can be billed.
 * ==========================================================
 */

import type { AIResponse } from "../../providers/AIProvider";
import type RouterContext from "./RouterContext";
import type { BrainResult } from "./RouterResults";
import { compileDirect, DIRECT_COMMANDS, type DirectPlan } from "../creative/kit/DirectCompiler";
import CreativeObjects from "../couture/objects";
import { resolveCreativeReferent } from "../couture/continuity";

import { parseWorkspaceCommand } from "../interface/WorkspaceSteward";
import { widgetPlan } from "../widgets/commands";
import { scrollWish } from "../interface/SmartScroll";
import CosmosObjectStore from "../cosmos/objects/CosmosObjectStore";

/**
 * "Tile my windows", "put the browser beside the chat", "make this
 * cinematic", "turn this into a research board": organising LÉLU's own
 * environment is deterministic, so it is always executed here, through the
 * real workspace.* tools, and never sent to a model. Explicit by design.
 */
export function workspacePlan(prompt: string): DirectPlan | null {
  const command = parseWorkspaceCommand(prompt);
  if (!command) return null;
  const steps: DirectPlan["steps"] = [];
  if (command.mode || command.open?.length) {
    steps.push({ tool: "workspace.arrange", args: { layout: command.mode ?? "auto", modules: command.open ?? [] }, label: command.summary });
  }
  if (command.transform) steps.push({ tool: "workspace.transform", args: { to: command.transform }, label: command.summary });
  if (command.stage) steps.push({ tool: "workspace.stage", args: { stage: command.stage }, label: command.transform ? `Showed it in the ${command.stage} workspace` : command.summary });
  return steps.length ? { steps, summary: command.summary, explicit: true } : null;
}

/**
 * LÉLU's interfaces (M17.1), as explicit commands — deterministic, so they
 * never need a model and run through the real dispatcher like any tool:
 *   /interfaces                 interface.list
 *   /open <interface>           interface.open   ("/open genesis v2")
 *   /open composition <id>      interface.open   (a saved composition)
 *   /close composition          interface.open   { close: true }
 *   /compose <a> + <b> [+ …]    interface.compose { action: create, open: true }
 * Only the slash form is claimed here. "Open her room" in words is a
 * request for the model, which may call the same tools.
 */
export function interfacePlan(prompt: string): DirectPlan | null {
  const p = prompt.trim();
  if (/^\/interfaces\s*$/i.test(p)) return { steps: [{ tool: "interface.list", args: {}, label: "List every interface and composition" }], summary: "List LÉLU's interfaces", explicit: true };
  if (/^\/close\s+composition\s*$/i.test(p)) return { steps: [{ tool: "interface.open", args: { close: true }, label: "Close the composition" }], summary: "Close the composition", explicit: true };
  const comp = /^\/open\s+composition\s+(\S+)\s*$/i.exec(p);
  if (comp) return { steps: [{ tool: "interface.open", args: { composition: comp[1] }, label: `Open composition ${comp[1]}` }], summary: `Open composition ${comp[1]}`, explicit: true };
  const open = /^\/open\s+(.+)$/i.exec(p);
  if (open) return { steps: [{ tool: "interface.open", args: { interface: open[1].trim() }, label: `Open ${open[1].trim()}` }], summary: `Open ${open[1].trim()}`, explicit: true };
  const compose = /^\/compose\s+(.+)$/i.exec(p);
  if (compose) {
    const parts = compose[1].split(/\s*(?:\+|→|->|,|\bthen\b)\s*/i).map((x) => x.trim()).filter(Boolean);
    return { steps: [{ tool: "interface.compose", args: { action: "create", interfaces: parts, open: true }, label: `Compose ${parts.join(" + ")}` }], summary: `Compose ${parts.join(" + ")} into one interface`, explicit: true };
  }
  return null;
}

/**
 * How much of a step's output belongs in the reply.
 *
 * A page reading returns the whole extracted article; echoing it filled the
 * conversation with a wall of Wikipedia prose that pushed the engine and the
 * diagrams out of view (the page itself is already in the activity card).
 * The reply keeps the shape of what was found, not the bulk of it.
 */
/**
 * A page reading reported by what it yielded, not by the page's chrome.
 *
 * The extracted text of an article starts with menus, language lists and
 * tables of contents; quoting it filled the reply with navigation whatever
 * cut was used. The page itself is in the conversation above, so the reply
 * names it and says how much was read.
 */
function pageLine(args: Record<string, unknown> | undefined, result: { ok: boolean; content: string }): string {
  const raw = typeof args?.url === "string" ? args.url : "";
  let host = raw;
  try {
    host = new URL(raw).hostname.replace(/^www\./, "") + new URL(raw).pathname.replace(/_/g, " ");
  } catch {
    /* keep the raw string */
  }
  if (!result.ok) return result.content;
  return `${host} — ${result.content.length.toLocaleString()} characters read, open above`;
}

function readingOf(content: string, max = 420): string {
  if (content.length <= max) return content;
  // A page extract opens with navigation ("Jump to content", menus, the
  // language list). Start at the first real paragraph instead of at the chrome.
  const lines = content.split("\n");
  const firstBody = lines.findIndex((line) => line.trim().length > 90);
  const body = firstBody > 0 ? lines.slice(firstBody).join("\n") : content;
  if (body.length <= max) return body;
  const head = body.slice(0, max);
  const cut = head.lastIndexOf(" ");
  return `${cut > max * 0.6 ? head.slice(0, cut) : head}… (the page is open in the conversation above)`;
}

/**
 * One plan per request, when both direct planners recognise it.
 *
 * The Workspace Steward reads "diagram", "movie" and "3D" as STAGE words
 * ("turn this into a board", "make it cinematic", "go 3D"); the creative kit
 * reads them as things to MAKE ("make an architecture diagram of LÉLU",
 * "make a movie about tides", "make me a 3D forest"). Measured on the merged
 * tree: the stage parser claimed all three and no artifact was made. A stage
 * change wins only when the request points at the conversation itself;
 * window organisation (tile, split, focus…) is never a creative request.
 */
export function directPlanFor(prompt: string, options: { referentId?: string | null } = {}): DirectPlan | null {
  const wish = scrollWish(prompt);
  if (wish) {
    const label = wish === "stop" ? "Stop scrolling by myself" : "Scroll along again";
    return { explicit: true, summary: label, steps: [{ tool: "interface.smart_scroll", args: { action: wish }, label }] };
  }
  const iface = interfacePlan(prompt);
  if (iface) return iface;
  // Her widgets: only a sentence that says "widget" is claimed.
  const widgets = widgetPlan(prompt);
  if (widgets) return widgets;
  const workspace = workspacePlan(prompt);
  const creative = compileDirect(prompt, options);
  if (!workspace) return creative;
  if (!creative) return workspace;
  // M17.3: "move the gear next to the cabin" read as a window split was the
  // M17.2 finding O09. The words alone cannot tell an object from a window;
  // what the names RESOLVE to can. When every name the object plan uses is a
  // real Cosmos object, it is an object operation; otherwise the windows keep it.
  if (namesCosmosObjects(creative)) return creative;
  // A sentence that names no window but does name a Cosmos object ("move the
  // spaceship next to the cabin") is about objects: the object tool refuses
  // the unknown name instead of the windows being split.
  const windowsNamed = workspace.steps.some((step) => Array.isArray(step.args.modules) && step.args.modules.length > 0);
  if (!windowsNamed && namesCosmosObjects(creative, "any")) return creative;
  const stageOnly = workspace.steps.every((step) => step.tool === "workspace.stage");
  const aboutTheConversation = /\b(this|it|the (chat|conversation|thread|workspace|view|screen)|our (chat|conversation)|my (chat|conversation|workspace))\b/i.test(prompt);
  return stageOnly && !aboutTheConversation ? creative : workspace;
}

/**
 * True when the plan is Cosmos object operations and every object it names
 * (object / near / into) resolves to at least one live Cosmos object. "it"
 * needs another named object to count, so "put it next to the chat" stays a
 * window command. Ambiguous names still count as objects: the tool then asks
 * which one, instead of the windows being rearranged.
 */
export function namesCosmosObjects(plan: DirectPlan, mode: "all" | "any" = "all"): boolean {
  if (!plan.steps.length || !plan.steps.every((step) => step.tool.startsWith("cosmos.object."))) return false;
  const store = CosmosObjectStore.getInstance();
  const names = plan.steps.flatMap((step) => ["object", "near", "into"].map((k) => step.args[k]).filter((v): v is string => typeof v === "string" && v.trim() !== ""));
  const named = names.filter((v) => !/^(it|that|this|them)$/i.test(v.trim()));
  const hit = (v: string) => store.match(v).candidates.length > 0;
  return named.length > 0 && (mode === "all" ? named.every(hit) : named.some(hit));
}

export default class DirectResolver {
  /**
   * The plan for this turn, if it has one.
   *
   * The referent is resolved HERE, per turn, from this conversation: "rotate
   * it" needs to know which chair "it" is, and the previous turn's tool result
   * is in the conversation already. Resolution is read-only and validated
   * against the canonical store (see `continuity.ts`), so a second
   * conversation cannot inherit this one's object, and a deleted object is
   * dropped rather than acted on.
   */
  public plan(context: RouterContext): DirectPlan | null {
    const prompt = context.request.prompt ?? "";
    let referentId: string | null = null;
    try {
      const store = CreativeObjects.getInstance();
      const referent = resolveCreativeReferent({
        conversationId: context.request.conversationId,
        messages: (context.request.messages ?? []).map((message) => ({
          role: String(message.role ?? "user"),
          content: typeof message.content === "string" ? message.content : JSON.stringify(message.content ?? ""),
        })),
        store,
      });
      referentId = referent?.object.id ?? null;
    } catch {
      // No store in this context (a headless test, say): compile with no
      // referent rather than inventing one.
      referentId = null;
    }
    return directPlanFor(prompt, { referentId });
  }

  /** Is any model provider able to take the turn right now? */
  public async providersAvailable(context: RouterContext): Promise<boolean> {
    try {
      const available = await context.aiProviders.available();
      return available.length > 0;
    } catch {
      return false;
    }
  }

  public async execute(context: RouterContext, plan: DirectPlan, reason: "command" | "construction" | "creative" | "no-provider"): Promise<BrainResult> {
    const { dispatchToolCall, toolNameForModel } = await import("../tools/ToolDispatcher");
    const taskId = String(context.request.timestamp ?? Date.now());
    const lines: string[] = [];
    const ran: Array<{ tool: string; ok: boolean; skipped?: boolean; reason?: string }> = [];
    /*
     * A later step on the same object depends on the earlier one having landed:
     * rotating a chair that would not move and then rescaling it produces a
     * half-finished arrangement that reads as done. Dependent steps are skipped
     * and named as skipped; steps on other objects are independent and still run.
     */
    const broken = new Set<string>();
    for (const [i, step] of plan.steps.entries()) {
      const target = typeof step.args?.object === "string" ? step.args.object : "";
      if (target && broken.has(target)) {
        ran.push({ tool: step.tool, ok: false, skipped: true, reason: "an earlier step on this object failed" });
        lines.push(`↷ ${step.label} (${step.tool}) — not attempted: an earlier step on ${target} failed`);
        continue;
      }
      const result = await dispatchToolCall(
        { id: `direct-${taskId}-${i}`, name: toolNameForModel(step.tool), arguments: step.args },
        taskId,
        context,
        { path: "direct" },
      );
      if (!result.ok && target) broken.add(target);
      ran.push({ tool: step.tool, ok: result.ok });
      // interface.* results are short, structured lists written for the
      // reply; the page-extract trimmer (readingOf) cut their header and
      // claimed "the page is open above". (M17.1)
      const detail = step.tool === "browser.read" ? pageLine(step.args, result) : /^(interface|widgets)\./.test(step.tool) ? result.content : readingOf(result.content);
      lines.push(`${result.ok ? "✓" : "✗"} ${step.label} (${step.tool})\n${detail.split("\n").map((l) => `  ${l}`).join("\n")}`);
    }
    const attempted = ran.filter((r) => !r.skipped);
    const okCount = attempted.filter((r) => r.ok).length;
    const skippedCount = ran.length - attempted.length;
    const onScene = plan.steps.every((step) => step.tool.startsWith("cosmos.object."));
    const workspace = plan.steps.every((step) => step.tool.startsWith("workspace."));
    // interface.* summaries are written as the REQUEST ("Open LÉLU's Room"),
    // so the preface can say truthfully whether it happened. (M17.1: a
    // refused "/open a toaster" used to begin "Opened a toaster. Done…".)
    const interfaces = plan.steps.every((step) => /^(interface|widgets)\./.test(step.tool));
    const isDiagnostics = plan.steps.length > 0 && plan.steps.every((step) => step.tool === "diagnostics.run");
    const isNeuralMap = plan.steps.length > 0 && plan.steps.every((step) => step.tool === "neural.show");
    const isWeight = plan.steps.length > 0 && plan.steps.every((step) => step.tool === "performance.mode" || step.tool === "theme.set" || step.tool === "workspace.format");
    const preface = interfaces
      ? okCount === ran.length
        ? `${plan.summary} — done on this device. 0 model calls, nothing sent anywhere.`
        : `${plan.summary} — could not be done; the reason is below. 0 model calls, nothing sent anywhere.`
      : onScene && okCount < ran.length
      ? // M17.3: a refused or ambiguous object operation is not "done" — it was
        // reported as "Done locally…" above a ✗ and a question.
        `Not done — nothing in the Cosmos changed; the reason${ran.length > 1 ? "s are" : " is"} below (${plan.summary}). 0 model calls.`
      : onScene
      ? `Done locally on the Cosmos scene${reason === "no-provider" ? " (no model provider is reachable, and none was needed)" : " — no model involved"}: ${plan.summary}.`
      : workspace
      ? `${plan.summary}. Done on this device — 0 model calls, nothing sent anywhere.`
      : reason === "no-provider"
      ? `No model provider is reachable right now, so I did this directly with my own tools — no model, no paid service: ${plan.summary}.`
      : reason === "construction"
        ? `Built by my construction engine from the parameters in your sentence — deterministic, so the same words always give the same model: ${plan.summary}.`
        : isWeight
          ? okCount === ran.length
            ? `Done, directly (no model involved).`
            : `Not changed: this device cannot do what was asked; the reason is below (no model involved).`
        : isNeuralMap
          ? `Here is my Neural Map, beside the chat (from my own map, no model involved).`
        : isDiagnostics
          ? `I ran my diagnostics on this conversation, directly with my own checks (no model involved). The Diagnostics panel beside the chat has every check, its evidence and a rerun.`
        : reason === "creative"
          ? `Done on the creation itself, not described: ${plan.summary}.`
        : `Done directly with my own tools (no model involved): ${plan.summary}.`;
    const response: AIResponse = {
      text: [
        preface,
        "",
        ...lines,
        "",
        skippedCount > 0
          ? `${okCount} of ${attempted.length} attempted steps succeeded; ${skippedCount} not attempted because an earlier step on the same object failed.`
          : isDiagnostics && okCount === ran.length
            ? // A run that completed is not a run that passed: its own counts above say what passed.
              "The diagnostics ran to the end; the counts above are what they measured, and only checks marked PASS passed."
          : okCount === ran.length
            ? "Everything above ran and was verified."
            : `${okCount} of ${ran.length} steps succeeded; the failures are shown with their reasons.`,
      ].join("\n"),
      provider: "lelu-direct",
      model: "tools",
      processingTime: Date.now() - context.started,
      metadata: { direct: true, reason, steps: ran, modelCalls: 0 },
    };
    return { handled: true, response };
  }

  /** "/something-unknown" — say which commands exist instead of sending it to a model. */
  public unknownCommand(context: RouterContext): BrainResult {
    const prompt = (context.request.prompt ?? "").trim();
    if (!/^\/(art|diagram|scene|film|chart|research|data|sketch|collection|build|modify|explain|domains|capabilities|tools|export)\b/i.test(prompt)) return { handled: false };
    return {
      handled: true,
      response: { text: `That command needs more detail. Direct commands: ${DIRECT_COMMANDS.join(", ")}. E.g. “/scene forest”, “/diagram chat -> router -> tools”, “/export <artifact> glb”.`, provider: "lelu-direct", model: "tools", processingTime: 0, metadata: { direct: true } },
    };
  }
}
