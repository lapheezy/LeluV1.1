/**
 * ==========================================================
 * LÉLU — THE LANE LEDGER
 *
 * PART 13. Groq's 200,000-token day went to 199,921 in 38 minutes and nobody
 * had the numbers in front of them, so the next run started blind and spent the
 * last of it on an analysis ask. OpenRouter's first two keys were at their free
 * daily limit at the same time.
 *
 * This module keeps one small record per day, per MODEL, and answers two
 * questions: which lane has room, and how long until one frees. Part 14 answered
 * the first by hand — `GROQ_MODEL=qwen/qwen3.8-27b` — and the ledger knew
 * `gpt-oss-120b` was spent the whole time. Part 15 lets the loop read it.
 *
 * The key is `provider:model`, because a provider's budget is not one budget:
 * Groq's `openai/gpt-oss-120b` was at 196,537 of 200,000 while
 * `qwen/qwen3.8-27b` had its own bucket and answered in 455 ms.
 *
 * Everything here is pure. The disk helpers live in the API plugin, so the
 * workflow can import this module without a Node API.
 * ==========================================================
 */

export interface LaneUse {
  provider: string;
  /** The model that answered or refused; null when the lane did not say. */
  model: string | null;
  day: string;
  at: string;
  ok: boolean;
  /** The largest answer this call allowed, so a small probe is not counted as a long ask. */
  maxTokens: number | null;
  /** What the provider said the call cost, when it said. */
  tokens: number | null;
  detail: string;
}

export interface LaneSummary {
  provider: string;
  model: string | null;
  requests: number;
  ok: number;
  failed: number;
  tokens: number;
  lastStatus: string;
  lastDetail: string;
  /** ISO time the lane says it will have room again, when it said. */
  limitedUntil: string | null;
  /** The lane's own numbers from its refusal: what it used and what its day is. */
  usedTokens: number | null;
  limitTokens: number | null;
  /** What the refusal said this key can still afford, in tokens (OpenRouter's 402 says so). */
  affordableTokens?: number | null;
  /** Empty choices with finish_reason length today (hidden reasoning spent the ask). */
  emptyChoices?: number;
  /** Largest ask that came back as an empty choice today, in output tokens. */
  emptyChoiceTokens?: number | null;
}

export interface LaneDay {
  day: string;
  lanes: Record<string, LaneSummary>;
}

/** One model is one budget. The key says which. */
export function laneKey(provider: string, model: string | null): string {
  return `${provider}:${model ?? "default"}`;
}

/**
 * The models the loop knows how to ask for, in the order it would rather have
 * them. Each is a separate bucket at its provider; the ledger decides which one
 * has room, this list only says what is askable at all.
 *
 * `openai/gpt-oss-120b` is Groq's default and its biggest bucket, but it is one
 * bucket: on 2026-12-14 it was spent before 10:00 and the loop still started on
 * it. `qwen/qwen3.8-27b` is the same provider with its own day.
 */
export const LANE_CANDIDATES: ReadonlyArray<{ provider: string; model: string }> = [
  { provider: "Groq", model: "openai/gpt-oss-120b" },
  { provider: "OpenRouter", model: "nvidia/nemotron-3-ultra-550b-a55b:free" },
  { provider: "Groq", model: "qwen/qwen3.8-27b" },
];

export function emptyLaneDay(day: string): LaneDay {
  return { day, lanes: {} };
}

/**
 * What a provider's refusal says about its own budget.
 *
 * Two shapes are measured: Groq's `on tokens per day (TPD): Limit 200000, Used
 * 199921` with `Please try again in 45m59.183999999s`, and OpenRouter's
 * `429 free-models-per-day` with a reset timestamp. Both are read here; a
 * message that says neither returns nulls rather than a guess.
 */
