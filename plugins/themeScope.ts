/**
 * THE BROWSERS' OWN THEME, from the rules that already exist (Mission 47.1, round 2).
 *
 * Every theme rule is keyed on the root element (`:root[data-env-form="fluid"] .cl-chrome`). When the browser windows
 * wear another theme than the cosmos, they stand inside an element marked `data-theme-scope` that carries the same
 * attributes for THEIR theme. This build step gives each window rule a twin for that scope, and takes the scope out
 * of the original, so one set of rules dresses both and neither leaks into the other:
 *
 *   :root[A] R   →   :root[A] R:where(:not([data-theme-scope] *)),  :root :where([data-theme-scope])[A] R
 *
 * `:where` adds no specificity, so nothing changes rank. Without a browser theme no element matches the twin.
 */
const FILES = /\/(environment|cosmosLanguage|browserLanguage)\.css$/;
const ROOT = /^:root((?:\[data-(?:lelu-environment|env-[a-z]+|cosmos-[a-z]+)[^\]]*\]|:not\([^)]*\))+)(.*)$/s;
/** environment.css also dresses the shell, the chats and the menus; only what can stand in a window needs a twin. */
const IN_WINDOW = /lelu-module|cl-chrome|clc-|cl-heading|clh-|lbt|lbr|genesis-window/;

const topLevel = (s: string): string[] => {
  const out: string[] = [];
  let depth = 0, at = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(" || s[i] === "[") depth++;
    else if (s[i] === ")" || s[i] === "]") depth--;
    else if (s[i] === "," && !depth) { out.push(s.slice(at, i).trim()); at = i + 1; }
  }
  out.push(s.slice(at).trim());
  return out;
};

/** One selector → itself without the scope, and its twin inside it. Selectors that are not about a window stay as they are. */
export function scopeSelector(selector: string, all = true): string[] {
  const m = ROOT.exec(selector);
  if (!m) return [selector];
  const [, attributes, rest] = m;
  if (!rest.trim()) return [selector, `:root :where([data-theme-scope])${attributes}`];
  if (/^\s+body\b/.test(rest) || (!all && !IN_WINDOW.test(rest))) return [selector];
  const [, subject, pseudo] = /^(.*?)(::[a-z-]+)?$/s.exec(rest)!;
  return [`:root${attributes}${subject}:where(:not([data-theme-scope] *))${pseudo ?? ""}`, `:root :where([data-theme-scope])${attributes}${rest}`];
}

interface Rule { selector: string; parent?: { type?: string; name?: string } }
interface Root { source?: { input?: { file?: string } }; walkRules: (fn: (r: Rule) => void) => void }
export function themeScope() {
  return {
    postcssPlugin: "lelu-theme-scope",
    Once(root: Root) {
      const file = root.source?.input?.file ?? "";
      if (!FILES.test(file)) return;
      const all = !/\/environment\.css$/.test(file);
      root.walkRules((r) => {
        if (r.parent?.type === "atrule" && /keyframes$/.test(r.parent.name ?? "")) return;
        const next = topLevel(r.selector).flatMap((s) => scopeSelector(s, all)).join(",\n");
        if (next !== r.selector) r.selector = next;
      });
    },
  };
}
