/**
 * LÉLU — WHAT KIND OF THING WAS JUST SAID (pure, no model)
 *
 * While she is working, a sentence can be a new order, a change to one that is
 * already running, a request about the windows, or plain talk. Getting this
 * wrong loses work, so it is decided here by rules that can be read and tested,
 * before anything is cancelled or opened. When the words do not clearly say,
 * the answer is `talk` and the conversation handles it as it always did.
 */

export interface OrderRef {
  id: string;
  title: string;
  /** Every question this order holds, its first one first. */
  topics: string[];
  project?: string | null;
  state: "waiting" | "working" | "done" | "stopped";
  /** Is its window folded away? */
  folded: boolean;
}

export type OrderIntent =
  | { kind: "new"; topic: string; title: string; project: string | null }
  | { kind: "add"; orderId: string; topic: string }
  | { kind: "minimize" | "show" | "stop" | "resume" | "report"; orderIds: string[] }
  | { kind: "status" }
  | { kind: "hush" }
  | { kind: "unclear"; about: "minimize" | "show" | "stop" }
  | { kind: "talk" };

const WORK_VERB =
  "(?:do (?:some |a bit of )?research (?:on|into|about)|research|look up|look into|look for|look at|search (?:the (?:web|internet) )?(?:for|up|about)|search|find out(?: about)?|find(?: me| us)?|browse(?: for)?|investigate|dig (?:into|up)|read up on|check out|check(?: on)?|compare|go (?:and )?(?:find|look up|look for|research)|go through|get me (?:information|info|details|some information) (?:on|about)|pull up (?:information|info|articles) (?:on|about))";
/** Asked politely or in passing: "okay, can you please also …". */
const LEAD_IN =
  "(?:(?:okay|ok|alright|all right|right|so|and|then|now|next|also|plus|oh|hey|lelu|lélu|lulu|please|actually|meanwhile|wait|hold on|first|second|secondly|third|thirdly|finally|lastly|after that|at the same time|while (?:you(?:'re| are)|that(?:'s| is)) (?:doing|running|working|at it)[^,]{0,24}|another (?:one|thing|order)|one more(?: thing)?|new (?:order|request|task)|separately|(?:can|could|would|will) you|i (?:also )?(?:want|need|would like|'d like) you to|i'd like you to|let's|go ahead and|start|begin|just|for me)[\\s,.:;-]+)*";
const NEW_ORDER = new RegExp(`^${LEAD_IN}(?<verb>${WORK_VERB})\\s+(?<topic>.+)$`, "i");
/** Where one breath holds two orders: "… and also look up …", "… then research …". */
const SPLIT = new RegExp(`(?:[,.;]\\s*|\\s+)(?:(?:and|then|also|plus|after that|as well as|at the same time|second(?:ly)?|third(?:ly)?|next|separately|while you're at it)[\\s,]+)+(?:please\\s+)?(?=${WORK_VERB}\\s)|[.;]\\s+(?=${LEAD_IN}${WORK_VERB}\\s)`, "gi");

/** Her own things, or making something: other parts of her already do these. */
const NOT_RESEARCH =
  /\b(?:my|your|our) (?:memory|memories|files?|chats?|conversations?|avatar|settings|email|emails|inbox|calendar|photos?|camera|wardrobe|outfits?|code(?:base)?|repo(?:sitory)?)\b|\b(?:this|the) (?:image|photo|picture|screen|file|code|repo|repository)\b/i;