export function parseLaneRefusal(
  detail: string,
  at = Date.now(),
): {
  used: number | null;
  limit: number | null;
  affordable: number | null;
  waitSeconds: number | null;
  limitedUntil: string | null;
} {
  const used = Number(detail.match(/Used\s+(\d+)/i)?.[1] ?? NaN);
  const limit = Number(detail.match(/Limit\s+(\d+)/i)?.[1] ?? NaN);
  /*
   * OpenRouter's 402 is a budget statement too: "You requested up to 6000
   * tokens, but can only afford 848." Part 15 kept asking for 6000 after it.
   */
  const affordable = Number(detail.match(/can only afford\s+(\d+)/i)?.[1] ?? NaN);
  /*
   * "Please try again in 2h45m0s" is a real Groq refusal, and the first version
   * of this read only minutes and seconds: an hours-long refusal parsed as no
   * refusal, so a spent lane looked open. All three units are read now.
   */
  const wait = detail.match(/try again in\s+(?:(\d+)h)?(?:(\d+)m)?([\d.]+)s/i);
  const hours = Number(wait?.[1] ?? 0);
  const minutes = Number(wait?.[2] ?? 0);
  const seconds = Number(wait?.[3] ?? NaN);
  const waitSeconds = Number.isFinite(seconds) ? hours * 3_600 + minutes * 60 + seconds : null;
  const reset = detail.match(/(?:reset|resets)\D{0,20}(\d{4}-\d{2}-\d{2}T[\d:.]+Z)/i)?.[1] ?? null;
  const limitedUntil =
    reset ?? (waitSeconds === null ? null : new Date(at + Math.ceil(waitSeconds) * 1_000).toISOString());
  return {
    used: Number.isFinite(used) ? used : null,
    limit: Number.isFinite(limit) ? limit : null,
    affordable: Number.isFinite(affordable) ? affordable : null,
    waitSeconds,
    limitedUntil,
  };
}

/** Add one use to the day. Pure: returns a new day. */
export function applyLaneUse(day: LaneDay, use: LaneUse): LaneDay {
  const key = laneKey(use.provider, use.model);
  const previous = day.lanes[key];
  const refusal = use.ok ? null : parseLaneRefusal(use.detail, Date.parse(use.at) || Date.now());
  const emptyChoice = !use.ok && /empty choice/i.test(use.detail) && /finish_reason\s+length/i.test(use.detail);
  const emptyChoices = (previous?.emptyChoices ?? 0) + (emptyChoice ? 1 : 0);
  const emptyChoiceSpent = use.tokens ?? use.maxTokens ?? null;
  const emptyChoiceTokens = emptyChoice
    ? Math.max(previous?.emptyChoiceTokens ?? 0, emptyChoiceSpent ?? 0) || null
    : (previous?.emptyChoiceTokens ?? null);
  const summary: LaneSummary = {
    provider: use.provider,
    model: use.model,
    requests: (previous?.requests ?? 0) + 1,
    ok: (previous?.ok ?? 0) + (use.ok ? 1 : 0),
    failed: (previous?.failed ?? 0) + (use.ok ? 0 : 1),
    tokens: (previous?.tokens ?? 0) + (use.tokens ?? 0),
    lastStatus: use.ok ? "answered" : "refused",
    lastDetail: use.detail.slice(0, 300),
    limitedUntil: refusal?.limitedUntil ?? previous?.limitedUntil ?? null,
    usedTokens: refusal?.used ?? previous?.usedTokens ?? null,
    limitTokens: refusal?.limit ?? previous?.limitTokens ?? null,
    affordableTokens: refusal?.affordable ?? previous?.affordableTokens ?? null,
    emptyChoices,
    emptyChoiceTokens,
  };
  return { ...day, lanes: { ...day.lanes, [key]: summary } };
}

/** True when a lane's own refusal says it has no room yet. */
function laneIsOpen(lane: LaneSummary, at: number): boolean {
  if (lane.limitedUntil === null) return true;
  const until = Date.parse(lane.limitedUntil);
  return !Number.isFinite(until) || until <= at;
}

