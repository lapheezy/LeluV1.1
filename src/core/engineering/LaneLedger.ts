/**
 * ==========================================================
 * LÉLU — THE LANE LEDGER
 *
 * PART 13. Groq's 200,000-token day went to 199,921 in 38 minutes and nobody
 * had the numbers in front of them, so the next run started blind and spent the
 * last of it on an analysis ask. OpenRouter's first two keys were at their free
 * daily limit at the same time.
 *
 * This module keeps one small record per day: how many requests each lane made,
 * how many tokens the provider said they used, and when a refused lane says it
 * will open again. It answers one question — which lane has room — and it
 * renders the day as a note, so a run starts from real numbers.
 *
 * The parsing and the arithmetic are pure. The disk helpers are separate, and
 * only the caller (the API plugin and `scripts/lane-room.mjs`) uses them; the
 * workflow imports the TYPE only, so no Node API reaches the browser.
 * ==========================================================
 */

export interface LaneUse {
  provider: string;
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
  requests: number;
  ok: number;
  failed: number;
  tokens: number;
  lastStatus: string;
  lastDetail: string;
  /** ISO time the lane says it will have room again, when it said. */
  limitedUntil: string | null;
}

export interface LaneDay {
  day: string;
  lanes: Record<string, LaneSummary>;
}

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
): { used: number | null; limit: number | null; waitSeconds: number | null; limitedUntil: string | null } {
  const used = Number(detail.match(/Used\s+(\d+)/i)?.[1] ?? NaN);
  const limit = Number(detail.match(/Limit\s+(\d+)/i)?.[1] ?? NaN);
  const minutes = Number(detail.match(/try again in\s+(?:(\d+)m)?([\d.]+)s/i)?.[1] ?? 0);
  const seconds = Number(detail.match(/try again in\s+(?:(\d+)m)?([\d.]+)s/i)?.[2] ?? NaN);
  const waitSeconds = Number.isFinite(seconds) ? minutes * 60 + seconds : null;
  const reset = detail.match(/(?:reset|resets)\D{0,20}(\d{4}-\d{2}-\d{2}T[\d:.]+Z)/i)?.[1] ?? null;
  const limitedUntil =
    reset ??
    (waitSeconds === null ? null : new Date(at + Math.ceil(waitSeconds) * 1_000).toISOString());
  return {
    used: Number.isFinite(used) ? used : null,
    limit: Number.isFinite(limit) ? limit : null,
    waitSeconds,
    limitedUntil,
  };
}

/** Add one use to the day. Pure: returns a new day. */
export function applyLaneUse(day: LaneDay, use: LaneUse): LaneDay {
  const previous = day.lanes[use.provider];
  const refusal = use.ok ? null : parseLaneRefusal(use.detail, Date.parse(use.at) || Date.now());
  const summary: LaneSummary = {
    provider: use.provider,
    requests: (previous?.requests ?? 0) + 1,
    ok: (previous?.ok ?? 0) + (use.ok ? 1 : 0),
    failed: (previous?.failed ?? 0) + (use.ok ? 0 : 1),
    tokens: (previous?.tokens ?? 0) + (use.tokens ?? 0),
    lastStatus: use.ok ? "answered" : "refused",
    lastDetail: use.detail.slice(0, 300),
    limitedUntil: refusal?.limitedUntil ?? previous?.limitedUntil ?? null,
  };
  return { ...day, lanes: { ...day.lanes, [use.provider]: summary } };
}

/** The lanes with room, in a stable order; a lane whose limit has passed counts as open. */
export function lanesWithRoom(day: LaneDay, at = Date.now()): string[] {
  return Object.values(day.lanes)
    .filter((lane) => {
      if (lane.limitedUntil === null) return true;
      const until = Date.parse(lane.limitedUntil);
      return !Number.isFinite(until) || until <= at;
    })
    .sort((a, b) => a.failed - b.failed || a.provider.localeCompare(b.provider))
    .map((lane) => lane.provider);
}

/** The day as a note a person can read, with the numbers the providers gave. */
export function renderLaneNote(day: LaneDay): string {
  const rows = Object.values(day.lanes).sort((a, b) => a.provider.localeCompare(b.provider));
  const head = [
    `# Lane use — ${day.day}`,
    "",
    "| lane | requests | answered | refused | tokens used | last | room again |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];
  const body = rows.map(
    (lane) =>
      `| ${lane.provider} | ${lane.requests} | ${lane.ok} | ${lane.failed} | ${lane.tokens} | ${lane.lastStatus} | ${
        lane.limitedUntil ?? "open"
      } |`,
  );
  const open = lanesWithRoom(day);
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

export function laneLedgerPath(root: string, day: string): string {
  /* Lazy so this module can be imported for its types by a browser build. */
  const path = require("node:path") as typeof import("node:path");
  return path.join(root, `${day}.json`);
}

export function readLaneDayOnDisk(root: string, day: string): LaneDay {
  const fs = require("node:fs") as typeof import("node:fs");
  try {
    const raw = fs.readFileSync(laneLedgerPath(root, day), "utf8");
    const parsed = JSON.parse(raw) as LaneDay;
    return parsed.day === day && parsed.lanes ? parsed : emptyLaneDay(day);
  } catch {
    return emptyLaneDay(day);
  }
}

export function recordLaneUseOnDisk(root: string, use: LaneUse): LaneDay {
  const fs = require("node:fs") as typeof import("node:fs");
  const path = require("node:path") as typeof import("node:path");
  const day = applyLaneUse(readLaneDayOnDisk(root, use.day), use);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(laneLedgerPath(root, use.day), `${JSON.stringify(day, null, 1)}\n`);
  fs.writeFileSync(path.join(root, `${use.day}.md`), renderLaneNote(day));
  return day;
}