/** Asked and answered in a breath: the knowledge tools already do these in the conversation itself. */
const QUICK = /^(?:the |today'?s |tomorrow'?s |what(?:'s| is) the )?(?:weather|forecast|temperature|time|date|news|headlines)\b/i;
const PRONOUN_TOPIC = /^(?:it|that|this|them|those|these|one|something|everything|anything|out|again|more|you|me|mine|yours|a way|the (?:time|window|windows))\b[.!?]*$/i;

const STOP_WORDS = new Set(
  "a an the of for to on in at by with from and or but is are be do does did what which who how why when where much many some any me us my your our please best good top new latest about into up out it that this them those these one ones thing things stuff search research look find check compare tell show window chat order project work working results result page pages minimize minimise hide fold shrink close stop keep going go back bring open can you could would also just now".split(" "),
);

/** Words that carry the subject, cut to a stem so "bikes", "bike" and "biking" meet. */
export function subjectWords(text: string): string[] {
  return [
    ...new Set(
      text
        .toLowerCase()
        .replace(/\be[\s-]?bikes?\b/g, "ebike")
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .split(/\s+/)
        .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
        .map((word) => word.replace(/(?:ies)$/, "y").replace(/(?:ing|ers|er|es|s)$/, (end) => (word.length - end.length >= 3 ? "" : end))),
    ),
  ];
}

/** Two stems are the same word when they match, or differ by one letter a recogniser misheard. */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return ra.slice(1) === rb || ra === rb.slice(1) || ra.slice(1) === rb.slice(1);
}

const ORDINALS: Array<[RegExp, (count: number) => number]> = [
  [/\b(?:first|1st|number one|one before those)\b/i, () => 0],
  [/\b(?:second|2nd|number two)\b/i, () => 1],
  [/\b(?:third|3rd|number three)\b/i, () => 2],
  [/\b(?:fourth|4th|number four)\b/i, () => 3],
  [/\b(?:last|latest|newest|most recent)\b/i, (count) => count - 1],
  [/\b(?:old|older|oldest|earlier|earliest)\b/i, () => 0],
];

/** Which orders do these words name? Nothing is guessed: no match is no match. */
export function ordersNamed(text: string, orders: OrderRef[]): OrderRef[] {
  if (!orders.length) return [];
  const said = subjectWords(text);
  const scored = orders.map((order) => {
    const own = subjectWords([order.title, order.project ?? "", ...order.topics].join(" "));
    return { order, score: said.filter((word) => own.some((mine) => sameWord(word, mine))).length };
  });
  const best = Math.max(...scored.map((entry) => entry.score));
  if (best > 0) {
    // "the solar and the keyboard ones" names two; a word two orders share names neither more than the other.
    const wordsFor = (order: OrderRef) => {
      const own = subjectWords([order.title, order.project ?? "", ...order.topics].join(" "));
      return said.filter((word) => own.some((mine) => sameWord(word, mine)));
    };
    const shared = (word: string) => orders.filter((order) => wordsFor(order).includes(word)).length > 1;
    const clear = scored.filter((entry) => wordsFor(entry.order).some((word) => !shared(word)));
    return (clear.length ? clear : scored.filter((entry) => entry.score === best)).map((entry) => entry.order);
  }
  for (const [pattern, index] of ORDINALS) if (pattern.test(text)) return orders[index(orders.length)] ? [orders[index(orders.length)]] : [];
  return [];
}

function tidyTopic(raw: string): string {
  return raw
    .replace(/^(?:some|any|all the|information (?:on|about)|info (?:on|about)|out about|about|for|on|into)\s+/i, "")
    .replace(/[\s,]*(?:\b(?:for me|please|thanks|thank you|right now|okay|ok|as well|too|while you(?:'re| are) at it|at the same time|in the background)\b[\s,.!]*)+$/i, "")
    .replace(/[\s.,!?;:]+$/g, "")
    .trim();
}

export function titleFor(topic: string): string {
  const words = topic.replace(/^(?:the|a|an|what|which|how (?:much|many|do|to)|whether)\s+/i, "").split(/\s+/);
  const title = words.slice(0, 7).join(" ").slice(0, 52).trim();
  return title.charAt(0).toUpperCase() + title.slice(1);
}

/** "for my garden shed project, look up …" / "new project called garden shed: …" */
function takeProject(text: string): { project: string | null; rest: string } {
  const patterns = [
    /^(?:.{0,40}?\b)?(?:new|different|another|separate|second) project\s*(?:called|named|for|about|on|:|,)\s*(?<name>[^,.:;]{2,48}?)\s*(?:[,.:;]|\s+and\s+)\s*(?<rest>.+)$/i,
    /^(?:.{0,40}?\b)?(?:for|on|under|in) (?:the|my|our|a (?:new|different) project called)\s+(?<name>[\p{L}\p{N}' -]{2,40}?)\s+project\s*[,.:;]?\s*(?<rest>.+)$/iu,
    /^(?<rest>.+?)[,\s]+(?:for|under|in) (?:the|my|our)\s+(?<name>[\p{L}\p{N}' -]{2,40}?)\s+project[.!]?$/iu,
  ];
  for (const pattern of patterns) {
    const groups = pattern.exec(text)?.groups;
    if (groups?.name && groups.rest && !/^(?:same|other|this|that|new|different|first|second)$/i.test(groups.name.trim())) {
      return { project: groups.name.trim().replace(/^./, (c) => c.toUpperCase()), rest: groups.rest.trim() };
    }
  }
  return { project: null, rest: text };
}

const OTHERS = /\b(?:others?|other (?:ones?|two|windows?|chats?)|everything else|the rest|all the other|old (?:ones|stuff|info|information|results|windows|chats))\b/i;
const ALL = /\b(?:all|everything|all of (?:it|them|those)|both|them all)\b/i;

function windowsIntent(text: string, kind: "minimize" | "show" | "stop" | "resume" | "report", orders: OrderRef[], focusedId: string | null): OrderIntent | null {
  if (!orders.length) return null;
  const named = ordersNamed(text, orders);
  // "minimise everything except the solar one", "hide the others, keep solar".
  if (/\b(?:except|but (?:not )?(?:the|for)|apart from|other than)\b/i.test(text) && named.length) {
    return { kind, orderIds: orders.filter((order) => !named.includes(order)).map((order) => order.id) };
  }
  if (OTHERS.test(text)) {
    const kept = named.length ? named.map((order) => order.id) : [focusedId ?? orders[orders.length - 1].id];
    return { kind, orderIds: orders.filter((order) => !kept.includes(order.id)).map((order) => order.id) };
  }
  if (named.length) return { kind, orderIds: named.map((order) => order.id) };
  if (ALL.test(text)) return { kind, orderIds: orders.map((order) => order.id) };
  if (/\b(?:it|that|this|that one|this one)\b/i.test(text)) {
    const id = focusedId ?? (orders.length === 1 ? orders[0].id : null);
    if (id) return { kind, orderIds: [id] };
  }
  return null;
}

const joined = (subject: string, more: string): string => `${subject} ${more.replace(/^(?:the|a|an|their|its)\s+/i, "")}`.replace(/^the\s+/i, "");
const SEPARATE = /\b(?:new|another|separate|different|second|third) (?:order|request|task|search|chat|one)\b|\bseparately\b/i;
/** "start a new project called garden shed", said before the order it holds. */
const PROJECT_ONLY = /\bproject\s*(?:called|named|for|about|:)?\s*(?<name>[\p{L}\p{N}' -]{2,40}?)[\s,.:;]*$/iu;

/** One sentence with no second order inside it. */
function readOne(raw: string, orders: OrderRef[], focusedId: string | null, separate: boolean): OrderIntent {
  const text = raw.trim().replace(/\s+/g, " ");
  const bare = text.toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, " ").replace(/\s+/g, " ").trim();

  if (/^(?:(?:ok(?:ay)?|hey|lelu|lulu|please|wait) )*(?:stop|stop talking|be quiet|quiet|hush|shush|pause|hold on|wait|one second|one sec|hang on|enough|stop there|hold that thought)(?: (?:a|one|for a) (?:second|sec|moment|minute))?(?: (?:please|lelu|talking|speaking))*$/.test(bare)) return { kind: "hush" };

  if (orders.length) {
    // The ears may write "Minimized the solar one." for "Minimize the solar one.",
    // or "HUT AWAYING the others!" for "Put away the others." (both measured).
    if (/^minimi[sz]ed\b|\b(?:minimi[sz]e|fold|shrink|tuck|hide|put away|move (?:it |that )?(?:aside|away)|collapse|close|get rid of|clear away)\b|\b(?:put|hut)\b(?:\s+\w+){0,3}\s+away(?:ing)?\b/i.test(text)) {
      return windowsIntent(text, "minimize", orders, focusedId) ?? (/\b(?:one|chat|window|results?)\b/i.test(text) ? { kind: "unclear", about: "minimize" } : { kind: "talk" });
    }
    if (/\b(?:stop|cancel|drop|forget|quit|end|abandon)\b/i.test(text) && !/\bdon'?t (?:stop|cancel|drop)\b/i.test(text)) {
      const stop = windowsIntent(text, "stop", orders, focusedId);
      if (stop) return stop;
    }
    if (/\b(?:resume|pick (?:it |that )?back up|carry on with|continue with|restart|go back to work on)\b/i.test(text)) {
      const resume = windowsIntent(text, "resume", orders, focusedId);
      if (resume) return resume;
    }
    if (/\b(?:what (?:did|have) you (?:found?|find|got|get|learn(?:ed)?)|what'?s (?:new|the latest)|tell me (?:about|what)|read me|give me (?:the )?(?:results?|findings|answers?|summary)|any (?:luck|results|news)|summari[sz]e)\b/i.test(text)) {
      const report = windowsIntent(text, "report", orders, focusedId);
      if (report && ordersNamed(text, orders).length) return report;
      if (/\b(?:so far|you found?|you find|you got|results|findings)\b/i.test(text)) return { kind: "status" };
    }
    // "bring back" and recogniser near-misses such as "ring back" both reopen a folded chat.
    if (/\b(?:show(?: me)?|(?:bring|ring|put|fetch)\s+(?:up|back)|open|pull up|maximi[sz]e|go back to|switch (?:back )?to|put up|enlarge|expand|restore|see)\b/i.test(text) && !new RegExp(`^${LEAD_IN}${WORK_VERB}\\s`, "i").test(text)) {
      const show = windowsIntent(text, "show", orders, focusedId);
      if (show && (ordersNamed(text, orders).length || ALL.test(text))) return show;
    }
    if (/\b(?:how(?:'s| is| are) (?:it|that|everything|things|the (?:work|research|orders?)|they|those)(?: all)? (?:going|coming(?: along)?|doing)|where are (?:we|you) (?:at|with)|what are you (?:doing|working on)|are you (?:still working|done|finished)|status|progress|how many (?:things|orders|searches))\b/i.test(text)) return { kind: "status" };
  }

  // "for the e-bikes, also check the battery range": an order addressed by name.
  const aside = /^(?:.{0,24}?\b)?(?:for|on|about|with|to) (?:the |that |those |my )?(?<which>[^,]{2,40}?)(?: (?:one|order|search|research|chat))?,\s*(?<rest>.+)$/i.exec(text)?.groups;
  const addressed = aside && !/\bproject\b/i.test(aside.which) ? ordersNamed(aside.which, orders) : [];
  const extra = addressed.length === 1 ? NEW_ORDER.exec(aside!.rest)?.groups?.topic : undefined;
  if (extra) return { kind: "add", orderId: addressed[0].id, topic: joined(addressed[0].topics[0], tidyTopic(extra)) };

  const { project, rest } = takeProject(text);
  const match = NEW_ORDER.exec(rest);
  if (!match?.groups) return { kind: "talk" };
  const topic = tidyTopic(match.groups.topic);
  const verb = match.groups.verb.toLowerCase();
  // "check" and "look at" are everyday words; they order work only with a subject behind them.
  if (!topic || PRONOUN_TOPIC.test(topic) || NOT_RESEARCH.test(topic) || QUICK.test(topic)) return { kind: "talk" };
  if (/^(?:find|check|look at|search)$/.test(verb) && subjectWords(topic).length === 0) return { kind: "talk" };

  if (!project && orders.length) {
    // "also check the price of those": more about the order in hand.
    const tail = /^(?<what>.+?)\s+(?:of|for|on|about|in|with) (?:those|these|them|it|that|that one|the same (?:ones?|thing))$/i.exec(topic);
    if (tail?.groups) {
      const target = orders.find((order) => order.id === focusedId) ?? orders[orders.length - 1];
      return { kind: "add", orderId: target.id, topic: joined(target.topics[0], tidyTopic(tail.groups.what)) };
    }
    // The same subject again with something added is the same order, unless a new one was asked for.
    if (!separate) {
      const words = subjectWords(topic);
      const same = orders.filter((order) => {
        const own = subjectWords(order.topics[0]);
        const common = words.filter((word) => own.some((mine) => sameWord(word, mine))).length;
        return common >= 2 || (common === 1 && Math.min(own.length, words.length) === 1);
      });
      if (same.length === 1) return { kind: "add", orderId: same[0].id, topic };
    }
  }
  return { kind: "new", topic, title: titleFor(topic), project };
}

/** Everything one utterance asks for, in the order it was said. */
export function readOrders(raw: string, orders: OrderRef[] = [], focusedId: string | null = null): OrderIntent[] {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text) return [{ kind: "talk" }];
  const separate = SEPARATE.test(text);
  const parts = text.split(SPLIT).map((part) => part?.trim()).filter((part): part is string => Boolean(part));
  // "For the e-bikes, also check the range" is one order addressed to another, not two.
  const addressed = /^(?:.{0,24}?\b)?(?:for|on|about|with) (?:the|that|those|my)\b[^,]{2,40}$/i.test(parts[0] ?? "") && ordersNamed(parts[0], orders).length === 1;
  if (parts.length > 1 && !(addressed && parts.length === 2)) {
    let project: string | null = null;
    const read: OrderIntent[] = [];
    for (const part of parts) {
      let intent = readOne(part, orders, focusedId, separate || project !== null);
      const name = intent.kind === "talk" ? PROJECT_ONLY.exec(part)?.groups?.name : undefined;
      if (name) {
        project = name.trim().replace(/^./, (c) => c.toUpperCase());
        continue;
      }
      if (intent.kind === "new" && project && !intent.project) intent = { ...intent, project };
      read.push(intent);
    }
    // Chatter around the orders ("thanks, that's great. Now look up …") does not hide them.
    const asked = read.filter((intent) => intent.kind !== "talk");
    if (asked.length) return asked;
  }
  return [readOne(text, orders, focusedId, separate)];
}