/**
 * A limit that has passed is no longer a budget statement (PART 19).
 *
 * Groq's daily limit resets; the ledger still held `usedTokens: 199205` and
 * `limitTokens: 200000` from yesterday's refusal, so laneBudget would ask the
 * fresh day for only 795 tokens. When the stated reset time is in the past,
 * the old numbers are dropped and the lane starts the new day with its default
 * room. A limit still in the future keeps its numbers.
 */
export function refreshExpiredLimits(day: LaneDay, at = Date.now()): LaneDay {
  let changed = false;
  const lanes: Record<string, LaneSummary> = {};
  for (const [key, lane] of Object.entries(day.lanes)) {
    if (lane.limitedUntil !== null && laneIsOpen(lane, at) && (lane.usedTokens !== null || lane.limitTokens !== null)) {
      lanes[key] = { ...lane, limitedUntil: null, usedTokens: null, limitTokens: null };
      changed = true;
    } else {
      lanes[key] = lane;
    }
  }
  return changed ? { ...day, lanes } : day;
}

/** The lanes with room, in a stable order; a lane whose limit has passed counts as open. */
export function lanesWithRoom(day: LaneDay, at = Date.now()): string[] {
  return Object.values(day.lanes)
    .filter((lane) => laneIsOpen(lane, at))
    .sort((a, b) => a.failed - b.failed || laneKey(a.provider, a.model).localeCompare(laneKey(b.provider, b.model)))
    .map((lane) => laneKey(lane.provider, lane.model));
}

export type LaneChoice =
  | {
      ok: true;
      provider: string;
      model: string;
      /** Why this one, with the numbers that decided it. */
      reason: string;
      /** The remaining room, in the lane's own numbers. */
      room: string;
    }
  | {
      ok: false;
      /** Seconds until the first lane frees; 0 when nothing has ever said. */
      waitSeconds: number;
      reason: string;
    };

/**
 * Which model this run should ask, from the ledger and nothing else.
 *
 * A lane that refused and said when it opens stays closed until then. Among the
 * lanes that are open, the one that answered most today wins, then the one that
 * refused least, then the order of `LANE_CANDIDATES`. A lane with no entry
 * today is open — its room is unknown, and the reason says so instead of
 * pretending it is measured.
 *
 * When nothing is open, the answer is the number of seconds until the first
 * lane frees, so the caller can say it or wait it, never guess.
 */
