/**
 * thread.variant: LÉLU switches the conversation's thread style (Raindrop, Liquid workspace, Ribbon thread,
 * Live workspace, Chat + browser, Freestyle, or a variant she created) when asked in words or by voice
 * (owner, 2026-12-25: "she can open and switch between the different styles modes and variants through
 * talking to her"). It also opens the thread view, so the change is seen, not just stored.
 */
import ToolRegistry, { type ToolDefinition } from "../tools/ToolRegistry";
import type { ToolExecutionResult } from "../tools/ToolDispatcher";
import MultiChatStore from "../multichat/MultiChatStore";
import WorkspaceStewardStore from "../interface/WorkspaceStewardStore";
import { setVariant, variantFor } from "./ThreadObjects";
import { variants } from "./ThreadVariants";

/**
 * The variant a sentence names, or null. "split" and "workspace" alone are window layouts and the sign-in
 * workspace, so those two variants are only matched by their full names.
 */
export function variantIn(text: string): string | null {
  const t = text.toLowerCase();
  const rules: Array<[RegExp, string]> = [
    [/\bfree ?style\b/, "freestyle"],
    [/\braindrops?\b/, "raindrop"],
    [/\bribbons?\b/, "ribbon"],
    [/\blive workspace\b/, "live"],
    [/\bliquid workspace\b/, "workspace"],
    [/\bchat (?:\+|and|&|plus|with) (?:the )?browser\b|\bsplit (?:thread|view|chat)\b/, "split"],
  ];
  for (const [re, id] of rules) if (re.test(t)) return id;
  for (const v of variants()) if (v.label.length > 3 && t.includes(v.label.toLowerCase())) return v.id; // her own variants
  return null;
}

const label = (id: string) => variants().find((v) => v.id === id)?.label ?? id;

export const THREAD_VARIANT_TOOLS: ToolDefinition[] = [
  {
    id: "thread.variant",
    name: "Switch the thread style",
    description: `Show the conversation in a thread style and open its thread view. Styles: ${variants().map((v) => v.label).join(", ")}. Without \`variant\`, reports the current one.`,
    category: "Workspace",
    permissions: ["WRITE"],
    riskLevel: 0,
    available: true,
    executionRoute: "ThreadVariantTools.thread.variant",
  },
];

export const THREAD_VARIANT_EXECUTORS: Array<{ id: string; parameters: Record<string, unknown>; run: (args: Record<string, unknown>) => Promise<ToolExecutionResult> }> = [
  {
    id: "thread.variant",
    parameters: { type: "object", properties: { variant: { type: "string" }, conversationId: { type: "string" } }, required: [] },
    run: async (args) => {
      const cid = String(args.conversationId ?? "") || MultiChatStore.getInstance().getActiveId();
      const asked = String(args.variant ?? "").trim();
      if (!asked) return { ok: true, content: `This conversation is in ${label(variantFor(cid))}. Styles: ${variants().map((v) => v.label).join(", ")}.` };
      const id = variants().some((v) => v.id === asked) ? asked : variantIn(asked);
      if (!id) return { ok: false, content: `There is no thread style called "${asked}". Styles: ${variants().map((v) => v.label).join(", ")}.` };
      const before = variantFor(cid);
      setVariant(cid, id);
      WorkspaceStewardStore.setStage(cid, "thread");
      WorkspaceStewardStore.record({ by: "lelu", what: `thread → ${id}`, reasons: [`asked for ${label(id)} (was ${label(before)}); no model call`] });
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("lelu-thread-variant", { detail: { conversationId: cid, variant: id } }));
      return { ok: true, content: before === id ? `Already in ${label(id)} — the thread view is open.` : `Switched the thread to ${label(id)} (it was ${label(before)}).` };
    },
  },
];

export function registerThreadVariantTools(): void {
  const registry = ToolRegistry.getInstance();
  for (const tool of THREAD_VARIANT_TOOLS) registry.register(tool);
}
