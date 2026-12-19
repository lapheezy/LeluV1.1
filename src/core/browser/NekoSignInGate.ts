/**
 * Sign-in pause for the Neko path.
 *
 * When LÉLU opens Freebuff (or another gated site) inside Neko's own browser,
 * the page lives in Neko's Chromium, not in LÉLU's iframe. This module turns a
 * snapshot read from Neko (through its DevTools endpoint) into the same access
 * verdict the public reader uses, so the same pause card and the same
 * AuthorizationQueue apply. It deliberately has no credential type: LÉLU never
 * asks for, types or stores a password. Heru signs in inside the live Neko view
 * himself, and the retry confirms the session by reading the page in Neko.
 */

import { assessAccess, type AccessAssessment } from "./AuthGate";
import type { BrowserPage } from "./BrowserTool";

/** A page snapshot read from Neko's Chromium through /api/neko/inspect. */
export interface NekoSnapshot {
  ok: boolean;
  url?: string;
  title?: string;
  text?: string;
  error?: string;
}

/** What a Neko snapshot looks like in the shape assessAccess expects. */
export function nekoSnapshotToPage(snapshot: NekoSnapshot): BrowserPage {
  const rawText = (snapshot.text ?? "").trim();
  const title = (snapshot.title ?? "").trim();
  // When the DevTools evaluation is unavailable, /api/neko/inspect still returns
  // Neko's real title and URL. Only an auth-looking title (for example
  // "Sign in to Freebuff") stands in for missing body text; an unrelated title
  // such as "404" must stay unreadable, not become "signed in".
  const text = rawText || (/sign\s*in|log\s*in|login|sign-in|auth/i.test(title) ? title : "");
  const base = {
    url: snapshot.url ?? "",
    title: snapshot.title ?? "",
    excerpt: text.slice(0, 280),
  };
  if (!snapshot.ok) {
    return { ...base, text: "", status: "error", error: snapshot.error ?? "Neko's page could not be read." };
  }
  return { ...base, text, status: "read" };
}

/**
 * Detect a sign-in wall (or an expired session) on the page Neko shows.
 * Reuses assessAccess so the Neko path and the public reader agree.
 */
export function assessNekoAccess(snapshot: NekoSnapshot): AccessAssessment {
  if (!snapshot.ok) {
    return {
      verdict: "unavailable",
      url: snapshot.url ?? "",
      reason: snapshot.error ?? "Neko's page could not be read.",
    };
  }
  return assessAccess(nekoSnapshotToPage(snapshot));
}

const SESSION_EXPIRED = /\b(session expired|session timed out|signed out|logged out|sign in again|log in again)\b/i;

/** Does the page in Neko say the session has expired? */
export function nekoSessionExpired(snapshot: NekoSnapshot): boolean {
  return SESSION_EXPIRED.test(`${snapshot.title ?? ""}\n${snapshot.text ?? ""}`);
}

export interface NekoSignInConfirmation {
  /** The signed-in page was read in Neko and is no longer a sign-in wall. */
  ok: boolean;
  /** The page says the session expired (return to the pause card). */
  expired: boolean;
  page?: BrowserPage;
  reason: string;
}

/**
 * Retry after Heru says he signed in: read the page in Neko again. Only a page
 * that is readable and no longer a sign-in wall confirms the session.
 */
export function confirmNekoSession(snapshot: NekoSnapshot, pendingUrl = ""): NekoSignInConfirmation {
  const assessment = assessNekoAccess(snapshot);
  const expired = nekoSessionExpired(snapshot);
  const page = nekoSnapshotToPage(snapshot);

  if (assessment.verdict === "readable") {
    return { ok: true, expired: false, page, reason: "Signed in — session confirmed in Neko." };
  }

  if (assessment.verdict === "auth-required") {
    const where = pendingUrl ? ` for ${pendingUrl}` : "";
    return {
      ok: false,
      expired,
      page,
      reason: expired
        ? "The Neko session expired. Sign in again inside the live Neko view."
        : `Neko still shows the sign-in wall${where}. Sign in inside the live Neko view, then retry.`,
    };
  }

  return { ok: false, expired, page, reason: assessment.reason };
}
