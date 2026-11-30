// Bot-o-Lantern workshop: scene, part assembly, stitch animation, lever, lightning, wake.
// Parts come from public/models/parts/<kind>.glb with nodes part_head, part_body, part_arm_L/R, part_held
// and empties socket_head, socket_hand_R/L, socket_back. Everything is looked up by name at runtime and falls
// back to bounding boxes, so any kind can be a head, body or item donor.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { KINDS, MAIN_COLORS, EYE_COLORS, DEFAULT, sanitize } from './bots.js?v=2';
import { t } from './i18n.js?v=9';

const PART_URL = (k) => `models/parts/${k}.glb?v=1`;
const EYE_MODE = { pumpkin: 0, ghost: 1, bat: 0 }; // 0: bright texels glow, 1: dark texels glow
const FIT_POW = 0.7; // head scale = (bodyB height / bodyA height)^FIT_POW, clamped
const EXPR = [
  { p: 0, r: 0, g: 1 }, // calm
  { p: 0, r: 0.14, g: 1.1 }, // curious
  { p: 0.2, r: 0, g: 0.55 }, // sleepy
  { p: -0.08, r: 0, g: 1.25 }, // bold
];
const ACCENT = 0xff7a1a;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  return tx;
}

// ---------- loading and analysing the part library ----------
function analyse(kind, gltf) {
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const get = (n) => {
    let f = root.getObjectByName(n);
    if (!f) root.traverse((o) => { if (!f && o.name.startsWith(n)) f = o; });
    return f || null;
  };
  const p = { head: get('part_head'), body: get('part_body'), armL: get('part_arm_L'), armR: get('part_arm_R'), held: get('part_held') };
  const bb = (o) => (o ? new THREE.Box3().setFromObject(o) : null);
  const box = { head: bb(p.head), body: bb(p.body), held: bb(p.held) };
  const pos = (n) => { const o = get(n); return o ? new THREE.Vector3().setFromMatrixPosition(o.matrixWorld) : null; };
  const sock = { head: pos('socket_head'), handR: pos('socket_hand_R'), handL: pos('socket_hand_L'), back: pos('socket_back') };
  const b = box.body;
  const c = b ? b.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 0.4, 0);
  sock.head ||= b ? new THREE.Vector3(c.x, b.max.y, c.z) : box.head ? new THREE.Vector3(...[(box.head.min.x + box.head.max.x) / 2, box.head.min.y, (box.head.min.z + box.head.max.z) / 2]) : new THREE.Vector3(0, 0.6, 0);
  sock.handR ||= b ? new THREE.Vector3(b.max.x, c.y, c.z) : new THREE.Vector3(0.3, 0.4, 0.1);
  const size = (x) => (x ? x.getSize(new THREE.Vector3()) : new THREE.Vector3(0.5, 0.5, 0.5));
  const bodyH = Math.max(0.05, size(box.body).y);
  console.info('[workshop]', kind, { nodes: Object.fromEntries(Object.entries(p).map(([k, v]) => [k, !!v])), sockets: Object.fromEntries(Object.entries(sock).map(([k, v]) => [k, v && v.toArray().map((n) => +n.toFixed(2))])), bodyH, headSize: size(box.head).toArray().map((n) => +n.toFixed(2)) });
  return { kind, root, p, box, sock, bodyH, headSize: size(box.head) };
}

async function loadKinds(onProgress) {
  const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
  const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
  let done = 0;
  const out = {};
  await Promise.all(KINDS.map(async (k) => {
    const g = await loader.loadAsync(PART_URL(k));
    out[k] = analyse(k, g);
    onProgress?.(++done / KINDS.length);
  }));
  draco.dispose();
  return out;
}

