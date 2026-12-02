// Bot-o-Lantern wardrobe: procedural clay / vinyl-toy props for the dress-up slots (design §19.6). Imports three only.
// buildItem(id, kind) -> THREE.Group (origin at the attach point, +y up, +z toward the viewer) or null for 'none' and unknown ids.
// Every item is modelled about 1 unit big (rings: ring diameter about 1). FIT scales it: final size = FIT.scale * anchor part height.
// Geometry and materials are built once per id and shared by every clone. All placement numbers live in ANCHOR_K and FIT below.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- anchors: how workshop.js derives each anchor point from the part library ----------
// top: head top surface (raycast) minus topSink * head height. hatTip / hatBrim (pumpkin): from the head bbox.
// face: head bbox max z, at faceY * head height above the head bbox bottom. neck: socket_head pushed to the front by neckFront
// * body depth, neckC: socket_head itself (ring centre). handL: socket_hand_L. back: socket_back, backPush * body depth behind it.
export const ANCHOR_K = {
  topSink: 0.01,
  hatTipY: 0.97, hatBrimY: 0.6,
  faceY: { pumpkin: 0.35, ghost: 0.42, bat: 0.42, mummy: 0.40, cat: 0.38, skeleton: 0.45, zombie: 0.42 }, // the last four are first estimates (R22)
  neckFront: 0.3, backPush: 0.1,
};

// FIT[kind][id] = { anchor, pos: [x, y, z] (fractions of the anchor part height), rot: [x, y, z] radians, scale (fraction of height) }.
// Anchor part: head bbox for top, hatTip, hatBrim, face; body bbox for neck, neckC, handL, back. First numbers are estimates.
const fit = (anchor, pos, scale, rot = [0, 0, 0]) => ({ anchor, pos, rot, scale });
export const FIT = {
  pumpkin: {},
  ghost: {},
  bat: {},
  mummy: {},
  cat: {},
  skeleton: {},
  zombie: {},
};

// ---------- materials ----------
const TEX = {}; // name -> { w, h, repeat: [u, v], draw(ctx, w, h) }; filled by the builders
const texCache = new Map(), matCache = new Map();
function texOf(name) {
  if (texCache.has(name)) return texCache.get(name);
  const d = TEX[name], c = document.createElement('canvas');
  c.width = d.w; c.height = d.h;
  d.draw(c.getContext('2d'), d.w, d.h);
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(...(d.repeat || [1, 1]));
  texCache.set(name, tx);
  return tx;
}
// o: roughness, metalness, emissive (hex) + ei (intensity), opacity (glass), side, tex (name in TEX). Colour is multiplied with the texture.
export function mat(hex, o = {}) {
  const key = hex + JSON.stringify(o);
  if (matCache.has(key)) return matCache.get(key);
  const { emissive, ei = 1, opacity, tex, ...rest } = o;
  const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.62, metalness: 0, ...rest });
  if (emissive !== undefined) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = ei; }
  if (opacity !== undefined) { m.transparent = true; m.opacity = opacity; m.depthWrite = false; }
  if (tex) m.map = texOf(tex);
  matCache.set(key, m);
  return m;
}
const GOLD = () => mat(0xf2b73a, { roughness: 0.42, metalness: 0.35 });

// ---------- geometry shorthands (all rounded) ----------
const V = (a) => new THREE.Vector3(...a);
const S = (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
const CY = (rt, rb, h, seg = 16, open = false, t0 = 0, tl = Math.PI * 2) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, t0, tl);
const CO = (r, h, seg = 16) => new THREE.ConeGeometry(r, h, seg);
const CA = (r, len, seg = 10) => new THREE.CapsuleGeometry(r, len, 4, seg);
const TO = (R, r, arc = Math.PI * 2, seg = 28) => new THREE.TorusGeometry(R, r, 8, seg, arc); // in the XY plane
const LA = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
// A tube along a curve with a radius profile (piecewise linear over the radii list). uv: u around, v along.
function sweep(pts, radii, radial = 14, n = 18) {
  const curve = new THREE.CatmullRomCurve3(pts.map(V)), fr = curve.computeFrenetFrames(n, false);
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, f = t * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(f));
    const r = radii[k] + (radii[k + 1] - radii[k]) * (f - k), p = curve.getPoint(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const nx = fr.normals[i].x * c + fr.binormals[i].x * s, ny = fr.normals[i].y * c + fr.binormals[i].y * s, nz = fr.normals[i].z * c + fr.binormals[i].z * s;
      pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r); nor.push(nx, ny, nz); uv.push(j / radial, t);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

// Collects geometry per material and merges it: one mesh per material. sub() makes a named child group (for idle motion).
class Kit {
  constructor() { this.by = new Map(); this.subs = []; this.idle = []; this.name = ''; this.pos = [0, 0, 0]; }
  add(geo, m, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().compose(V(pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(scl)));
    if (!this.by.has(m)) this.by.set(m, []);
    this.by.get(m).push(g);
    geo.dispose();
    return this;
  }
  sub(name, pos = [0, 0, 0]) { const k = new Kit(); k.name = name; k.pos = pos; this.subs.push(k); return k; }
  // idle motion on a sub group: kind 'bob' (y) or 'sway' (rotation z). Plain data, so it survives clone().
  anim(sub, kind, amp, speed) { this.idle.push({ node: sub.name, kind, amp, speed, y0: sub.pos[1] }); }
  build() {
    const grp = new THREE.Group();
    for (const [m, list] of this.by) {
      const geo = mergeGeometries(list);
      list.forEach((x) => x.dispose());
      if (!geo) continue;
      const me = new THREE.Mesh(geo, m);
      me.castShadow = !m.transparent; me.receiveShadow = true;
      grp.add(me);
    }
    for (const k of this.subs) { const s = k.build(); s.name = k.name; s.position.set(...k.pos); grp.add(s); this.idle.push(...k.idle); }
    return grp;
  }
}

