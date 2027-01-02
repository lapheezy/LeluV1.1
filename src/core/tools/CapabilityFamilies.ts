/**
 * ==========================================================
 * LÉLU — CAPABILITY FAMILIES
 *
 * A small, explicit vocabulary that lets an agent's scope be
 * expressed as families instead of a hand-maintained tool list.
 * Every registered tool resolves to at least one family; an
 * agent with an explicit scope may only see and run tools whose
 * families intersect that scope. The main LÉLU runtime has no
 * scope (undefined) and keeps its existing full surface.
 * ==========================================================
 */

export const CAPABILITY_FAMILIES = [
  "core",
  "memory",
  "research",
  "creative",
  "fashion",
  "jewellery",
  "couture",
  "forge",
  "product",
  "flagship",
  "engineering",
  "projects",
  "studio",
  "device",
  "agents",
  "self",
  "world",
  "continuity",
  "location",
  "science",
  "workflow",
  "resources",
  "admin",
] as const;

export type CapabilityFamily = (typeof CAPABILITY_FAMILIES)[number];

export interface CapabilityFamilyCarrier {
  id: string;
  category?: string;
  capabilityFamilies?: readonly CapabilityFamily[];
}

/** Exact overrides for tools whose family cannot be inferred from a prefix. */
const EXACT_FAMILIES: Record<string, CapabilityFamily[]> = {
  chat: ["core"],
  "ai.generate": ["core"],
  "plan.create": ["core"],
  "reason.evaluate": ["core"],
  "tools.catalog": ["core"],
  "workspace.format": ["core"],
  "capability.discover": ["core", "agents"],
  "system.config": ["core", "self"],
  "device.capabilities": ["core", "device"],
  "capabilities.list": ["core", "admin"],

  "memory.cache": ["memory", "research"],
  "browser.read": ["research"],
  "browser.capture": ["engineering", "research"],
  "repo.research": ["engineering", "research"],
  "repo.acquire": ["engineering", "research"],
  "repo.inspect": ["engineering", "research"],
  "repo.status": ["engineering", "research"],

  "project.manage": ["projects", "engineering"],
  "project.search": ["engineering"],
  "project.preview": ["engineering"],
  "project.copy": ["engineering"],
  "project.list": ["engineering"],
  "project.read": ["engineering"],
  "project.edit": ["engineering"],
  "project.write": ["engineering"],
  "project.delete": ["engineering"],
  "project.validate": ["engineering"],
  "project.diff": ["engineering"],
  "project.apply": ["engineering"],
  "project.git": ["engineering"],
  "project.commit": ["engineering"],

  "workspace.arrange": ["world"],
  "workspace.window": ["world"],
  "workspace.stage": ["world"],
  "workspace.transform": ["world"],
  "workspace.from_image": ["research", "fashion", "product", "creative"],

  "studio.create": ["studio", "creative"],
  "studio.revise": ["studio", "creative"],
  "studio.export": ["studio", "creative"],
  "studio.read": ["studio", "creative"],
  "studio.list": ["studio", "creative"],
  "studio.compare": ["studio", "creative"],
  "studio.restore": ["studio", "creative"],
  "studio.open": ["studio", "creative"],
  "studio.engine": ["studio"],
  "studio.project.list": ["studio"],
  "studio.project.create": ["studio"],
  "studio.project.read": ["studio"],
  "studio.files": ["studio"],
  "studio.write": ["studio"],
  "studio.build": ["studio"],
  "studio.test": ["studio"],
  "studio.preview": ["studio"],
  "studio.assets": ["studio"],
  "studio.approval": ["studio"],
  "studio.deploy": ["studio"],
  "studio.workflow": ["studio"],

  "creative.build": ["creative", "product", "fashion"],
  "creative.modify": ["creative", "product", "fashion"],
  "creative.inspect": ["creative", "product", "fashion"],
  "creative.domains": ["creative", "product", "fashion"],
  "creative.engine": ["creative", "product"],
  "creative.scene3d": ["creative", "product"],
  // The 3D Studio: the agents that already draw and render work with it.
  "world3d.create": ["creative", "product"],
  "world3d.picture": ["creative", "product"],
  "world3d.edit": ["creative", "product"],
  "world3d.inspect": ["creative", "product"],
  "world3d.refine": ["creative", "product"],
  "world3d.library": ["creative", "product"],
  "world3d.export": ["creative", "product"],
  "world3d.backends": ["creative", "product"],
  "creative.art": ["creative"],
  "creative.diagram": ["creative"],
  "creative.chart": ["creative"],
  "creative.film": ["creative"],
  "creative.export": ["creative"],

  "workshop.fashion.variation": ["fashion"],
  "workshop.jewellery.variation": ["jewellery"],
  "flagship.product": ["flagship"],
  "flagship.variant": ["flagship"],

  "forge.wear": ["forge", "fashion"],
  "forge.look": ["forge", "fashion"],
  "forge.wardrobe": ["forge", "fashion"],
  "forge.dress": ["forge", "fashion"],
  "forge.status": ["forge"],
  "forge.job": ["forge"],
  "forge.plan": ["forge"],
  "forge.promote": ["forge"],
  "forge.approve": ["forge"],
  "forge.library": ["forge"],
  "forge.place": ["forge"],

  "self.operational": ["continuity", "self"],
  "resources.control": ["self"],
  "agents.converse": ["agents"],
  "reflection.run": ["agents"],
  "approval.list": ["agents"],
  "creator.build": ["studio", "creative"],
  "avatar.companion": ["world", "creative"],
  "avatar.gesture": ["world", "creative"],
  "avatar.move": ["world", "creative"],
};