// ---------- tint material: main colour + eye glow without touching textures ----------
// Finish looks (landing page): jelly gloss, vinyl matte, glow. Textures are kept; only the surface response changes.
const LOOKS = {
  jelly: { cc: 1, ccr: 0.06, rough: 0.3, glow: 0 },
  vinyl: { cc: 0.12, ccr: 0.55, rough: 0.8, glow: 0 },
  glow: { cc: 0.6, ccr: 0.2, rough: 0.42, glow: 0.5 },
};
function toPhysical(src) {
  if (src.isMeshPhysicalMaterial || !src.isMeshStandardMaterial) return src.clone();
  const m = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(m, src);
  m.defines = { STANDARD: '', PHYSICAL: '' }; // Standard.copy resets defines
  return m;
}
function makeTint(shared) {
  return (src, { eyes = false, box, mode = 0, phys = false }) => {
    const m = phys ? toPhysical(src) : src.clone();
    const u = {
      ...shared,
      uBoxMin: { value: box.min.clone() }, uBoxMax: { value: box.max.clone() },
      uUseEye: { value: eyes ? 1 : 0 }, uMode: { value: mode },
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;\nuniform vec3 uMain, uEye, uBoxMin, uBoxMax;\nuniform float uMix, uGlow, uUseEye, uMode, uBodyGlow;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 nP = (vObjPos - uBoxMin) / max(uBoxMax - uBoxMin, vec3(1e-4));
        float region = smoothstep(0.5, 0.62, nP.z) * smoothstep(0.25, 0.4, nP.y) * (1.0 - smoothstep(0.78, 0.92, nP.y));
        float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float eyeMask = region * (1.0 - uMode) * smoothstep(0.9, 0.96, lum) * uUseEye;
        diffuseColor.rgb = mix(diffuseColor.rgb, uMain * (0.3 + 1.1 * lum), uMix * (1.0 - eyeMask));`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rimF = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);\ntotalEmissiveRadiance += uEye * (eyeMask * uGlow * 0.7 + rimF * uMode * uUseEye * uGlow * 0.35 + diffuseColor.rgb * uBodyGlow * (1.0 - eyeMask));');
    };
    m.customProgramCacheKey = () => 'bol-tint';
    return m;
  };
}

// ---------- the workshop ----------
export async function createWorkshop(container, { onProgress, embed = false, interactive = true, stitchIntro = true, look: look0 = null } = {}) {
  let look = null; // null = the original material response; 'jelly' | 'vinyl' | 'glow' (see LOOKS)
  const kinds = await loadKinds(onProgress);
  const rmq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => rmq.matches;
  const events = new EventTarget();

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = interactive ? 'none' : 'pan-y';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;

  // lights (Pumpkin Night): warm key, purple rim, dim fill, a lamp over the bench
  const key = new THREE.DirectionalLight(0xfff0e0, 2.8);
  key.position.set(2.2, 3.4, 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 10 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0004;
  const rim = new THREE.DirectionalLight(0x7d3cff, 1.6);
  rim.position.set(-3, 2.4, -3);
  const hemi = new THREE.HemisphereLight(0xfff6ea, 0x4a3b5e, 1.1);
  const fill = new THREE.DirectionalLight(0xf4f6ff, 1.2);
  fill.position.set(-3, 1.6, 3.5);
  const lamp = new THREE.PointLight(0xffc890, 3, 7, 2);
  lamp.position.set(0, 2.3, 1.4);
  scene.add(key, rim, fill, hemi, lamp);
  // jelly rig: pink and mint rim lights from low behind the bot. They stay at intensity 0 unless a look is set.
  // Low and grazing, so the bench top (normal up) catches almost none of it.
  const pink = new THREE.DirectionalLight(0xff7ac8, 0);
  pink.position.set(-3.2, 1.1, -2.4);
  const mint = new THREE.DirectionalLight(0x7affc8, 0);
  mint.position.set(3.2, 1.3, -2.6);
  scene.add(pink, mint);
  // lab level multipliers: the landing page switches the lights on one by one. 1 everywhere else.
  const L = { key: 1, rim: 1, hemi: 1, fill: 1, lamp: 1, env: 1, coil: 1, ring: 1 };
  const raw = { key: key.intensity, rim: rim.intensity, hemi: hemi.intensity, fill: fill.intensity, lamp: lamp.intensity, env: scene.environmentIntensity, pink: 0, mint: 0 };
  const base = {
    get key() { return raw.key * L.key; }, get rim() { return raw.rim * L.rim; }, get hemi() { return raw.hemi * L.hemi; },
    get fill() { return raw.fill * L.fill; }, get lamp() { return raw.lamp * L.lamp; }, get env() { return raw.env * L.env; },
    get pink() { return raw.pink * L.rim; }, get mint() { return raw.mint * L.rim; },
  };

  // lab bench
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x1c1230, roughness: 0.55, metalness: 0.35 });
  const bench = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.8, 0.12, 72), benchMat);
  bench.position.y = -0.06;
  bench.receiveShadow = true;
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x2a1500, emissive: ACCENT, emissiveIntensity: 0.9, roughness: 0.4 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.012, 8, 120), ringMat);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.002;
  scene.add(bench, ring);

  // lever (right side)
  const lever = new THREE.Group();
  const leverBase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.18), new THREE.MeshStandardMaterial({ color: 0x2a1c44, roughness: 0.5, metalness: 0.5 }));
  leverBase.position.y = 0.035; leverBase.castShadow = true;
  const leverPivot = new THREE.Group();
  leverPivot.position.y = 0.075;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.36, 12), new THREE.MeshStandardMaterial({ color: 0xb9b3c8, roughness: 0.3, metalness: 0.9 }));
  arm.position.y = 0.18; arm.castShadow = true;
  const knobMat = new THREE.MeshStandardMaterial({ color: 0x3a1500, emissive: ACCENT, emissiveIntensity: 0.9, roughness: 0.35 });
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 16), knobMat);
  knob.position.y = 0.37;
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  hit.position.y = 0.3;
  leverPivot.add(arm, knob, hit);
  lever.add(leverBase, leverPivot);
  scene.add(lever);

  // two coils (lightning sources)
  const coilMat = new THREE.MeshStandardMaterial({ color: 0x2a1c44, roughness: 0.45, metalness: 0.6 });
  const coils = [0, 1].map(() => {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.8, 16), coilMat);
    stem.position.y = 0.4; stem.castShadow = true;
    const orbMat = new THREE.MeshStandardMaterial({ color: 0x1a0f33, emissive: 0x7d3cff, emissiveIntensity: 0.2, roughness: 0.3 });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 16), orbMat);
    orb.position.y = 0.88;
    g.add(stem, orb);
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.075 + i * 0.008, 0.01, 6, 24), ringMat);
      t.rotation.x = Math.PI / 2; t.position.y = 0.2 + i * 0.18;
      g.add(t);
    }
    scene.add(g);
    return { g, orbMat, top: new THREE.Vector3() };
  });

  if (embed) [bench, ring, lever, ...coils.map((c) => c.g)].forEach((o) => { o.visible = false; });

  // lightning
  const boltMat = new THREE.LineBasicMaterial({ color: 0xcdb8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, toneMapped: false, depthWrite: false });
  const SEG = 14;
  const bolts = [0, 1, 2].map(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEG * 3), 3));
    const l = new THREE.Line(geo, boltMat);
    l.frustumCulled = false; l.visible = false;
    scene.add(l);
    return l;
  });
  const glowTex = canvasTex(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(190,150,255,.6)'); g.addColorStop(1, 'rgba(125,60,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  const flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  flashSprite.scale.setScalar(1.6);
  scene.add(flashSprite);
  function jag(line, a, b, amp) {
    const arr = line.geometry.attributes.position.array;
    const d = new THREE.Vector3().subVectors(b, a);
    for (let i = 0; i < SEG; i++) {
      const k = i / (SEG - 1), j = i === 0 || i === SEG - 1 ? 0 : amp;
      arr[i * 3] = a.x + d.x * k + (Math.random() - 0.5) * j;
      arr[i * 3 + 1] = a.y + d.y * k + (Math.random() - 0.5) * j * 0.6;
      arr[i * 3 + 2] = a.z + d.z * k + (Math.random() - 0.5) * j;
    }
    line.geometry.attributes.position.needsUpdate = true;
  }

  // seam ring for the stitch animation
  const seamTex = canvasTex(256, 16, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.fillStyle = '#fff';
    for (let x = 0; x < w; x += 32) c.fillRect(x, 3, 18, h - 6);
  });
  seamTex.wrapS = THREE.RepeatWrapping; seamTex.repeat.set(3, 1);

  // ---------- bot assembly ----------
  const bot = new THREE.Group();
  scene.add(bot);
  const shared = { uMain: { value: new THREE.Color('#ffffff') }, uMix: { value: 0 }, uEye: { value: new THREE.Color('#8cff3a') }, uGlow: { value: 0.08 }, uBodyGlow: { value: 0 } };
  const tint = makeTint(shared);
  const makeSlot = () => {
    // outer = dissect offset, anim = stitch / head pose around the pivot, inner = the cloned part nodes
    const outer = new THREE.Group(); const anim = new THREE.Group(); const inner = new THREE.Group();
    anim.add(inner); outer.add(anim); bot.add(outer);
    return { outer, anim, inner, mats: [], twins: [], pivot: new THREE.Vector3(), has: false, dir: new THREE.Vector3(), center: new THREE.Vector3(), size: new THREE.Vector3() };
  };
  const slots = { body: makeSlot(), armL: makeSlot(), armR: makeSlot(), head: makeSlot(), held: makeSlot() };
  const slotList = Object.values(slots);
  const envBase = scene.environment;
  let envGold = null;
  let finish = 0; // 0 none, 1 gold
  let xr = 0, xrGoal = 0, xrShown = -1; // Ghost Vision amount
  let dxCur = 0, dxGoal = 0; // dissect amount
  let labDirty = false, glowOv = null, stageOn = true;

  // Ghost Vision: base materials fade, a fresnel twin shows the outline, small orbs show what is inside
  const xrayMat = new THREE.ShaderMaterial({
    uniforms: { uOp: { value: 0 }, uCol: { value: new THREE.Color(0xa77bff) } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uOp; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2); gl_FragColor = vec4(uCol * (0.35 + 1.4 * f), uOp * (0.18 + 0.82 * f)); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const orbGeo = new THREE.SphereGeometry(1, 20, 14);
  const orbs = [['body', ACCENT], ['head', 0x8cff3a]].map(([k, col]) => {
    const m = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.visible = false; m.raycast = () => {};
    slots[k].outer.add(m);
    return { m, slot: slots[k] };
  });
  function xrayState(m) {
    if (m.userData.t0 === undefined) m.userData.t0 = m.transparent;
    const on = xr > 0.01;
    m.opacity = 1 - 0.86 * xr;
    m.depthWrite = xr < 0.6;
    const tr = on || m.userData.t0;
    if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
  }
  function applyXray() {
    const on = xr > 0.01;
    slotList.forEach((s) => { s.mats.forEach(xrayState); s.twins.forEach((tw) => { tw.visible = on; }); });
    xrayMat.uniforms.uOp.value = xr;
    orbs.forEach((o) => { o.m.visible = on && o.slot.has; });
    xrShown = xr;
  }
  const warmEnv = () => {
    const s = new THREE.Scene();
    s.background = new THREE.Color(0x1a0d02);
    const mk = (w, h, pos, hex, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 1, 0); s.add(m); };
    mk(8, 4, [0, 6, 4], '#ffd9a0', 6); mk(6, 6, [-6, 2, 2], '#ff9a3a', 3); mk(6, 6, [6, 2, -2], '#ffe9c0', 4); mk(10, 2, [0, 0.5, -7], '#ff7a1a', 2);
    return pmrem.fromScene(s, 0.03).texture;
  };
  // ---------- finish looks ----------
  function applyLook(m) {
    const P = LOOKS[look];
    if (!P || !m.isMeshPhysicalMaterial) return;
    const had = m.clearcoat > 0;
    m.clearcoat = P.cc; m.clearcoatRoughness = P.ccr;
    if (!finish) m.roughness = P.rough; // gold keeps its own metal response
    if (had !== P.cc > 0) m.needsUpdate = true;
  }
  function setLook(name) {
    look = LOOKS[name] ? name : null;
    const on = !!look;
    raw.key = on ? 3.6 : 2.8; raw.pink = on ? 1.9 : 0; raw.mint = on ? 1.5 : 0;
    shared.uBodyGlow.value = on ? LOOKS[look].glow : 0;
    slotList.forEach((s) => s.mats.forEach(applyLook));
    labDirty = true;
  }

  const tweens = []; // part fly-in: { slot, t, dur }
  const seamRings = []; // seam rings live on their own wall-clock timer, so none can outlive its animation
  let cur = null;
  let headTop = new THREE.Vector3(0, 1, 0);

  function clearSlot(s) {
    for (let i = s.inner.children.length - 1; i >= 0; i--) s.inner.remove(s.inner.children[i]);
    s.mats.forEach((m) => m.dispose());
    s.mats = []; s.twins = []; s.has = false;
    const ti = tweens.findIndex((t) => t.slot === s);
    if (ti >= 0) tweens.splice(ti, 1);
  }
  function disposeRing(r) { scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); }
  function stepRings() {
    const now = performance.now();
    for (let i = seamRings.length - 1; i >= 0; i--) {
      const r = seamRings[i];
      const k = clamp((now - r.born) / r.ms, 0, 1);
      r.mesh.scale.setScalar(r.radius * (0.9 + 0.5 * k));
      r.mesh.material.opacity = 0.9 * (1 - k) * (1 - k);
      if (k >= 1) { disposeRing(r); seamRings.splice(i, 1); }
    }
  }

  // nodes -> clones carrying their original world pose inside the kind frame
  function cloneNode(node, wrapper, s, { eyes, mode }) {
    const c = node.clone(true);
    node.matrixWorld.decompose(c.position, c.quaternion, c.scale);
    // a donor node may contain other parts (e.g. body holding the head): keep only its own geometry
    const nested = [];
    // never strip the donor's own primitives: GLTFLoader names multi-primitive child meshes after the node
    const own = node.name.replace(/\.\d+$/, '');
    c.traverse((o) => {
      if (o === c || !/^(part_|socket_)/.test(o.name)) return;
      if (o.name.startsWith(own) && !/^socket_/.test(o.name)) return;
      nested.push(o);
    });
    const hadMesh = (() => { let h = false; c.traverse((o) => { if (o.isMesh) h = true; }); return h; })();
    nested.forEach((o) => o.removeFromParent());
    if (hadMesh && !(() => { let h = false; c.traverse((o) => { if (o.isMesh) h = true; }); return h; })()) {
      console.warn('[workshop] nested strip removed all meshes of', node.name);
    }
    const meshes = [];
    c.traverse((o) => { if (o.isMesh) meshes.push(o); });
    meshes.forEach((o) => {
      o.castShadow = true; o.receiveShadow = true;
      o.geometry.boundingBox || o.geometry.computeBoundingBox();
      const make = (mat) => {
        const m = tint(mat, { eyes, box: o.geometry.boundingBox, mode, phys: !!look });
        applyLook(m);
        if (finish) { m.metalness = 1; m.roughness = 0.25; m.envMapIntensity = 1.6; }
        s.mats.push(m); xrayState(m);
        return m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(make) : make(o.material);
      const tw = new THREE.Mesh(o.geometry, xrayMat);
      tw.visible = xr > 0.01; tw.renderOrder = 5; tw.raycast = () => {};
      o.add(tw); s.twins.push(tw);
    });
    wrapper.add(c);
  }

  function mount(slot, nodes, T, pivot, opts, animate, radius, ring = true) {
    clearSlot(slot);
    const wrapper = new THREE.Group();
    wrapper.matrixAutoUpdate = false;
    wrapper.matrix.copy(T);
    wrapper.matrixWorldNeedsUpdate = true;
    slot.inner.add(wrapper);
    nodes.forEach((n) => n && cloneNode(n, wrapper, slot, opts));
    slot.pivot.copy(pivot);
    slot.inner.position.copy(pivot).negate();
    slot.anim.position.copy(pivot);
    slot.anim.scale.setScalar(1);
    slot.has = nodes.some(Boolean);
    if (animate && slot.has) {
      if (ring) {
        const rg = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 8, 64), new THREE.MeshBasicMaterial({ map: seamTex, color: ACCENT, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        rg.rotation.x = Math.PI / 2;
        rg.position.copy(pivot);
        scene.add(rg);
        seamRings.push({ mesh: rg, born: performance.now(), ms: 500, radius: Math.max(0.15, radius) });
      }
      tweens.push({ slot, t: 0, dur: 0.5 });
      slot.anim.scale.setScalar(0.9);
      slot.anim.position.y += 0.25;
    }
  }

  const DEBUG = new URLSearchParams(location.search).get('debug') === '1';
  const fit = { cy: 0.5, hh: 1, hw: 0.5, ok: false, logged: false };
  if (DEBUG) window.__bol = { camera, bot, fit, slots };
  const tr = (v) => new THREE.Matrix4().makeTranslation(v.x, v.y, v.z);
  function setRecipe(rec, { animate = true } = {}) {
    const r = sanitize(rec);
    const prev = cur;
    cur = r;
    const anim = animate && !reduced();
    const finCh = !prev || prev.finish !== r.finish;
    const bodyCh = finCh || !prev || prev.body !== r.body;
    const headCh = bodyCh || prev.head !== r.head;
    const itemCh = bodyCh || prev.item !== r.item;
    finish = r.finish === 1 ? 1 : 0;
    const B = kinds[KINDS[r.body]], A = kinds[KINDS[r.head]];

    // body frame: feet on the bench, centred
    const bb = B.box.body || new THREE.Box3(new THREE.Vector3(-0.3, 0, -0.3), new THREE.Vector3(0.3, 0.5, 0.3));
    const c = bb.getCenter(new THREE.Vector3());
    const G = tr(new THREE.Vector3(-c.x, -bb.min.y, -c.z));
    const bodySize = bb.getSize(new THREE.Vector3());

    if (bodyCh) {
      const rad = Math.max(bodySize.x, bodySize.z) * 0.5;
      mount(slots.body, [B.p.body], G, new THREE.Vector3(), { eyes: false, mode: 0 }, anim, rad, true);
      mount(slots.armL, [B.p.armL], G, new THREE.Vector3(), { eyes: false, mode: 0 }, anim, rad, false);
      mount(slots.armR, [B.p.armR], G, new THREE.Vector3(), { eyes: false, mode: 0 }, anim, rad, false);
    }
    if (headCh) {
      const S = clamp(Math.pow(B.bodyH / A.bodyH, FIT_POW), 0.75, 1.3);
      const T = G.clone().multiply(tr(B.sock.head)).multiply(new THREE.Matrix4().makeScale(S, S, S)).multiply(tr(A.sock.head.clone().negate()));
      const pivot = B.sock.head.clone().applyMatrix4(G);
      mount(slots.head, [A.p.head], T, pivot, { eyes: true, mode: EYE_MODE[A.kind] ?? 0 }, anim, Math.max(A.headSize.x, A.headSize.z) * S * 0.45);
      headTop.copy(pivot).y += A.headSize.y * S * 0.5;
    }
    if (itemCh) {
      const H = r.item > 0 ? kinds[KINDS[r.item - 1]] : null;
      if (H && H.p.held) {
        const hb = B.sock.handR;
        const T = G.clone().multiply(tr(hb)).multiply(tr((H.sock.handR || hb).clone().negate()));
        mount(slots.held, [H.p.held], T, hb.clone().applyMatrix4(G), { eyes: false, mode: 0 }, anim, 0.18);
      } else clearSlot(slots.held);
    }

    // bbox of the assembled bot in its final pose (no stitch offset, no head turn)
    const saved = slotList.map((s) => [s, s.anim.position.clone(), s.anim.scale.clone(), s.anim.rotation.clone(), s.outer.position.clone()]);
    slotList.forEach((s) => { s.anim.position.copy(s.pivot); s.anim.scale.setScalar(1); s.anim.rotation.set(0, 0, 0); s.outer.position.set(0, 0, 0); });
    bot.updateMatrixWorld(true);
    const fb = new THREE.Box3();
    slotList.forEach((s) => {
      if (!s.has) return;
      fb.expandByObject(s.inner);
      const sb = new THREE.Box3().setFromObject(s.inner);
      sb.getCenter(s.center); sb.getSize(s.size);
      bot.worldToLocal(s.center);
    });
    saved.forEach(([s, p, sc, ro, op]) => { s.anim.position.copy(p); s.anim.scale.copy(sc); s.anim.rotation.copy(ro); s.outer.position.copy(op); });
    bot.updateMatrixWorld(true);
    // world-space box; ignore anything non-finite or absurd and keep the defaults
    const sz = fb.getSize(new THREE.Vector3());
    const okBox = !fb.isEmpty() && [fb.min, fb.max].every((v) => Number.isFinite(v.x + v.y + v.z)) && sz.y > 0.05 && sz.y < 8 && sz.x < 8;
    if (okBox) {
      fit.cy = (fb.min.y + fb.max.y) / 2;
      fit.hh = Math.max(0.3, sz.y);
      fit.hw = Math.max(0.3, Math.abs(fb.min.x), Math.abs(fb.max.x));
      fit.ok = true;
    } else fit.ok = false;
    layout();
    if (DEBUG && !fit.logged && fit.ok) {
      fit.logged = true;
      console.info('[bol] fit', { ...fit, min: fb.min.toArray(), max: fb.max.toArray() }, 'camera', camera.position.toArray().map((n) => +n.toFixed(2)), 'W,H', W, H);
    }

    const gold = finish === 1;
    shared.uMain.value.set(gold ? '#ffc247' : MAIN_COLORS[r.color]);
    shared.uMix.value = gold ? 0.97 : r.color === 0 ? 0 : 0.85;
    shared.uEye.value.set(EYE_COLORS[r.eye]);
    if (finCh) {
      if (gold) envGold ||= warmEnv();
      scene.environment = gold ? envGold : envBase;
      raw.env = gold ? 1.15 : 0.7;
      labDirty = true;
    }
    orbs[1].m.material.color.set(EYE_COLORS[r.eye]);
    placeInside();
    setDirs();
    fillLabels();
    applyXray();
    return { body: bodyCh, head: headCh, item: itemCh };
  }

  // ---------- dissect: where each part goes, and the glowing bits inside ----------
  function placeInside() {
    const b = slots.body, h = slots.head;
    if (b.has) { orbs[0].m.position.copy(b.center); orbs[0].m.scale.setScalar(Math.max(0.03, Math.min(b.size.x, b.size.z) * 0.13)); }
    if (h.has) { orbs[1].m.position.copy(h.center); orbs[1].m.scale.setScalar(Math.max(0.03, Math.min(h.size.x, h.size.z) * 0.12)); }
  }
  function setDirs() {
    const bc = slots.body.has ? slots.body.center : new THREE.Vector3(0, fit.cy, 0);
    const side = (s, dflt) => { const dx = s.center.x - bc.x; return Math.abs(dx) > 0.01 ? Math.sign(dx) : dflt; };
    slots.head.dir.set(0, 0.4, 0);
    slots.body.dir.set(0, -0.03, 0);
    slots.armL.dir.set(slots.armL.has ? side(slots.armL, -1) * 0.42 : 0, 0.05, 0.08);
    slots.armR.dir.set(slots.armR.has ? side(slots.armR, 1) * 0.42 : 0, 0.05, 0.08);
    slots.held.dir.set(slots.held.has ? side(slots.held, 1) * 0.52 : 0, 0, 0.32);
  }
  function stepDissect(rm) {
    const hh = fit.hh, spread = W / H < 0.9 ? 0.75 : 1;
    let i = 0;
    for (const s of slotList) {
      s.outer.position.set(s.dir.x * spread, s.dir.y, s.dir.z).multiplyScalar(hh * dxCur);
      if (dxCur > 0 && !rm) s.outer.position.y += Math.sin(time * 1.4 + i * 1.7) * 0.012 * hh * dxCur;
      i++;
    }
  }

  // ---------- layout ----------
  let insetBottom = 0, insetRight = 0, W = 1, H = 1;
  function layout() {
    const cw = container.clientWidth, ch = container.clientHeight;
    if (cw < 50 || ch < 50) return; // container not laid out yet; the ResizeObserver calls again
    W = cw; H = ch;
    const aspect = W / H, narrow = aspect < 0.9;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, narrow ? 1.5 : 2));
    renderer.setSize(W, H, false);
    camera.fov = narrow ? 34 : 28;
    camera.aspect = aspect;
    const tanH = Math.tan((camera.fov * Math.PI) / 360);
    const topInset = embed ? 8 : narrow ? 56 : 72;
    const lx = embed ? 0 : narrow ? 0.66 : 1.25;
    const usable = Math.max(H * 0.4, H - insetBottom - topInset);
    const halfW = Math.max(fit.hw, lx + 0.3); // keep lever and coils in frame
    let dist = Math.max((fit.hh * 1.22 * H / usable) / (2 * tanH), (halfW * 1.1) / (tanH * aspect));
    dist = Math.min(6, Math.max(2.2, dist));
    // shift the target down so the bot sits centred in the space above the dock
    const upp = (2 * dist * tanH) / H; // world units per pixel at the target
    const ty = fit.cy - ((insetBottom - topInset) * 0.5) * upp;
    camera.position.set(0, ty + dist * 0.12, dist);
    camera.lookAt(0, ty, 0);
    // a side panel (claim card on wide screens) pushes the bot left by half its width
    if (insetRight > 0) camera.setViewOffset(W, H, insetRight * 0.5, 0, W, H); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    lever.position.set(lx, 0, 0.35);
    coils[0].g.position.set(-lx, 0, 0.2);
    coils[1].g.position.set(narrow ? 0.4 : 0.7, 0, -0.65);
    coils.forEach((cc) => cc.top.set(cc.g.position.x, 0.88, cc.g.position.z));
    applyView();
    if (lab) lab.dirty = true;
  }

  // ---------- scroll director (landing page): the page sets goals, the loop eases toward them ----------
  const VF = ['az', 'el', 'zoom', 'cx', 'cy', 'dy'];
  const vc = { az: 0, el: 0.1, zoom: 1.15, cx: 0.5, cy: 0.5, dy: 0 }; // drawn
  const vg = { ...vc }; // goal
  let view = false;
  const _tg = new THREE.Vector3();
  function dist0() {
    const tanH = Math.tan((camera.fov * Math.PI) / 360);
    return Math.max((fit.hh * 1.35) / (2 * tanH), (Math.max(fit.hw, 0.6) * 1.15) / (tanH * (W / H)));
  }
  function applyView() {
    if (!view || W < 2) return;
    const dist = dist0() * vc.zoom;
    _tg.set(0, fit.cy + vc.dy * fit.hh, 0);
    const ce = Math.cos(vc.el);
    camera.position.set(_tg.x + dist * Math.sin(vc.az) * ce, _tg.y + dist * Math.sin(vc.el), _tg.z + dist * Math.cos(vc.az) * ce);
    camera.lookAt(_tg);
    camera.setViewOffset(W, H, (0.5 - vc.cx) * W, (0.5 - vc.cy) * H, W, H);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(layout);
  ro.observe(container);

  // ---------- input ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const gaze = { x: 0, y: 0, touch: false };
  let leverT = 0, leverGoal = 0, drag = null, awake = false, seq = null;
  const setNdc = (e) => { const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  const overLever = () => { ray.setFromCamera(ndc, camera); return ray.intersectObjects([hit, knob], false).length > 0; };
  const cv = renderer.domElement;
  const onDown = (e) => { if (embed || !interactive) return; setNdc(e); if (overLever() && !seq) { drag = { y0: e.clientY, moved: 0 }; cv.setPointerCapture(e.pointerId); } };
  const onMove = (e) => {
    setNdc(e);
    gaze.touch = e.pointerType === 'touch';
    if (!gaze.touch) { gaze.x = ndc.x; gaze.y = ndc.y; }
    if (drag) { drag.moved = Math.max(drag.moved, Math.abs(e.clientY - drag.y0)); if (drag.moved > 6) leverT = clamp((e.clientY - drag.y0) / 110, 0, 1); }
    else if (!embed && interactive) cv.style.cursor = !seq && overLever() ? 'pointer' : '';
  };
  const onUp = (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    try { cv.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    if (d.moved <= 6 || leverT > 0.6) powerOn(); else leverGoal = 0;
  };
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);
  const onWinMove = (e) => { if (e.target !== cv) { gaze.touch = e.pointerType === 'touch'; if (!gaze.touch) { const r = cv.getBoundingClientRect(); gaze.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1.5, 1.5); gaze.y = clamp(-((e.clientY - r.top) / r.height) * 2 + 1, -1.5, 1.5); } } };
  window.addEventListener('pointermove', onWinMove);

  // ---------- power on ----------
  let resolveSeq = null;
  function powerOn() {
    if (seq) return Promise.resolve(false);
    const rm = reduced();
    seq = { t: 0, dur: rm ? 0.6 : 2.2, rm, eye0: awake ? 0.12 : shared.uGlow.value, flickerAt: 0 };
    awake = false;
    events.dispatchEvent(new CustomEvent('phase', { detail: 'powering' }));
    return new Promise((res) => { resolveSeq = res; });
  }
  function finishSeq() {
    seq = null; awake = true; leverGoal = 0; drag = null;
    resetFx();
    events.dispatchEvent(new CustomEvent('wake'));
    resolveSeq?.(true); resolveSeq = null;
  }
  function resetFx() {
    key.intensity = base.key; rim.intensity = base.rim; hemi.intensity = base.hemi; fill.intensity = base.fill; lamp.intensity = base.lamp; scene.environmentIntensity = base.env;
    pink.intensity = base.pink; mint.intensity = base.mint;
    renderer.toneMappingExposure = 1; boltMat.opacity = 0; flashSprite.material.opacity = 0;
    bolts.forEach((b) => { b.visible = false; });
    coils.forEach((c) => { c.orbMat.emissiveIntensity = 0.2 * L.coil; });
    bot.position.y = 0;
  }
  function applyLab() {
    if (seq) return;
    key.intensity = base.key; rim.intensity = base.rim; hemi.intensity = base.hemi; fill.intensity = base.fill; lamp.intensity = base.lamp; scene.environmentIntensity = base.env;
    pink.intensity = base.pink; mint.intensity = base.mint;
    ringMat.emissiveIntensity = 0.9 * L.ring;
    coils.forEach((c) => { c.orbMat.emissiveIntensity = 0.2 * L.coil; });
  }
  function stepSeq(dt) {
    seq.t += dt;
    const t = seq.t;
    if (seq.rm) {
      leverT = leverGoal = t < 0.3 ? 1 : 0;
      shared.uGlow.value = lerp(seq.eye0, 1, smooth(0.1, 0.6, t));
      if (t >= seq.dur) finishSeq();
      return;
    }
    leverGoal = t < 1.6 ? smooth(0, 0.45, t) : 1 - smooth(1.6, 2.1, t);
    leverT = lerp(leverT, leverGoal, 1 - Math.exp(-dt * 14));
    const dim = 1 - 0.8 * smooth(0.3, 0.7, t) * (1 - smooth(1.9, 2.2, t));
    const coil = smooth(0.4, 1.0, t) * (1 - smooth(1.9, 2.2, t));
    coils.forEach((c) => { c.orbMat.emissiveIntensity = 0.2 + coil * 3; });
    const striking = t > 1.0 && t < 1.55;
    let flash = 0;
    if (striking) {
      const env = Math.sin(((t - 1.0) / 0.55) * Math.PI);
      flash = (Math.sin(t * 95) > -0.2 ? 1 : 0.25) * (0.5 + 0.5 * env);
      if (t - seq.flickerAt > 0.045) {
        seq.flickerAt = t;
        const sky = new THREE.Vector3(0.2, 3.2, -0.2);
        jag(bolts[0], coils[0].top, headTop, 0.28);
        jag(bolts[1], coils[1].top, headTop, 0.28);
        jag(bolts[2], sky, headTop, 0.4);
      }
      bolts.forEach((b) => { b.visible = true; });
      boltMat.opacity = 0.35 + 0.65 * flash;
      flashSprite.position.copy(headTop);
      flashSprite.material.opacity = flash;
      bot.position.y = Math.max(0, Math.sin(((t - 1.0) / 0.5) * Math.PI)) * 0.035;
    } else {
      bolts.forEach((b) => { b.visible = false; });
      boltMat.opacity = 0; flashSprite.material.opacity = 0; bot.position.y = 0;
    }
    key.intensity = base.key * (dim + flash * 2.5);
    rim.intensity = base.rim * (dim + flash * 2);
    pink.intensity = base.pink * (dim + flash * 2);
    mint.intensity = base.mint * (dim + flash * 2);
    hemi.intensity = base.hemi * (dim + flash);
    fill.intensity = base.fill * dim;
    lamp.intensity = base.lamp * dim;
    scene.environmentIntensity = base.env * (dim + flash * 3);
    renderer.toneMappingExposure = 1 + flash * 0.6;
    shared.uGlow.value = lerp(seq.eye0, 1, smooth(1.35, 2.0, t));
    if (t >= seq.dur) finishSeq();
  }

  // ---------- dissect labels: leader lines + annotations, copy from i18n (dx.*) ----------
  const PARTS = [['head', 'head'], ['body', 'body'], ['arms', 'armR'], ['held', 'held']];
  let lab = null;
  function labelKey(part) {
    if (!cur) return null;
    const gold = cur.finish === 1;
    if (part === 'head') return gold ? 'dx.spec.head.gold' : 'dx.spec.head.' + KINDS[cur.head];
    if (part === 'body') return gold ? 'dx.spec.body.gold' : 'dx.spec.body.' + KINDS[cur.body];
    if (part === 'arms') return slots.armL.has || slots.armR.has ? (gold ? 'dx.spec.arms.gold' : 'dx.spec.arms.' + KINDS[cur.body]) : null;
    if (part === 'held') return slots.held.has && cur.item > 0 ? 'dx.spec.held.' + cur.item : null;
    return null;
  }
  function fillLabels() {
    if (!lab) return;
    let n = 0;
    lab.items.forEach((it) => {
      const k = labelKey(it.part);
      it.on = !!k;
      it.el.style.display = k ? '' : 'none';
      if (!k) return;
      n += 1;
      it.no.textContent = String(n).padStart(2, '0');
      it.name.textContent = t('dx.part.' + it.part);
      it.spec.textContent = t(k);
    });
    lab.dirty = true;
  }
  function setLabels(host) {
    if (lab) { lab.svg.remove(); lab.items.forEach((i) => i.el.remove()); lab = null; }
    if (!host) return;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'dx-lines');
    const items = PARTS.map(([part, slotKey]) => {
      const path = document.createElementNS(NS, 'path');
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('r', '3');
      svg.append(path, dot);
      const el = document.createElement('div');
      el.className = 'dx-label';
      const no = document.createElement('span'); no.className = 'dx-no';
      const name = document.createElement('b'); name.className = 'dx-name';
      const spec = document.createElement('span'); spec.className = 'dx-spec';
      el.append(no, name, spec);
      host.append(el);
      return { part, slot: slots[slotKey], path, dot, el, no, name, spec, on: false, w: 0, h: 0, ax: 0, ay: 0, vis: false };
    });
    host.prepend(svg);
    lab = { host, svg, items, shown: false, dirty: true };
    svg.style.opacity = '0';
    fillLabels();
  }
  const onLang = () => fillLabels();
  document.addEventListener('langchange', onLang);
  const _lv = new THREE.Vector3();
  function updateLabels() {
    if (!lab) return;
    if (dxCur <= 0.02 || W < 2) {
      if (lab.shown) { lab.shown = false; lab.svg.style.opacity = '0'; lab.items.forEach((i) => { i.el.style.opacity = '0'; }); }
      return;
    }
    lab.shown = true;
    const a = smooth(0.55, 1, dxCur);
    const rect = cv.getBoundingClientRect(), hr = lab.host.getBoundingClientRect();
    if (lab.dirty) { lab.items.forEach((i) => { if (i.on) { i.w = i.el.offsetWidth; i.h = i.el.offsetHeight; } }); lab.dirty = false; }
    const act = lab.items.filter((i) => i.on);
    act.forEach((it) => {
      const s = it.part === 'arms' && !slots.armR.has ? slots.armL : it.slot;
      _lv.copy(s.center).add(s.outer.position).applyMatrix4(bot.matrixWorld).project(camera);
      it.ax = (_lv.x * 0.5 + 0.5) * W + rect.left - hr.left;
      it.ay = (-_lv.y * 0.5 + 0.5) * H + rect.top - hr.top;
    });
    lab.items.forEach((i) => { if (!i.on) { i.el.style.opacity = '0'; i.path.setAttribute('d', ''); i.dot.setAttribute('r', '0'); } });
    if (!act.length) return;
    const sorted = [...act].sort((p, q) => p.ax - q.ax);
    const half = sorted.length >> 1;
    const sides = [[sorted.slice(0, half), 'l'], [sorted.slice(half), 'r']];
    const padX = Math.max(34, Math.min(120, H * 0.13));
    const top = 72, bottom = H - insetBottom - 14;
    for (const [list, side] of sides) {
      if (!list.length) continue;
      list.sort((p, q) => p.ay - q.ay);
      let colX;
      if (side === 'l') colX = Math.max(Math.max(...list.map((i) => i.w)) + 10, Math.min(...list.map((i) => i.ax)) - padX);
      else colX = Math.min(W - Math.max(...list.map((i) => i.w)) - 10, Math.max(...list.map((i) => i.ax)) + padX);
      let y = top;
      list.forEach((it) => { it.ly = Math.max(it.ay - 6, y); y = it.ly + it.h + 12; });
      const over = y - 12 - bottom;
      if (over > 0) list.forEach((it) => { it.ly = Math.max(top, it.ly - over); });
      list.forEach((it) => {
        const x = side === 'l' ? colX - it.w : colX;
        it.el.dataset.side = side;
        it.el.style.transform = `translate(${x.toFixed(1)}px,${it.ly.toFixed(1)}px)`;
        it.el.style.opacity = String(a);
        const ex = colX + (side === 'l' ? 24 : -24);
        it.path.setAttribute('d', `M${it.ax.toFixed(1)} ${it.ay.toFixed(1)}L${ex.toFixed(1)} ${it.ly.toFixed(1)}L${colX.toFixed(1)} ${it.ly.toFixed(1)}`);
        it.dot.setAttribute('cx', it.ax.toFixed(1)); it.dot.setAttribute('cy', it.ay.toFixed(1)); it.dot.setAttribute('r', '3');
      });
    }
    lab.svg.style.opacity = String(a);
  }

  // ---------- loop ----------
  const clock = new THREE.Clock();
  let time = 0, yaw = 0, pitch = 0, roll = 0, ex = EXPR[0], exCur = { p: 0, r: 0, g: 1 }, raf = 0, alive = true;
  let stepK = 0, stepGoal = 0, popT = 1;
  function tick() {
    if (!alive) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.05);
    stepRings();
    if (document.hidden) return;
    time += dt;
    const rm = reduced();

    if (seq) stepSeq(dt);
    else if (!drag) leverT = lerp(leverT, leverGoal, 1 - Math.exp(-dt * 8));
    if (labDirty && !seq) { labDirty = false; applyLab(); }
    leverPivot.rotation.x = lerp(-0.55, 0.75, leverT);
    knobMat.emissiveIntensity = (awake ? 0.5 : 0.9 + 0.5 * Math.sin(time * 3) * (rm ? 0 : 1)) * L.ring;

    // stitch tweens
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      tw.t += dt;
      const k = clamp(tw.t / tw.dur, 0, 1), e = 1 - Math.pow(1 - k, 3);
      tw.slot.anim.position.copy(tw.slot.pivot).y += 0.25 * (1 - e);
      tw.slot.anim.scale.setScalar(lerp(0.9, 1, e));
      if (k >= 1) { tw.slot.anim.position.copy(tw.slot.pivot); tw.slot.anim.scale.setScalar(1); tweens.splice(i, 1); }
    }

    // claim: bot steps forward, head pops up once and settles (reduced motion: snap)
    stepK = rm ? stepGoal : lerp(stepK, stepGoal, 1 - Math.exp(-dt * 4));
    if (Math.abs(stepK - stepGoal) < 0.002) stepK = stepGoal;
    bot.position.z = 0.42 * stepK;
    if (popT < 1) popT = rm ? 1 : Math.min(1, popT + dt / 1.0);
    if (!tweens.some((tw) => tw.slot === slots.head)) {
      const pop = popT < 1 ? Math.sin(popT * Math.PI) : 0;
      slots.head.anim.scale.setScalar(1 + 0.06 * pop);
      slots.head.anim.position.copy(slots.head.pivot).y += 0.05 * pop;
    }

    // head pose: expression + look
    ex = EXPR[cur ? cur.expr : 0];
    const f = 1 - Math.exp(-dt * 6);
    exCur.p = lerp(exCur.p, ex.p, f); exCur.r = lerp(exCur.r, ex.r, f); exCur.g = lerp(exCur.g, ex.g, f);
    let ty = 0, tp = 0;
    if (awake && !seq) {
      if (gaze.touch || (gaze.x === 0 && gaze.y === 0)) { if (!rm) { ty = Math.sin(time * 0.5) * 0.35; tp = Math.sin(time * 0.37) * 0.06; } }
      else if (!rm) { ty = clamp(gaze.x * 0.75, -0.61, 0.61); tp = clamp(-gaze.y * 0.3, -0.2, 0.2); }
      else ty = 0;
    } else if (!rm && !awake) ty = Math.sin(time * 0.8) * 0.04;
    yaw = lerp(yaw, ty, 1 - Math.exp(-dt * 5)); pitch = lerp(pitch, tp, 1 - Math.exp(-dt * 5));
    slots.head.anim.rotation.set(rm ? 0 : pitch + exCur.p, rm ? 0 : yaw, rm ? 0 : exCur.r);
    if (!seq) shared.uGlow.value = lerp(shared.uGlow.value, glowOv !== null ? glowOv : (awake ? 1 : 0.12) * exCur.g, 1 - Math.exp(-dt * 6));
    bot.scale.y = rm ? 1 : 1 + 0.01 * Math.sin(time * 2.1);

    // dissect, Ghost Vision, scroll camera
    dxCur = rm ? dxGoal : lerp(dxCur, dxGoal, 1 - Math.exp(-dt * 5));
    if (Math.abs(dxCur - dxGoal) < 0.002) dxCur = dxGoal;
    stepDissect(rm);
    xr = rm ? xrGoal : lerp(xr, xrGoal, 1 - Math.exp(-dt * 5));
    if (Math.abs(xr - xrGoal) < 0.002) xr = xrGoal;
    if (xr !== xrShown) applyXray();
    if (xr > 0.01) orbs.forEach((o) => { o.m.material.opacity = xr * (0.8 + (rm ? 0 : 0.2 * Math.sin(time * 3 + (o.slot === slots.head ? 1.3 : 0)))); });
    if (view) {
      const k = rm ? 1 : 1 - Math.exp(-dt * 3.2);
      for (const f of VF) vc[f] = lerp(vc[f], vg[f], k);
      applyView();
    }

    if (W > 1 && H > 1) { renderer.render(scene, camera); updateLabels(); }
  }
  layout();
  if (look0) setLook(look0);
  setRecipe(DEFAULT, { animate: stitchIntro });
  tick();

  function dispose() {
    alive = false; cancelAnimationFrame(raf); ro.disconnect();
    window.removeEventListener('pointermove', onWinMove);
    document.removeEventListener('langchange', onLang);
    setLabels(null);
    slotList.forEach(clearSlot);
    seamRings.forEach(disposeRing); seamRings.length = 0;
    xrayMat.dispose(); orbGeo.dispose();
    renderer.dispose(); pmrem.dispose(); cv.remove();
  }

  // Render the bot alone (no bench, lever, coils, lightning) into a square transparent canvas.
  // Uses the live renderer so tone mapping and colours match the screen, then restores the layout.
  function snapshot(size = 1024) {
    const hidden = [bench, ring, lever, ...coils.map((c) => c.g), ...bolts, flashSprite];
    const was = hidden.map((o) => o.visible);
    hidden.forEach((o) => { o.visible = false; });
    const sv = { r: slots.head.anim.rotation.clone(), sy: bot.scale.y, z: bot.position.z, y: bot.position.y };
    slots.head.anim.rotation.set(0, 0, 0); bot.scale.y = 1;
    const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 60);
    const tanH = Math.tan((cam.fov * Math.PI) / 360);
    const dist = Math.max(fit.hh * 1.15, fit.hw * 2 * 1.15) / (2 * tanH);
    cam.position.set(0, fit.cy + dist * 0.05, dist + bot.position.z);
    cam.lookAt(0, fit.cy, bot.position.z);
    const out = document.createElement('canvas');
    out.width = out.height = size;
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(size, size, false);
      renderer.render(scene, cam);
      out.getContext('2d').drawImage(renderer.domElement, 0, 0, size, size);
    } finally {
      hidden.forEach((o, i) => { o.visible = was[i]; });
      slots.head.anim.rotation.copy(sv.r); bot.scale.y = sv.sy;
      layout();
    }
    return out;
  }

  return {
    events,
    setRecipe,
    powerOn,
    isAwake: () => awake,
    isPowering: () => !!seq,
    setBottomInset(px) { insetBottom = Math.max(0, px | 0); layout(); },
    setRightInset(px) { insetRight = Math.max(0, px | 0); layout(); },
    // claim screen: the bot steps forward and its head pops up; false steps back
    claim(on) { stepGoal = on ? 1 : 0; if (on) popT = 0; },
    // share and embed views: skip the power-on sequence
    wakeNow() { awake = true; leverGoal = 0; },
    sleepNow() { if (!seq) { awake = false; leverGoal = 0; } },
    // dissect: v 0..1 floats the parts apart (eased; snaps under reduced motion). Labels need setLabels(host).
    exploded(v) { dxGoal = clamp(v, 0, 1); },
    get explodedAmount() { return dxCur; },
    setLabels,
    // Ghost Vision: v 0..1
    setXray(v) { xrGoal = clamp(v, 0, 1); },
    // landing page hooks
    setLab(o) { Object.assign(L, o); labDirty = true; },
    // finish look: 'jelly' | 'vinyl' | 'glow' | null (original response). Brighter key and pink/mint rims come with any look.
    setLook,
    setEyeGlow(v) { glowOv = v; },
    setStage(on) { stageOn = !!on; if (!embed) [bench, ring, lever, ...coils.map((c) => c.g)].forEach((o) => { o.visible = stageOn; }); },
    // scroll camera: az/el radians, zoom (1 = bot fills about 74% of the height), cx/cy = bot centre as screen fractions, dy = target shift in bot heights
    setView(v) {
      Object.assign(vg, v);
      if (!view) { view = true; Object.assign(vc, vg); layout(); } else if (reduced()) { Object.assign(vc, vg); }
    },
    // zoom/cx/cy that put the bot centre at pixel (x, y) with an apparent height of h pixels
    viewFor({ x, y, h }) {
      const tanH = Math.tan((camera.fov * Math.PI) / 360);
      return { zoom: clamp((fit.hh * H) / (2 * tanH * dist0() * Math.max(8, h)), 0.3, 14), cx: x / W, cy: y / H };
    },
    snapshot,
    dispose,
    get renderer() { return renderer; },
  };
}