// ---------- builders: BUILDERS[id](K, kind) draws the item into a Kit ----------
const BUILDERS = {};

// ---------- GLB items (hat_witch) ----------
const GLB = new Map(); // id -> { scene, scale } once loaded
const GLB_IDS = new Set(['hat_witch']);
export async function preloadItems(loader, urlOf) {
  await Promise.all([...GLB_IDS].map(async (id) => {
    try {
      const gl = await loader.loadAsync(urlOf(id));
      let meta = null;
      gl.scene.traverse((o) => { if (!meta && o.userData && Number(o.userData.scale) > 0) meta = o.userData; });
      gl.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      GLB.set(id, { scene: gl.scene, scale: meta ? Number(meta.scale) : 1 });
    } catch { /* the item stays unavailable: itemReady(id) is false */ }
  }));
}
// false only for a GLB item whose file failed to load
export const itemReady = (id) => !GLB_IDS.has(id) || GLB.has(id);

const cache = new Map();
export function buildItem(id, kind) {
  if (!id || id === 'none') return null;
  if (GLB_IDS.has(id)) {
    const e = GLB.get(id), g = new THREE.Group();
    g.userData = { id, idle: [] };
    if (e) { const m = e.scene.clone(true); m.scale.multiplyScalar(e.scale); g.add(m); }
    return g;
  }
  const b = BUILDERS[id];
  if (!b) return null;
  const key = id === 'bowtie' ? `${id}:${kind}` : id; // the bowtie is the only item whose look depends on the kind
  let tpl = cache.get(key);
  if (!tpl) {
    const K = new Kit();
    b(K, kind);
    tpl = K.build();
    tpl.userData = { id, idle: K.idle };
    cache.set(key, tpl);
  }
  const g = tpl.clone(true);
  g.userData = { id, idle: tpl.userData.idle };
  return g;
}

// Idle motion for a worn item at time t seconds; idleStep(g, 0) is the rest pose. Only balloon and halo have any.
export function idleStep(g, t) {
  for (const e of g.userData.idle || []) {
    const n = g.getObjectByName(e.node);
    if (!n) continue;
    const s = Math.sin(t * e.speed) * e.amp;
    if (e.kind === 'bob') n.position.y = e.y0 + s; else n.rotation.z = s;
  }
}
export const hasIdle = (g) => !!(g.userData.idle && g.userData.idle.length);

