# LÉLU in 3D: what was there, what there is now, and what each outside technology gave

Mission: 3D World Expansion, Autonomous Creation & Visual Intelligence.
Audit made at `e581ed60` on `mission/47.1-generative-environment`, by reading the code, before anything was added.

## 1. Capability matrix

**Before** uses the mission's four words. **Now** says what this mission did about it.

| Area | Before | What was found | Now |
|---|---|---|---|
| three.js rendering | EXISTS AND WORKS | React Three Fiber and plain three.js, about ten canvases, one shared frame budget | Kept. The Studio's view is one more plain three.js canvas that draws only when something changed |
| Scene format | EXISTS AND WORKS | `Scene3DProgram`: one JSON scene every viewer and exporter reads | Kept as the only format; extended |
| Scene graph, hierarchy | INCOMPLETE | A flat list; a parent did not move its children | Joints with pivots, named nested groups, kept in the GLB |
| Object creation | INCOMPLETE | Shapes, nine parametric builders, presets; a 3D drawing pipeline that gives pictures, not models | Text to parts (34 recipes, solids, relations, places), free outlines, turned profiles, tubes, meshes |
| Object manipulation | INCOMPLETE | Drag and step buttons on Cosmos objects, one scale for all axes, no handles | Tap to choose, handles for moving, turning and sizing, drag on the ground, snapping, aligning, numbers |
| Mesh editing | GENUINELY MISSING | | Taper, twist, bend, stretch, inflate, roughen, subdivide, a clay brush, exact cutting and joining |
| Materials and textures | INCOMPLETE | Colour, metal, roughness; no textures | Lacquer, glass, sheen, shimmer, glow; eight painted patterns with relief; any picture as a surface |
| Light and shadow | INCOMPLETE | Lights without shadows or surroundings | Shadows, reflected surroundings, editable lights, five moods |
| Cameras, film | INCOMPLETE | Orbit and presets | Kept views, eased film from view to view, MP4 or WebM written frame by frame |
| Animation | EXISTS AND WORKS | Spin, bob, orbit, pulse, exported as clips | Also swinging joints and poses in time; whole-body walk, wave, dance, idle |
| Physics | INCOMPLETE | Gravity and contact for room objects (`world/Physics.ts`), spheres only | The same solver lets Studio things fall and settle on each other; still bounding spheres |
| Interactive behaviour | GENUINELY MISSING | | A tap while playing makes a thing spin, jump, glow, hide or change colour |
| GLB and glTF in | INCOMPLETE | A viewer only | GLB, glTF, OBJ and STL become separate editable parts |
| GLB and glTF out | INCOMPLETE | Worked; nothing read it back | Written, read back, hashed and recorded; also STEP, 3MF, STL and a whole-world file |
| Picture to 3D | NEEDS INTEGRATION | Paid services only (Meshy, three.ws) behind approval | On this device, free; Hunyuan3D or Modly when somebody runs one |
| Looking at her own work | INCOMPLETE | `evaluate.ts` checks design data, never pixels | Renders, measures, compares, corrects, stops |
| Undo, versions | GENUINELY MISSING for 3D | | 60 undo steps, 24 named versions per world |
| Library and persistence | GENUINELY MISSING for 3D | Separate JSON stores; no 3D library | Assets and worlds on the device, with versions, origin, placements, exports, check results |
| 3D interface | INCOMPLETE | Separate docks; no hierarchy, inspector or asset browser | One 3D Studio window with eleven workspaces, its own phone layout |
| Agents, tools, permission | EXISTS AND WORKS | Registry, dispatcher, families, gates | Kept. Eight tools in the same path for the agents that already draw. No new agent |
| Tests | EXISTS AND WORKS | Scene and builder tests | 20 more, and fifteen acceptance tests in the real app |

Defects noted and left alone because they belong to the Cosmos, not to this Studio: Cosmos objects draw only box, cylinder,
cone, torus and STL as themselves (others become spheres), ignore depth, and stop at 160 parts.

## 2. The outside technologies

"Integrated" means: runs inside LÉLU and was tested. "Method" means: no code taken, the idea is built natively.

