/**
 * ==========================================================
 * LÉLU — AUTONOMOUS EXECUTION BOOT BRIDGE (H1.5, server)
 *
 * WHY THIS FILE EXISTS AND IS SO SMALL
 * ------------------------------------
 * `tsconfig.node.json` type-checks `server.ts` with the Node
 * module rules and WITHOUT the DOM library. The application
 * graph (Tool Registry, Tool Dispatcher, Sentinel, identity)
 * is written for the bundler/DOM program and cannot be pulled
 * into that program: doing so reports hundreds of resolution and
 * `window` errors that have nothing to do with this mission.
 *
 * So the boot bridge keeps the server's static graph clean and
 * loads the execution runtime at runtime, where the whole app
 * is present (the deployment runs `bun server.ts` from source).
 * The runtime module itself lives under `src/`, so it is
 * type-checked by the application program like every other
 * module — this bridge only avoids duplicating its types here.
 *
 * It starts nothing. It asks the runtime to issue the process
 * lease (or explain why it cannot) and reports the durable audit
 * chain, then LÉLU waits for work that an operator declared.
 * ==========================================================
 */

export interface AutonomousExecutionBootStatus {
  enabled: boolean;
  reason: string;
  leaseReason: string;
  audit: { entries: number; chainOk: boolean; lastSequence: number };
  /** False when the runtime was not loaded, so there is no chain to report. */
  auditChecked: boolean;
}

interface RuntimeInstallation {
  enabled: boolean;
  reason: string;
  leaseReason: string;
  audit: { entries: number; chainOk: boolean; lastSequence: number };
}

/** The same truthiness the runtime's own configuration uses. */
function explicitlyEnabled(): boolean {
  const raw = (process.env.LELU_INTERNAL_AUTONOMY ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/**
 * Non-literal on purpose: a literal specifier would drag the whole application
 * graph into the server's type-check program (see the header).
 */
const RUNTIME_MODULE = "../src/core/autonomy/AutonomousExecutionRuntime.ts";

let status: AutonomousExecutionBootStatus | null = null;

/**
 * The apply service the runtime's `apply.real-project` operation delegates to.
 * Structural on purpose: this bridge must not pull the application graph into
 * the server's type-check program.
 */
export interface AutonomousApplyPort {
  executeApproved(changeSetId: string): Promise<{ ok: boolean; detail: string; data?: Record<string, unknown> }>;
}

export async function installAutonomousExecution(
  options: { apply?: AutonomousApplyPort } = {},
): Promise<AutonomousExecutionBootStatus> {
  if (status) return status;
  if (!explicitlyEnabled()) {
    // Loading the runtime pulls the tool dispatcher and the provider graph into
    // the process. With the feature off, the default server start should cost
    // what it cost before: no import, no lease, and the reason stated.
    status = {
      enabled: false,
      reason:
        "Internal autonomy is disabled (LELU_INTERNAL_AUTONOMY is not truthy), so the execution " +
        "runtime was not loaded and no process lease was issued. Nothing can act.",
      leaseReason: "No process lease was issued.",
      audit: { entries: 0, chainOk: true, lastSequence: 0 },
      auditChecked: false,
    };
    return status;
  }
  try {
    const loaded = (await import(RUNTIME_MODULE)) as {
      installAutonomousExecution: () => RuntimeInstallation;
      installRealProjectApplyPort?: (port: AutonomousApplyPort) => void;
    };
    // The apply service is installed BEFORE the lease, so a plan that reaches
    // an approved apply finds a real implementation rather than a refusal.
    if (options.apply && loaded.installRealProjectApplyPort) {
      loaded.installRealProjectApplyPort(options.apply);
    }
    const installation = loaded.installAutonomousExecution();
    status = {
      enabled: installation.enabled,
      reason: installation.reason,
      leaseReason: installation.leaseReason,
      audit: installation.audit,
      auditChecked: true,
    };
  } catch (error) {
    // Saying it failed is the only honest option: a runtime that quietly
    // skipped its execution wiring would look identical to one with no
    // authority, which is not the same thing.
    status = {
      enabled: false,
      reason:
        "The governed execution runtime could not be loaded: " +
        (error instanceof Error ? error.message : String(error)),
      leaseReason: "No process lease was issued.",
      audit: { entries: 0, chainOk: false, lastSequence: 0 },
      auditChecked: false,
    };
  }
  return status;
}