// ---------- shared pieces ----------
const BLACK = () => mat(0x2b2433), DARK = () => mat(0x1f1a28), WOOD = () => mat(0xa86b38), WHITE = () => mat(0xffffff, { roughness: 0.45 });
const HALF_PI = Math.PI / 2;
// Rounded five-point star in the XY plane, centred, with a bevel (chunky, not sharp).
function starGeo(R, r, depth, bevel) {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = HALF_PI + (i * Math.PI) / 5, rr = i % 2 ? r : R;
    if (i) sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  return g;
}
TEX.plaid = { w: 64, h: 64, repeat: [3, 3], draw(c, w, h) { c.fillStyle = '#f3e4c6'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(200,50,45,.6)'; c.fillRect(0, 0, w / 2, h); c.fillRect(0, 0, w, h / 2); } };
const BOWTIE_COLOR = { pumpkin: 0x7b4fe0, ghost: 0xff7eb6, bat: 0xd8333f, mummy: 0xff7a1a, cat: 0xd93b4b, skeleton: 0x7d3cff, zombie: 0xf2c230 }; // last four: first estimates (R22)

// ---------- pumpkin ----------
BUILDERS.crow = (K) => { // origin: the bird's feet. Perched, facing +z.
  const B = BLACK(), B2 = mat(0x3d3350), O = mat(0xff8a1f), W = WHITE();
  K.add(S(0.3, 14, 10), B, [0, 0.32, 0], [0, 0, 0], [1, 0.95, 1.1]);
  K.add(S(0.21, 14, 10), B, [0, 0.66, 0.16]);
  K.add(CO(0.07, 0.2, 10), O, [0, 0.63, 0.4], [HALF_PI, 0, 0]);
  K.add(CA(0.05, 0.2, 8), B, [0, 0.4, -0.38], [-1.19, 0, 0], [1.8, 1, 0.6]);
  for (const s of [-1, 1]) {
    K.add(S(0.055, 8, 6), W, [s * 0.1, 0.7, 0.335]);
    K.add(S(0.025, 6, 4), B, [s * 0.1, 0.7, 0.375]);
    K.add(S(0.17, 10, 8), B2, [s * 0.28, 0.34, -0.02], [0, 0, 0], [0.4, 0.9, 1.15]);
    K.add(CY(0.025, 0.025, 0.12, 8), O, [s * 0.1, 0.05, 0.05]);
  }
};
BUILDERS.star_charm = (K) => { // origin: where the string is tied (hat tip). Hangs down.
  const G = mat(0xf2b73a, { roughness: 0.38, metalness: 0.3, emissive: 0xffa800, ei: 0.3 });
  K.add(CA(0.012, 0.3, 6), mat(0xeadfc8), [0, -0.17, 0]);
  K.add(starGeo(0.32, 0.15, 0.07, 0.04), G, [0, -0.62, 0]);
  for (let i = 0; i < 5; i++) { const a = HALF_PI + (i * 2 * Math.PI) / 5; K.add(S(0.045, 8, 6), G, [Math.cos(a) * 0.32, -0.62 + Math.sin(a) * 0.32, 0]); }
};
BUILDERS.monocle = (K) => { // origin: ring centre, in the XY plane. The chain hangs from the lower right of the ring.
  const G = GOLD();
  K.add(TO(0.3, 0.035, Math.PI * 2, 24), G);
  K.add(CY(0.285, 0.285, 0.02, 20), mat(0xcfe8ff, { opacity: 0.22, roughness: 0.1 }), [0, 0, 0], [HALF_PI, 0, 0]);
  const pts = [[0.21, -0.21, 0.02], [0.25, -0.38, 0.05], [0.3, -0.55, 0.06], [0.28, -0.72, 0.05]];
  K.add(sweep(pts, [0.016, 0.016], 6, 10), G);
  pts.forEach((p) => K.add(S(0.03, 8, 6), G, p));
  K.add(S(0.055, 8, 6), G, [0.28, -0.77, 0.05]);
};
BUILDERS.neckerchief = (K) => { // origin: neck ring centre. Plaid ring plus a triangle bib at the front, knotted.
  const P = mat(0xffffff, { tex: 'plaid' }), R = mat(0xc8372d);
  K.add(TO(0.5, 0.1, Math.PI * 2, 24), P, [0, 0, 0], [HALF_PI, 0, 0]);
  const sh = new THREE.Shape();
  sh.moveTo(-0.32, 0); sh.lineTo(0.32, 0); sh.lineTo(0, -0.55); sh.lineTo(-0.32, 0);
  K.add(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }), P, [0, -0.02, 0.5], [0.15, 0, 0]);
  K.add(S(0.1, 10, 8), R, [0, 0, 0.58]);
  for (const s of [-1, 1]) K.add(CA(0.045, 0.1, 8), R, [s * 0.12, 0.02, 0.58], [0, 0, -s * 1.27]);
};
BUILDERS.bowtie = (K, kind) => { // origin: the knot. Two rounded wings, flat. Colour follows the kind.
  const C = mat(BOWTIE_COLOR[kind] ?? BOWTIE_COLOR.pumpkin);
  const wing = LA([[0, 0], [0.05, 0.02], [0.2, 0.25], [0.27, 0.42], [0.25, 0.5], [0.15, 0.53], [0, 0.53]], 14);
  K.add(wing, C, [0.03, 0, 0], [0, 0, -HALF_PI], [1, 1, 0.55]);
  K.add(wing.clone(), C, [-0.03, 0, 0], [0, 0, HALF_PI], [1, 1, 0.55]);
  K.add(S(0.1, 10, 8), C, [0, 0, 0.02], [0, 0, 0], [1, 1, 0.9]);
};
BUILDERS.broom = (K) => { // origin: the grip. Stick along y, straw bundle at the bottom.
  const W = WOOD(), S1 = mat(0xe3b34a);
  K.add(CA(0.035, 1.1, 8), W, [0, 0.1, 0]);
  K.add(S(0.055, 8, 6), W, [0, 0.7, 0]);
  K.add(LA([[0, -0.62], [0.18, -0.6], [0.26, -0.45], [0.2, -0.18], [0.06, 0]], 16), S1, [0, -0.33, 0]); // ascending, so normals face out
  K.add(TO(0.085, 0.03, Math.PI * 2, 14), mat(0x8a4b2a), [0, -0.38, 0], [HALF_PI, 0, 0]);
};
BUILDERS.wand = (K) => { // origin: the grip (stick centre). Glowing gold star at the top.
  K.add(CA(0.03, 0.8, 8), DARK());
  K.add(S(0.045, 8, 6), GOLD(), [0, -0.46, 0]);
  K.add(starGeo(0.17, 0.08, 0.05, 0.03), mat(0xffd34a, { emissive: 0xffc21a, ei: 1.1, roughness: 0.4 }), [0, 0.62, 0]);
};
BUILDERS.cane = (K) => { // origin: just under the crook. Black stick, curved handle, gold collar and tip.
  const B = DARK(), G = GOLD();
  K.add(CA(0.032, 1.1, 8), B, [0, -0.2, 0]);
  const hook = TO(0.16, 0.035, Math.PI * 1.5, 20); hook.rotateZ(-HALF_PI);
  K.add(hook, B, [0.16, 0.4, 0]);
  K.add(CY(0.048, 0.048, 0.06, 10), G, [0, 0.3, 0]);
  K.add(S(0.04, 8, 6), G, [0.16, 0.24, 0]);
  K.add(CY(0.04, 0.034, 0.12, 10), G, [0, -0.78, 0]);
};
BUILDERS.cape = (K) => { // origin: neck ring centre, top edge. Cloth wraps the back and sides, hangs 0.5 unit; clasp at the front.
  const C = mat(0x6a3fb5, { roughness: 0.75, side: THREE.DoubleSide }), G = GOLD();
  const cloth = CY(0.26, 0.5, 0.5, 28, true, 0.2 * Math.PI, 1.6 * Math.PI); cloth.translate(0, -0.25, 0);
  K.add(cloth, C);
  K.add(CA(0.025, 0.3, 8), G, [0, -0.02, 0.245], [0, 0, HALF_PI]);
  K.add(S(0.06, 10, 8), G, [0, -0.02, 0.275]);
};
// ---------- ghost ----------
const stripes = (n, a, b) => (c, w, h) => { for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? a : b; c.fillRect(0, (i * h) / n, w, h / n + 1); } };
const knit = (bg, ln, repeat) => ({ w: 32, h: 32, repeat, draw(c, w, h) { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = ln; c.lineWidth = 3; c.beginPath(); for (let x = 0; x < w; x += 8) for (let y = 0; y < h; y += 8) { c.moveTo(x, y); c.lineTo(x + 4, y + 6); c.lineTo(x + 8, y); } c.stroke(); } });
TEX.nightcap = { w: 32, h: 128, repeat: [1, 1], draw: stripes(8, '#f4f1ea', '#5b7fd6') };
TEX.party = { w: 64, h: 128, repeat: [2, 1], draw(c, w, h) { stripes(6, '#fff1c9', '#ff7eb6')(c, w, h); for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#ffd23a' : '#7b4fe0'; c.beginPath(); c.arc(w / 2, ((i + 0.5) * h) / 6, 6, 0, Math.PI * 2); c.fill(); } } };
TEX.knitOrange = knit('#ff9a2e', '#e0780f', [16, 2]);
TEX.knitCream = knit('#f6ecd6', '#d9c9a4', [14, 2]);

BUILDERS.nightcap = (K) => { // origin: base centre. A long floppy cone that bends to +x, white band and pompom.
  const Tx = mat(0xffffff, { tex: 'nightcap' }), W = WHITE();
  K.add(sweep([[0, -0.02, 0], [0, 0.2, 0], [0.05, 0.45, 0], [0.22, 0.65, 0], [0.42, 0.66, 0], [0.55, 0.5, 0]], [0.4, 0.36, 0.28, 0.2, 0.13, 0.09], 16, 20), Tx);
  K.add(TO(0.4, 0.07, Math.PI * 2, 20), W, [0, 0, 0], [HALF_PI, 0, 0]);
  K.add(S(0.12, 12, 10), W, [0.57, 0.44, 0]);
};
BUILDERS.halo = (K) => { // origin: ring centre, horizontal, gold and glowing. Bobs gently.
  const b = K.sub('bob');
  b.add(TO(0.5, 0.07, Math.PI * 2, 28), mat(0xffc83a, { roughness: 0.4, emissive: 0xffb41a, ei: 0.9 }), [0, 0, 0], [HALF_PI, 0, 0]);
  K.anim(b, 'bob', 0.03, 2.0);
};
BUILDERS.party_hat = (K) => { // origin: base centre. Striped cone with dots, rim and pompom.
  K.add(CO(0.3, 0.95, 18), mat(0xffffff, { tex: 'party' }), [0, 0.475, 0]);
  K.add(TO(0.3, 0.035, Math.PI * 2, 18), mat(0xffd23a), [0, 0, 0], [HALF_PI, 0, 0]);
  K.add(S(0.09, 10, 8), mat(0xffd23a), [0, 0.95, 0]);
};
BUILDERS.bow = (K) => { // origin: the knot. Pink bow with two short tails.
  const P = mat(0xff7eb6, { roughness: 0.5 });
  const wing = LA([[0, 0], [0.05, 0.02], [0.2, 0.25], [0.27, 0.42], [0.25, 0.5], [0.15, 0.53], [0, 0.53]], 14);
  K.add(wing, P, [0.04, 0, 0], [0, 0, -HALF_PI], [1, 1, 0.6]);
  K.add(wing.clone(), P, [-0.04, 0, 0], [0, 0, HALF_PI], [1, 1, 0.6]);
  K.add(S(0.1, 10, 8), P);
  for (const s of [-1, 1]) K.add(CA(0.05, 0.22, 8), P, [s * 0.08, -0.2, -0.02], [0, 0, s * 0.3], [1, 1, 0.6]);
};
BUILDERS.scarf = (K) => { // origin: neck ring centre. Knit ring with two short tails at the front.
  const Kn = mat(0xffffff, { tex: 'knitOrange' });
  K.add(TO(0.5, 0.16, Math.PI * 2, 24), Kn, [0, 0, 0], [HALF_PI, 0, 0]);
  K.add(CA(0.09, 0.35, 8), Kn, [0.12, -0.3, 0.52], [0, 0, 0.1], [1, 1, 0.5]);
  K.add(CA(0.09, 0.22, 8), Kn, [-0.06, -0.24, 0.56], [0, 0, -0.08], [1, 1, 0.5]);
};
BUILDERS.bell_collar = (K) => { // origin: neck ring centre. Thin pink collar, gold bell at the front.
  const G = GOLD();
  K.add(TO(0.5, 0.05, Math.PI * 2, 24), mat(0xff7eb6), [0, 0, 0], [HALF_PI, 0, 0]);
  K.add(TO(0.045, 0.012, Math.PI * 2, 10), G, [0, -0.02, 0.52]);
  K.add(S(0.11, 12, 10), G, [0, -0.11, 0.53]);
  K.add(CA(0.01, 0.08, 6), DARK(), [0, -0.13, 0.635], [0, 0, HALF_PI]);
};
BUILDERS.candle = (K) => { // origin: the ring handle (held in the hand, ring axis along z). Saucer, candle and flame point forward.
  const G = GOLD(), Cr = mat(0xfff7e6, { roughness: 0.55 });
  K.add(TO(0.12, 0.035, Math.PI * 2, 16), G);
  K.add(CA(0.025, 0.26, 6), G, [0, 0, 0.2], [HALF_PI, 0, 0]);
  K.add(LA([[0, 0], [0.26, 0], [0.3, 0.04], [0.3, 0.07], [0.22, 0.04], [0, 0.04]], 18), G, [0, 0, 0.45]);
  K.add(CY(0.1, 0.1, 0.5, 14), Cr, [0, 0.29, 0.45]);
  K.add(S(0.1, 12, 6), Cr, [0, 0.54, 0.45], [0, 0, 0], [1, 0.35, 1]);
  K.add(CA(0.03, 0.1, 6), Cr, [0.095, 0.44, 0.45]);
  K.add(CA(0.008, 0.05, 4), DARK(), [0, 0.58, 0.45]);
  K.add(S(0.07, 10, 8), mat(0xffd35a, { roughness: 0.5, emissive: 0xffb020, ei: 1.6 }), [0, 0.68, 0.45], [0, 0, 0], [1, 1.7, 1]);
};
BUILDERS.balloon = (K) => { // origin: the hand. A string up to a pastel balloon; the whole thing sways from the hand.
  const s = K.sub('sway'), P = mat(0xff9cc6, { roughness: 0.3 });
  s.add(CA(0.008, 1.1, 4), mat(0xf4efe6), [0, 0.55, 0]);
  s.add(CO(0.05, 0.09, 8), P, [0, 1.1, 0], [Math.PI, 0, 0]);
  s.add(S(0.3, 14, 12), P, [0, 1.46, 0], [0, 0, 0], [1, 1.2, 1]);
  K.anim(s, 'sway', 0.07, 1.3);
};
BUILDERS.angel_wings = (K) => { // origin: the back anchor. Two small lavender wings, three rounded lobes each.
  const W = mat(0xd4c2ff, { roughness: 0.5 });
  for (const s of [-1, 1]) {
    K.add(S(1, 10, 8), W, [s * 0.42, 0.18, -0.02], [0, 0, -s * 0.45], [0.34, 0.52, 0.09]);
    K.add(S(1, 10, 8), W, [s * 0.58, -0.05, -0.04], [0, 0, -s * 0.75], [0.26, 0.4, 0.08]);
    K.add(S(1, 10, 8), W, [s * 0.62, -0.28, -0.05], [0, 0, -s * 0.9], [0.18, 0.3, 0.07]);
  }
};
// ---------- bat ----------
TEX.straw = { w: 16, h: 64, repeat: [1, 1], draw: stripes(10, '#ffffff', '#e0443a') };
TEX.waffle = { w: 64, h: 64, repeat: [3, 2], draw(c, w, h) { c.fillStyle = '#e8b062'; c.fillRect(0, 0, w, h); c.strokeStyle = '#b87a30'; c.lineWidth = 4; c.beginPath(); for (let i = -h; i < w + h; i += 16) { c.moveTo(i, 0); c.lineTo(i + h, h); c.moveTo(i, h); c.lineTo(i + h, 0); } c.stroke(); } };
// Stand-up collar shell: an open cylinder covering 270 degrees round the back, flaring outward at the top, back edge lifted.
function collarGeo() {
  const g = CY(0.66, 0.42, 0.55, 28, true, 0.25 * Math.PI, 1.5 * Math.PI);
  g.translate(0, 0.2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < 0.4) continue;
    const a = Math.PI - Math.abs(Math.atan2(p.getX(i), p.getZ(i)));
    p.setY(i, p.getY(i) + 0.3 * Math.cos(a / 1.5));
  }
  return g;
}

BUILDERS.top_hat = (K) => { // origin: centre of the underside of the brim
  const B = BLACK();
  K.add(LA([[0, 0], [0.48, 0], [0.52, 0.03], [0.48, 0.06], [0, 0.06]], 20), B);
  K.add(LA([[0, 0.05], [0.3, 0.05], [0.3, 0.52], [0.28, 0.585], [0.22, 0.6], [0, 0.6]], 18), B);
  K.add(CY(0.31, 0.31, 0.12, 18), mat(0xd8333f), [0, 0.17, 0]);
};
BUILDERS.goggles = (K) => { // origin: between the lenses, lens plane facing +z. The strap runs round the back of the head.
  const L = mat(0x7a4a2a, { roughness: 0.55 }), A = mat(0xffb23a, { roughness: 0.2 });
  for (const s of [-1, 1]) {
    K.add(TO(0.17, 0.045, Math.PI * 2, 16), L, [s * 0.24, 0, 0]);
    K.add(CY(0.16, 0.16, 0.04, 16), A, [s * 0.24, 0, 0], [HALF_PI, 0, 0]);
  }
  K.add(CA(0.03, 0.1, 6), L, [0, 0, 0], [0, 0, HALF_PI]);
  const strap = TO(0.73, 0.045, 5.08, 28); strap.rotateZ(-HALF_PI - 2.54); strap.rotateX(HALF_PI);
  K.add(strap, L, [0, 0, -0.6], [0, 0, 0], [1, 1.6, 1]);
};
BUILDERS.sunglasses = (K) => { // origin: between the eyes, facing +z
  const B = mat(0x14101c, { roughness: 0.15 });
  for (const s of [-1, 1]) {
    K.add(S(1, 14, 10), B, [s * 0.3, 0, 0], [0, 0, 0], [0.26, 0.2, 0.07]);
    K.add(S(1, 6, 4), WHITE(), [s * 0.39, 0.08, 0.065], [0, 0, 0], [0.06, 0.025, 0.01]);
    K.add(CA(0.025, 0.5, 6), B, [s * 0.55, 0.02, -0.25], [HALF_PI, 0, 0]);
  }
  K.add(CA(0.025, 0.1, 6), B, [0, 0.04, 0], [0, 0, HALF_PI]);
};
BUILDERS.vampire_collar = (K) => { // origin: neck ring centre. Black outside, red inside, open at the front.
  K.add(collarGeo(), mat(0x1f1a28, { roughness: 0.6 }));
  K.add(collarGeo(), mat(0xb3202e, { roughness: 0.6, side: THREE.BackSide }), [0, 0, 0], [0, 0, 0], [0.96, 0.99, 0.96]);
};
BUILDERS.flight_scarf = (K) => { // origin: neck ring centre. Cream knit ring, one long tail flowing to the +x side.
  const Kn = mat(0xffffff, { tex: 'knitCream' });
  K.add(TO(0.5, 0.15, Math.PI * 2, 24), Kn, [0, 0, 0], [HALF_PI, 0, 0]);
  K.add(S(0.17, 10, 8), Kn, [0.42, -0.02, 0.3]);
  K.add(sweep([[0.45, -0.05, 0.3], [0.7, -0.2, 0.25], [0.92, -0.1, 0.05], [1.12, -0.3, -0.15], [1.3, -0.22, -0.4]], [0.11, 0.11, 0.1, 0.08], 10, 18), Kn, [0, 0, 0], [0, 0, 0], [1, 0.45, 1]);
};
BUILDERS.tomato_juice = (K) => { // origin: glass centre (the grip). Red juice, bendy striped straw.
  K.add(LA([[0, -0.3], [0.14, -0.3], [0.17, -0.28], [0.2, 0.3]], 16), mat(0x1c2a33, { opacity: 0.22, roughness: 0.15 }));
  K.add(CY(0.18, 0.15, 0.5, 16), mat(0xa8101a, { roughness: 0.35, envMapIntensity: 0.35 }), [0, -0.03, 0]);
  K.add(sweep([[0.06, -0.2, 0], [0.07, 0.2, 0], [0.08, 0.5, 0], [0.17, 0.64, 0], [0.28, 0.66, 0]], [0.028, 0.028], 8, 16), mat(0xffffff, { tex: 'straw' }));
};
BUILDERS.flashlight = (K) => { // origin: handle centre, pointing +z. Yellow body, glowing pale lens.
  const Y = mat(0xffc83a, { roughness: 0.5 }), D = DARK();
  K.add(CA(0.1, 0.5, 10), Y, [0, 0, -0.05], [HALF_PI, 0, 0]);
  K.add(CY(0.18, 0.11, 0.22, 16), Y, [0, 0, 0.28], [HALF_PI, 0, 0]);
  K.add(TO(0.165, 0.025, Math.PI * 2, 16), D, [0, 0, 0.39]);
  K.add(CY(0.15, 0.15, 0.03, 16), mat(0xfff3b0, { roughness: 0.3, emissive: 0xfff0a0, ei: 1.4 }), [0, 0, 0.395], [HALF_PI, 0, 0]);
  K.add(TO(0.102, 0.02, Math.PI * 2, 14), D, [0, 0, -0.2]);
  K.add(S(0.04, 8, 6), D, [0, 0.105, 0.0], [0, 0, 0], [1, 0.6, 1.4]);
};
BUILDERS.ice_cream = (K) => { // origin: middle of the cone (the grip). Waffle cone, two pastel scoops, cherry.
  const P = mat(0xffa3c8, { roughness: 0.5 }), M = mat(0xa8f0d0, { roughness: 0.5 });
  K.add(CO(0.17, 0.55, 14), mat(0xffffff, { tex: 'waffle' }), [0, 0, 0], [Math.PI, 0, 0]);
  K.add(S(0.2, 14, 10), P, [0, 0.38, 0]);
  K.add(S(0.22, 14, 8), P, [0, 0.3, 0], [0, 0, 0], [1, 0.4, 1]);
  K.add(S(0.18, 14, 10), M, [0.01, 0.6, 0.01]);
  K.add(S(0.06, 8, 6), mat(0xd8333f, { roughness: 0.3 }), [0, 0.8, 0]);
};

// ---------- R22 kinds: six new props (mummy, cat, skeleton, zombie). Shapes and colours are first estimates ----------
BUILDERS.pith_helmet = (K) => { // origin: base centre. Khaki dome with a wide brim, darker band, brass vent knob.
  const Kh = mat(0xd9c08a, { roughness: 0.7 });
  K.add(LA([[0, 0], [0.5, 0], [0.56, 0.03], [0.5, 0.07], [0, 0.07]], 22), Kh);
  K.add(LA([[0, 0.05], [0.34, 0.05], [0.37, 0.16], [0.33, 0.3], [0.24, 0.42], [0.12, 0.48], [0, 0.5]], 20), Kh);
  K.add(CY(0.365, 0.365, 0.07, 20), mat(0x8a6a3a, { roughness: 0.7 }), [0, 0.13, 0]);
  K.add(S(0.04, 8, 6), GOLD(), [0, 0.51, 0]);
};
BUILDERS.pirate_hat = (K) => { // origin: base centre. Black tricorn: crown, three raised flaps, cream band and skull dot.
  const B = BLACK(), C = mat(0xf2ead6, { roughness: 0.5 });
  K.add(LA([[0, 0], [0.32, 0], [0.34, 0.1], [0.3, 0.3], [0.2, 0.38], [0, 0.4]], 18), B);
  K.add(S(1, 12, 8), B, [-0.3, 0.1, 0], [0, 0, -0.5], [0.36, 0.06, 0.3]);
  K.add(S(1, 12, 8), B, [0.3, 0.1, 0], [0, 0, 0.5], [0.36, 0.06, 0.3]);
  K.add(S(1, 12, 8), B, [0, 0.1, -0.3], [0.5, 0, 0], [0.3, 0.06, 0.36]);
  K.add(CY(0.335, 0.34, 0.04, 18), C, [0, 0.08, 0]);
  K.add(S(1, 8, 6), C, [0, 0.24, 0.32], [0, 0, 0], [0.06, 0.06, 0.02]);
};
BUILDERS.eyepatch = (K) => { // origin: patch centre, facing +z. Black oval with two short straps that curve back along the head surface.
  const B = BLACK();
  K.add(S(1, 14, 10), B, [0, 0, 0], [0, 0, 0], [0.2, 0.17, 0.05]);
  // The straps follow a head of about 0.62 units radius, centred 0.25 units to the side of the patch and 0.62 behind it (the item is
  // 0.8 of a head height at the skeleton). Each ends within about 0.6 units of the patch, so nothing sticks out into the air.
  K.add(sweep([[-0.17, 0.02, -0.01], [-0.28, 0.04, -0.18], [-0.375, 0.07, -0.33], [-0.42, 0.1, -0.46]], [0.02, 0.02], 6, 10), B); // towards the ear on the patch side
  K.add(sweep([[0.17, 0.03, 0.0], [0.31, 0.07, 0.06], [0.49, 0.11, 0.03], [0.62, 0.15, -0.04]], [0.02, 0.02], 6, 10), B); // across the brow
};
BUILDERS.chef_hat = (K) => { // origin: base centre. White band under five puffed lobes.
  const W = WHITE();
  K.add(CY(0.3, 0.27, 0.24, 20), W, [0, 0.12, 0]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    K.add(S(0.2, 12, 10), W, [Math.cos(a) * 0.2, 0.42, Math.sin(a) * 0.2]);
  }
  K.add(S(0.26, 14, 12), W, [0, 0.6, 0]);
};
BUILDERS.spatula = (K) => { // origin: the grip. Wooden handle along y, steel neck, flat slotted blade at the bottom.
  const St = mat(0xb7bcc6, { roughness: 0.35, metalness: 0.5 });
  K.add(CA(0.04, 0.55, 8), WOOD(), [0, 0.2, 0]);
  K.add(S(0.055, 8, 6), WOOD(), [0, 0.52, 0]);
  K.add(CA(0.016, 0.3, 6), St, [0, -0.3, 0]);
  K.add(S(1, 14, 10), St, [0, -0.62, 0], [0, 0, 0], [0.17, 0.22, 0.02]);
  for (const x of [-0.07, 0, 0.07]) K.add(CA(0.012, 0.12, 6), DARK(), [x, -0.62, 0.02]);
};
BUILDERS.fish = (K) => { // origin: the tail tip (held in the hand). The fish hangs head down, side-on to the viewer.
  const O = mat(0xff8a4c, { roughness: 0.4 }), F = mat(0xe5532d, { roughness: 0.45 }), Bl = mat(0xffc9a0, { roughness: 0.45 });
  K.add(CO(0.16, 0.25, 12), F, [0, 0.03, 0], [Math.PI, 0, 0], [1, 1, 0.15]); // tail fin, wide end up
  K.add(S(0.05, 8, 6), O, [0, -0.1, 0]);
  K.add(S(1, 14, 12), O, [0, -0.47, 0], [0, 0, 0], [0.2, 0.34, 0.09]);
  K.add(S(1, 12, 8), Bl, [0, -0.45, 0.03], [0, 0, 0], [0.12, 0.24, 0.07]);
  K.add(CO(0.09, 0.16, 8), F, [0, -0.4, -0.02], [0, 0, 0], [0.4, 1, 0.5]);
  K.add(S(0.05, 8, 6), WHITE(), [0.07, -0.64, 0.07]);
  K.add(S(0.025, 6, 4), BLACK(), [0.07, -0.64, 0.115]);
};

// ---------- FIT: first estimates, tuned from screenshots ----------
Object.assign(FIT.pumpkin, {
  crow: fit('hatBrim', [0.12, 0, 0.3], 0.28, [0, -0.3, 0]),
  star_charm: fit('hatTip', [0.31, -0.13, 0.05], 0.34), // hangs from the curled hat tip (viewer's right)
  monocle: fit('face', [-0.18, 0.02, 0.05], 0.34),
  neckerchief: fit('neckC', [0, -0.03, 0.02], 0.36),
  bowtie: fit('neck', [0, -0.04, 0.02], 0.26),
  broom: fit('handL', [-0.05, 0.14, 0.05], 0.4, [0, 0, 0.35]),
  wand: fit('handL', [0.025, -0.02, 0.09], 0.34, [0, 0, -0.08]), // gripped in the claw, star clear of the face, in front of the cape
  cane: fit('handL', [-0.02, 0, 0.05], 0.5, [0, 0, 0.08]),
  cape: fit('neckC', [0, 0, -0.02], 0.6),
});
Object.assign(FIT.ghost, {
  nightcap: fit('top', [0, -0.07, 0], 0.64, [-0.1, 0, 0]),
  halo: fit('top', [0, 0.07, 0], 0.52),
  party_hat: fit('top', [0.1, -0.05, 0], 0.6, [0, 0, -0.25]),
  bow: fit('top', [0.18, -0.06, 0.1], 0.4, [0, 0, -0.35]),
  hat_witch: fit('top', [0, -0.01, 0], 0.85),
  scarf: fit('neckC', [0, -0.045, 0], 0.29),
  bell_collar: fit('neckC', [0, -0.045, 0], 0.33),
  candle: fit('handL', [0, 0, 0.05], 0.34),
  balloon: fit('handL', [0, 0, 0.05], 0.45, [0, 0, -0.2]), // tilted away from the head
  angel_wings: fit('back', [0, 0.1, -0.05], 0.56),
  bowtie: fit('neck', [0, -0.03, 0.02], 0.2),
});
Object.assign(FIT.bat, {
  top_hat: fit('top', [0, -0.03, 0], 0.55),
  goggles: fit('face', [0, 0.2, 0.03], 0.55),
  sunglasses: fit('face', [0, -0.07, 0.03], 0.6),
  vampire_collar: fit('neckC', [0, -0.02, -0.04], 0.55),
  flight_scarf: fit('neckC', [0, 0, 0], 0.32),
  tomato_juice: fit('handL', [0.13, 0.15, 0.05], 0.35),
  flashlight: fit('handL', [0.13, 0.15, 0.08], 0.4, [0.3, 0.9, 0]), // turned to point to the viewer's right
  ice_cream: fit('handL', [0.12, 0.11, 0.05], 0.38),
  bowtie: fit('neck', [0, 0, 0.02], 0.24),
});

// R22 kinds. Rule for this first pass: every entry is copied from the same id's entry in the first kind of KINDS order that has it
// (head items of the mummy, skeleton and zombie from the ghost, the cat's from the bat); the six new props have fresh numbers.
// All of them are first estimates written without seeing the four models: Claude Code tunes them from screenshots (task 1j-15).
Object.assign(FIT.mummy, {
  pith_helmet: fit('top', [0, -0.04, 0], 0.7),
  nightcap: fit('top', [0, -0.07, 0], 0.64, [-0.1, 0, 0]),
  top_hat: fit('top', [0, -0.03, 0], 0.55),
  monocle: fit('face', [-0.18, 0.02, 0.05], 0.34),
  neckerchief: fit('neckC', [0, -0.03, 0.02], 0.36),
  scarf: fit('neckC', [0, -0.045, 0], 0.29),
  bowtie: fit('neck', [0, -0.04, 0.02], 0.26),
  flashlight: fit('handL', [0.02, 0.03, 0.08], 0.4, [0.3, 0.9, 0]),
  candle: fit('handL', [0, 0, 0.05], 0.34),
  wand: fit('handL', [0.025, -0.02, 0.09], 0.34, [0, 0, -0.08]), // same grip as the pumpkin: clear of the cape
  cape: fit('neckC', [0, 0, -0.02], 0.6),
});
Object.assign(FIT.cat, {
  hat_witch: fit('top', [0, -0.01, 0], 0.85),
  top_hat: fit('top', [0, -0.03, 0], 0.55),
  bow: fit('top', [0.18, -0.06, 0.1], 0.4, [0, 0, -0.35]),
  monocle: fit('face', [-0.18, 0.02, 0.05], 0.34),
  bell_collar: fit('neckC', [0, -0.045, 0], 0.33), // sits on the baked golden collar ring: tune
  bowtie: fit('neck', [0, -0.04, 0.02], 0.26),
  broom: fit('handL', [-0.05, 0.14, 0.05], 0.4, [0, 0, 0.35]),
  cane: fit('handL', [-0.02, 0, 0.05], 0.5, [0, 0, 0.08]),
  fish: fit('handL', [-0.045, -0.03, 0.06], 0.34, [0, 0, 0.15]), // held by the tail in the paw
  cape: fit('neckC', [0, 0, -0.02], 0.6), // the baked tail may poke through: tune
});
Object.assign(FIT.skeleton, {
  pirate_hat: fit('top', [0, -0.1, 0], 0.8),
  halo: fit('top', [0, 0.07, 0], 0.52),
  party_hat: fit('top', [0.1, -0.05, 0], 0.6, [0, 0, -0.25]),
  eyepatch: fit('face', [-0.15, 0.03, 0.02], 0.8),
  sunglasses: fit('face', [0, -0.07, 0.03], 0.6),
  bowtie: fit('neck', [0, -0.04, 0.02], 0.26),
  flight_scarf: fit('neckC', [0, 0, 0], 0.32),
  bell_collar: fit('neckC', [0, -0.045, 0], 0.33),
  ice_cream: fit('handL', [0, 0.04, 0.05], 0.38),
  tomato_juice: fit('handL', [0, 0.06, 0.05], 0.35),
  balloon: fit('handL', [0, 0, 0.05], 0.45, [0, 0, -0.2]),
  cape: fit('neckC', [0, 0, -0.02], 0.6),
  angel_wings: fit('back', [0, 0.1, -0.05], 0.56),
});
Object.assign(FIT.zombie, {
  chef_hat: fit('top', [0, -0.12, 0], 0.7),
  party_hat: fit('top', [0.1, -0.05, 0], 0.6, [0, 0, -0.25]),
  nightcap: fit('top', [0, -0.07, 0], 0.64, [-0.1, 0, 0]),
  goggles: fit('face', [0, 0.2, 0.03], 0.55),
  sunglasses: fit('face', [0, -0.07, 0.03], 0.6),
  neckerchief: fit('neckC', [0, -0.03, 0.02], 0.36),
  scarf: fit('neckC', [0, -0.045, 0], 0.29),
  bowtie: fit('neck', [0, -0.04, 0.02], 0.26),
  spatula: fit('handL', [0.0, 0.44, 0.13], 0.4, [0, 0, 2.9]), // in front of the raised hand, blade up
  flashlight: fit('handL', [-0.1, 0.28, 0.08], 0.4, [0.3, 0.9, 0]),
  balloon: fit('handL', [-0.05, 0.27, 0.05], 0.45, [0, 0, -0.2]),
});
