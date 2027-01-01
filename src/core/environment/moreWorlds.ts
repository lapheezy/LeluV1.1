/**
 * VOLCANO, MATRIX, GRAFFITI (Mission 47.1). More built-in worlds beside the first six (worlds.ts), made of the same
 * kind of document. EVERY_WORLD is what the app offers. Pure.
 */
import { validateEnvironment, type DefinitionInput, type EnvironmentDefinition, type EnvironmentPalette } from "./EnvironmentSchema";
import { BUILTIN_ENVIRONMENTS, depthLayers, worldOf } from "./worlds";

type Layers = Parameters<typeof worldOf>[5];
const L = (slot: Layers[number]["slot"], kind: string, params: Layers[number]["params"] = {}, more: Partial<Layers[number]> = {}): Layers[number] => ({ slot, kind, params, ...more });

const volcano: EnvironmentPalette = { paper: "#1c0f0d", paper2: "#2d1814", ink: "#fff1e6", ink2: "#dfb9a4", accent: "#ff8a3c", accent2: "#ffc94d", accent3: "#ff6470", rule: "#7a3a26", frame: "#a0522d", bar: "#28130f", barInk: "#fff1e6", danger: "#ff8f8f", success: "#b7e07a", warning: "#ffd166" };
const matrix: EnvironmentPalette = { paper: "#020a04", paper2: "#081c0d", ink: "#d9ffdf", ink2: "#8ccf99", accent: "#3dff6e", accent2: "#b9ff63", accent3: "#e8ffe9", rule: "#1c5c2d", frame: "#2a8f45", bar: "#04130a", barInk: "#d9ffdf", danger: "#ff8a7a", success: "#3dff6e", warning: "#f4e06a" };
const boondocks: EnvironmentPalette = { paper: "#241712", paper2: "#33221a", ink: "#fdf3e0", ink2: "#e2c9a8", accent: "#f08a24", accent2: "#ffd166", accent3: "#5fb85a", rule: "#6b4630", frame: "#3a2a22", bar: "#1c120d", barInk: "#fdf3e0", danger: "#ff8f7f", success: "#9bd97b", warning: "#ffd166" };
const mirror: EnvironmentPalette = { paper: "#080a18", paper2: "#121730", ink: "#f2f5ff", ink2: "#b3bedd", accent: "#8fe9ff", accent2: "#ffd166", accent3: "#ff8fd8", rule: "#2e3a63", frame: "#a9c2e8", bar: "#0d1226", barInk: "#f2f5ff", danger: "#ff8f9a", success: "#7be3b0", warning: "#ffd166" };
const chromium: EnvironmentPalette = { paper: "#0d1117", paper2: "#161d27", ink: "#f2f6fb", ink2: "#aab7c6", accent: "#9fb8d1", accent2: "#e8f3ff", accent3: "#ffb45e", rule: "#3a4757", frame: "#7d93ad", bar: "#121923", barInk: "#f2f6fb", danger: "#ff8f8f", success: "#8fe3c0", warning: "#ffcf6b" };
const peacock: EnvironmentPalette = { paper: "#06202a", paper2: "#0b3140", ink: "#f7f2dd", ink2: "#b9d8d2", accent: "#1fc9b2", accent2: "#3f7bff", accent3: "#f2c14e", rule: "#1c5b66", frame: "#2aa89b", bar: "#072832", barInk: "#f7f2dd", danger: "#ff8f8f", success: "#7be3a1", warning: "#f2c14e" };
const graffiti: EnvironmentPalette = { paper: "#14101c", paper2: "#231a30", ink: "#fff6ea", ink2: "#cbbfd8", accent: "#ff6db3", accent2: "#2ee6ff", accent3: "#ffe14a", rule: "#4c3b63", frame: "#8a63b8", bar: "#1c1428", barInk: "#fff6ea", danger: "#ff8f7a", success: "#8df07a", warning: "#ffe14a" };

