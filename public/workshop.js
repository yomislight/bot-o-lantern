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
function makeTint(shared) {
  return (src, { eyes = false, box, mode = 0 }) => {
    const m = src.clone();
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
        .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;\nuniform vec3 uMain, uEye, uBoxMin, uBoxMax;\nuniform float uMix, uGlow, uUseEye, uMode;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 nP = (vObjPos - uBoxMin) / max(uBoxMax - uBoxMin, vec3(1e-4));
        float region = smoothstep(0.5, 0.62, nP.z) * smoothstep(0.25, 0.4, nP.y) * (1.0 - smoothstep(0.78, 0.92, nP.y));
        float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float eyeMask = region * (1.0 - uMode) * smoothstep(0.9, 0.96, lum) * uUseEye;
        diffuseColor.rgb = mix(diffuseColor.rgb, uMain * (0.3 + 1.1 * lum), uMix * (1.0 - eyeMask));`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rimF = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);\ntotalEmissiveRadiance += uEye * (eyeMask * uGlow * 0.7 + rimF * uMode * uUseEye * uGlow * 0.35);');
    };
    m.customProgramCacheKey = () => 'bol-tint';
    return m;
  };
}

// ---------- the workshop ----------
export async function createWorkshop(container, { onProgress, embed = false } = {}) {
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
  renderer.domElement.style.touchAction = 'none';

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
  const base = { key: key.intensity, rim: rim.intensity, hemi: hemi.intensity, fill: fill.intensity, lamp: lamp.intensity, env: scene.environmentIntensity };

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
  const shared = { uMain: { value: new THREE.Color('#ffffff') }, uMix: { value: 0 }, uEye: { value: new THREE.Color('#8cff3a') }, uGlow: { value: 0.08 } };
  const tint = makeTint(shared);
  const makeSlot = () => { const anim = new THREE.Group(); const inner = new THREE.Group(); anim.add(inner); bot.add(anim); return { anim, inner, mats: [], pivot: new THREE.Vector3(), has: false }; };
  const slots = { body: makeSlot(), head: makeSlot(), held: makeSlot() };
  const tweens = []; // part fly-in: { slot, t, dur }
  const seamRings = []; // seam rings live on their own wall-clock timer, so none can outlive its animation
  let cur = null;
  let headTop = new THREE.Vector3(0, 1, 0);

  function clearSlot(s) {
    for (let i = s.inner.children.length - 1; i >= 0; i--) s.inner.remove(s.inner.children[i]);
    s.mats.forEach((m) => m.dispose());
    s.mats = []; s.has = false;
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
    c.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      o.geometry.boundingBox || o.geometry.computeBoundingBox();
      const make = (mat) => { const m = tint(mat, { eyes, box: o.geometry.boundingBox, mode }); s.mats.push(m); return m; };
      o.material = Array.isArray(o.material) ? o.material.map(make) : make(o.material);
    });
    wrapper.add(c);
  }

  function mount(slot, nodes, T, pivot, opts, animate, radius) {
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
      const rg = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 8, 64), new THREE.MeshBasicMaterial({ map: seamTex, color: ACCENT, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      rg.rotation.x = Math.PI / 2;
      rg.position.copy(pivot);
      scene.add(rg);
      seamRings.push({ mesh: rg, born: performance.now(), ms: 500, radius: Math.max(0.15, radius) });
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
    const bodyCh = !prev || prev.body !== r.body;
    const headCh = bodyCh || prev.head !== r.head;
    const itemCh = bodyCh || prev.item !== r.item;
    const B = kinds[KINDS[r.body]], A = kinds[KINDS[r.head]];

    // body frame: feet on the bench, centred
    const bb = B.box.body || new THREE.Box3(new THREE.Vector3(-0.3, 0, -0.3), new THREE.Vector3(0.3, 0.5, 0.3));
    const c = bb.getCenter(new THREE.Vector3());
    const G = tr(new THREE.Vector3(-c.x, -bb.min.y, -c.z));
    const bodySize = bb.getSize(new THREE.Vector3());

    if (bodyCh) mount(slots.body, [B.p.body, B.p.armL, B.p.armR], G, new THREE.Vector3(), { eyes: false, mode: 0 }, anim, Math.max(bodySize.x, bodySize.z) * 0.5);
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
    const saved = Object.values(slots).map((s) => [s, s.anim.position.clone(), s.anim.scale.clone(), s.anim.rotation.clone()]);
    Object.values(slots).forEach((s) => { s.anim.position.copy(s.pivot); s.anim.scale.setScalar(1); s.anim.rotation.set(0, 0, 0); });
    bot.updateMatrixWorld(true);
    const fb = new THREE.Box3();
    Object.values(slots).forEach((s) => { if (s.has) fb.expandByObject(s.inner); });
    saved.forEach(([s, p, sc, ro]) => { s.anim.position.copy(p); s.anim.scale.copy(sc); s.anim.rotation.copy(ro); });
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

    shared.uMain.value.set(MAIN_COLORS[r.color]);
    shared.uMix.value = r.color === 0 ? 0 : 0.85;
    shared.uEye.value.set(EYE_COLORS[r.eye]);
    return { body: bodyCh, head: headCh, item: itemCh };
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
  }
  const ro = new ResizeObserver(layout);
  ro.observe(container);

  // ---------- input ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const look = { x: 0, y: 0, touch: false };
  let leverT = 0, leverGoal = 0, drag = null, awake = false, seq = null;
  const setNdc = (e) => { const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  const overLever = () => { ray.setFromCamera(ndc, camera); return ray.intersectObjects([hit, knob], false).length > 0; };
  const cv = renderer.domElement;
  const onDown = (e) => { if (embed) return; setNdc(e); if (overLever() && !seq) { drag = { y0: e.clientY, moved: 0 }; cv.setPointerCapture(e.pointerId); } };
  const onMove = (e) => {
    setNdc(e);
    look.touch = e.pointerType === 'touch';
    if (!look.touch) { look.x = ndc.x; look.y = ndc.y; }
    if (drag) { drag.moved = Math.max(drag.moved, Math.abs(e.clientY - drag.y0)); if (drag.moved > 6) leverT = clamp((e.clientY - drag.y0) / 110, 0, 1); }
    else if (!embed) cv.style.cursor = !seq && overLever() ? 'pointer' : '';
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
  const onWinMove = (e) => { if (e.target !== cv) { look.touch = e.pointerType === 'touch'; if (!look.touch) { const r = cv.getBoundingClientRect(); look.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1.5, 1.5); look.y = clamp(-((e.clientY - r.top) / r.height) * 2 + 1, -1.5, 1.5); } } };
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
    renderer.toneMappingExposure = 1; boltMat.opacity = 0; flashSprite.material.opacity = 0;
    bolts.forEach((b) => { b.visible = false; });
    coils.forEach((c) => { c.orbMat.emissiveIntensity = 0.2; });
    bot.position.y = 0;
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
    hemi.intensity = base.hemi * (dim + flash);
    fill.intensity = base.fill * dim;
    lamp.intensity = base.lamp * dim;
    scene.environmentIntensity = base.env * (dim + flash * 3);
    renderer.toneMappingExposure = 1 + flash * 0.6;
    shared.uGlow.value = lerp(seq.eye0, 1, smooth(1.35, 2.0, t));
    if (t >= seq.dur) finishSeq();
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
    leverPivot.rotation.x = lerp(-0.55, 0.75, leverT);
    knobMat.emissiveIntensity = awake ? 0.5 : 0.9 + 0.5 * Math.sin(time * 3) * (rm ? 0 : 1);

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
      if (look.touch || (look.x === 0 && look.y === 0)) { if (!rm) { ty = Math.sin(time * 0.5) * 0.35; tp = Math.sin(time * 0.37) * 0.06; } }
      else if (!rm) { ty = clamp(look.x * 0.75, -0.61, 0.61); tp = clamp(-look.y * 0.3, -0.2, 0.2); }
      else ty = 0;
    } else if (!rm && !awake) ty = Math.sin(time * 0.8) * 0.04;
    yaw = lerp(yaw, ty, 1 - Math.exp(-dt * 5)); pitch = lerp(pitch, tp, 1 - Math.exp(-dt * 5));
    slots.head.anim.rotation.set(rm ? 0 : pitch + exCur.p, rm ? 0 : yaw, rm ? 0 : exCur.r);
    if (!seq) shared.uGlow.value = lerp(shared.uGlow.value, (awake ? 1 : 0.12) * exCur.g, 1 - Math.exp(-dt * 6));
    bot.scale.y = rm ? 1 : 1 + 0.01 * Math.sin(time * 2.1);

    if (W > 1 && H > 1) renderer.render(scene, camera);
  }
  layout();
  setRecipe(DEFAULT, { animate: true });
  tick();

  function dispose() {
    alive = false; cancelAnimationFrame(raf); ro.disconnect();
    window.removeEventListener('pointermove', onWinMove);
    Object.values(slots).forEach(clearSlot);
    seamRings.forEach(disposeRing); seamRings.length = 0;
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
    snapshot,
    dispose,
    get renderer() { return renderer; },
  };
}
