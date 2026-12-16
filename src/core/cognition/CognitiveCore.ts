/**
 * ==========================================================
 * LÉLU
 * COGNITIVE CORE
 *
 * Executive cognition layer
 * ==========================================================
 */

import AgentStore
  from "../agents/AgentStore";

import WorkspaceManager
  from "./WorkspaceManager";

import type {
  MemoryScopeContext,
} from "../memory/MemorySovereignty";

import type {
  ReasoningResult,
} from "../reasoning/ReasoningEngine";

import type {
  Plan,
} from "../planning/PlanningEngine";





export default class CognitiveCore {


  /**
   * The agent registry. This reads through to the SAME AgentStore
   * the Agents panel and agent runner use — there is exactly one
   * canonical agent runtime. CognitiveCore never keeps its own
   * separate/decorative agent list, so "N agents" shown anywhere
   * derived from this class always reflects real, live agents.
   */
  private readonly agentStore:
    AgentStore;



  public readonly workspaces:
    WorkspaceManager;



  /**
   * Most recent reasoning result
   * (ReasoningResolver's output),
   * kept for the UI to inspect.
   */
  private latestReasoning:
    ReasoningResult | null =
      null;



  /**
   * Most recent task plan
   * (PlanningResolver's output),
   * kept for the UI to inspect.
   */
  private latestPlan:
    Plan | null =
      null;




  constructor() {


    this.agentStore =

      AgentStore.getInstance();



    this.workspaces =

      new WorkspaceManager();

  }





  /**
   * ==========================================================
   * Initialize cognition
   * ==========================================================
   */
  public initialize():

    void {


    this.createDefaultWorkspaces();


  }





  /**
   * ==========================================================
   * Default workspaces
   * ==========================================================
   */
  private createDefaultWorkspaces():

    void {


    this.workspaces.ensure(

      "core",

      "Lélu Core",

    );



    this.workspaces.ensure(

      "projects",

      "Projects",

    );



    this.workspaces.ensure(

      "knowledge",

      "Knowledge",

    );



    this.workspaces.ensure(

      "creative",

      "Creative",

    );



    this.workspaces.ensure(

      "growth",

      "Growth",

    );

  }





  /**
   * ==========================================================
   * Default agents
   *
   * Agents are owned by AgentStore (the Agents panel's store) —
   * CognitiveCore reads them, it does not create or own any.
   * ==========================================================
   */





  /**
   * ==========================================================
   * Observe conversation
   * ==========================================================
   */
  public observe(

    text:
      string,

    /** The conversation this observation came from. Without it the node is
     *  unattributable, and state() refuses to show it to any conversation. */
    conversationId?:
      string,

    /** The memory this observation was derived from, when it came with one.
     *  Deleting that memory removes this node too (M22.1, WP06). */
    memoryId?:
      string,

  ):
    void {


    // SCOPED. The workspace used to hold every observation's text in one
    // global array with no origin. It is now filed with the conversation that
    // made it and the memory it came from, and only authorized text is ever
    // read back (M22.2). Ensure the default workspace exists even when a
    // caller observes before initialize().
    this.workspaces.ensure("core", "Lélu Core");
    this.workspaces.add(

      "core",

      text,

      {
        conversationId: conversationId ?? null,
        ...(memoryId ? { memoryId } : {}),
        sourceType: "lelu-observed",
        scope: conversationId ? "conversation-local" : "session-local",
      },

    );

  }

  /**
   * Workspace observation TEXT, authorized for this turn. `state()` lists
   * names and counts only, so nothing that reads the state object can quote
   * another conversation's observations by accident.
   */
  public workspaceItems(
    workspaceId:
      string,

    scope:
      MemoryScopeContext,
  ):
    string[] {

    return this.workspaces.itemsFor(
      workspaceId,
      scope,
    );
  }

  /**
   * Drop every observation made in a conversation. Used when a conversation
   * is deleted: an observation is content, and content outliving its chat is
   * the leak 2.2 removed from the memory store now removed here too.
   */
  public forgetConversation(
    conversationId:
      string,
  ):
    number {

    return this.workspaces.forgetConversation(conversationId);
  }

  /** Drop observations derived from one deleted memory. */
  public forgetMemory(
    memoryId:
      string,
  ):
    number {

    return this.workspaces.forgetMemory(memoryId);
  }





  /**
   * ==========================================================
   * Current cognitive state
   * ==========================================================
   */
    public state(

    /** When given, only observations from this conversation (an observation
     *  nobody can attribute is NOT included in this conversation's context). */
    conversationId?:
      string,

  ):

    {
      nodes: unknown[];

      agents: unknown[];

      workspaces: unknown[];

      reasoning: ReasoningResult | null;

      plan: Plan | null;

    } {


    return {


            nodes:
        this.workspaces.observationNodes(conversationId),



      // Real, live agents from the canonical AgentStore — not a
      // static decorative list. "0 agents" is an honest answer
      // when none have been created yet.
      agents:

        this.agentStore.list()
          .filter((agent) => agent.status !== "archived")
          .map((agent) => ({
            id: agent.id,
            name: agent.name,
            role: agent.role,
            memories: agent.tasks
              .slice(-4)
              .map((task) => task.label),
          })),



      workspaces:

        this.workspaces.all(),


      reasoning:

        this.latestReasoning,


      plan:

        this.latestPlan,

    };

  }



  /**
   * ==========================================================
   * Record a Reasoning stage result, so Genesis's live
   * state (and a Reasoning panel) can show *why* Lélu
   * answered the way it did.
   * ==========================================================
   */
  public recordReasoning(
    reasoning: ReasoningResult | null | undefined,
  ): void {

    if (!reasoning) {
      return;
    }

    this.latestReasoning = reasoning;

    if (reasoning.selected) {
      // Turn reasoning has no conversation id at this layer, so it is filed
      // as session material: visible to the workspace's own display, never
      // injected into another conversation's context.
      this.workspaces.add(
        "core",
        `Reasoning: ${reasoning.explanation}`,
        { scope: "session-local", sourceType: "inferred", retention: "session", confidence: 0.6 },
      );
    }
  }



  /**
   * ==========================================================
   * Record a Planning stage result, so Genesis's live
   * state (and a Reasoning/Planning panel) can show the
   * active task breakdown.
   * ==========================================================
   */
  public recordPlan(
    plan: Plan | null | undefined,
  ): void {

    if (!plan) {
      return;
    }

    this.latestPlan = plan;

    this.workspaces.add(
      "core",
      `Plan: ${plan.goal} (${plan.steps.length} step(s))`,
      { scope: "session-local", sourceType: "inferred", retention: "session", confidence: 0.6 },
    );
  }

}