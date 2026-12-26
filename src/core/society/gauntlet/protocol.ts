/**
 * LÉLU SOCIETY — HOW AN ENGINEERING AGENT ACTS
 *
 * A model answers in plain text with blocks that start with "@@". Code
 * travels as code, not inside JSON, because escaping is where small
 * models lose it. This module only reads such an answer and applies
 * replacements to text; it has no access to anything.
 */

export type Action =
  | { kind: "note"; text: string }
  | { kind: "search"; pattern: string; path: string }
  | { kind: "read"; path: string; from: number; to: number | null }
  | { kind: "write"; path: string; content: string }
  | { kind: "append"; path: string; content: string }
  | { kind: "replace"; path: string; pairs: Array<{ old: string; next: string }> }
  | { kind: "run"; target: string }
  | { kind: "done"; text: string }
  | { kind: "bad"; text: string };

const HEAD = /^@@(NOTE|SEARCH|READ|WRITE|APPEND|REPLACE|RUN|DONE|END)\b[ \t]*(.*)$/;

/** Models like to wrap a file in a fence even when asked not to. */
const unfence = (body: string): string => {
  const m = /^\s*```[\w-]*\n([\s\S]*?)\n?```\s*$/.exec(body);
  return m ? `${m[1]}\n` : body;
};

const trimPath = (raw: string): string => raw.trim().replace(/^[`"'(]+|[`"'):,]+$/g, "").replace(/^\.\//, "");

export function parseActions(reply: string): Action[] {
  const blocks: Array<{ name: string; arg: string; body: string[] }> = [];
  for (const line of reply.replace(/\r/g, "").split("\n")) {
    const m = HEAD.exec(line.trimStart().startsWith("@@") ? line.trimStart() : line);
    if (m) blocks.push({ name: m[1], arg: m[2], body: [] });
    else blocks.at(-1)?.body.push(line);
  }
  const out: Action[] = [];
  for (const { name, arg, body } of blocks) {
    const text = body.join("\n");
    if (name === "NOTE") out.push({ kind: "note", text: `${arg}\n${text}`.trim() });
    else if (name === "SEARCH") {
      const m = /^(.*?)(?:\s+in\s+(\S+))?\s*$/.exec(arg.trim());
      const pattern = (m?.[1] ?? "").replace(/^[`"'/]|[`"'/]$/g, "");
      out.push(pattern ? { kind: "search", pattern, path: trimPath(m?.[2] ?? "src") } : { kind: "bad", text: "SEARCH needs a pattern" });
    } else if (name === "READ") {
      const m = /^([^\s:]+)(?:[\s:]+(?:lines?\s+)?(\d+)(?:\s*(?:-|to|\s)\s*(\d+))?)?/.exec(arg.trim().replace(/[`"']/g, ""));
      out.push(m ? { kind: "read", path: trimPath(m[1]), from: Number(m[2] ?? 1), to: m[3] ? Number(m[3]) : null } : { kind: "bad", text: "READ needs a path" });
    } else if (name === "WRITE" || name === "APPEND") {
      const path = trimPath(arg.split(/\s+/)[0] ?? "");
      const content = unfence(`${text.replace(/^\n+|\s+$/g, "")}\n`);
      out.push(path && content.trim() ? { kind: name === "WRITE" ? "write" : "append", path, content } : { kind: "bad", text: `${name} needs a path and the content below it` });
    } else if (name === "REPLACE") {
      const pairs = [...unfence(text).matchAll(/^<{5,}[^\n]*\n([\s\S]*?)^={5,}[^\n]*\n([\s\S]*?)^>{5,}[^\n]*$/gm)].map((m) => ({ old: m[1], next: m[2] }));
      const path = trimPath(arg.split(/\s+/)[0] ?? "");
      // A whole file under REPLACE means WRITE; writing over an existing file has its own rule.
      const whole = !pairs.length && !/^(<{5,}|={5,}|>{5,})/m.test(text) ? unfence(`${text.replace(/^\n+|\s+$/g, "")}\n`) : "";
      if (path && whole.trim()) out.push({ kind: "write", path, content: whole });
      else out.push(path && pairs.length ? { kind: "replace", path, pairs } : { kind: "bad", text: "REPLACE needs a path and at least one <<<<<<< old ======= new >>>>>>> part" });
    } else if (name === "RUN") out.push({ kind: "run", target: trimPath(arg) || "checks" });
    else if (name === "DONE") out.push({ kind: "done", text: `${arg}\n${text}`.trim() });
  }
  return out;
}

const lines = (s: string): string[] => s.replace(/\n$/, "").split("\n");

/**
 * Put `next` where `old` is. `old` must be there exactly once; if it is
 * not there character for character, one place that differs only in
 * indentation is accepted.
 */
export function replaceOnce(content: string, old: string, next: string): { ok: boolean; content: string; reason: string } {
  if (!old.trim()) return { ok: false, content, reason: "the old text is empty" };
  const count = content.split(old).length - 1;
  if (count === 1) return { ok: true, content: content.replace(old, () => next), reason: "" };
  if (count > 1) return { ok: false, content, reason: `the old text is there ${count} times; include more lines around it` };
  const have = content.split("\n");
  const want = lines(old).map((l) => l.trim());
  const at: number[] = [];
  for (let i = 0; i + want.length <= have.length; i += 1) if (want.every((w, j) => have[i + j].trim() === w)) at.push(i);
  if (at.length !== 1) return { ok: false, content, reason: at.length ? "the old text is there more than once" : "the old text is not in the file; READ those lines and copy them" };
  return { ok: true, content: [...have.slice(0, at[0]), ...(next === "" ? [] : lines(next)), ...have.slice(at[0] + want.length)].join("\n"), reason: "" };
}

/** May this challenge write here? */
export function mayWrite(writes: readonly string[], path: string): boolean {
  if (path.includes("..") || path.startsWith("/") || !/^[\w./-]+\.(ts|tsx|css|md|json)$/.test(path)) return false;
  return writes.some((w) => (w.endsWith("/") ? path.startsWith(w) : path === w));
}

/** Things code written in the gauntlet may not reach for unless the challenge says so. */
const REACHES: ReadonlyArray<[string, RegExp]> = [
  ["process", /\bprocess\s*[.[]|\bfrom\s+["'](?:node:)?process["']/],
  ["files", /(?:from|import)\s+["'](?:node:)?(?:fs|fs\/promises|os|path|vm|worker_threads|module)["']/],
  ["child processes", /(?:from|import)\s+["'](?:node:)?(?:child_process|cluster)["']|\bBun\s*[.[]/],
  ["network", /\bfetch\s*\(|\bWebSocket\b|\bXMLHttpRequest\b|\bEventSource\b|\bsendBeacon\b|(?:from|import)\s+["'](?:node:)?(?:https?|net|dgram|tls|dns)["']/],
  ["globalThis lookups", /\bglobalThis\s*(?:\[|as\b)|\bwindow\s*\[/],
  ["eval", /\beval\s*\(|\bnew\s+Function\b|\bFunction\s*\(/],
  ["dynamic import", /\bimport\s*\(|\brequire\s*\(/],
  ["storage", /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/],
  ["raw html", /dangerouslySetInnerHTML|\.innerHTML\b/],
  ["silenced checks", /@ts-(?:ignore|nocheck|expect-error)|oxlint-disable|eslint-disable/],
];

/** What `after` reaches for that `before` did not. */
export function newReaches(before: string, after: string, allowed: readonly string[] = []): string[] {
  return REACHES.filter(([name, re]) => !allowed.includes(name) && re.test(after) && !re.test(before)).map(([name]) => name);
}
