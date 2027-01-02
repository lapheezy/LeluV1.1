/**
 * LÉLU — researching one question in the live browser.
 *
 * Search, open the results, read each page, keep the sentences that bear on the
 * question, and hand every finding over the moment it exists. The sentences are
 * the page's own words: nothing is rewritten, so nothing can be made up. A page
 * that refused is reported as refused.
 */
import { subjectWords } from "./orderLanguage";
import type { LanePage, LiveBrowser } from "./liveBrowser";
import { onPersonFloor, whenPersonDone } from "../voice/personFloor";

export interface Finding {
  topic: string;
  title: string;
  url: string;
  host: string;
  /** Sentences from the page, word for word. */
  points: string[];
  image?: string;
  at: number;
}

export interface ResearchEvents {
  searching(query: string): void;
  searched(query: string, page: LanePage): void;
  opening(url: string): void;
  read(page: LanePage, points: string[]): void;
  /** She moved down the page; the picture is what is in front of her now. */
  scrolled(page: LanePage): void;
  finding(finding: Finding): void;
}

export const PAGES_WANTED = 5;
const PAGES_TRIED = 8;
/** Screens she goes down a page. A page that keeps growing at the end is not followed for ever. */
export const SCREENS_READ = 5;

const NOISE =
  /cookie|javascript|subscribe|newsletter|sign (?:in|up)|log ?in|advertis|affiliate|commission|privacy policy|terms of (?:use|service)|all rights reserved|©|click here|read more|share this|min(?:ute)? read|table of contents|skip to|add to cart|free shipping|last updated|we independently|editor'?s note|follow us|in this (?:guide|article|post)|learn more|as an amazon|^use (?:our|this|the)\b|to find out|see if (?:you|they)|get (?:a|your) (?:free )?quote|contact us|request a|sponsored|zip code|(?:home)?owners? (?:who|that) qualify|limited time/i;

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url.slice(0, 60);
  }
}

/** Somebody's story or a shop talking about itself: true, and no answer. */
const TELLING = /^when [A-Z][a-z]+ (?!is|are|was|were|it)|\b(?:she|he|his|her)\b|\bour (?:calculator|team|installers|experts|customers|solar|products)\b|\bcalculator\b|^step \d/i;

/** The sentences of a page that say the most about the question, strongest first: the first is the one she says. */
export function keyPoints(text: string, topic: string, max = 3): string[] {
  const wanted = subjectWords(topic);
  const seen = new Set<string>();
  const sentences = text
    .split(/\n+/)
    .flatMap((line) => line.match(/[^.!?]+(?:\.(?=\d)[^.!?]*)*(?:[.!?]+["”')]?|$)/g) ?? [])
    .map((sentence) => sentence.replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim())
    .map((sentence, index) => ({ sentence, index }))
    .filter(({ sentence }) => {
      const key = sentence.toLowerCase();
      if (sentence.length < 45 || sentence.length > 280 || !/[.!]["”')]?$/.test(sentence) || NOISE.test(sentence) || seen.has(key)) return false;
      seen.add(key);
      // A sentence, not a row of a table or a menu.
      return (sentence.match(/\b[a-z]{2,}\b/g) ?? []).length >= 6;
    });
  const scored = sentences.map(({ sentence, index }) => {
    const words = subjectWords(sentence);
    const hits = wanted.filter((word) => words.includes(word)).length;
    const facts = (sentence.match(/[$£€]\s?\d|\d+(?:\.\d+)?\s?(?:%|mph|km|miles?|kwh|kw|wh|nm|lbs?|kg|dba?|years?|hours?|watts?|inch(?:es)?|cm|mm|ft|feet)\b/gi) ?? []).length;
    const claim = /\b(?:best|better|worst|because|should|recommend|average|costs?|typically|most|least|need|requires?|compared|than)\b/i.test(sentence) ? 1 : 0;
    return { sentence, index, hits, score: hits * 2 + Math.min(facts, 3) * 1.5 + claim - (TELLING.test(sentence) ? 3 : 0) - index / Math.max(40, sentences.length * 4) };
  });
  return scored
    .filter((entry) => entry.hits > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((entry) => entry.sentence);
}

/**
 * Work one topic to the end. `inFront` is asked before each step: the order the
 * person is looking at is the page the live view shows.
 */
export async function researchTopic(
  browser: LiveBrowser,
  lane: string,
  topic: string,
  seen: Set<string>,
  inFront: () => boolean,
  tell: ResearchEvents,
  signal: AbortSignal,
  wanted = PAGES_WANTED,
): Promise<{ findings: Finding[]; refused: Array<{ host: string; reason: string }>; error?: string }> {
  const findings: Finding[] = [];
  const refused: Array<{ host: string; reason: string }> = [];
  tell.searching(topic);
  const results = await browser.search(lane, topic, inFront(), signal);
  signal.throwIfAborted();
  tell.searched(topic, results);
  if (!results.ok) return { findings, refused, error: results.error ?? "the search did not answer" };

  // One page per site: five results from one shop are one opinion.
  const hosts = new Set<string>();
  const queue = results.links.filter((link) => {
    const host = hostOf(link.url);
    if (hosts.has(host) || seen.has(link.url) || /\.(?:pdf|zip|docx?)(?:$|\?)/i.test(link.url) || /(?:^|\.)(?:youtube|facebook|instagram|tiktok|pinterest)\.com$/.test(host)) return false;
    hosts.add(host);
    return true;
  });
  for (const link of queue.slice(0, PAGES_TRIED)) {
    if (findings.length >= wanted) break;
    seen.add(link.url);
    tell.opening(link.url);
    const page = await browser.open(lane, link.url, inFront(), signal);
    signal.throwIfAborted();
    if (!page.ok) {
      refused.push({ host: hostOf(link.url), reason: page.error ?? "it could not be read" });
      tell.read({ ...page, url: link.url }, []);
      continue;
    }
    const points = keyPoints(page.text, topic);
    tell.read(page, points);
    if (points.length === 0) {
      refused.push({ host: hostOf(page.url), reason: "nothing on the page was about this" });
      continue;
    }
    findings.push({ topic, title: page.title || link.title, url: page.url, host: hostOf(page.url), points, ...(page.image ? { image: page.image } : {}), at: Date.now() });
    tell.finding(findings[findings.length - 1]);
    await readDown(browser, lane, inFront, tell, signal);
    tell.scrolled(page); // done with it: the card shows the page from its top again
  }
  return { findings, refused };
}

/**
 * Down the page she is on, a screen at a time, as the live view shows. She
 * stands still the moment the person says something, in the middle of a screen
 * if need be, and goes on from there when they are done.
 */
async function readDown(browser: LiveBrowser, lane: string, inFront: () => boolean, tell: ResearchEvents, signal: AbortSignal): Promise<void> {
  const off = onPersonFloor((talking) => { if (talking) void browser.hold(lane).catch(() => undefined); });
  try {
    for (let screen = 0; screen < SCREENS_READ; ) {
      await whenPersonDone(signal);
      const page = await browser.scroll(lane, inFront(), signal);
      signal.throwIfAborted();
      if (!page.ok) return;
      tell.scrolled(page);
      if (page.held) continue; // the rest of this screen, once they are done
      if (!page.at || page.at.end) return;
      screen += 1;
    }
  } finally {
    off();
  }
}
