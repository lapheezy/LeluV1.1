/**
 * LÉLU — WIDGET SENTENCES
 *
 * "Show me the news, browser and memory widgets" is an instruction about cards
 * that exist on this screen, so LÉLU carries it out with her widgets.* tools
 * directly; no model has to be reachable. Anything that does not say "widget",
 * or that this file does not understand, goes on to her model, which has the
 * same tools.
 */

import type { DirectPlan } from "../creative/kit/DirectCompiler";
import { QUICK_PAGES, WIDGET_SKINS, registeredDefinitions } from "./catalog";

const NAMES: Array<[RegExp, string]> = [
  [/\b(?:head ?lines?|news)\b/, "news"],
  [/\b(?:browsers?|neko)\b/, "browser"],
  [/\bbrain\b/, "brain"],
  [/\bagents?\b/, "agents"],
  [/\bmemor(?:y|ies)\b/, "memory"],
  [/\btasks?\b/, "tasks"],
  [/\bmissions?\b/, "missions"],
  [/\b(?:system|runtime|status)\b/, "system"],
  [/\b(?:notifications?|inbox)\b/, "notifications"],
  [/\b(?:eagle ?eye|earth)\b/, "eagle-eye"],
  [/\bcosmos\b/, "cosmos"],
  [/\b(?:calendar|clock|time)\b/, "calendar"],
];

/** Widget kinds named in the text, in the order they were said. */
function kindsIn(text: string): string[] {
  const found: Array<{ at: number; kind: string }> = [];
  for (const [pattern, kind] of NAMES) {
    const match = pattern.exec(text);
    if (match) found.push({ at: match.index, kind });
  }
  for (const definition of registeredDefinitions()) {
    if (found.some((item) => item.kind === definition.kind)) continue;
    const at = [definition.title.toLowerCase(), definition.kind.replace(/-/g, " ")].map((name) => text.search(new RegExp(`(?:^|\\W)${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|\\W)`))).find((index) => index >= 0);
    if (at !== undefined) found.push({ at, kind: definition.kind });
  }
  return found.sort((a, b) => a.at - b.at).map((item) => item.kind);
}

const ADDRESS = /\bhttps?:\/\/\S+|\b(?:[a-z0-9-]+\.)+(?:com|org|net|io|ai|dev|co|uk|gov|edu|tv|news|app|info)(?:\/\S*)?/i;

