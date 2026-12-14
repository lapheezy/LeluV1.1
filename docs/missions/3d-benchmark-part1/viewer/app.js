// H1.58 interactive viewer. Loads the two exported .glb files and lets you orbit
// either one. Everything is local: three.js and its addons are vendored beside
// this file, so the page works without a network.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// part 2: the same viewer, pointed at the fixed exports. Nothing else changed.
const MODELS = {
  pendant: { url: '../models/part2-pendant-new.glb?v=2', label: 'EEG pendant (part 2)' },
  vest: { url: '../models/part2-vest-new.glb?v=2', label: 'Slime vest (part 2)' },
};

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd9d9d7);

const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 20000);
camera.position.set(0, 0, 200);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.minDistance = 8;
controls.maxDistance = 4000;
controls.autoRotateSpeed = 0.9;

// A studio environment, built here so no HDR file is needed. Metals have
// nothing to reflect without it.
function studioEnvironment() {
  const w = 128, h = 64;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const v = y / (h - 1);
    const sky = 0.62 + 0.34 * (1 - v);
    for (let x = 0; x < w; x += 1) {
      const u = x / (w - 1);
      let r = sky, g = sky, b = sky * 1.02;
      const keyX = 0.28, keyY = 0.18, key = Math.exp(-(((u - keyX) ** 2) / 0.010 + ((v - keyY) ** 2) / 0.020));
      const fillX = 0.72, fillY = 0.42, fill = Math.exp(-(((u - fillX) ** 2) / 0.020 + ((v - fillY) ** 2) / 0.030));
      r += key * 5.2 + fill * 1.5;
      g += key * 5.0 + fill * 1.6;
      b += key * 4.7 + fill * 1.9;
      const i = (y * w + x) * 4;
      // keep the lobes under 1.0: a brighter map blows every glossy surface white
      data[i] = Math.min(255, r * 96);
      data[i + 1] = Math.min(255, g * 96);
      data[i + 2] = Math.min(255, b * 96);
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex).texture;
  pmrem.dispose();
  tex.dispose();
  return env;
}
scene.environment = studioEnvironment();
scene.environmentIntensity = 0.9;

const key = new THREE.DirectionalLight(0xfff3e2, 2.1);
key.position.set(-0.5, 0.9, 0.7);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0008;
scene.add(key);
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.55);
fill.position.set(0.8, 0.2, 0.5);
scene.add(fill);
scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b9b4, 0.55));

// A soft floor that only catches a shadow, so the object reads as a solid thing.
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(1, 64),
  new THREE.ShadowMaterial({ color: 0x2b2b28, opacity: 0.16 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const group = new THREE.Group();
scene.add(group);

const state = { name: null, object: null, box: new THREE.Box3(), tris: 0 };
const loader = new GLTFLoader();

function fit(object) {
  object.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 1e-3);
  const dist = radius / Math.sin((camera.fov * Math.PI) / 360) * 1.1;
  // Centre the object on the origin, y included, so the orbit target is its middle.
  object.position.sub(sphere.center);
  return { size, radius, dist };
}

function show(name) {
  state.name = name;
  document.getElementById('status').textContent = `loading ${MODELS[name].label}…`;
  loader.load(MODELS[name].url, (gltf) => {
    if (state.object) {
      group.remove(state.object);
    }
    const object = gltf.scene;
    let tris = 0;
    object.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        const g = child.geometry;
        tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      }
    });
    const { size, dist } = fit(object);
    group.add(object);
    state.object = object;
    state.tris = Math.round(tris);
    state.dist = dist;

    group.rotation.set(0, 0, 0);
    controls.target.set(0, 0, 0);
    controls.minDistance = dist * 0.12;
    controls.maxDistance = dist * 4;
    const dir = new THREE.Vector3(0.42, 0.20, 1).normalize();
    camera.position.copy(dir.multiplyScalar(dist));
    camera.near = Math.max(0.05, dist / 500);
    camera.far = dist * 30;
    camera.updateProjectionMatrix();
    controls.update();

    floor.scale.setScalar(Math.max(size.x, size.z, size.y) * 1.4);
    floor.position.y = -size.y * 0.5 - size.y * 0.01;
    key.shadow.camera.left = -size.x * 1.5;
    key.shadow.camera.right = size.x * 1.5;
    key.shadow.camera.top = size.y * 1.5;
    key.shadow.camera.bottom = -size.y * 1.5;
    key.shadow.camera.updateProjectionMatrix();

    document.getElementById('facts').innerHTML =
      `<b>${MODELS[name].label}</b><br>` +
      `real size ${size.x.toFixed(1)} × ${size.y.toFixed(1)} × ${size.z.toFixed(1)} mm<br>` +
      `${state.tris.toLocaleString()} triangles, ${countParts(object)} parts`;
    document.getElementById('status').textContent = 'ready';
  }, undefined, (err) => {
    document.getElementById('status').textContent = `could not load ${MODELS[name].url}: ${err.message}`;
  });
}

function countParts(object) {
  let n = 0;
  object.traverse((c) => { if (c.isMesh) n += 1; });
  return n;
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, true);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const bP = document.getElementById('b-pendant');
const bV = document.getElementById('b-vest');
const spin = document.getElementById('spin');
const wire = document.getElementById('wire');

for (const [button, name] of [[bP, 'pendant'], [bV, 'vest']]) {
  button.addEventListener('click', () => {
    bP.classList.toggle('on', name === 'pendant');
    bV.classList.toggle('on', name === 'vest');
    show(name);
  });
}
wire.addEventListener('change', () => {
  group.traverse((c) => {
    if (c.isMesh) c.material.wireframe = wire.checked;
  });
});
spin.checked = false;

function tick() {
  controls.autoRotate = spin.checked;
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();

show('pendant');

// exposed for inspection from the browser console during H1.58 verification
// part 2: a fixed camera position per view, so a screenshot is repeatable.
window.__viewer = {
  scene, camera, group, controls, THREE,
  look(azDeg, elDeg, zoom = 1) {
    const az = (azDeg * Math.PI) / 180;
    const el = (elDeg * Math.PI) / 180;
    const d = (state.dist ?? 200) * zoom;
    camera.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    controls.target.set(0, 0, 0);
    controls.update();
    renderer.render(scene, camera);
    return { az: azDeg, el: elDeg, dist: d };
  },
  show(name) { show(name); },
  stats() {
    let tris = 0, verts = 0, mats = new Set(), trans = [];
    group.traverse((c) => {
      if (!c.isMesh) return;
      const g = c.geometry;
      tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      verts += g.attributes.position.count;
      const list = Array.isArray(c.material) ? c.material : [c.material];
      for (const m of list) {
        mats.add(m.name || m.uuid);
        if (m.transmission > 0) trans.push(`${m.name}:transmission=${m.transmission}`);
      }
    });
    return { tris: Math.round(tris), verts, materials: [...mats], transmission: trans, ready: !!state.object };
  },
};
