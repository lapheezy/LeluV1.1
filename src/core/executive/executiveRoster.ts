/** Tiny executive roster (no stores, no architecture map). */
import type { ExecutiveType } from "../../app/scene/genesis/cosmos/CosmosTypes";

export type ExecutiveId = "lelu" | "maat" | "architect" | "engineering" | "forge" | "caretaker";

export interface ExecutiveDef {
  id: ExecutiveId;
  name: string;
  role: string;
  domain: string;
  responsibilities: string[];
  /** The existing cosmos executive this maps to (visual board). */
  cosmosType: ExecutiveType;
  /** The real runtime systems this executive owns. */
  systems: string[];
}

export const EXECUTIVES: ExecutiveDef[] = [
  {
    id: "lelu",
    name: "Lélu",
    role: "Central Intelligence · Direction · Cognition · Synthesis",
    domain: "Who LÉLU is, what she understands, and how everything is synthesized.",
    responsibilities: [
      "Maintain awareness of identity, capabilities, limitations, memories and goals",
      "Understand objectives, reason, decompose, delegate, coordinate, evaluate and learn",
      "Synthesize results from all executives and agents into one coherent response",
    ],
    cosmosType: "governor",
    systems: ["AIService", "Brain", "MemoryBridge", "CognitiveCore", "ProactiveCore"],
  },
  {
    id: "maat",
    name: "M.S. Ma'at Sentinel",
    role: "Defense · Security · Protection · Privacy · Resilience",
    domain: "Protecting LÉLU, authorized users, memory, credentials and infrastructure.",
    responsibilities: [
      "Security review before consequential or external actions",
      "Identity/personality integrity, prompt-injection defense and secret protection",
      "Permission/access management and resilience",
      "Create specialized security agents through Agent Forge when needed",
    ],
    cosmosType: "warden",
    systems: ["AutonomyGate", "PromptInjectionGuard", "PersonalityGuard", "NativeCapabilityRegistry"],
  },
  {
    id: "architect",
    name: "Architect Executive",
    role: "Architecture · System Coherence · Long-Term Evolution",
    domain: "What the system should be and how every subsystem connects.",
    responsibilities: [
      "Maintain the living architectural map (dependencies, consumers, failures)",
      "Prevent duplicate systems and detect disconnected subsystems",
      "Plan refactors, migrations and technical-debt reduction",
    ],
    cosmosType: "sage",
    systems: ["ArchitectureMap", "CapabilityRegistry", "SelfDevelopmentEngine"],
  },
  {
    id: "engineering",
    name: "Engineering & Systems",
    role: "Construction · Implementation · Integration · Testing · Deployment · Optimization",
    domain: "Turning architecture and ideas into working, tested systems.",
    responsibilities: [
      "Implement, integrate, test, debug, optimize and maintain systems",
      "Drive the idea → requirements → architecture → tasks → implementation → validation pipeline",
      "Operate inside the sandbox first; production changes go through approval",
    ],
    cosmosType: "engineer",
    systems: ["SandboxFS", "SandboxRuntime", "WorkspaceRuntime", "SelfDevelopmentLoop"],
  },
  {
    id: "forge",
    name: "Agent Forge Executive",
    role: "Agent Creation · Multiplicity · Specialization · Delegation · Agent Evolution",
    domain: "Creating and evolving LÉLU's workforce of specialists.",
    responsibilities: [
      "Create, specialize, clone, evaluate, improve, merge and retire agents",
      "Delegate tasks and coordinate agent swarms with bounded recursion",
      "Turn successful strategies into reusable agent templates",
    ],
    cosmosType: "forge",
    systems: ["AgentStore", "AgentTemplates", "AgentRunner", "AgentEventBus"],
  },
  {
    id: "caretaker",
    name: "Caretaker",
    role: "Health · Wellness · Life Operations · Biomedical & Bioengineering Intelligence",
    domain: "The person, their environment, their life operations, and the scientific systems relevant to health.",
    responsibilities: [
      "Coordinate life operations: routines, organization, environment, hospitality, travel and human experience",
      "Provide evidence-graded health, holistic, biomedical, pharmacology and biotechnology intelligence",
      "Distinguish health information from clinical decision-making (never diagnose or prescribe)",
      "Protect personal health information through the information firewall",
      "Create and coordinate scientific specialists through Agent Forge",
    ],
    cosmosType: "caretaker",
    systems: ["HealthIntelligence", "PromptInjectionGuard", "AgentStore", "ProjectStore"],
  },
];

export function executiveCosmosType(id: string): ExecutiveType {
  return EXECUTIVES.find((executive) => executive.id === id)?.cosmosType ?? "forge";
}