export function chooseLane(
  day: LaneDay,
  candidates: ReadonlyArray<{ provider: string; model: string }> = LANE_CANDIDATES,
  at = Date.now(),
): LaneChoice {
  const open: Array<{ provider: string; model: string; summary: LaneSummary | null; order: number }> = [];
  const closed: Array<{ label: string; until: number; summary: LaneSummary }> = [];

  candidates.forEach((candidate, order) => {
    const summary = day.lanes[laneKey(candidate.provider, candidate.model)] ?? null;
    if (summary && !laneIsOpen(summary, at)) {
      closed.push({
        label: laneKey(candidate.provider, candidate.model),
        until: Date.parse(summary.limitedUntil ?? ""),
        summary,
      });
      return;
    }
    open.push({ ...candidate, summary, order });
  });

  if (open.length > 0) {
    open.sort(
      (a, b) =>
        /*
         * A lane that has answered today beats one that has not (PART 19): a
         * dead fallback with zero answers must not outrank the lane that has
         * answered 100 times, even when the answering lane had some empty
         * choices. Between lanes that have answered, prefer the model with no
         * empty choices, then the one that answered most, then the one that
         * refused least. laneBudget still halves an empty-choice lane's ask.
         */
        Number((b.summary?.ok ?? 0) > 0) - Number((a.summary?.ok ?? 0) > 0) ||
        Number((b.summary?.emptyChoices ?? 0) === 0) - Number((a.summary?.emptyChoices ?? 0) === 0) ||
        (b.summary?.ok ?? 0) - (a.summary?.ok ?? 0) ||
        (a.summary?.failed ?? 0) - (b.summary?.failed ?? 0) ||
        a.order - b.order,
    );
    const best = open[0];
    const summary = best.summary;
    const room = summary
      ? `${summary.tokens} token(s) used today, ${summary.ok} answered, ${summary.failed} refused, ` +
        `${summary.limitedUntil ? `room again ${summary.limitedUntil}` : "no limit stated"}`
      : "no request measured today, so its room is unknown";
    const why = summary?.ok
      ? `it answered ${summary.ok} time(s) today`
      : summary
        ? `it has not answered today but has not refused either`
        : `it has not been asked today`;
    const left = closed.length
      ? ` Not chosen: ${closed
          .map((lane) => {
            const numbers =
              lane.summary.usedTokens !== null && lane.summary.limitTokens !== null
                ? ` has ${Math.max(0, lane.summary.limitTokens - lane.summary.usedTokens)} of ${lane.summary.limitTokens} tokens left and`
                : "";
            const until = Number.isFinite(lane.until) ? ` opens again ${new Date(lane.until).toISOString()}` : " has no room";
            return `${lane.label}${numbers}${until}`;
          })
          .join("; ")}.`
      : "";
    return {
      ok: true,
      provider: best.provider,
      model: best.model,
      room,
      reason: `${best.provider} ${best.model} has room (${room}); ${why}.${left}`,
    };
  }

  const soonest = [...closed].sort((a, b) => a.until - b.until)[0];
  const waitSeconds = soonest && Number.isFinite(soonest.until)
    ? Math.max(1, Math.ceil((soonest.until - at) / 1_000))
    : 0;
  return {
    ok: false,
    waitSeconds,
    reason:
      closed.length === 0
        ? "No reasoning lane is configured, so there is nothing to wait for."
        : `No reasoning lane has room: ${closed
            .map((lane) => {
              const seconds = Number.isFinite(lane.until) ? Math.ceil((lane.until - at) / 1_000) : 0;
              return `${lane.label} frees in ${seconds}s (${new Date(lane.until).toISOString()})`;
            })
            .join("; ")}.`,
  };
}

export interface LaneBudget {
  /** The largest max_tokens this ask may request on this lane. */
  outputTokens: number;
  /** Characters of repository files this ask may carry. */
  promptChars: number;
  /** True only when the lane can afford a whole-file ask. */
  wholeFile: boolean;
  /** The lane's own numbers that set the budget. */
  reason: string;
}

/** The default ask, used when the lane has never stated a smaller affordance. */
export const DEFAULT_OUTPUT_TOKENS = 6_000;
export const DEFAULT_PROMPT_CHARS = 10_000;

/**
 * WHAT THIS LANE CAN AFFORD, FROM THE LEDGER AND ITS OWN REFUSAL NUMBERS.
 *
 * PART 15, MEASURED: the implementation ask was a fixed 6,000 output tokens on
 * every lane. Groq qwen spent all 6,000 on hidden reasoning and returned an
 * empty choice (finish_reason length); OpenRouter answered 402 "You requested
 * up to 6000 tokens, but can only afford 848". The answer is in the ledger:
 * a 402 states the affordance (848), and a tokens-per-day refusal states what
 * is left (Limit 200000, Used 199921 → 79).
 *
 * A smaller affordance shrinks BOTH the ask and the file window it carries: a
 * reasoning model's hidden work grows with the prompt, so the prompt characters
 * are capped in proportion to what the lane can spend, and a whole-file ask is
 * allowed only when the lane can afford the full ask. No numbers measured today
 * means the default stands, and the reason says the affordance is unknown.
 */
