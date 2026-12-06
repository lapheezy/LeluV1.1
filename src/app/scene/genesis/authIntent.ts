/**
 * ==========================================================
 * LÉLU — THE ACCOUNT QUESTION
 *
 * Signing in is optional. It buys exactly one thing: the
 * memory, projects and conversations follow the person to
 * their other devices. Everything else already works without
 * it, on this device.
 *
 * So the question is asked where an answer changes something,
 * never as a wall in front of the product:
 *
 *   · first run, once, as a one-line card that can be closed;
 *   · at the point of need, when an action really is account-
 *     dependent (Settings → Cloud identity, the cloud badge on
 *     the home, publishing a project build, the memory panel);
 *   · from Settings, whenever the person goes looking for it.
 *
 * "Not now" is a remembered answer, not a temporary one — the
 * card must not come back on its own. `request()` re-asks only
 * because a NEW action needed an account; it never opens the
 * form, only the same dismissible line.
 *
 * The dismissal lives in KvStore, the project's own offline
 * key/value store. No network, no second storage layer.
 * ==========================================================
 */

import KvStore from "../../../core/storage/KvStore";

/**
 * The remembered answer. The v1 suffix is the key the previous
 * implementation used, so an existing "not now" is honoured rather
 * than asked again after an upgrade.
 */
export const ACCOUNT_DISMISSED_KEY = "lelu.auth.skipped.v1";

/**
 * Why the card is on screen at all. There is no state in which it is
 * shown for a reason nobody can name.
 */
export const FIRST_RUN_REASON =
  "Everything works on this device. Sign in only if you want LÉLU's memory, projects and conversations to follow you to your other devices.";

export interface AccountIntentState {
  /** The action that asked for an account, or null when nothing asked. */
  reason: string | null;
  /** The person has declined the standing question; it stays out of the way. */
  dismissed: boolean;
  /** The person asked to see the form (Settings, the cloud badge, or "Sign in"). */
  requested: boolean;
}

type Listener = (state: AccountIntentState) => void;

/**
 * Session-scoped mirror of the persisted answer.
 *
 * The gate is remounted whenever the interface above it is rebuilt, and a
 * component that came back before the next storage read saw its own answer
 * would put the card in front of the workspace again. Set synchronously,
 * read first.
 */
let dismissedThisSession = false;

function readDismissed(): boolean {
  if (dismissedThisSession) return true;
  try {
    return KvStore.getInstance().get<boolean>(ACCOUNT_DISMISSED_KEY) === true;
  } catch {
    // Storage blocked (private mode, sandboxed frame): the session flag still
    // holds for as long as this page is open.
    return false;
  }
}

class AccountIntent {
  private static instance: AccountIntent | null = null;

  private state: AccountIntentState = {
    reason: null,
    dismissed: readDismissed(),
    requested: false,
  };

  private readonly listeners = new Set<Listener>();

  private constructor() {}

  public static getInstance(): AccountIntent {
    if (!AccountIntent.instance) AccountIntent.instance = new AccountIntent();
    return AccountIntent.instance;
  }

  public get(): AccountIntentState {
    return this.state;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * An action that genuinely needs an account, named at the place it happened.
   * This never opens the form: the person decides whether to look.
   */
  public request(reason: string): void {
    this.update({ reason: reason.trim() || FIRST_RUN_REASON, requested: false });
  }

  /** "Continue without an account": an answer, remembered, not a timeout. */
  public dismiss(): void {
    dismissedThisSession = true;
    try {
      KvStore.getInstance().set(ACCOUNT_DISMISSED_KEY, true);
    } catch {
      // The session flag is still the answer for this page.
    }
    this.update({ reason: null, dismissed: true, requested: false });
  }

  /** The person asked for the form themselves (Settings, "Sign in"). */
  public open(): void {
    dismissedThisSession = false;
    try {
      KvStore.getInstance().set(ACCOUNT_DISMISSED_KEY, false);
    } catch {
      // Nothing to persist; the form still opens for this page.
    }
    this.update({ reason: null, dismissed: false, requested: true });
  }

  /** The form is closed without signing in; the standing answer is unchanged. */
  public closeForm(): void {
    this.update({ requested: false });
  }

  private update(patch: Partial<AccountIntentState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      try {
        listener(this.state);
      } catch {
        // A broken subscriber must not take the store down with it.
      }
    }
  }
}

export default AccountIntent;