| | Technology | Licence | Decision | Why |
|---|---|---|---|---|
| A | Open 3D Skills | MIT | **Method**, built natively | It is a set of instructions for coding agents. The given address is gone; it lives at `Moh4696/open-3d-skills`. Taken over: the staged exploded view, eased camera flights, film drawn frame by frame with its own clock |
| B | Blender Skills | MIT; Blender GPL | **Integrated as an optional backend** | Four fixed jobs (tidy, remesh, round, path-traced picture) on a Blender already installed on the host. Tested with Blender 5.2.6. Off when there is none |
| C | img2threejs | Apache-2.0 | **Method**, built natively | It needs a paid vision model to write code. Taken over: parts first, compare outlines, capped corrections |
| D | Hunyuan3D 2.1 | Tencent community licence | **Adapter, not verified with the real model** | Needs 10 to 29 GB of graphics memory, which the VPS has not. The adapter was tested against a stand-in that speaks its protocol. Its licence excludes the EU, the UK and South Korea: the owner decides |
| E | Dream Loop | MIT | **Method**, built natively | Render, judge, correct, render again, with limits. Done with measurements and existing agents, no vision model needed |
| F | Sculta | MIT | **Integrated** | `sculta-3d@0.6.0`, WebAssembly, no dependencies of its own. Cutting, gears, threads, STEP, 3MF, STL. Loaded only when first used |
| G | Bob | MIT | **Not integrated** | A native program for the same work Sculta does in the browser; no WebAssembly build. A second solid engine would only add weight |
| H | Modly | MIT | **Adapter, not verified with the real program** | A desktop program for the person's own graphics card. Asked only after the person gives its address on their own computer |
| I | Scenario Skills | | **Not integrated** | Every skill needs a paid account. Taken over as rules: say what will be judged first, change one thing at a time, cap the rounds |

## 3. How to use it

Open **3D Studio** under Work, in the command palette, or ask LÉLU.

| Workspace | What it does |
|---|---|
| World | Say what shall stand there; shapes; eight places to start from; sky, mist; let things fall |
| Object | Place, turn, size, line up, reshape, clay, joints, group, lock, copy, keep in the library |
| Make | From words, a picture, a file, a recipe or a detailed builder; shows what can make 3D here right now |
| Material | Twelve surfaces, eleven sliders and colours, patterns, a picture as surface |
| Light | Moods, lights one by one, lens, the world's own view |
| Animate | Movements, poses in time, what a tap does, exploded view, film |
| Character | A jointed person or robot; walk, wave, dance, idle |
| Mechanical | Cut, join, overlap; gear, plate, pipe, screw; the script; STEP, 3MF, STL; Blender when present |
| Check | Look, compare with a picture, correct within a limit, see every try |
| Library | Keep, search, place by tap or drag, versions, where it was used |
| Worlds | New, copy, variation, versions, files, saved worlds, what was done and by whom |

On a phone: one finger turns, two fingers zoom and move, a tap chooses a whole thing, a second tap one part of it, and the
handle between world and tools is pulled up or down. On a computer: the mouse, the wheel, right-drag, and Q W E R for the
tools, F to frame, Ctrl+Z, Ctrl+D, Ctrl+A, Delete.

LÉLU's tools: `world3d.create`, `.picture`, `.edit`, `.inspect`, `.refine`, `.library`, `.export`, `.backends`.

### Limits, in plain words

- From words she builds what her recipes, shapes and builders know. For anything else she says so, and can be given parts.
- From a picture she knows one side. Depth and back are a reasoned guess, and the result says so.
- The check measures; it does not know whether something is beautiful. It passes a likeness of 72 %.
- A world holds 400 objects and aims for at most 250,000 triangles.
- The library lives on one device. It does not travel to another yet; the whole-world file does.
- Falling uses bounding spheres, so long things settle roughly.

### Setting up the optional backends (host environment)

| Variable | Meaning |
|---|---|
| `LELU_BLENDER` | Path of a Blender program, when it is not on the PATH |
| `LELU_HUNYUAN3D_URL`, `HY3D_API_KEY` | Address and key of a Hunyuan3D 2.1 server somebody runs |
| `MODLY_ORIGINS` (set in Modly) | Must allow LÉLU's address, so that the page may ask it |
