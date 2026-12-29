/**
 * ==========================================================
 * LÉLU — HER BODY (shared by every surface)
 *
 * The approved 3D Forge model, alive: parsed once per approved
 * version, normalised to a given height with her feet at the
 * origin, her own clips (and the Forge animation slots made for
 * the same rig) on a mixer, and AvatarBehaviour on top — gaze
 * toward the viewer, head and body language from her REAL
 * activity, a word-synchronised mouth from her real speech, and
 * blinking/expressions on every face control the model has.
 *
 * The Cosmos world (LeluV2Presence) places this in the world; the
 * companion (LeluCharacter) frames it in its own transparent view
 * over chat and workspaces. Same model, same controller, same
 * drivers — one LÉLU, not one per screen.
 * ==========================================================
 */

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import AgentEventBus from "../../../../core/agent/AgentEvents";
import AvatarCommandBus, { type AvatarCommand, type AvatarCommandKind } from "../../../../core/avatar/AvatarCommandBus";
import LeluMotion, { SEATED_GESTURES } from "../../../../core/avatar/LeluMotion";
import LeluLife from "../../../../core/avatar/LeluLife";
import VoiceEngine from "../../../../core/voice/VoiceEngine";
import LeluSofa from "./LeluSofa";
import { holoUniformsFor, setHolo, type HoloUniforms } from "./holoMaterial";
import {
  createAvatarBehaviour,
  SpeechEnvelope,
  SPEECH_BOUNDARY_EVENT,
  type AvatarBehaviour,
  type BehaviourMode,
  type Expression,
} from "../../../../core/avatar/AvatarBehaviour";
import type { AvatarMood } from "../../../../core/forge/ForgeClient";
import PresenceCore from "../../../../core/presence/PresenceCore";
import type { LeluActivity } from "./leluActivity";
import { REACT_WITHIN_MS, feltBody, gazeToward } from "./feltBody";

export function behaviourModeFor(activity: LeluActivity): BehaviourMode {
  switch (activity) {
    case "SPEAKING":
    case "PRESENTING":
      return "speaking";
    case "LISTENING":
      return "listening";
    case "THINKING":
    case "SEARCHING":
      return "thinking";
    case "IDLE":
    case "WAITING":
    case "BACKGROUND":
    case "OFFERING":
    case "COMPLETED":
    case "ERROR":
      return "idle";
    default:
      return "acting";
  }
}

export function expressionFor(activity: LeluActivity): Expression {
  switch (activity) {
    case "COMPLETED":
      return "happy";
    case "ERROR":
      return "concerned";
    case "THINKING":
    case "SEARCHING":
    case "WORKING":
    case "BUILDING":
      return "focused";
    case "LISTENING":
    case "OFFERING":
      return "attentive";
    case "SPEAKING":
    case "PRESENTING":
      return "happy";
    default:
      return "neutral";
  }
}

/** Which of her captured clips performs each command. */
const COMMAND_CLIPS: Record<AvatarCommandKind, string[]> = {
  wave: ["wave", "wave_big"],
  move: ["walk"],
  look: ["idle_look_around", "turn_left", "turn_right"],
  dance: ["dance_cherish", "dance_love"],
  nod: ["agree"],
  agree: ["agree"],
  bow: ["bow"],
  shrug: ["shrug"],
  heart: ["heart"],
  cheer: ["cheer"],
  jump: ["happy_jump"],
  sit: [],
  stand: [],
  leave: [],
  return: [],
};

/** What she does seated in place of a standing gesture. */
const SEATED_ALTERNATIVE: Partial<Record<AvatarCommandKind, string>> = {
  agree: "sit_thumbs_up",
  nod: "sit_thumbs_up",
  cheer: "sit_thumbs_up",
};

/** The feeling in what she is about to say, for her face while she says it. */
function feelingOf(text: string): Expression | null {
  const t = text.toLowerCase();
  if (/\b(sorry|unfortunately|i can'?t|cannot|couldn'?t|failed|error|afraid|sad)\b/.test(t)) return "concerned";
  if (/\b(wow|whoa|really\?|no way|amazing)\b/.test(t)) return "surprised";
  if (/(!|\b(love|great|glad|happy|yay|congrat|awesome|wonderful|beautiful|perfect|haha|lol)\b)/.test(t)) return "happy";
  if (/\?\s*$/.test(t)) return "attentive";
  return null;
}