export function laneBudget(
  day: LaneDay,
  provider: string,
  model: string | null,
  desired: { outputTokens?: number; promptChars?: number } = {},
): LaneBudget {
  const wantOutput = Math.max(400, Math.min(DEFAULT_OUTPUT_TOKENS, desired.outputTokens ?? DEFAULT_OUTPUT_TOKENS));
  const wantPrompt = Math.max(2_500, desired.promptChars ?? DEFAULT_PROMPT_CHARS);
  const summary = day.lanes[laneKey(provider, model)] ?? null;
  let cap: number | null = null;
  const notes: string[] = [];
  if (summary) {
    if (typeof summary.affordableTokens === "number" && summary.affordableTokens !== null) {
      cap = summary.affordableTokens;
      notes.push(`its refusal said it can only afford ${summary.affordableTokens} token(s)`);
    }
    if (summary.limitTokens !== null && summary.usedTokens !== null) {
      const remaining = Math.max(0, summary.limitTokens - summary.usedTokens);
      cap = cap === null ? remaining : Math.min(cap, remaining);
      notes.push(`its refusal said ${remaining} of ${summary.limitTokens} tokens are left today`);
    }
  }
  /*
   * AN EMPTY CHOICE WITH finish_reason length IS A REFUSAL (PART 18).
   *
   * Groq qwen spent all 6,000 output tokens on hidden reasoning and returned
   * an empty choice. That lane is not asked the same way again today: its next
   * ask is halved, so the content has room after the reasoning, and the
   * whole-file ask is turned off.
   */
  const emptyChoices = summary?.emptyChoices ?? 0;
  let emptyCap: number | null = null;
  if (emptyChoices > 0) {
    const spent = summary?.emptyChoiceTokens ?? wantOutput;
    const halved = Math.max(400, Math.floor(spent / 2));
    emptyCap = halved;
    cap = cap === null ? halved : Math.min(cap, halved);
    notes.push(
      `it returned ${emptyChoices} empty choice(s) with finish_reason length today ` +
        `(largest ask ${spent} token(s) spent), so the ask is halved to ${halved}`,
    );
  }
  const measured = cap !== null;
  const outputTokens = cap === null ? wantOutput : Math.max(16, Math.min(wantOutput, cap));
  /* The prompt shrinks with the output the lane can afford (6000 → 10,000 chars). */
  const promptChars = measured
    ? Math.max(2_500, Math.min(wantPrompt, Math.floor((outputTokens * wantPrompt) / wantOutput)))
    : wantPrompt;
  const wholeFile = outputTokens >= wantOutput && emptyCap === null;
  const reason = measured
    ? `${notes.join("; ")}; asking for at most ${outputTokens} output token(s) and ${promptChars} character(s) of files`
    : summary
      ? `no refusal numbers measured today (${summary.ok} answered, ${summary.failed} refused); asking for the default ${outputTokens} output token(s) and ${promptChars} character(s)`
      : `no request measured today, so its affordance is unknown; asking for the default ${outputTokens} output token(s) and ${promptChars} character(s)`;
  return { outputTokens, promptChars, wholeFile, reason };
}

/** The day as a note a person can read, with the numbers the providers gave. */
export function renderLaneNote(day: LaneDay, at = Date.now()): string {
  const rows = Object.values(day.lanes).sort((a, b) =>
    laneKey(a.provider, a.model).localeCompare(laneKey(b.provider, b.model)),
  );
  const head = [
    `# Lane use — ${day.day}`,
    "",
    "| lane | requests | answered | refused | tokens used | last | room again |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];
  const body = rows.map(
    (lane) =>
      `| ${laneKey(lane.provider, lane.model)} | ${lane.requests} | ${lane.ok} | ${lane.failed} | ${lane.tokens} | ${
        lane.lastStatus
      } | ${lane.limitedUntil ?? "open"} |`,
  );
  const open = lanesWithRoom(day, at);
  return [
    ...head,
    ...body,
    "",
    `Lanes with room at the time of writing: ${open.length > 0 ? open.join(", ") : "none"}.`,
    "",
    "A lane that refused is not disabled: the numbers say when it opens again, and the loop waits or uses the other lane.",
    "",
  ].join("\n");
}
