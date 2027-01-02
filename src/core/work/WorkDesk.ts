/**
 * LÉLU — THE WORK DESK: several orders at once, each in its own chat.
 *
 * The voice and the chat each had ONE turn: a new sentence cancelled the work
 * the last one had started. The desk takes orders out of that turn. An order
 * lives in its own conversation, works in its own tab of the live browser and
 * shows what it finds as it finds it. Talking over her stops her voice, never
 * her work: nothing in the voice path holds an order's stop.
 *
 * It owns no second pipeline. The chats are MultiChatStore's, the activity is
 * the AgentEventBus' folded by TurnActivity, the windows are UIActionBus', and
 * with no live browser an order is an ordinary AIService turn in its own chat.
 */
import AgentEventBus, { type AgentEvent } from "../agent/AgentEvents";
import UIActionBus from "../cognition/UIActionBus";
import MultiChatStore, { type ChatMessage } from "../multichat/MultiChatStore";
import { bindTask, ownerForTask } from "../multichat/TurnOwnership";
import { emptyActivity, finishActivity, reduceActivity, type ChatActivity } from "../multichat/TurnActivity";
import ProjectStore from "../projects/ProjectStore";
import { speechWorkerRtf } from "../voice/elevenLabsTts";
import { nekoBrowser, type LiveBrowser } from "./liveBrowser";
import { hostOf, researchTopic, type Finding } from "./liveResearch";
import { readOrders, type OrderIntent, type OrderRef } from "./orderLanguage";

export const WORK_PROVIDER = "lelu-work";
export const WORK_TAG = "work-order";
/** Orders worked at the same time; the rest wait their turn and say so. */
export const MAX_WORKING = 3;
/** Order windows left open side by side; older ones fold away, still running. */
export const MAX_OPEN = 2;

export interface WorkOrder {
  id: string;
  conversationId: string;
  title: string;
  project: string | null;
  topics: string[];
  state: "waiting" | "working" | "done" | "stopped";
  folded: boolean;
  findings: Finding[];
  refused: Array<{ host: string; reason: string }>;
  activity: ChatActivity;
  createdAt: number;
  finishedAt?: number;
  /** What is happening this moment, in words. */
  now: string;
  /** Where on the page she is, while she moves down it. */
  reading?: { url: string; top: number; height: number; held: boolean; at: number };
}

/** Something worth saying out loud when she is free to speak. */
export interface WorkNews {
  orderId: string;
  kind: "finding" | "done";
  say: string;
  at: number;
}

export interface DeskAnswer {
  /** What she says back. Empty: nothing needs saying (she was asked to be quiet). */
  reply: string;
  orderIds: string[];
  intents: OrderIntent[];
}

/** Runs one topic as an ordinary turn in the order's own chat, when there is no live browser. */
export type TurnRunner = (conversationId: string, topic: string, signal: AbortSignal) => Promise<void>;

interface Job {
  order: WorkOrder;
  queue: string[];
  controller: AbortController;
  seen: Set<string>;
  taskId: string;
  reportId: string;
}

const aiTurn: TurnRunner = async (conversationId, topic, signal) => {
  const { default: AIService } = await import("../AIService");
  const ai = AIService.getInstance();
  const stop = () => ai.cancelTurn(conversationId);
  signal.addEventListener("abort", stop, { once: true });
  try {
    await ai.chat(topic, undefined, undefined, { conversationId, background: true });
  } finally {
    signal.removeEventListener("abort", stop);
  }
};

const list = (items: string[]): string => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const lower = (title: string): string => (/^[A-Z][a-z]/.test(title) ? title.charAt(0).toLowerCase() + title.slice(1) : title);
/**
 * What a page said, as she says it. Her voice on a machine without a GPU needs
 * many seconds for each second of speech, so there she picks the short point:
 * the whole of it is in the chat, and a long sentence would come after the
 * moment for it has passed.
 */
const firstPoint = (finding: Finding): string => {
  const slow = (speechWorkerRtf() ?? 0) > 1;
  const point = (slow ? finding.points.slice().sort((a, b) => a.length - b.length)[0] : finding.points[0]) ?? finding.title;
  const most = slow ? 90 : 170;
  return point.length > most ? `${point.slice(0, most - 10).replace(/[\s,;:(]+\S*$/, "")}…` : point;
};
/** Her voice is slower than speech: what she says now has to be a sentence she has ready (phrases.txt). The chat shows the rest. */
const slowVoice = (): boolean => (speechWorkerRtf() ?? 0) > 1;
const count = (many: number): string => ["None", "One", "Two", "Three", "Four"][many] ?? String(many);
const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;
const safe = (text: string): string => text.replace(/[[\]|]/g, " ").replace(/\s+/g, " ").trim();

