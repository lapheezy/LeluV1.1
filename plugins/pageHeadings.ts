/**
 * Read the headlines a news page really prints: its h1–h3 headings, the link each
 * one opens, and the relative time beside it. Nothing is guessed: a heading without
 * a printed time has no time.
 */

export interface PageHeading {
  title: string;
  url?: string;
  /** As printed by the page, e.g. "3 hrs ago". */
  time?: string;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", hellip: "…" };

function plain(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&([a-z]+);/gi, (whole, name: string) => ENTITIES[name.toLowerCase()] ?? whole)
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The words of a page in reading order, as its own headings and paragraphs. Menus,
 * footers and buttons are left out. Empty when the page does not mark its paragraphs.
 */
export function readParagraphs(source: string, limit = 160): Array<{ heading: boolean; text: string }> {
  const html = source
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|template|svg|nav|footer|form|button|aside|dialog)\b[\s\S]*?<\/\1>/gi, " ");
  const found: Array<{ heading: boolean; text: string }> = [];
  const seen = new Set<string>();
  for (const match of html.matchAll(/<(h[1-3]|p|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const heading = /^h/i.test(match[1]);
    const text = plain(match[2].replace(/<sup\b[\s\S]*?<\/sup>/gi, ""));
    if (text.length < (heading ? 3 : 40) || seen.has(text)) continue;
    seen.add(text);
    // A heading with nothing under it is a menu entry, unless it is a headline.
    const last = found[found.length - 1];
    if (heading && last?.heading && last.text.split(" ").length < 5) found.pop();
    found.push({ heading, text });
    if (found.length >= limit) break;
  }
  const end = found[found.length - 1];
  if (end?.heading && end.text.split(" ").length < 5) found.pop();
  return found;
}

export function readHeadings(source: string, baseUrl: string, limit = 24): PageHeading[] {
  const html = source.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ");
  const found: PageHeading[] = [];
  const seen = new Set<string>();
  const matches = [...html.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi)];
  for (const [index, match] of matches.entries()) {
    const title = plain(match[2]);
    // Section names ("World", "More to explore") are headings too; a headline is a sentence.
    if (title.length < 24 || title.length > 220 || title.split(" ").length < 5 || seen.has(title)) continue;
    seen.add(title);
    const at = match.index ?? 0;
    const end = at + match[0].length;
    // The link is inside the heading, or an open <a> wraps it.
    let href = /<a\b[^>]*\bhref=["']([^"']+)["']/i.exec(match[2])?.[1];
    if (!href) {
      const before = html.slice(Math.max(0, at - 4000), at);
      const open = before.toLowerCase().lastIndexOf("<a ");
      if (open >= 0 && !/<\/a>/i.test(before.slice(open))) href = /\bhref=["']([^"']+)["']/i.exec(before.slice(open))?.[1];
    }
    let url: string | undefined;
    try {
      const resolved = href ? new URL(href.replace(/&amp;/g, "&"), baseUrl) : null;
      if (resolved && /^https?:$/.test(resolved.protocol)) url = resolved.href;
    } catch { /* an unusable link is no link */ }
    // Only text that belongs to this card: stop at the next heading.
    const next = matches[index + 1]?.index ?? html.length;
    const time = /\b(just now|\d+\s*(?:s|secs?|m|mins?|minutes?|h|hrs?|hours?|d|days?)\s+ago)\b/i.exec(plain(html.slice(end, Math.min(next, end + 3000))))?.[1];
    found.push({ title, url, time });
    if (found.length >= limit) break;
  }
  return found;
}