/** Her foot while she waits: two quick taps, a pause, again. */
function tapAngle(t: number): number {
  const cycle = t % 1.6;
  if (cycle > 0.9) return 0;
  return Math.max(0, Math.sin((cycle / 0.45) * Math.PI)) * 0.32;
}

/**
 * Her model is parsed once per approved version and handed from view to
 * view: only one of her views is mounted at a time (the chat backdrop OR
 * her window; neither in Genesis V2, where the world shows her), so the
 * view being mounted takes the parsed scene from the one that left.
 * Switching between face and window does not decode 48 MB again. If two
 * views ever overlap, the second parses its own copy. (A skeleton clone
 * would share more, but measured: a SkeletonUtils clone of this rig
 * rendered nothing.)
 */
const parsedModels = new WeakMap<ArrayBuffer, Promise<GLTF>>();
/**
 * Second copies (a view that overlaps the first: her world while the
 * companion keeps the shared copy), kept for the next such view. Before
 * M15.3 every entry into her world decoded the 48 MB model again; now a copy
 * that is free (its scene has no parent) is taken back.
 */
const spareCopies = new WeakMap<ArrayBuffer, Array<{ gltf: GLTF; limit: number }>>();
const parsedClips = new WeakMap<ArrayBuffer, Promise<THREE.AnimationClip[]>>();
/**
 * The shared copy's textures, fitted once at parse time. Her model ships
 * 4096² textures; she is drawn in a canvas a few hundred pixels tall (the
 * phone hero is 162×166 CSS px). Measured on iPhone 13 emulation: every
 * mount of her view uploaded ~240 MB of textures into its new WebGL
 * context, so each return to Home added another ~240 MB. Fitted to 2048²,
 * each mount uploads a quarter of that; every later view reuses them.
 */
/*
 * 1024, not 2048.
 *
 * Measured on the real build: her model file is 48 MB and ships 4096²
 * textures, and every mount of her canvas uploads them into WebGL on the
 * main thread — the same thread the cosmos is drawing on. Fitting to 2048²
 * cut that to a quarter; the phone hero is 162×166 CSS px and the largest
 * view of her is a few hundred pixels tall, so 1024² is still more than
 * twice the pixels she is ever drawn at. The fit runs through
 * createImageBitmap, which decodes and rescales off the main thread, and
 * at "medium" quality it stops spending high-quality resampling time on an
 * image that is about to be minified by the GPU anyway.
 */
export const SHARED_TEXTURE_LIMIT = 1024;
function parseModel(bytes: ArrayBuffer): Promise<GLTF> {
  let parsed = parsedModels.get(bytes);
  if (!parsed) {
    parsed = new GLTFLoader().parseAsync(bytes, "").then(async (gltf) => {
      const resized = await fitTexturesTo(gltf.scene, SHARED_TEXTURE_LIMIT);
      if (resized) console.info(`[Lélu Body] ${resized} texture(s) fitted to ${SHARED_TEXTURE_LIMIT}px`);
      return gltf;
    });
    parsedModels.set(bytes, parsed);
    parsed.catch(() => parsedModels.delete(bytes));
  }
  return parsed;
}
function parseClips(bytes: ArrayBuffer): Promise<THREE.AnimationClip[]> {
  let parsed = parsedClips.get(bytes);
  if (!parsed) {
    parsed = new GLTFLoader().parseAsync(bytes, "").then((g) => g.animations).catch(() => [] as THREE.AnimationClip[]);
    parsedClips.set(bytes, parsed);
  }
  return parsed;
}

/**
 * A second, overlapping view parses its own copy of her model, and with it
 * its own 4096² textures — uploaded again into its own WebGL context. A
 * small view cannot show that detail; on a software renderer those
 * uploads took over 30 s and froze the page mid-reply. Its private copy is
 * downscaled to what its canvas can show before its first frame.
 */
async function fitTexturesTo(scene: THREE.Object3D, maxSize: number): Promise<number> {
  if (typeof createImageBitmap !== "function") return 0;
  const seen = new Set<THREE.Texture>();
  scene.traverse((o) => {
    const mats = (o as THREE.Mesh).material;
    for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
      for (const value of Object.values(m as unknown as Record<string, unknown>)) {
        if (value instanceof THREE.Texture) seen.add(value);
      }
    }
  });
  let resized = 0;
  await Promise.all([...seen].map(async (t) => {
    const img = t.image as { width?: number; height?: number } | undefined;
    if (!img?.width || !img.height || Math.max(img.width, img.height) <= maxSize) return;
    const scale = maxSize / Math.max(img.width, img.height);
    try {
      t.image = await createImageBitmap(img as ImageBitmapSource, { resizeWidth: Math.round(img.width * scale), resizeHeight: Math.round(img.height * scale), resizeQuality: "medium" });
      t.needsUpdate = true;
      resized += 1;
    } catch {
      /* keep the original: a sharper texture is better than none */
    }
  }));
  return resized;
}