export default class WorkDesk {
  private static instance: WorkDesk | null = null;
  static getInstance(): WorkDesk {
    WorkDesk.instance ??= new WorkDesk();
    return WorkDesk.instance;
  }

  private jobs: Job[] = [];
  private focused: string | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly newsListeners = new Set<(news: WorkNews) => void>();

  constructor(
    private readonly browser: LiveBrowser = nekoBrowser,
    private readonly turn: TurnRunner = aiTurn,
  ) {
    AgentEventBus.getInstance().subscribe((event) => this.fold(event));
  }

  /* ---------------- reading ---------------- */

  orders(): WorkOrder[] {
    return this.jobs.map((job) => job.order);
  }

  /** Is this sentence already made in her voice? Told by the voice (WorkDeskBridge). */
  canSay: (text: string) => boolean = () => false;

  hasWork(): boolean {
    return this.jobs.some((job) => job.order.state === "working" || job.order.state === "waiting");
  }

  focusedId(): string | null {
    return this.focused;
  }

  orderIn(conversationId: string): WorkOrder | null {
    return this.jobs.find((job) => job.order.conversationId === conversationId)?.order ?? null;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  onNews(listener: (news: WorkNews) => void): () => void {
    this.newsListeners.add(listener);
    return () => { this.newsListeners.delete(listener); };
  }

  private refs(): OrderRef[] {
    return this.jobs.map(({ order }) => ({ id: order.id, title: order.title, topics: order.topics, project: order.project, state: order.state, folded: order.folded }));
  }

  /* ---------------- taking orders ---------------- */

  /**
   * Is this for the desk? Returns null when it is ordinary conversation, and the
   * caller carries on exactly as before. `saidIn` is the chat the words were
   * said in; the words and the short reply are kept there.
   */
  async consider(text: string, saidIn: string | null): Promise<DeskAnswer | null> {
    const inOwnChat = saidIn ? this.orderIn(saidIn) : null;
    const intents = readOrders(text, this.refs(), inOwnChat?.id ?? this.focused);
    if (intents.every((intent) => intent.kind === "talk")) return null;
    // "Stop" with nothing running is the conversation's own business.
    if (intents.every((intent) => intent.kind === "hush") && !this.hasWork()) return null;

    const say: string[] = [];
    const touched: string[] = [];
    const fresh: WorkOrder[] = [];
    for (const intent of intents) {
      if (intent.kind === "new") {
        // Two orders in one breath: each chat is opened with its own.
        const own = intents.length > 1 ? `${intent.topic.charAt(0).toUpperCase()}${intent.topic.slice(1)}` : text;
        const order = this.add(intent.topic, intent.title, intent.project, own);
        fresh.push(order);
        touched.push(order.id);
      } else if (intent.kind === "hush") {
        say.push("");
      } else if (intent.kind !== "talk") {
        const done = this.act(intent, saidIn);
        say.push(done.reply);
        touched.push(...done.ids);
      }
    }
    if (fresh.length) {
      say.push(this.startedWords(fresh));
      this.focused = fresh[fresh.length - 1].id;
      this.present(fresh.map((order) => order.id));
    }
    this.pump();
    const reply = say.filter(Boolean).join(" ");
    // "Stop" is answered by her silence. Written down, so the chat does not hold it as a question she still owes.
    if (saidIn) this.keepWords(saidIn, text, reply || "Quiet now. The work goes on.");
    this.changed();
    return { reply, orderIds: [...new Set(touched)], intents };
  }

  private startedWords(fresh: WorkOrder[]): string {
    const others = this.orders().filter((order) => order.state === "working" && !fresh.includes(order)).length;
    const names = fresh.map((order) => (order.project ? `${lower(order.title)}, for ${order.project}` : lower(order.title)));
    const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
    // Short fixed sentences first: her voice has those ready (services/voxcpm/phrases.txt).
    const opening = slowVoice()
      ? fresh.length > 1 ? `${count(fresh.length)} separate jobs. Each gets its own chat.` : "On it. It gets its own chat."
      : fresh.length > 1
      ? `${fresh.length === 2 ? "Two" : fresh.length === 3 ? "Three" : fresh.length} separate jobs. I'm starting them side by side. ${capital(list(names))}.`
      : `On it. ${capital(names[0])}, in its own chat.`;
    if (others + fresh.length > MAX_WORKING) return `${opening} ${others >= MAX_WORKING ? "It starts" : "The last one starts"} as soon as one finishes.`;
    return others ? `${opening} I'm keeping the ${others === 1 ? "other one" : "others"} going.` : opening;
  }

  private add(topic: string, title: string, project: string | null, words: string): WorkOrder {
    const store = MultiChatStore.getInstance();
    const conversation = store.createBackground(title, [WORK_TAG]);
    if (project) {
      const projects = ProjectStore.getInstance();
      const found = projects.list().find((item) => item.name.toLowerCase() === project.toLowerCase());
      store.setProject(conversation.id, (found ?? projects.create({ name: project, description: title }, { conversationId: conversation.id, conversationTitle: title })).id);
    }
    const id = conversation.id;
    const order: WorkOrder = {
      id, conversationId: conversation.id, title, project, topics: [topic], state: "waiting", folded: false,
      findings: [], refused: [], activity: emptyActivity(), createdAt: Date.now(), now: "Waiting to start",
    };
    store.addMessage(conversation.id, { id: crypto.randomUUID(), role: "user", text: words, timestamp: Date.now(), source: "local" });
    this.jobs.push({ order, queue: [topic], controller: new AbortController(), seen: new Set(), taskId: "", reportId: "" });
    return order;
  }

  private act(intent: Exclude<OrderIntent, { kind: "new" | "hush" | "talk" }>, saidIn: string | null): { reply: string; ids: string[] } {
    if (intent.kind === "unclear") {
      return { reply: `Which one? ${list(this.orders().map((order) => lower(order.title)))}.`, ids: [] };
    }
    if (intent.kind === "status") return { reply: this.statusWords(), ids: [] };
    if (intent.kind === "add") {
      const job = this.job(intent.orderId)!;
      job.order.topics.push(intent.topic);
      job.queue.push(intent.topic);
      // Said in the order's own chat, the words are kept there once, below.
      if (saidIn !== job.order.conversationId) MultiChatStore.getInstance().addMessage(job.order.conversationId, { id: crypto.randomUUID(), role: "user", text: intent.topic, timestamp: Date.now(), source: "local" });
      if (job.order.state === "done" || job.order.state === "stopped") this.reopen(job);
      return { reply: "On it. Adding that to the same chat.", ids: [job.order.id] };
    }
    const targets = intent.orderIds.map((id) => this.job(id)).filter((job): job is Job => Boolean(job));
    if (!targets.length) return { reply: "There's nothing else open.", ids: [] };
    const names = list(targets.map((job) => lower(job.order.title)));
    const ids = targets.map((job) => job.order.id);
    switch (intent.kind) {
      case "minimize": {
        for (const job of targets) this.fold1(job.order);
        const working = targets.filter((job) => job.order.state === "working").length;
        return { reply: `Folded away.${ids.length > 1 && !slowVoice() ? ` ${names.charAt(0).toUpperCase()}${names.slice(1)}.` : ""}${working ? ` ${working === 1 ? "It's" : "They're"} still running.` : ""}`, ids };
      }
      case "show":
        this.focused = ids[0];
        this.present(ids);
        // "Here it is." is one of her prepared lines, so a reopened chat answers at once.
        return { reply: ids.length === 1 ? "Here it is." : slowVoice() ? "Here they are." : `Here's ${names}.`, ids };
      case "stop":
        for (const job of targets) this.stop(job.order.id);
        return { reply: `Stopped.${ids.length > 1 ? ` ${names.charAt(0).toUpperCase()}${names.slice(1)}.` : " What it found stays in its chat."}`, ids };
      case "resume":
        for (const job of targets) if (job.order.state !== "working" && job.order.state !== "waiting") { job.queue.push(job.order.topics[job.order.topics.length - 1]); this.reopen(job); }
        return { reply: ids.length > 1 ? `Picking ${names} back up.` : "Picking it back up.", ids };
      case "report":
        this.focused = ids[0];
        this.present(ids);
        return { reply: targets.map((job) => this.reportWords(job.order)).join(" "), ids };
    }
  }

  private reopen(job: Job): void {
    job.controller = new AbortController();
    job.order.state = "waiting";
    job.order.finishedAt = undefined;
  }

  private statusWords(): string {
    if (slowVoice()) {
      const running = this.orders().filter((order) => order.state === "working" || order.state === "waiting").length;
      const finished = this.orders().filter((order) => order.state === "done").length;
      const words = [finished ? `${count(finished)} ${finished === 1 ? "is" : "are"} finished.` : "", running ? `${count(running)} ${running === 1 ? "is" : "are"} still running.` : ""].filter(Boolean).join(" ");
      if (words) return words;
    }
    const words = this.orders().slice(-4).map((order) => {
      const found = order.findings.length ? plural(order.findings.length, "result") : "nothing yet";
      return `${order.title}: ${order.state === "done" ? `finished, ${found}` : order.state === "stopped" ? `stopped, ${found}` : order.state === "waiting" ? "waiting its turn" : `working, ${found} so far`}.`;
    });
    return words.join(" ");
  }

  private reportWords(order: WorkOrder): string {
    if (slowVoice()) {
      if (!order.findings.length && order.state === "working") return "Nothing solid yet. I'm still reading.";
      const lines = order.findings.map((finding) => `${finding.host} says: ${firstPoint(finding)}`).reverse();
      // One she has already made in her voice is heard at once; otherwise the newest.
      if (lines.length) return `Here's what I found. ${lines.find((line) => this.canSay(line)) ?? lines[0]} ${plural(order.findings.length, "result")} for ${lower(order.title)}.`;
    }
    if (!order.findings.length) return order.state === "working" ? `Nothing solid yet on ${lower(order.title)}. I'm still reading.` : `I found nothing I could use on ${lower(order.title)}.`;
    const top = order.findings.slice(-2);
    return `${order.title}: ${plural(order.findings.length, "result")}${order.state === "working" ? " so far" : ""}. ${top.map((finding) => `${finding.host} says: ${firstPoint(finding)}`).join(" ")}`;
  }

  /** The words and the short answer, in the chat they were said in. */
  private keepWords(conversationId: string, text: string, reply: string): void {
    const store = MultiChatStore.getInstance();
    if (!store.get(conversationId)) return;
    store.addMessage(conversationId, { id: crypto.randomUUID(), role: "user", text, timestamp: Date.now(), source: "local" });
    if (reply) store.addMessage(conversationId, { id: crypto.randomUUID(), role: "assistant", text: reply, timestamp: Date.now(), source: "local", provider: WORK_PROVIDER });
  }

  /* ---------------- windows ---------------- */

  /** Put these in front, and fold what is no longer the point. */
  private present(ids: string[]): void {
    const wanted = ids.slice(-MAX_OPEN);
    const open = this.orders().filter((order) => !order.folded && !wanted.includes(order.id));
    // The newest still-open ones keep their place while there is room.
    const keep = open.slice().reverse().slice(0, Math.max(0, MAX_OPEN - wanted.length)).map((order) => order.id);
    for (const order of this.orders()) {
      if (wanted.includes(order.id) || keep.includes(order.id)) order.folded = false;
      else if (!order.folded) this.fold1(order);
    }
    const shown = [...wanted.slice().reverse(), ...keep];
    UIActionBus.getInstance().dispatch({
      type: "arrange_workspace",
      target: shown.length > 1 ? "split" : "auto",
      modules: shown.map((id) => `chat:${id}`),
      reason: "The order in hand is in front; what was found before it is folded, still running.",
      initiatedBy: "lelu",
    });
  }

  private fold1(order: WorkOrder): void {
    order.folded = true;
    if (this.focused === order.id) this.focused = this.orders().filter((other) => !other.folded).pop()?.id ?? null;
    UIActionBus.getInstance().dispatch({ type: "minimize_module", target: `chat:${order.conversationId}`, reason: "Folded away while its work goes on.", initiatedBy: "lelu" });
  }

  /** A window the person folded or opened by hand counts too. */
  noteWindow(conversationId: string, folded: boolean): void {
    const order = this.orderIn(conversationId);
    if (!order || order.folded === folded) return;
    order.folded = folded;
    if (!folded) this.focused = order.id;
    this.changed();
  }

  /* ---------------- working ---------------- */

  private job(id: string): Job | undefined {
    return this.jobs.find((job) => job.order.id === id);
  }

  stop(id: string): void {
    const job = this.job(id);
    if (!job || job.order.state === "done" || job.order.state === "stopped") return;
    const wasWaiting = job.order.state === "waiting";
    job.queue = [];
    job.order.state = "stopped";
    job.controller.abort();
    if (wasWaiting) this.changed();
  }

  private pump(): void {
    for (const job of this.jobs) {
      if (this.jobs.filter((other) => other.order.state === "working").length >= MAX_WORKING) return;
      if (job.order.state !== "waiting") continue;
      job.order.state = "working";
      void this.work(job);
    }
  }

  private async work(job: Job): Promise<void> {
    const { order } = job;
    const store = MultiChatStore.getInstance();
    const { signal } = job.controller;
    job.taskId = `work-${order.id}-${Date.now().toString(36)}`;
    job.reportId = crypto.randomUUID();
    bindTask(job.taskId, order.conversationId);
    order.activity = emptyActivity();
    store.setProcessing(order.conversationId, true);
    const before = order.findings.length;
    let error: string | undefined;
    let live = false;
    try {
      while (job.queue.length && !signal.aborted) {
        const topic = job.queue.shift()!;
        live = await this.browser.ready();
        if (!live) {
          order.now = `Working on ${lower(topic)}`;
          await this.turn(order.conversationId, topic, signal);
          continue;
        }
        const result = await researchTopic(this.browser, `order-${order.id}`, topic, job.seen, () => this.focused === order.id, this.telling(job), signal);
        order.refused.push(...result.refused);
        error = result.error;
      }
    } catch (caught) {
      if (!signal.aborted) error = caught instanceof Error ? caught.message : String(caught);
    }
    if (live) void this.browser.close(`order-${order.id}`).catch(() => undefined);
    // Resumed while this run was being stopped: the next run owns the state.
    const superseded = job.controller.signal !== signal;
    if (!superseded) {
      order.state = signal.aborted ? "stopped" : "done";
      order.finishedAt = Date.now();
    }
    order.activity = finishActivity(order.activity, Boolean(error) && order.findings.length === before);
    order.now = order.state === "stopped" ? "Stopped" : "Finished";
    if (live || error) this.writeReport(job, error);
    store.setProcessing(order.conversationId, false);
    if (!signal.aborted) {
      const found = order.findings.length;
      const first = order.findings[before];
      this.news({
        orderId: order.id, kind: "done", at: Date.now(),
        say: found > before && slowVoice() ? `One is finished. ${first.host} says: ${firstPoint(first)}`
          : found > before ? `One is finished. ${order.title}: ${plural(found, "result")}. ${first ? `${first.host} says: ${firstPoint(first)}` : ""}`.trim()
          : error || live ? `I couldn't get results for ${lower(order.title)}. ${error ? `The reason: ${error}.` : "The pages had nothing on it."}`
          : this.turnWords(order),
      });
    }
    this.pump();
    this.changed();
  }

  /** With no live browser the order was answered as a turn: say how that answer begins. */
  private turnWords(order: WorkOrder): string {
    const last = [...(MultiChatStore.getInstance().get(order.conversationId)?.messages ?? [])].reverse().find((message) => message.role === "assistant");
    const head = last?.text.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ").slice(0, 320);
    return head ? `On ${lower(order.title)}: ${head}` : `${order.title} ended without an answer.`;
  }

  /** Each real step becomes an event of this order, and a line in its chat. */
  private telling(job: Job) {
    const { order, taskId } = job;
    const bus = AgentEventBus.getInstance();
    return {
      searching: (query: string) => {
        order.now = `Searching for ${query}`;
        bus.emit({ type: "tool_started", taskId, tool: "research.web", label: `Searching the web for “${query}”` });
        this.writeProgress(job);
      },
      searched: (query: string, page: { ok: boolean; engine?: string; error?: string; ms?: number; links: Array<{ title: string; url: string; snippet: string }> }) => {
        bus.emit({
          type: "tool_result", taskId, tool: "research.web", query, provider: page.engine, durationMs: page.ms,
          result: page.ok ? `${page.links.length} results from ${page.engine ?? "the web"}` : page.error,
          results: page.links.map((link) => ({ title: link.title, url: link.url, content: link.snippet, source: hostOf(link.url) })),
          status: page.ok ? "complete" : "error",
        });
      },
      opening: (url: string) => {
        order.now = `Opening ${hostOf(url)}`;
        bus.emit({ type: "browser_opened", taskId, url });
        this.writeProgress(job);
      },
      read: (page: { ok: boolean; status: "read" | "blocked" | "error"; url: string; title: string; error?: string; image?: string }, points: string[]) => {
        order.now = page.ok ? `Reading ${hostOf(page.url)}` : `${hostOf(page.url)} could not be read`;
        bus.emit({ type: "browser_navigation", taskId, url: page.url });
        bus.emit({
          type: "browser_result", taskId, url: page.url, title: page.title, status: page.status, error: page.error,
          excerpt: page.ok ? points.join("\n") || "Nothing here was about the question." : undefined,
          ...(page.image ? { image: page.image } : {}),
        });
      },
      scrolled: (page: { url: string; image?: string; at?: { top: number; height: number }; held?: boolean }) => {
        order.reading = page.at || page.held
          ? { url: page.url, top: page.at?.top ?? order.reading?.top ?? 0, height: page.at?.height ?? order.reading?.height ?? 0, held: page.held === true, at: Date.now() }
          : undefined;
        if (page.image) bus.emit({ type: "browser_scrolled", taskId, url: page.url, image: page.image });
      },
      finding: (finding: Finding) => {
        order.findings.push(finding);
        this.writeProgress(job);
        this.news({ orderId: order.id, kind: "finding", at: Date.now(), say: `I found something. ${finding.host} says: ${firstPoint(finding)}` });
      },
    };
  }

  private fold(event: AgentEvent): void {
    const owner = "taskId" in event ? ownerForTask(event.taskId as string | undefined) : null;
    const job = owner ? this.jobs.find((item) => item.order.conversationId === owner && item.order.state === "working") : undefined;
    if (!job) return;
    const next = reduceActivity(job.order.activity, event);
    if (next === job.order.activity) return;
    job.order.activity = next;
    this.changed();
  }

  /** While she works: the newest finding in full, the earlier ones folded to a line each. */
  private writeProgress(job: Job): void {
    const { order } = job;
    const newest = order.findings[order.findings.length - 1];
    const earlier = order.findings.slice(0, -1);
    // Her replies carry no markdown but links (ReplyChecks): paragraphs do the layout.
    const lines = [`${order.now}…`];
    if (newest) lines.push(`Newest: [${safe(newest.title)}](${newest.url})`, newest.points.join("\n\n"));
    if (earlier.length) lines.push(`Earlier, folded: ${earlier.map((finding) => `[${finding.host}](${finding.url})`).join(" · ")}`);
    this.write(job, lines.join("\n\n"));
  }

  /** At the end: every result, side by side, each with its page. */
  private writeReport(job: Job, error?: string): void {
    const { order } = job;
    const lines: string[] = [];
    const stopped = order.state === "stopped";
    if (order.findings.length) {
      lines.push(`${plural(order.findings.length, "result")} for ${lower(order.title)}${stopped ? " (stopped before the end)" : ""}`);
      for (const topic of order.topics) {
        const mine = order.findings.filter((finding) => finding.topic === topic);
        if (!mine.length) continue;
        if (order.topics.length > 1) lines.push(`${topic.charAt(0).toUpperCase()}${topic.slice(1)}:`);
        mine.forEach((finding, index) => lines.push(`${index + 1}. [${safe(finding.title)}](${finding.url}) (${finding.host})`, finding.points.join("\n\n")));
      }
      lines.push("The lines are the pages' own words.");
    } else {
      lines.push(stopped ? "Stopped before anything was found." : `I found nothing I could use on ${lower(order.title)}.${error ? ` The reason: ${error}.` : ""}`);
    }
    if (order.refused.length) lines.push(`Not used: ${order.refused.map((entry) => `${entry.host} (${entry.reason})`).join("; ")}.`);
    this.write(job, lines.join("\n\n"));
  }

  private write(job: Job, text: string): void {
    const message: ChatMessage = { id: job.reportId, role: "assistant", text, timestamp: Date.now(), source: "local", provider: WORK_PROVIDER, activity: job.order.activity };
    MultiChatStore.getInstance().upsertMessage(job.order.conversationId, message);
    this.changed();
  }

  private news(news: WorkNews): void {
    for (const listener of this.newsListeners) listener(news);
  }

  private changed(): void {
    for (const listener of this.listeners) listener();
  }

  /**
   * A page that was closed mid-order leaves a report that still says "working".
   * Said once at start, from the chats themselves.
   */
  static settleInterrupted(): void {
    const store = MultiChatStore.getInstance();
    for (const conversation of store.list()) {
      if (!conversation.tags.includes(WORK_TAG)) continue;
      const last = conversation.messages[conversation.messages.length - 1];
      if (last?.provider !== WORK_PROVIDER || last.activity?.status !== "running") continue;
      store.upsertMessage(conversation.id, { ...last, text: `${last.text}\n\nThe page was closed before this finished. Ask again to carry on.`, activity: finishActivity(last.activity, true) });
      store.setProcessing(conversation.id, false);
    }
  }
}
