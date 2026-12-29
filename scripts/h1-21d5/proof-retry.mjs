/**
 * Shared retry decision for the live proof harness.
 *
 * An offline notice is never a proof line and never a proof round. On Part 26
 * and Part 27, the harness probes the provider, waits 12 seconds, opens a
 * fresh context, and retries the same turn up to four attempts.
 */
export const MAX_PROOF_ATTEMPTS = 4;
export const RETRY_WAIT_MS = 12000;

export function isOfflineNotice(reply, text) {
  return reply?.provider === "offline" || /I['’]m in offline mode/i.test(text ?? "");
}

/** True only when the reply is a real provider line, never an offline notice. */
export function isProofLine(reply, text) {
  return !isOfflineNotice(reply, text);
}

export function retryDecision({ reply, text, attempts, maxAttempts = MAX_PROOF_ATTEMPTS, proofPart }) {
  const offline = isOfflineNotice(reply, text);
  if (!offline) return { retry: false, offline: false, reason: "answered" };
  if (proofPart !== "26" && proofPart !== "27") {
    return { retry: false, offline: true, reason: "retry-disabled" };
  }
  if (attempts >= maxAttempts) {
    return { retry: false, offline: true, reason: "attempts-exhausted" };
  }
  return {
    retry: true,
    offline: true,
    waitMs: RETRY_WAIT_MS,
    nextAttempt: attempts + 1,
    reason: "offline-notice",
  };
}