const DEFS: DefinitionInput[] = [
  {
    id: "volcano", name: "Volcano Cosmos", concept: "A galaxy thrown up by an eruption: embers climb out of the crater, turn into arms and rain back as stars.",
    rationale: "Weight below, heat above: windows are slabs of basalt with a glowing seam, tabs are vents on one lava line, notices surge up from below.",
    palette: volcano, typography: { body: "exo-2", heading: "unbounded", mono: "ibm-plex-mono", size: 15.5, ratio: 1.2, weight: 400, headWeight: 600, headTrack: 0.01, lineHeight: 1.56, rationale: "Wide, heavy headings sit like cooled rock; a clear, slightly angular face for reading." },
    geometry: { form: "molten", corner: "chipped", radius: 6, rule: 2, density: 1 }, materials: { opacity: 0.94, blur: 4, shadow: 0.7, glow: 0.35, refraction: 0.05, textureOpacity: 0.4 },
    lighting: { ambient: 0.5, key: 1.3, keyColor: "#ffb06a", from: [0.2, -0.6], fog: 0.02 },
    world: worldOf("volcano", "Volcano Cosmos", volcano, ["#0d0508", "#4a1410", "#d9571f"], "#ffb457", [
      L("foundation", "sky", { sun: 0.22, clouds: 0.66, tex: 7 }), L("foundation", "stars", { count: 500 }), L("foundation", "lava-field", { color: "#1f100d", lava: "#ff5a12", cracks: 0.8 }),
      L("objects3d", "volcano", { height: 17, radius: 17, z: -40, lava: "#ff6a1a" }), L("objects3d", "form-galaxy", { form: "molten", color: "#ff7a2e", color2: "#ffd06a", points: 5200, radius: 12 }, { transform: { y: 24.5, z: -40 } }),
      L("objects3d", "basalt", { count: 150, color: "#3b2621", lava: "#ff6a1a", haze: "#5b2119" }), L("atmosphere", "embers", { count: 520, color: "#ff9440" }), L("atmosphere", "ash", { count: 380, color: "#a08a82" }), L("atmosphere", "fog", { color: "#3c1914", density: 0.011 }),
      ...depthLayers("volcano", { far: "#0c0505", haze: "#5a1c14", glow: "#ff7a2a", mid: "#1c0c0a", mid2: "#c2461c", fg: "#1c0e0c", fg2: "#5e2416", haze2: "#1c0908", shaft: "#ffd08a", shaft2: "#ff5a1a" }, "up"),
    ], { wind: 0.35, height: 6 }),
    windows: { composition: "caldera" }, browser: { form: "documents", tabs: "vents", toolbar: "full" }, notifications: { entry: "rise", place: "bottom" },
    motion: { profile: "lively", durationMs: 380, easing: "standard", float: 1 }, transition: { durationMs: 2600 }, interaction: "flare", icons: { weight: 2, join: "bevel" },
  },
  {
    id: "matrix", name: "Matrix Cosmos", concept: "A cosmos made of its own source: columns of symbols fall through the dark, and variables drift between them like planets.",
    rationale: "Everything is written: one phosphor colour, one width of letter, a prompt before every name, notices that decode themselves.",
    palette: matrix, typography: { body: "ibm-plex-mono", heading: "jetbrains-mono", mono: "jetbrains-mono", size: 14.5, ratio: 1.16, weight: 400, headWeight: 600, headTrack: 0, lineHeight: 1.55, rationale: "Letters of one width, so text lines up in columns like the rain behind it." },
    geometry: { form: "code", corner: "notch", radius: 2, rule: 1, density: 0.94 }, materials: { opacity: 0.9, blur: 3, shadow: 0.3, glow: 0.4, refraction: 0, textureOpacity: 0.3 },
    lighting: { ambient: 0.5, key: 0.6, keyColor: "#c8ffd2", from: [0, 1], fog: 0.015 },
    world: worldOf("matrix", "Matrix Cosmos", matrix, ["#010301", "#020b05", "#062610"], "#7dff9c", [
      L("foundation", "sky", { clouds: 0.08, tex: 8 }), L("objects3d", "form-galaxy", { form: "code", color: "#3dff6e", color2: "#d9ffdf", points: 5200, radius: 11 }, { transform: { y: 19, z: -22 } }),
      L("objects3d", "code-columns", { count: 150, color: "#3dff6e", head: "#eafff0" }), L("objects3d", "code-lines", { count: 30, color: "#3dff6e", color2: "#b9ff63" }, { opacity: 0.42 }), L("atmosphere", "fog", { color: "#03110a", density: 0.01 }),
      ...depthLayers("matrix", { far: "#010402", haze: "#052a14", glow: "#3dff6e", mid: "#021208", mid2: "#19c24a", fg: "#010a04", fg2: "#0b7a2a", haze2: "#010704", shaft: "#b9ffd0", shaft2: "#2dff6a" }, "v").map((l) => (l.kind === "parallax-mid" ? { ...l, params: { ...l.params, count: 8 } } : l.kind === "light-shafts" ? { ...l, params: { ...l.params, count: 3 }, opacity: 0.34 } : l.kind === "haze-bands" ? { ...l, opacity: 0.38 } : l)),
    ], { wind: 0, height: 6 }),
    windows: { composition: "stream" }, browser: { form: "galaxy", tabs: "lines", toolbar: "full" }, notifications: { entry: "decode", place: "top" },
    motion: { profile: "lively", durationMs: 200, easing: "linear", float: 0 }, transition: { durationMs: 2200 }, interaction: "decode", icons: { weight: 1.4, join: "miter" },
  },
  {
    id: "graffiti", name: "Graffiti Cosmos", concept: "A canyon of graffiti: the viewer stands inside a corridor of towering painted brick walls, layered pieces, throw-ups, tags, posters, stickers and drips receding on both sides into aerosol haze to a great LÉLU COSMOS wall at the end.",
    rationale: "Everything is pasted, tagged or slapped on: windows are torn posters with paint running from the bar, tabs are name stickers, notices are sprayed.",
    palette: graffiti, typography: { body: "rubik", heading: "sedgwick", mono: "space-mono", size: 15.5, ratio: 1.24, weight: 400, headWeight: 400, headTrack: 0.02, lineHeight: 1.56, rationale: "A marker hand for the names, sturdy square letters for what has to be read." },
    geometry: { form: "sprayed", corner: "torn", radius: 4, rule: 2, density: 1 }, materials: { opacity: 0.93, blur: 4, shadow: 0.65, glow: 0.3, refraction: 0, textureOpacity: 0.4 },
    lighting: { ambient: 0.55, key: 1, keyColor: "#ffd9a0", from: [-0.6, 0.5], fog: 0.012 },
    world: worldOf("graffiti", "Graffiti Cosmos", graffiti, ["#07061c", "#1b1040", "#4d2068"], "#ff8a78", [
      L("foundation", "sky", { sun: 0.2, tex: 9 }), L("foundation", "stars", { count: 420 }),
      L("objects3d", "graffiti-wall", { color: "#ff4fa3", color2: "#2ee6ff", color3: "#ffe14a", violet: "#7a3cff", lime: "#b9ff4a", lamp: "#ffd9a0" }), L("objects3d", "form-galaxy", { form: "sprayed", color: "#ffe14a", color2: "#ff6db3", points: 4000, radius: 2.4, solid: 1 }, { transform: { y: 29.4, z: -25 } }),
      L("objects3d", "traffic", { count: 60, head: "#ffe6a8", tail: "#ff4fa3" }, { transform: { y: -3.4, z: -8, scale: 0.66 } }),
      L("atmosphere", "aerosol", { count: 340, color: "#ff4fa3", color2: "#2ee6ff", color3: "#ffe14a" }), L("atmosphere", "fog", { color: "#171030", density: 0.009 }),
      ...depthLayers("graffiti", { far: "#070518", haze: "#3a1d5a", glow: "#ff4fa3", mid: "#1a0f2e", mid2: "#ff4fa3", fg: "#0d0818", fg2: "#7a3cff", haze2: "#140c28", shaft: "#ffe6a0", shaft2: "#ff6db3" }, "diagR").map((l) => (l.kind === "parallax-fg" ? { ...l, params: { ...l.params, count: 0 } } : l)),
    ], { wind: 0.2, height: 6 }),
    windows: { composition: "mural" }, browser: { form: "wall", tabs: "stickers", toolbar: "full" }, notifications: { entry: "spray", place: "bottom" },
    motion: { profile: "lively", durationMs: 260, easing: "spring", float: 0 }, transition: { durationMs: 2300 }, interaction: "spray", icons: { weight: 2.4, join: "round" },
  },
  {
    id: "peacock", name: "Peacock Cosmos", concept: "A sky of peacock feathers in full colour: fans open one after another, their eyes blink in emerald, turquoise, deep blue, violet, magenta, bronze and amber, and the sheen slides through the whole spectrum as the view turns.",
    rationale: "Everything opens from one stem: windows spread like a fan, tabs are eyes along the arc, the title is a high serif, notices unfurl their barbs.",
    palette: peacock, typography: { body: "manrope", heading: "playfair", mono: "space-mono", size: 15.5, ratio: 1.24, weight: 400, headWeight: 600, headTrack: 0.01, lineHeight: 1.58, rationale: "A high-contrast serif for the spread of a fan, a calm humanist sans for what has to be read." },
    geometry: { form: "plumed", corner: "scallop", radius: 16, rule: 1.5, density: 1 }, materials: { opacity: 0.9, blur: 6, shadow: 0.55, glow: 0.45, refraction: 0.15, textureOpacity: 0.35 },
    lighting: { ambient: 0.6, key: 1.2, keyColor: "#ffe2a0", from: [0.3, 0.9], fog: 0.018 },
    world: worldOf("peacock", "Peacock Cosmos", peacock, ["#040620", "#141a58", "#0a5e6e"], "#ffc65a", [
      L("foundation", "sky", { sun: 0.24, tex: 10 }), L("foundation", "stars", { count: 460 }),
      L("objects3d", "peacock-fan", { count: 4, color: "#12f2a0", color2: "#1f4dff", color3: "#ff9a2e", color4: "#ff2fc0", color5: "#8a2cff", color6: "#00e8ff", color7: "#ffd23c", eye: "#ffe45c" }),
      L("objects3d", "plume-eyes", { count: 30, color: "#12f2a0", color2: "#ffb21f", color3: "#1f4dff", color4: "#ff2fc0", color5: "#8a2cff", color6: "#00e8ff", color7: "#ffd23c" }),
      L("objects3d", "plume-drift", { count: 16, color: "#12f2a0", color2: "#1f4dff", color3: "#ff9a2e", color4: "#ff2fc0", color5: "#8a2cff", color6: "#00e8ff", color7: "#ffd23c" }),
      L("objects3d", "form-galaxy", { form: "plumed", color: "#1af5b0", color2: "#ff5fd0", points: 5000, radius: 10 }, { transform: { y: 17, z: -22 } }),
      L("atmosphere", "glints", { count: 240, color: "#ffd23c" }), L("atmosphere", "glints", { count: 160, color: "#ff5fd0" }), L("atmosphere", "fog", { color: "#0a2f52", density: 0.006 }),
      // Round 12: Peacock's near-camera foreground feathers (parallax-fg) are switched off (count 0) so no thick
      // teal fronds cross the front and hide the fans. The layer stays in the data with the same shader.
      ...depthLayers("peacock", { far: "#050826", haze: "#133b6e", glow: "#1fc9b2", mid: "#07343f", mid2: "#2a6cff", fg: "#041826", fg2: "#0e8f7a", haze2: "#071228", shaft: "#ffe6a8", shaft2: "#5fd0ff" }, "sun").map((l) => (l.kind === "parallax-fg" ? { ...l, params: { ...l.params, count: 0 } } : l)),
    ], { wind: 0.25, height: 6 }),
    windows: { composition: "fan" }, browser: { form: "feathers", tabs: "eyes", toolbar: "full" }, notifications: { entry: "unfurl", place: "top" },
    motion: { profile: "calm", durationMs: 460, easing: "gentle", float: 1 }, transition: { durationMs: 2400 }, interaction: "shimmer", icons: { weight: 1.8, join: "round" },
  },
  {
    id: "chromium", name: "Chromium Cosmos", concept: "Polished mirror chrome in a dark studio-sky: a great ring, knots, balls and a tube hang over a black mirror floor, reflecting the room, the far city lights, one cool light and one warm light, and each other.",
    rationale: "Everything is polished: windows carry sliding seams of light, tabs are welded plates, titles are spaced capitals in Orbitron, notices arrive split like light through glass.",
    palette: chromium, typography: { body: "sora", heading: "orbitron", mono: "jetbrains-mono", size: 15.5, ratio: 1.22, weight: 400, headWeight: 700, headTrack: 0.06, lineHeight: 1.58, rationale: "Spaced geometric capitals read like engraved metal; Sora is clear and round enough to read on the curve." },
    geometry: { form: "chromed", corner: "bevel", radius: 6, rule: 1, density: 1 }, materials: { opacity: 0.94, blur: 4, shadow: 0.6, glow: 0.35, refraction: 0.6, textureOpacity: 0.3 },
    lighting: { ambient: 0.5, key: 1.5, keyColor: "#e8f3ff", from: [0.5, 0.8], fog: 0.016 },
    world: worldOf("chromium", "Chromium Cosmos", chromium, ["#06090f", "#1c2a3d", "#5d7896"], "#dbe9f7", [
      L("foundation", "sky", { sun: 0.18, tex: 11 }), L("foundation", "stars", { count: 360 }),
      L("objects3d", "liquid-chrome", { cool: "#5fd0ff", warm: "#ffb45e" }),
      L("objects3d", "chrome-drops", { count: 34, cool: "#5fd0ff", warm: "#ffb45e" }),
      L("objects3d", "form-galaxy", { form: "chromed", color: "#e8f3ff", color2: "#5fd0ff", color3: "#ffb45e", points: 4800, radius: 10 }, { transform: { y: 17, z: -24 } }),
      L("atmosphere", "glints", { count: 140, color: "#e8f3ff" }), L("atmosphere", "fog", { color: "#0a1322", density: 0.007 }),
      ...depthLayers("chromium", { far: "#05080d", haze: "#24384f", glow: "#dbe9f7", mid: "#101924", mid2: "#8fa9c4", fg: "#080c12", fg2: "#66788e", haze2: "#0b111a", shaft: "#9fb8d1", shaft2: "#4f7396" }, "diagR").filter((l) => l.kind !== "parallax-fg" && l.kind !== "parallax-mid").map((l) => (l.kind === "light-shafts" ? { ...l, params: { ...l.params, count: 3 }, opacity: 0.55 } : l.kind === "haze-bands" ? { ...l, opacity: 0.55 } : l)),
    ], { wind: 0.15, height: 6 }),
    windows: { composition: "mirror" }, browser: { form: "mirror", tabs: "seams", toolbar: "full" }, notifications: { entry: "refract", place: "top" },
    motion: { profile: "calm", durationMs: 320, easing: "standard", float: 0 }, transition: { durationMs: 2200 }, interaction: "reflect", icons: { weight: 1.2, join: "miter" },
  },
  {
    id: "boondocks", name: "Boondocks Cosmos", concept: "A suburban street at dusk drawn like The Boondocks: flat cel colour with thick ink, houses either side of the road, trees, fences, lamps and a low sun — and Huey, Riley and Granddad standing in the street under the show's title card.",
    rationale: "A personal, non-commercial fan tribute to The Boondocks: windows are comic panels and title cards with a hard ink shadow, tabs are house windows, titles are round cartoon letters, notices stomp in like captions. Huey, Riley and Granddad are cut out of the owner's reference art (u08) and stand in the street as textured cel planes; the title lettering and silhouette come from u07.",
    palette: boondocks, typography: { body: "outfit", heading: "lilita-one", mono: "space-mono", size: 15.5, ratio: 1.24, weight: 400, headWeight: 400, headTrack: 0.02, lineHeight: 1.56, rationale: "Round, heavy cartoon letters for titles, and a clean friendly sans so longer text is easy to read." },
    geometry: { form: "inked", corner: "inked", radius: 4, rule: 2, density: 1 }, materials: { opacity: 0.96, blur: 2, shadow: 0.8, glow: 0.2, refraction: 0, textureOpacity: 0.25 },
    lighting: { ambient: 0.75, key: 1.2, keyColor: "#ffb45e", from: [-0.4, 0.9], fog: 0.012 },
    world: worldOf("boondocks", "Boondocks Cosmos", boondocks, ["#241a4a", "#b8503e", "#ffb055"], "#ffe29a", [
      L("foundation", "sky", { sun: 0.55, clouds: 0.55, tex: 12 }),
      L("objects3d", "dusk-clouds", { count: 13 }),
      L("objects3d", "toon-title", {}, { transform: { y: 23.2, z: -49.5 } }),
      L("objects3d", "suburban-street", { glow: "#ffd66b" }),
      L("objects3d", "toon-characters", {}),
      // Round 11: the inked form-galaxy is now a small soft golden sun-dust cluster high by the sun, not a 7.6-radius brush cluster over the left tree (read as fire on the leaves).
      L("objects3d", "form-galaxy", { form: "inked", color: "#ffe7bd", color2: "#ffcf94", points: 900, radius: 2.1 }, { transform: { x: 11, y: 27.5, z: -70 }, opacity: 0.3 }),
      L("atmosphere", "fireflies", { count: 150, color: "#ffe29a" }), L("atmosphere", "glints", { count: 110, color: "#ffd166" }),
      ...depthLayers("boondocks", { far: "#3a1f33", haze: "#c96a4a", glow: "#ffd98a", mid: "#3a2a24", mid2: "#d9763a", fg: "#1c1210", fg2: "#c85a26", haze2: "#5a2a3e", shaft: "#fff0c0", shaft2: "#ffb05a" }, "sun").filter((l) => l.kind !== "parallax-fg" && l.kind !== "parallax-mid"),
    ], { wind: 0.2, height: 4.4 }),
    windows: { composition: "block" }, browser: { form: "street", tabs: "windows", toolbar: "full" }, notifications: { entry: "caption", place: "bottom" },
    motion: { profile: "lively", durationMs: 240, easing: "spring", float: 0 }, transition: { durationMs: 2100 }, interaction: "ink", icons: { weight: 2.6, join: "round" },
  },
  {
    id: "mirror", name: "Mirror Cosmos", concept: "A corridor of tall parallel mirrors standing in two facing rows in space, reflecting back and forth into depth while the colours of the other worlds glow in the bays between them, light veils drift across the hall, glass shards float past the camera and every mirror edge catches the light.",
    rationale: "Everything repeats into depth: windows stand as mirror panels with mitered corners, tabs are nested frames, the browser lays pages as a corridor of reflections, notices arrive as an echo and headings are engraved Roman capitals. It is a hall of glass facing itself, not polished chrome.",
    palette: mirror, typography: { body: "space-grotesk", heading: "cinzel", mono: "jetbrains-mono", size: 15.5, ratio: 1.24, weight: 400, headWeight: 600, headTrack: 0.08, lineHeight: 1.6, rationale: "Engraved Roman capitals for the hall's titles, and a clear grotesk so long text is easy to read." },
    geometry: { form: "mirrored", corner: "miter", radius: 2, rule: 1.5, density: 1 }, materials: { opacity: 0.92, blur: 6, shadow: 0.5, glow: 0.5, refraction: 0, textureOpacity: 0.3 },
    lighting: { ambient: 0.55, key: 1.3, keyColor: "#cfe6ff", from: [0.2, 0.9], fog: 0.014 },
    world: worldOf("mirror", "Mirror Cosmos", mirror, ["#04060f", "#141a38", "#4f5f9e"], "#bfe0ff", [
      L("foundation", "sky", { sun: 0.12, tex: 13 }),
      L("foundation", "stars", { count: 620 }),
      L("objects3d", "mirror-corridor", { panes: 14, color: "#1fc9b2", color2: "#ffd166", color3: "#ff6db3", color4: "#6fe07a", color5: "#ff9440", warm: "#ffc46a", cool: "#9fdcff", edge: "#d9f0ff", haze: "#26305e" }),
      L("objects3d", "mirror-shards", { count: 16, color: "#1fc9b2", color2: "#ffd166", color3: "#ff6db3", color4: "#6fe07a", color5: "#ff9440", warm: "#ffc46a", cool: "#9fdcff", edge: "#d9f0ff", haze: "#4a5a9e" }),
      L("objects3d", "form-galaxy", { form: "mirrored", color: "#8fe9ff", color2: "#ffd166", color3: "#ff8fd8", points: 4800, radius: 10.5 }, { transform: { y: 22.5, z: -30 } }),
      L("atmosphere", "motes", { count: 240, warm: "#ffc46a", cool: "#9fdcff", color: "#1fc9b2", color2: "#ffd166", color3: "#ff6db3" }),
      L("atmosphere", "glints", { count: 140, color: "#d9f0ff" }),
      L("atmosphere", "fog", { color: "#0c1230", density: 0.008 }),
      ...depthLayers("mirror", { far: "#03040c", haze: "#2a3a78", glow: "#bfe0ff", mid: "#0b1030", mid2: "#5a7ad8", fg: "#070a1a", fg2: "#3a4fa8", haze2: "#0c1230", shaft: "#a8c8ff", shaft2: "#4f6fbf" }, "v").filter((l) => l.kind !== "parallax-fg" && l.kind !== "parallax-mid").map((l) => (l.kind === "light-shafts" ? { ...l, params: { ...l.params, count: 3 }, opacity: 0.5 } : l.kind === "haze-bands" ? { ...l, opacity: 0.55 } : l)),
    ], { wind: 0.12, height: 6 }),
    windows: { composition: "corridor" }, browser: { form: "corridor", tabs: "frames", toolbar: "full" }, notifications: { entry: "echo", place: "top" },
    motion: { profile: "calm", durationMs: 360, easing: "standard", float: 1 }, transition: { durationMs: 2400 }, interaction: "glide", icons: { weight: 1.4, join: "miter" } },
];

export const MORE_WORLDS: EnvironmentDefinition[] = DEFS.map((d) => {
  const { definition, issues } = validateEnvironment({ format: "lelu-environment", schema: 1, origin: "builtin", version: 1, ...d });
  if (!definition) throw new Error(`built-in environment ${String(d.id)}: ${issues.join("; ")}`);
  return definition;
});
export const EVERY_WORLD: EnvironmentDefinition[] = [...BUILTIN_ENVIRONMENTS, ...MORE_WORLDS];