export function widgetPlan(prompt: string): DirectPlan | null {
  const said = prompt.trim().replace(/[?.!]+$/, "");
  const text = said.toLowerCase();
  if (!/\bwidgets?\b/.test(text) || said.length > 240) return null;
  // Talking about widgets, or asking for code, is not an instruction to the board.
  if (/^(?:what|why|how|when|who|is|are|does|do|did|explain|tell me (?:about|how|why))\b/.test(text) || /\b(?:code|component|react|css|repo|commit|build a widget system)\b/.test(text)) return null;
  const plan = (tool: string, args: Record<string, unknown>, summary: string): DirectPlan => ({ explicit: true, summary, steps: [{ tool, args, label: summary }] });
  const address = ADDRESS.exec(said)?.[0].replace(/[,;)]+$/, "");
  // The widget being spoken about is the one named right before the word "widget".
  const words = address ? text.replace(address.toLowerCase(), " ") : text;
  const nearWidget = kindsIn(/([^,]*?)\bwidgets?\b/.exec(words)?.[1] ?? "");
  const named = kindsIn(words);
  const target = nearWidget[nearWidget.length - 1] ?? named[0];
  const skin = WIDGET_SKINS.find((item) => new RegExp(`\\b(?:${item.id}|${item.name.toLowerCase()})\\b`).test(words.replace(/^.*?\bwidgets?\b/, "")));

  if (/^(?:please )?(?:list|name)\b/.test(text)) return plan("widgets.list", {}, "List the widgets on the board");
  if (/\b(?:close|hide)\b.*\b(?:all|the|my) widgets\b|\b(?:close|hide)\b.*\bwidget board\b/.test(text) && !target) return plan("widgets.arrange", { action: "close" }, "Close the widget board");
  const fold = /\b(?:minimi[sz]e|fold|collapse|shrink)\b/.test(text) ? "minimize" : /\b(?:restore|unfold|un-?minimi[sz]e|expand)\b/.test(text) ? "restore" : "";
  if (fold && (target || /\bwidgets\b/.test(text))) return plan("widgets.arrange", { action: fold, ...(target ? { id: target } : {}) }, `${fold === "minimize" ? "Minimize" : "Open"} ${target ? `the ${target} widget` : "every widget"}`);
  if (/\b(?:tidy|arrange|organi[sz]e|line up)\b/.test(text)) return plan("widgets.arrange", { action: "tidy" }, "Tidy the widget board");
  if (/\b(?:refresh|update|reload)\b.*\b(?:all|every|my|the) widgets\b/.test(text) && !target) return plan("widgets.refresh", {}, "Refresh every widget");

  // A card in her own words, or a kind that did not exist.
  const note = /\b(?:widget|note|card)\b[^:]*:\s*(.+)$/i.exec(said)?.[1];
  const calledAs = /\b(?:called|named|titled)\s+["“']?([^"”':,]+?)["”']?(?=\s+(?:with|that|from|showing|for|and|reading)\b|\s*[:,]|$)/i.exec(said)?.[1]?.trim();
  if (calledAs && /\b(?:make|create|build|invent|define|add)\b/.test(text)) {
    const sources = [...new Set(kindsIn(text.replace(calledAs.toLowerCase(), " ")))].filter((kind) => kind !== "news" && kind !== "browser");
    return plan("widgets.define", {
      title: calledAs,
      ...(sources.length ? { source: sources.join(", ") } : {}),
      ...(address ? { urls: [address] } : {}),
      ...(note ? { content: note } : {}),
      ...(skin ? { skin: skin.id } : {}),
    }, `Make a new widget called "${calledAs}"`);
  }
  if (note && /\b(?:make|create|add|write|put|leave)\b/.test(text)) return plan("widgets.create", { kind: "note", content: note }, "Write a note widget");

  if (target) {
    const page = address ?? QUICK_PAGES.find((item) => new RegExp(`\\b${item.label.split(" ")[0].toLowerCase()}\\b`).test(words.replace(/^.*?\bwidgets?\b/, " ")) || (/\b(?:open|load)\b/.test(words) && words.includes(item.label.toLowerCase())))?.url;
    const name = `the ${target} widget`;
    if (/\b(?:go|take|switch)\b.*\bback\b|^back\b/.test(words)) return plan("widgets.browse", { id: target, action: "back" }, `Go back in ${name}`);
    if (/\b(?:next|previous)\b.*\b(?:tab|window|page|view)\b/.test(words)) {
      const action = /\bnext\b/.test(words) ? "next" : "previous";
      return plan("widgets.browse", { id: target, action }, `Switch ${name} to its ${action} tab`);
    }
    if (/\b(?:pop ?out|own window|separate window|new window)\b/.test(words) && !page) return plan("widgets.browse", { id: target, action: "popout" }, `Move a tab of ${name} into its own window`);
    if (/\b(?:reader|neko|frame)\b/.test(words.replace(/^.*?\bwidgets?\b/, "")) && /\b(?:switch|use|change|show|turn)\b/.test(words)) {
      const engine = /\breader\b/.test(words) ? "reader" : /\bframe\b/.test(words) ? "frame" : "neko";
      return plan("widgets.browse", { id: target, action: "engine", engine }, `Show ${name} with the ${engine} browser`);
    }
    const tab = /\b(?:switch|change|flip)\b.*?\bwidgets?\b.*?\bto\s+(?:the\s+)?(.+?)(?:\s+(?:tab|window|view))?$/.exec(words)?.[1];
    if (tab && !skin && /\b(?:tab|window|view)\b/.test(words)) return plan("widgets.browse", { id: target, action: "switch", label: tab }, `Switch ${name} to "${tab}"`);
    if (page && /\b(?:open|load|go to|visit|show|switch|add|browse|put)\b/.test(words)) return plan("widgets.browse", { id: target, action: "open", url: page }, `Open ${page} in ${name}`);
    if (skin && /\b(?:make|turn|transform|change|switch|give)\b/.test(words)) return plan("widgets.browse", { id: target, action: "transform", skin: skin.id }, `Give ${name} the ${skin.name} look`);
    if (/\b(?:remove|delete|take away|get rid of|close|hide)\b/.test(words)) return plan("widgets.remove", { id: target }, `Remove ${name}`);
    if (/\b(?:focus|full ?screen|maximi[sz]e|as big as)\b|\blarge\b/.test(words)) return plan("widgets.arrange", { action: "focus", id: target }, `Show ${name} large`);
    const renamed = /\brename\b.*?\bto\s+["“']?(.+?)["”']?$/i.exec(said)?.[1];
    if (renamed) return plan("widgets.update", { id: target, title: renamed }, `Rename ${name} to "${renamed}"`);
    if (/\b(?:first|front|top of)\b/.test(words) && /\b(?:move|put|bring)\b/.test(words)) return plan("widgets.reorder", { id: target, index: 0 }, `Put ${name} first`);
    if (/\b(?:last|end)\b/.test(words) && /\b(?:move|put)\b/.test(words)) return plan("widgets.reorder", { id: target, index: 999 }, `Put ${name} last`);
    if (/\b(?:refresh|update|reload)\b/.test(words)) return plan("widgets.refresh", { id: target }, `Refresh ${name}`);
    if (/\b(?:add|create|make|another)\b/.test(words) && named.length === 1) return plan("widgets.create", { kind: target }, `Add a ${target} widget`);
  }
  if (/\b(?:show|open|present|give|pull up|put|add|bring|display|see|update me)\b/.test(text)) {
    if (named.length) return plan("widgets.present", { widgets: named }, `Present ${named.join(", ")}`);
    if (/\bwidgets\b/.test(text)) return plan("widgets.arrange", { action: "open" }, "Open the widget board");
  }
  return null;
}