/** Requests that need all of her: a face-only view hands them to her full-body view. */
export const FULL_BODY_COMMANDS = new Set<AvatarCommandKind>(["sit", "stand", "leave", "return", "dance", "move", "jump", "bow"]);
let handoff: { command: AvatarCommand; at: number } | null = null;

/** She greets the person once per visit, not once per surface. */
let greeted = false;

export interface LeluBodyInfo {
  /** Face and bone controls the model really has (reported by AvatarBehaviour). */
  capabilities: AvatarBehaviour["capabilities"];
  /** Bounds after normalisation (feet at y = 0). */
  height: number;
  /** Height of her head's centre, for framing a head-and-shoulders view. */
  headY: number;
  /** Her captured animation clips, by slot name. */
  clips: string[];
}

function reportFailure(message: string): void {
  AgentEventBus.getInstance().emit({
    type: "tool_failed",
    taskId: `avatar-3d-load-${Date.now()}`,
    tool: "avatar-reconstruction",
    error: message,
  });
}

export default function LeluBody({
  glb,
  clips,
  activity,
  mood,
  height,
  lookAt,
  onReady,
  onFrame,
  life = true,
  walking = false,
  holo = 0,
  faceOnly = false,
  listening = true,
  holoInstant = false,
}: {
  glb: ArrayBuffer;
  clips?: ArrayBuffer[];
  activity: LeluActivity;
  /** Resting expression when her activity asks for none. */
  mood?: AvatarMood;
  /** Normalised standing height in scene units. */
  height: number;
  /** Where she looks (default: the camera, i.e. the person). */
  lookAt?: () => THREE.Vector3 | null;
  onReady?: (info: LeluBodyInfo) => void;
  /** Called once per rendered frame after her pose is applied. */
  onFrame?: (time: number, playing: string | null) => void;
  /** Her life between conversations (sitting, walking off). Off for a face-only view. */
  life?: boolean;
  /** The world owner is moving her root across the floor. */
  walking?: boolean;
  /** Her holographic form: 0 = as she is, 1 = projected (she dissolves between them). */
  holo?: number;
  /**
   * A head-and-shoulders view. Only such a view hands full-body requests
   * (sit, dance, walk off) to her full-length view; a world view (life off,
   * not face-only) performs them itself.
   */
  faceOnly?: boolean;
  /** Act on commands. Off for a view that is not in view (paused): it must
   *  not sit down or walk off invisibly while another view shows her. */
  listening?: boolean;
  /** Apply her form at once (no dissolve): a view showing a single captured frame. */
  holoInstant?: boolean;
}) {
  const { camera, gl, size: canvasSize } = useThree();
  const canvasSizeRef = useRef(canvasSize);
  canvasSizeRef.current = canvasSize;
  const [model, setModel] = useState<THREE.Group | null>(null);
  const motion = useRef<LeluMotion | null>(null);
  const hand = useRef<THREE.Object3D | null>(null);
  const hips = useRef<THREE.Object3D | null>(null);
  const foot = useRef<THREE.Object3D | null>(null);
  const lifeRef = useRef<LeluLife | null>(null);
  const root = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const seat = useRef<THREE.Vector3 | null>(null);
  const [seated, setSeated] = useState(false);
  const feeling = useRef<{ expression: Expression; until: number } | null>(null);
  const behaviour = useRef<AvatarBehaviour | null>(null);
  const holoUniforms = useRef<HoloUniforms | null>(null);
  const holoScene = useRef<THREE.Object3D | null>(null);
  const holoNow = useRef(holo);
  const holoTarget = useRef(holo);
  holoTarget.current = holo;
  const [holoShown, setHoloShown] = useState(holo > 0.01);
  const lifeWanted = useRef(life);
  lifeWanted.current = life;
  const envelope = useRef(new SpeechEnvelope());
  const speechClock = useRef(0);
  const callbacks = useRef({ onReady, onFrame, lookAt });
  callbacks.current = { onReady, onFrame, lookAt };

  // Each word LÉLU speaks (VoiceEngine word boundaries) opens the mouth and drives a nod.
  useEffect(() => {
    const onWord = (e: Event) =>
      envelope.current.word(speechClock.current, (e as CustomEvent<{ charLength?: number }>).detail?.charLength ?? 4);
    window.addEventListener(SPEECH_BOUNDARY_EVENT, onWord);
    return () => window.removeEventListener(SPEECH_BOUNDARY_EVENT, onWord);
  }, []);

  useEffect(() => {
    let disposed = false;
    let owned: THREE.Object3D | null = null;
    const fail = (err: unknown) => {
      if (disposed) return;
      const message = err instanceof Error ? err.message : String(err);
      console.error("[Lélu Body] model failed to load", err);
      reportFailure(`LÉLU's 3D model failed to load: ${message}`);
    };
    try {
      parseModel(glb).then(
        async (shared) => {
          if (disposed) return;
          const ownCopy = Boolean(shared.scene.parent);
          let gltf = shared;
          if (ownCopy) {
            // Twice the canvas's longest side in device pixels, as a power of two (512–2048).
            const px = Math.max(canvasSizeRef.current.width, canvasSizeRef.current.height) * Math.min(2, window.devicePixelRatio || 1) * 2;
            const limit = Math.min(2048, Math.max(512, 2 ** Math.ceil(Math.log2(Math.max(1, px)))));
            const pool = spareCopies.get(glb) ?? [];
            spareCopies.set(glb, pool);
            const spare = pool.find((c) => !c.gltf.scene.parent && c.limit >= limit);
            if (spare) {
              gltf = spare.gltf;
              console.info(`[Lélu Body] second view: reusing a parsed copy (${spare.limit}px textures)`);
            } else {
              gltf = await new GLTFLoader().parseAsync(glb, "");
              if (disposed) return;
              const resized = await fitTexturesTo(gltf.scene, limit);
              if (resized) console.info(`[Lélu Body] second view: ${resized} texture(s) fitted to ${limit}px`);
              pool.push({ gltf, limit });
            }
            if (disposed) return;
          }
          // The holder carries the normalisation; callers position the holder.
          const holder = new THREE.Group();
          const scene = gltf.scene;
          // Taken over from a view that left: start from its unnormalised state.
          scene.position.set(0, 0, 0);
          scene.scale.set(1, 1, 1);
          holder.add(scene);
          owned = scene;
          const box = new THREE.Box3().setFromObject(scene);
          const size = new THREE.Vector3();
          box.getSize(size);
          if (!isFinite(size.y) || size.y <= 0) {
            reportFailure("LÉLU's 3D model has an invalid bounding box.");
            return;
          }
          scene.scale.setScalar(height / size.y);
          const norm = new THREE.Box3().setFromObject(scene);
          const center = new THREE.Vector3();
          norm.getCenter(center);
          scene.position.x -= center.x;
          scene.position.z -= center.z;
          scene.position.y -= norm.min.y;
          scene.traverse((o) => {
            // A small companion view and a world view both: never cull her away.
            o.frustumCulled = false;
          });
          behaviour.current = createAvatarBehaviour(scene);
          // Her holographic stage, patched once per material of this copy.
          holoUniforms.current = holoUniformsFor(scene);
          holoScene.current = scene;
          holder.updateMatrixWorld(true);
          let headY = height * 0.9;
          scene.traverse((o) => {
            if ((o as THREE.Bone).isBone && /^head$/i.test(o.name)) {
              headY = o.getWorldPosition(new THREE.Vector3()).y;
            }
          });
          scene.traverse((o) => {
            if (!hand.current && /^righthand$/i.test(o.name)) hand.current = o;
            if (!hips.current && /^hips$/i.test(o.name)) hips.current = o;
            if (!foot.current && /^rightfoot$/i.test(o.name)) foot.current = o;
          });
          // Her captured motion: the model's own clip plus every approved slot
          // (motion-only GLBs, clips named by slot), on one controller.
          void Promise.all(
            (clips ?? []).map((bytes) =>
              parseClips(bytes),
            ),
          ).then((extra) => {
            if (disposed || !behaviour.current) return;
            motion.current = new LeluMotion(scene, [...extra.flat(), ...gltf.animations]);
            lifeRef.current = lifeWanted.current ? new LeluLife(motion.current) : null;
            console.info("[Lélu Body] avatar controls", behaviour.current.capabilities, "motion", motion.current.names);
            setModel(holder);
            callbacks.current.onReady?.({ capabilities: behaviour.current.capabilities, height, headY, clips: motion.current.names });
            if (!greeted && motion.current.has("wave")) {
              greeted = true;
              motion.current.play("wave");
            }
          });
        },
        fail,
      );
    } catch (error) {
      fail(error);
    }
    return () => {
      disposed = true;
      // Hand her scene back for the next view.
      owned?.removeFromParent();
      motion.current?.stop();
      motion.current = null;
      lifeRef.current = null;
      behaviour.current = null;
      holoUniforms.current = null;
      holoScene.current = null;
      hand.current = null;
      hips.current = null;
      foot.current = null;
    };
    /*
     * Not `life`: her framing (face ↔ full) switches it, and it used to be a
     * dependency here — every switch between Home's portrait and a full-
     * length view tore her down and rebuilt her controller and all 31 clips.
     * Her life is attached to the controller she already has (below).
     */
  }, [glb, clips, height]);

  // Her life between conversations follows the view's framing, on the same controller.
  useEffect(() => {
    const m = motion.current;
    if (!m) return;
    if (life && !lifeRef.current) lifeRef.current = new LeluLife(m);
    if (!life && lifeRef.current) {
      if (lifeRef.current.walking) lifeRef.current.command("return");
      lifeRef.current = null;
    }
  }, [life, model]);

  // What she says aloud colours her face while she says it.
  useEffect(
    () =>
      VoiceEngine.getInstance().onSpeechActivity((speech) => {
        if (speech.kind !== "start" || !speech.text) return;
        const expression = feelingOf(speech.text);
        feeling.current = expression ? { expression, until: performance.now() + Math.min(9000, 1500 + speech.text.length * 60) } : null;
      }),
    [],
  );

  // Commands ("wave", "dance", "bow"…) from chat or the executive: she
  // performs the clip, and the command is confirmed only when her hand
  // actually moved — measured, not assumed.
  useEffect(() => {
    if (!model || !listening) return;
    const perform = (command: AvatarCommand) => {
      const m = motion.current;
      if (!m) return;
      // Her face behind the chat cannot sit down or walk off: her window
      // (which the companion opens for this) takes the request.
      if (faceOnly && FULL_BODY_COMMANDS.has(command.kind)) {
        handoff = { command, at: Date.now() };
        return;
      }
      // In a world, where she walks is the world's (LeluV2Presence moves her
      // root and confirms the walk); her body performs everything else.
      if (!life && !faceOnly && (command.kind === "move" || command.kind === "leave" || command.kind === "return")) return;
      // A move to somewhere (a side of the screen, a place in the room) is
      // confirmed by the presence that owns her position, when she arrives;
      // her body only walks.
      if (command.kind === "move" && command.target) {
        const mt = motion.current;
        if (mt && mt.posture !== "sitting" && mt.has("walk")) mt.play("walk");
        return;
      }
      // Likewise a turn TOWARD something: the presence that owns her heading
      // confirms when she faces it; her body does not claim it with a clip.
      if (command.kind === "look" && command.target) return;
      const lifeNow = lifeRef.current;
      // Posture commands move all of her: measured at the hips.
      const posture = command.kind === "sit" || command.kind === "stand" || command.kind === "leave" || command.kind === "return";
      const probe = posture ? hips : hand;
      const start = probe.current?.getWorldPosition(new THREE.Vector3()) ?? null;
      let clip: string = command.kind;
      if (posture) {
        const acted = lifeNow
          ? lifeNow.command(command.kind as "sit" | "stand" | "leave" | "return")
          : command.kind === "sit"
            ? m.sit()
            : command.kind === "stand"
              ? m.stand()
              : false;
        if (!acted) return;
      } else {
        if (lifeNow?.walking) lifeNow.command("return");
        const seatedAlt = m.posture === "sitting" ? SEATED_ALTERNATIVE[command.kind] : undefined;
        const options = seatedAlt && m.has(seatedAlt) ? [seatedAlt] : COMMAND_CLIPS[command.kind].filter((name) => m.has(name));
        if (!options.length) return;
        clip = options[Math.floor(Math.random() * options.length)];
        // A standing gesture while seated: she gets up first.
        if (m.posture === "sitting" && !SEATED_GESTURES.has(clip)) m.stand(() => m.play(clip));
        else m.play(clip);
      }
      // Watch her hand through the gesture; confirm as soon as it has
      // really moved (some clips, like a dance, start slowly).
      const startedAt = Date.now();
      const timer = setInterval(() => {
        const now = probe.current?.getWorldPosition(new THREE.Vector3());
        const moved = start && now ? start.distanceTo(now) : 0;
        if (moved > 0.01) {
          clearInterval(timer);
          AvatarCommandBus.getInstance().confirm(command.id, `played her “${clip}” animation (${posture ? "her body" : "hand"} moved ${(moved * 100).toFixed(0)} cm)`);
        } else if (Date.now() - startedAt > command.durationMs + 1500) {
          clearInterval(timer);
        }
      }, 150);
    };
    // A request handed over by her face view moments ago.
    if (!faceOnly && handoff && Date.now() - handoff.at < 5000) {
      const pending = handoff.command;
      handoff = null;
      perform(pending);
    }
    return AvatarCommandBus.getInstance().subscribe(perform);
  }, [model, life, faceOnly, listening]);

  // World traversal: the root is moved by the spatial controller, so the
  // captured walk clip must play in place instead of her standing glide.
  useEffect(() => {
    if (life || !model) return;
    const motionNow = motion.current;
    if (!motionNow) return;
    if (walking) motionNow.walk(true);
    else if (motionNow.posture === "walking") motionNow.walk(false);
  }, [walking, life, model]);

  // What moved her: one gesture, once, and the core is told only if it was made.
  useEffect(() => {
    if (!model || !listening) return;
    const core = PresenceCore.getInstance();
    let last: string | null = null;
    const react = () => {
      const r = core.get().reaction;
      if (!r?.gesture || r.id === last || Date.now() - r.at > REACT_WITHIN_MS) return;
      const m = motion.current;
      if (!m || lifeRef.current?.walking || m.posture === "walking" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      last = r.id;
      const clip = m.posture === "sitting" ? (r.gesture === "agree" || r.gesture === "cheer" ? "sit_thumbs_up" : null) : r.gesture;
      if (!clip || !m.has(clip)) return;
      m.play(clip);
      core.notePerformed(r.id);
    };
    react();
    return core.subscribe(react);
  }, [model, listening]);

  // Moments in the conversation: done → a nod of agreement (sometimes a
  // heart), an error → a shrug.
  const looking = useRef<{ at: number; point: THREE.Vector3 | null }>({ at: 0, point: null });
  const lastActivity = useRef(activity);
  useEffect(() => {
    const previous = lastActivity.current;
    lastActivity.current = activity;
    const m = motion.current;
    if (!m || previous === activity) return;
    if (lifeRef.current?.walking) return;
    if (m.posture === "sitting") {
      if (activity === "COMPLETED" && m.has("sit_thumbs_up")) m.play("sit_thumbs_up");
      return;
    }
    if (activity === "COMPLETED") m.play(Math.random() < 0.2 && m.has("heart") ? "heart" : "agree");
    else if (activity === "ERROR") m.play("shrug");
  }, [activity]);

  useFrame(({ clock }, delta) => {
    if (!model) return;
    const t = clock.getElapsedTime();
    // Embodied ↔ hologram: a short dissolve, not a cut.
    const uniforms = holoUniforms.current;
    if (uniforms && holoScene.current) {
      const goal = holoTarget.current;
      holoNow.current = holoInstant ? goal : holoNow.current + (goal - holoNow.current) * (1 - Math.exp(-6 * delta));
      if (Math.abs(goal - holoNow.current) < 0.002) holoNow.current = goal;
      setHolo(holoScene.current, uniforms, holoNow.current, t);
      const shown = holoNow.current > 0.01;
      if (shown !== holoShown) setHoloShown(shown);
    }
    speechClock.current = t;
    const mode = behaviourModeFor(activity);
    const m = motion.current;
    m?.setMode(mode);
    // Her life between conversations: where her body is, and how it faces.
    const place = lifeRef.current?.update(mode, delta);
    const body = bodyRef.current;
    if (body && place) {
      body.position.x = place.x * height;
      body.rotation.y = place.yaw;
      body.visible = place.visible;
    }
    m?.update(delta);
    // Seated: the sofa under her hips, and her foot tapping while she waits.
    const isSeated = m?.posture === "sitting";
    if (isSeated !== seated) setSeated(isSeated);
    if (isSeated && hips.current && root.current) {
      seat.current = root.current.worldToLocal(hips.current.getWorldPosition(new THREE.Vector3()));
      const playing = m?.playing ?? "";
      if (foot.current && mode === "idle" && (playing === "sit_idle" || playing === "sit_arms_crossed")) tapFoot(foot.current, model, tapAngle(t));
    }
    const now = performance.now();
    const felt = feeling.current && feeling.current.until > now && mode === "speaking" ? feeling.current.expression : null;
    const context = PresenceCore.getInstance().get();
    const sits = feltBody(context, activity);
    const wanted = felt ?? sits.expression ?? expressionFor(activity);
    // Her eyes go to what you are both on; measured a few times a second.
    if (now - looking.current.at > 300) {
      const turn = callbacks.current.lookAt || !life && !faceOnly ? null : gazeToward(context.gaze, gl.domElement);
      const eye = camera.position;
      looking.current = { at: now, point: turn ? new THREE.Vector3(eye.x + Math.tan(turn.yaw) * eye.length(), eye.y - Math.tan(turn.pitch) * eye.length(), eye.z) : null };
    }
    behaviour.current?.update(
      {
        mode,
        expression: wanted === "neutral" && mood ? mood : wanted,
        mouth: envelope.current.value(t, mode === "speaking", delta),
        lookAt: callbacks.current.lookAt ? callbacks.current.lookAt() : looking.current.point ?? camera.position,
        affect: sits.affect,
        armsFree: !motion.current?.hasLibrary,
      },
      delta,
      t,
    );
    callbacks.current.onFrame?.(t, motion.current?.playing ?? null);
  });

  // dispose={null}: the geometry and textures are shared with her other views.
  return model ? (
    <group ref={root}>
      <group ref={bodyRef}>
        <primitive object={model} dispose={null} />
      </group>
      {life ? <LeluSofa height={height} shown={seated} seat={seat} /> : null}
      {holoShown && !faceOnly ? <HoloProjector height={height} amount={holoNow} /> : null}
    </group>
  ) : null;
}

/**
 * The light she is projected from, at her feet: an emitter disc and a soft
 * cone of light up to her waist, both fading with her holographic amount.
 */
function HoloProjector({ height, amount }: { height: number; amount: MutableRefObject<number> }) {
  const disc = useRef<THREE.MeshBasicMaterial>(null);
  const ring = useRef<THREE.MeshBasicMaterial>(null);
  const cone = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const a = amount.current;
    const pulse = 0.85 + 0.15 * Math.sin(clock.getElapsedTime() * 3.2);
    if (disc.current) disc.current.opacity = 0.55 * a * pulse;
    if (ring.current) ring.current.opacity = 0.9 * a;
    if (cone.current) cone.current.opacity = 0.16 * a * pulse;
  });
  const r = height * 0.22;
  return (
    <group name="lelu-holo-projector">
      <mesh rotation-x={-Math.PI / 2} position-y={0.004}>
        <circleGeometry args={[r, 48]} />
        <meshBasicMaterial ref={disc} color="#5ee7ff" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.006}>
        <ringGeometry args={[r * 0.96, r * 1.08, 64]} />
        <meshBasicMaterial ref={ring} color="#c8fbff" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh position-y={height * 0.28}>
        <cylinderGeometry args={[r * 0.55, r, height * 0.56, 48, 1, true]} />
        <meshBasicMaterial ref={cone} color="#7dd3fc" transparent opacity={0} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

const tapAxis = new THREE.Vector3();
const tapTurn = new THREE.Quaternion();
const tapWorld = new THREE.Quaternion();
const tapParent = new THREE.Quaternion();
const tapRoot = new THREE.Quaternion();

/** Lift her toes (heel down) by `angle` about her own left-right axis, on top of the clip's pose. */
function tapFoot(foot: THREE.Object3D, root: THREE.Object3D, angle: number): void {
  if (angle <= 0 || !foot.parent) return;
  root.getWorldQuaternion(tapRoot);
  tapAxis.set(1, 0, 0).applyQuaternion(tapRoot);
  tapTurn.setFromAxisAngle(tapAxis, -angle);
  foot.getWorldQuaternion(tapWorld);
  tapWorld.premultiply(tapTurn);
  foot.parent.getWorldQuaternion(tapParent);
  foot.quaternion.copy(tapParent.invert().multiply(tapWorld));
}