/** Prefix rules, checked in order after exact overrides. */
const PREFIX_FAMILIES: Array<[string, CapabilityFamily[]]> = [
  ["workshop", ["product", "fashion", "jewellery", "creative"]],
  ["flagship", ["flagship"]],
  ["couture", ["fashion", "couture", "product"]],
  ["forge", ["forge"]],
  ["atelier", ["product", "creative"]],
  ["creative", ["creative"]],
  ["references", ["research", "fashion", "product", "creative"]],
  ["asre", ["creative", "science"]],
  ["foundry", ["creative", "science"]],
  ["avatar", ["world", "creative"]],
  ["world", ["world"]],
  ["cosmos", ["world"]],
  ["interface", ["world"]],
  ["spatial", ["world"]],
  ["earth", ["location"]],
  ["deflock", ["location"]],
  ["mission", ["continuity"]],
  ["continuity", ["continuity"]],
  ["workflow", ["workflow"]],
  ["resources", ["resources"]],
  ["memory", ["memory"]],
  ["chats", ["memory"]],
  ["research", ["research"]],
  ["data", ["research"]],
  ["kb", ["research"]],
  ["browser", ["research"]],
  ["github", ["engineering"]],
  ["sandbox", ["engineering"]],
  ["engineering", ["engineering"]],
  ["repo", ["engineering"]],
  ["project", ["engineering"]],
  ["workspace", ["engineering"]],
  ["studio", ["studio"]],
  ["environment", ["studio"]],
  ["artifact", ["creative"]],
  ["device", ["device"]],
  ["agent", ["agents"]],
  ["task", ["agents"]],
  ["approval", ["agents"]],
  ["capabilities", ["admin"]],
  ["selfdev", ["self"]],
  ["self", ["self"]],
  ["lab", ["self"]],
  ["development", ["self"]],
  ["diagnostics", ["self"]],
  ["performance", ["self"]],
  ["theme", ["self"]],
  // The Designer and other creative agents of the Forge may study, design and revise; nobody may approve.
  ["visual", ["creative", "self"]],
  ["usage", ["self"]],
  ["neural", ["self"]],
  ["system", ["core", "self"]],
  ["plan", ["core"]],
  ["reason", ["core"]],
];

/**
 * Resolve a tool's families. Explicit metadata wins; otherwise exact
 * overrides, then prefix rules. Unknown tools fall back to `admin` so a
 * scoped agent never receives an unclassified tool by accident.
 */
export function capabilityFamiliesFor(tool: CapabilityFamilyCarrier): CapabilityFamily[] {
  if (tool.capabilityFamilies && tool.capabilityFamilies.length > 0) {
    return [...new Set(tool.capabilityFamilies)];
  }
  const exact = EXACT_FAMILIES[tool.id];
  if (exact) return [...exact];
  for (const [prefix, families] of PREFIX_FAMILIES) {
    if (tool.id === prefix || tool.id.startsWith(`${prefix}.`)) return [...families];
  }
  return ["admin"];
}

/** Does a tool with these families belong to an agent's scope? */
export function scopeAllowsFamilies(
  families: readonly CapabilityFamily[],
  scope?: readonly CapabilityFamily[],
): boolean {
  if (scope === undefined) return true;
  const allowed = new Set(scope);
  return families.some((family) => allowed.has(family));
}
