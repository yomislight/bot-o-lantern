// Bot-o-Lantern workshop: scene, preloaded characters, finishes, wardrobe, moods, lever, lightning, wake, dissect.
// Parts come from public/models/parts/<kind>.glb with nodes part_head, part_body, part_arm_L/R and empties
// socket_head, socket_hand_R. Only the kinds asked for (opts.kinds) are built at load; every other kind is fetched, built and
// compiled on demand by ensureKind(i) (R22.10). Once a kind is ready, nothing is created, compiled or
// recompiled in the render loop: an option change is a uniform write or a material reference swap.
//
// Themes: 'night' (landing page: dark bench, pumpkin-night lights) and 'lab' (build lab and embed: bright product studio).
// Render loop: one rAF loop that stops when the tab is hidden, or when nothing has moved or been touched for 2 s.
// Anything that changes the picture calls poke(), which restarts it. Add ?perf=1 to any page for the fps overlay.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { KINDS, STAGE, SLOTS, WARDROBE, EYE_COLORS, EYE_LEVELS, DEFAULT, sanitize, eyeColorOf, eyeLevelOf, eyeLevelGain, itemId } from './bots.js?v=9';
import { t } from './i18n.js?v=24';
import { fitFrame } from './companion-core.js?v=7';
import { createEmotion, POOL, ICONS } from './emotion.js?v=3';
import { buildItem, preloadItems, itemReady as glbReady, idleStep, hasIdle, FIT, ANCHOR_K } from './wardrobe.js?v=5';

const PART_URL = (k) => `models/parts/${k}.glb?v=1`;
const ITEM_URL = (id) => `models/acc/${id}.glb?v=2`; // GLB wardrobe items only (hat_witch); every other item is built in wardrobe.js
const IDLE_ITEMS_KEEP_RENDERING = false; // true: a worn balloon or halo keeps the render loop (and its idle motion) running; false: they move only while something else keeps the loop awake
// Selective bloom (three.js "selective bloom" pattern). Emissive things sit on layer BLOOM_LAYER. The bloom composer renders the
// scene with every other mesh swapped to one shared black material (so they still occlude) and non-bloom sprites hidden; bot shaders
// and hooked wardrobe materials (hookGain) output emissive only during that pass (uniform uEmitOnly). A ShaderPass then adds the result to the normal frame.
// Threshold is 0 because only emissive pixels are non-black. `gain` multiplies emissive terms (1 = same as snapshots).
// Tune on a real screen with ?bs=<strength> and ?bg=<gain>.
const BLOOM = { strength: 0.8, radius: 0.35, threshold: 0, gain: 1 };
const BLOOM_LAYER = 1;
const EYE_MODE = { pumpkin: 0, ghost: 1, bat: 0, mummy: 1, cat: 0, skeleton: 1, zombie: 1 }; // 0: bright texels glow, 1: dark texels glow. The last four are first estimates (design 22.5), tuned from screenshots
const ACCENT = 0xff7a1a;
const IDLE_MS = 2000; // stop rendering this long after the last input or animation
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;

// Finish variants. Every mesh gets all of them once at load; switching is a material reference swap.
// main/mix: own tint (gold, holo). glow: body glow in the eye colour. dim: darkens the base so the glow reads.
const FIN = [
  { cc: 1, ccr: 0.06, rough: 0.3, metal: 0, glow: 0, dim: 0 }, // jelly
  { cc: 0.12, ccr: 0.55, rough: 0.8, metal: 0, glow: 0, dim: 0 }, // vinyl
  // glow in the dark (R25.3.3, R25.8): a soft even green-cyan layer over the whole body, modulated by the paint's luminance so the face
  // and the painted detail stay readable under bloom; the tint towards mint-cream is light (mix 0.55) so the original colours show.
  // The emission does not depend on the lights (glowCol), so it carries the bot when it sleeps or the lab dims. Eyes stay brighter.
  { cc: 0.6, ccr: 0.2, rough: 0.5, metal: 0, glow: 0.3, dim: 0, main: '#dfffee', mix: 0.55, glowCol: '#39ffb4' },
  { cc: 0.35, ccr: 0.15, rough: 0.24, metal: 1, glow: 0, dim: 0, main: '#ffc247', mix: 0.97, gold: true }, // gold
  { cc: 1, ccr: 0.05, rough: 0.16, metal: 0.25, glow: 0, dim: 0, main: '#f1eeff', mix: 0.72, irid: true }, // holo
  // ghost (R25.3.2): the Ghost Vision look kept as a finish. A purple translucent shell, opaque at the rim (fresnel), a bright rim
  // light, eyes opaque and glowing. A transparent material is another program variant, compiled with the others in the warm-up.
  { cc: 1, ccr: 0.05, rough: 0.25, metal: 0, glow: 0, dim: 0, main: '#7b4fe0', mix: 0.8, ghost: true },
];

// Moods: [head pitch, head roll, bob height, bob speed, squash, eye glow x, idle sway]. Eased, so a change never snaps.
const MOOD = [
  [0, 0, 0.01, 2.1, 0.01, 1, 0.35], // idle
  [-0.07, 0.05, 0.03, 5.5, 0.03, 1.15, 0.5], // happy
  [0.06, 0.24, 0.005, 1.2, 0.006, 0.9, 0.12], // thinking
  [0.3, -0.06, 0.008, 0.9, 0.012, 0.35, 0], // sleepy
  [-0.2, 0, 0.02, 15, 0, 1.5, 0], // startled
];
const MOOD_ICON = [-1, 0, 1, 2, 3]; // atlas cell per mood: heart, dots, Zzz, bang
const ZZZ_FX = ICONS.indexOf('zzz'); // the emotion particle that looks like the sleepy mood icon

const THEMES = {
  night: {
    bench: 0x1c1230, benchRough: 0.55, benchMetal: 0.35, ring: 0x2a1500, ringE: 0.9, ringMetal: 0, leverBase: 0x2a1c44, leverMetal: 0.5,
    arm: 0xb9b3c8, knob: 0x3a1500, knobE: 0.9, coil: 0x2a1c44, coilMetal: 0.6, orb: 0x1a0f33, orbGlow: 0x7d3cff, orbE: 0.2, trim: 0x2a1500,
    bolt: 0xcdb8ff, additive: true, dim: 0.8, exposure: 1, sleepGlow: 0.12,
  },
  // The lab is a moonlit night (R25.9): a deep purple glossy floor, dark coil posts and lever base, the gold kept. Only the live lab scene
  // changes: the props are hidden in snapshots, thumbnails, avatars and embeds, so those keep their light stage-colour look.
  lab: {
    bench: 0x1d1233, benchRough: 0.3, benchMetal: 0.12, ring: 0xc99a3e, ringE: 0, ringMetal: 0.85, leverBase: 0x2a1c44, leverMetal: 0.4,
    arm: 0xc99a3e, knob: 0xff7a1a, knobE: 0.3, coil: 0x2a1c44, coilMetal: 0.5, orb: 0x1a0f33, orbGlow: 0x7b4fe0, orbE: 0.35, trim: 0xc99a3e,
    bolt: 0x7b4fe0, additive: false, dim: 0.45, exposure: 1.1, sleepGlow: 0.5,
  },
};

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
  const p = { head: get('part_head'), body: get('part_body'), armL: get('part_arm_L'), armR: get('part_arm_R') };
  const bb = (o) => (o ? new THREE.Box3().setFromObject(o) : null);
  const box = { head: bb(p.head), body: bb(p.body) };
  box.body ||= new THREE.Box3(new THREE.Vector3(-0.3, 0, -0.3), new THREE.Vector3(0.3, 0.5, 0.3));
  box.head ||= new THREE.Box3(new THREE.Vector3(-0.2, 0.5, -0.2), new THREE.Vector3(0.2, 0.9, 0.2));
  const pos = (n) => { const o = get(n); return o ? new THREE.Vector3().setFromMatrixPosition(o.matrixWorld) : null; };
  const b = box.body;
  const c = b.getCenter(new THREE.Vector3());
  // handL is the free hand (+x, the viewer's right; the character faces +z). null when the model has no such empty:
  // wardrobe anchors then fall back to the body bbox. On ghost and pumpkin the left arm is fused with the body, so it may be an estimate.
  const sock = { head: pos('socket_head') || new THREE.Vector3(c.x, b.max.y, c.z), handL: pos('socket_hand_L'), handR: pos('socket_hand_R') || new THREE.Vector3(b.max.x, c.y, c.z), back: pos('socket_back'), hat: pos('socket_hat') };
  return { kind, root, p, box, sock };
}

// Top surface of the head mesh itself (not its bounding box), found once at load with downward rays in the GLB frame.
// Rays start above the head on a small ring around the crown plus the centre. A centre hit far above the ring is a stem or a
// spike, not the dome, so it is ignored. Returns the highest dome hit, or null when nothing was hit.
function headSurfaceY(kd) {
  const head = kd.p.head;
  if (!head) return null;
  head.updateWorldMatrix(true, true);
  const hb = kd.box.head, hs = hb.getSize(new THREE.Vector3()), hc = hb.getCenter(new THREE.Vector3());
  const ray = new THREE.Raycaster();
  ray.far = hs.y * 1.6;
  const o = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
  const hit = (x, z) => {
    o.set(x, hb.max.y + hs.y * 0.3, z);
    ray.set(o, down);
    const h = ray.intersectObject(head, true)[0];
    return h ? h.point.y : null;
  };
  let ring = null;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const y = hit(hc.x + Math.cos(a) * hs.x * 0.22, hc.z + Math.sin(a) * hs.z * 0.22);
    if (y !== null && (ring === null || y > ring)) ring = y;
  }
  const mid = hit(hc.x, hc.z);
  if (ring === null) return mid;
  return mid !== null && mid - ring < hs.y * 0.06 ? Math.max(ring, mid) : ring;
}

// One loader pair for the life of the workshop: kinds can arrive later (ensureKind), so the Draco decoder stays up until dispose().
function makeLoader() {
  const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
  const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
  return { loader, draco };
}

// Loads and analyses one kind's GLB. onProgress(p), p in 0..1, only when the server sends a length. Rejects when the file is missing.
async function loadKind(loader, i, onProgress) {
  const g = await loader.loadAsync(PART_URL(KINDS[i]), (e) => { if (e && e.lengthComputable && e.total) onProgress?.(Math.min(1, e.loaded / e.total)); });
  return analyse(KINDS[i], g);
}

// The first batch (opts.kinds): loaded together with the GLB wardrobe items. A kind that fails is skipped; when none is left the
// default kind is tried, and only then does the workshop give up (the page shows its load error).
async function loadFirst(loader, want, onProgress) {
  const prog = want.map(() => 0);
  const tick = () => onProgress?.(prog.reduce((a, b) => a + b, 0) / want.length);
  const res = await Promise.all([...want.map(async (i, n) => {
    try { return await loadKind(loader, i, (p) => { prog[n] = p; tick(); }); }
    catch (err) { console.error('[workshop] could not load', KINDS[i], err); return null; }
    finally { prog[n] = 1; tick(); }
  }), preloadItems(loader, ITEM_URL)]); // a GLB item that fails to load stays absent: itemReady(id) is false
  let out = res.slice(0, want.length).filter(Boolean);
  if (!out.length && !want.includes(DEFAULT.kind)) {
    try { out = [await loadKind(loader, DEFAULT.kind)]; } catch (err) { console.error('[workshop] could not load', KINDS[DEFAULT.kind], err); }
  }
  if (!out.length) throw new Error('no character could be loaded');
  return out;
}

function toPhysical(src) {
  if (src.isMeshPhysicalMaterial || !src.isMeshStandardMaterial) return src.clone();
  const m = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(m, src);
  m.defines = { STANDARD: '', PHYSICAL: '' }; // Standard.copy resets defines
  return m;
}

// ---------- the workshop ----------
export async function createWorkshop(container, opts = {}) {
  const { onProgress, embed = false, interactive = true, stitchIntro = true, theme = 'night', rig: rigOn = false, idleSleep } = opts;
  const LAB = theme === 'lab';
  const T = THEMES[LAB ? 'lab' : 'night'];
  const qs = new URLSearchParams(location.search);
  const PERF = qs.get('perf') === '1';
  const BLOOM_ON = qs.get('perf') !== 'lite';
  if (qs.get('bs') && Number.isFinite(+qs.get('bs'))) BLOOM.strength = +qs.get('bs');
  if (qs.get('bg') && Number.isFinite(+qs.get('bg'))) BLOOM.gain = +qs.get('bg');
  const EMIT = { value: 0 }; // 1 only while the bloom pass renders: shaders output emissive light alone
  // R22.10: only the kinds asked for are loaded now (default: the default kind); every other kind loads on demand (ensureKind).
  const want = [...new Set(Array.isArray(opts.kinds) ? opts.kinds.filter((i) => Number.isInteger(i) && i >= 0 && i < KINDS.length) : [])];
  if (!want.length) want.push(DEFAULT.kind);
  const { loader, draco } = makeLoader();
  let kdata;
  try { kdata = await loadFirst(loader, want, (p) => onProgress?.(p * 0.7)); } catch (err) { draco.dispose(); throw err; }
  const GAIN = { value: BLOOM_ON ? BLOOM.gain : 1 }; // emissive multiplier shared by every hooked material (1 for snapshots)
  const rmq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => rmq.matches;
  const events = new EventTarget();
  const emit = (name, detail) => events.dispatchEvent(new CustomEvent(name, { detail }));

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = T.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = interactive ? 'none' : 'pan-y';
  const cv = renderer.domElement;

  // Post: render (HDR, MSAA) -> bloom -> output (tone mapping + sRGB). Built and compiled at load, never recreated.
  // Bloom composer (emissive only, no MSAA, half-res blur on mobile) feeds mixPass in the final composer:
  //   bloomComposer: RenderPass (swapped materials) -> UnrealBloomPass          (stays in its own render target)
  //   composer:      RenderPass (normal) -> mixPass (adds bloom) -> OutputPass  (tone mapping + sRGB)
  let composer = null, bloomComposer = null, bloomPass = null, deskPass = null;
  if (BLOOM_ON) {
    const small = matchMedia('(max-width: 900px)').matches;
    bloomComposer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType }));
    bloomComposer.renderToScreen = false;
    bloomPass = new UnrealBloomPass(new THREE.Vector2(2, 2), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
    if (opts.desk) {
      // Desktop pet (R28.8): the bloom works in CSS pixels, so the halo has the same size at device pixel ratio 1, 1.5 and 2 (it used to
      // shrink as the ratio grew). The radius is 0 (level weights 1, .8, .6, .4, .2) and the two coarsest levels (1/16 and 1/32 of the
      // size) get a black tint, so their wide, faint tail never reaches the canvas edge. Uniform and property writes only, once, at
      // creation: no new program.
      const setSize = bloomPass.setSize.bind(bloomPass);
      bloomPass.setSize = (w, h) => { const pr = renderer.getPixelRatio() || 1; setSize(Math.max(2, Math.round(w / pr)), Math.max(2, Math.round(h / pr))); };
      bloomPass.radius = 0;
      const tints = [bloomPass.bloomTintColors, bloomPass.compositeMaterial?.uniforms?.bloomTintColors?.value];
      tints.forEach((arr) => { if (Array.isArray(arr)) { arr[3]?.set(0, 0, 0); arr[4]?.set(0, 0, 0); } });
    } else if (small) { const setSize = bloomPass.setSize.bind(bloomPass); bloomPass.setSize = (w, h) => setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); }
    bloomComposer.addPass(new RenderPass(null, null)); // scene and camera are set below
    bloomComposer.addPass(bloomPass);
    const mixPass = new ShaderPass(new THREE.ShaderMaterial({
      uniforms: { baseTexture: { value: null }, bloomTexture: { value: bloomComposer.renderTarget2.texture }, uDesk: { value: opts.desk ? 1 : 0 }, uKnee: { value: new THREE.Vector2(Number(opts.desk?.knee?.[0]) || 0.02, Number(opts.desk?.knee?.[1]) || 0.12) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // the canvas is transparent, so a halo over empty pixels must also raise alpha (premultiplied). Desktop pet (uDesk 1, R28.8): a soft knee
      // in linear light first scales the bloom by smoothstep(knee.x, knee.y, its brightest channel), so a faint tail becomes exactly 0 here,
      // whatever the canvas size (the maths of deskKnee() in companion-core.js). uDesk 0 leaves the bloom as it was.
      fragmentShader: 'uniform sampler2D baseTexture; uniform sampler2D bloomTexture; uniform float uDesk; uniform vec2 uKnee; varying vec2 vUv; void main(){ vec4 b = texture2D(baseTexture, vUv); vec3 g = max(texture2D(bloomTexture, vUv).rgb, 0.0); g *= mix(1.0, smoothstep(uKnee.x, uKnee.y, max(g.r, max(g.g, g.b))), uDesk); gl_FragColor = vec4(b.rgb + g, max(b.a, min(1.0, max(g.r, max(g.g, g.b))))); }',
    }), 'baseTexture');
    const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: small ? 2 : 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(null, null));
    composer.addPass(mixPass);
    composer.addPass(new OutputPass());
    // Desktop pet only (opts.desk = { feather, cut, knee }, R28.1 and R28.8; the same numbers and maths as deskMask() and deskKnee() in
    // companion-core.js): the desktop
    // shows the canvas through its alpha, premultiplied. After tone mapping and sRGB the bloom's wide tail has RGB above its alpha, which
    // adds light to the desktop all over the canvas and cuts off at its edges as a pale box. This last pass makes alpha at least the
    // brightest channel, sets everything under the cut-off to exactly 0 and feathers the canvas edge, so the halo ends well inside.
    if (opts.desk) {
      deskPass = new ShaderPass(new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uFeather: { value: Number(opts.desk.feather) || 16 }, uCut: { value: Number(opts.desk.cut) || 0.02 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform sampler2D tDiffuse; uniform vec2 uSize; uniform float uFeather, uCut; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); float m = max(c.a, max(c.r, max(c.g, c.b))); vec2 px = min(vUv, 1.0 - vUv) * uSize; float edge = uSize.x < 2.0 ? 1.0 : smoothstep(0.0, uFeather, min(px.x, px.y)); float keep = edge * smoothstep(uCut, uCut * 2.5, m); gl_FragColor = vec4(c.rgb * keep, m * keep); }',
      }));
      composer.addPass(deskPass);
    }
  }
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  if (composer) { [composer, bloomComposer].forEach((c) => { c.passes[0].scene = scene; c.passes[0].camera = camera; }); }
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = LAB ? 1 : 0.7;

  // Lights: one shadow caster (the key, 1024 map). Everything else is cheap and never changes in count.
  const key = new THREE.DirectionalLight(LAB ? 0xfff4e6 : 0xfff0e0, 2.8);
  key.position.set(2.2, 3.4, 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 10 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0004;
  key.shadow.radius = 4;
  const rim = new THREE.DirectionalLight(0x7d3cff, 1.6);
  rim.position.set(-3, 2.4, -3);
  const hemi = new THREE.HemisphereLight(LAB ? 0xffffff : 0xfff6ea, LAB ? 0xe6d9f2 : 0x4a3b5e, 1.1);
  const fill = new THREE.DirectionalLight(LAB ? 0xeaf0ff : 0xf4f6ff, 1.2);
  fill.position.set(-3, 1.6, 3.5);
  const lamp = new THREE.PointLight(0xffc890, 3, 7, 2);
  lamp.position.set(0, 2.3, 1.4);
  // pink and mint rim lights from low behind the bot (jelly rig). Low and grazing, so the bench top catches almost none.
  const pink = new THREE.DirectionalLight(LAB ? 0xff8fc4 : 0xff7ac8, 0);
  pink.position.set(-3.2, 1.1, -2.4);
  const mint = new THREE.DirectionalLight(LAB ? 0x8fffd2 : 0x7affc8, 0);
  mint.position.set(3.2, 1.3, -2.6);
  scene.add(key, rim, fill, hemi, lamp, pink, mint);
  // lab level multipliers: the landing page switches the lights on one by one. 1 everywhere else.
  const L = { key: 1, rim: 1, hemi: 1, fill: 1, lamp: 1, env: 1, coil: 1, ring: 1 };
  const raw = LAB
    ? { key: 3, rim: 0, hemi: 1, fill: 1.5, lamp: 0, env: 1, pink: 1.5, mint: 1.3 }
    : { key: rigOn ? 3.6 : 2.8, rim: 1.6, hemi: 1.1, fill: 1.2, lamp: 3, env: 0.7, pink: rigOn ? 1.9 : 0, mint: rigOn ? 1.5 : 0 };
  const base = {
    get key() { return raw.key * L.key; }, get rim() { return raw.rim * L.rim; }, get hemi() { return raw.hemi * L.hemi; },
    get fill() { return raw.fill * L.fill; }, get lamp() { return raw.lamp * L.lamp; }, get env() { return raw.env * L.env; },
    get pink() { return raw.pink * L.rim; }, get mint() { return raw.mint * L.rim; },
  };

  // ---------- props: bench, lever, coils (porcelain and brass in the lab, dark metal at night) ----------
  const benchMat = new THREE.MeshStandardMaterial({ color: T.bench, roughness: T.benchRough, metalness: T.benchMetal });
  const bench = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.8, 0.12, 72), benchMat);
  bench.position.y = -0.06;
  bench.receiveShadow = true;
  const ringMat = new THREE.MeshStandardMaterial({ color: T.ring, emissive: ACCENT, emissiveIntensity: T.ringE, roughness: 0.4, metalness: T.ringMetal });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.012, 8, 120), ringMat);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.002;
  scene.add(bench, ring);
  // soft contact shadow under the bot (lab only): black, because the floor is a night purple now
  const blobTex = canvasTex(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(0.55, 'rgba(0,0,0,.2)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.004; blob.visible = LAB;
  scene.add(blob);
  // the kind's stage colour as a pool of light on the floor, with a faint ring near its edge (lab only, R25.9). Additive, so it only
  // adds light to the dark floor. Created here, at load, so the load warm-up compiles it. It is one of the props: hidden in embeds,
  // by setStage(false) and in snapshots. switchRig sets its colour from STAGE[kind].
  let pool = null;
  if (LAB) {
    const poolTex = canvasTex(256, 256, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(255,255,255,.24)'); g.addColorStop(0.8, 'rgba(255,255,255,.1)');
      g.addColorStop(0.9, 'rgba(255,255,255,.3)'); g.addColorStop(0.96, 'rgba(255,255,255,.08)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    pool = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.7), new THREE.MeshBasicMaterial({ map: poolTex, color: new THREE.Color(STAGE[DEFAULT.kind]), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.003;
    pool.raycast = () => {};
    scene.add(pool);
  }

  const lever = new THREE.Group();
  const leverBase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.18), new THREE.MeshStandardMaterial({ color: T.leverBase, roughness: 0.45, metalness: T.leverMetal }));
  leverBase.position.y = 0.035; leverBase.castShadow = true;
  const leverPivot = new THREE.Group();
  leverPivot.position.y = 0.075;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.36, 12), new THREE.MeshStandardMaterial({ color: T.arm, roughness: 0.3, metalness: 0.9 }));
  arm.position.y = 0.18; arm.castShadow = true;
  const knobMat = new THREE.MeshStandardMaterial({ color: T.knob, emissive: ACCENT, emissiveIntensity: T.knobE, roughness: 0.35 });
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 16), knobMat);
  knob.position.y = 0.37;
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  hit.position.y = 0.3;
  leverPivot.add(arm, knob, hit);
  lever.add(leverBase, leverPivot);
  scene.add(lever);
  const leverHits = [hit, knob];

  const coilMat = new THREE.MeshStandardMaterial({ color: T.coil, roughness: 0.4, metalness: T.coilMetal });
  const trimMat = new THREE.MeshStandardMaterial({ color: T.trim, roughness: 0.35, metalness: LAB ? 0.85 : 0, emissive: ACCENT, emissiveIntensity: LAB ? 0 : T.ringE });
  const coils = [0, 1].map(() => {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.8, 16), coilMat);
    stem.position.y = 0.4; stem.castShadow = true;
    const orbMat = new THREE.MeshStandardMaterial({ color: T.orb, emissive: T.orbGlow, emissiveIntensity: T.orbE, roughness: 0.3 });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 16), orbMat);
    orb.position.y = 0.88;
    g.add(stem, orb);
    for (let i = 0; i < 3; i++) {
      const tr = new THREE.Mesh(new THREE.TorusGeometry(0.075 + i * 0.008, 0.01, 6, 24), trimMat);
      tr.rotation.x = Math.PI / 2; tr.position.y = 0.2 + i * 0.18;
      g.add(tr);
    }
    scene.add(g);
    return { g, orbMat, top: new THREE.Vector3() };
  });
  const props = [bench, ring, lever, ...coils.map((c) => c.g), ...(pool ? [pool] : [])];
  if (embed) props.forEach((o) => { o.visible = false; });

  // ---------- lightning (preallocated; the loop only rewrites vertex data) ----------
  const boltMat = new THREE.LineBasicMaterial({ color: T.bolt, transparent: true, opacity: 0, blending: T.additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false, depthWrite: false });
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
  flashSprite.visible = false;
  scene.add(flashSprite);
  if (BLOOM_ON) { boltMat.color.multiplyScalar(2); flashSprite.material.color.setScalar(2); } // a little HDR, so the strike blooms hard
  // magic sparkle (desktop pet Trick, ws.sparkle()): a burst of small star glints that pop around the bot for 0.8 s. The sprites, their
  // materials and the star texture are made here, once, with the same SpriteMaterial settings as the flash sprite (same program), and a
  // burst only rewrites numbers: no allocation, no new program. Their colours are warm gold and the current eye colour.
  const SPARK_N = 12, SPARK_S = 0.8, SPARK_LIFE = 0.5; // glints, seconds in all, seconds per glint
  const starTex = canvasTex(128, 128, (c, w, h) => { // a crisp four-point sparkle: thin cross spikes, a small soft core, short diagonal spikes
    const m = w / 2;
    c.clearRect(0, 0, w, h);
    const g = c.createRadialGradient(m, m, 0, m, m, m * 0.3);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const spikes = () => { // concave sides: the control points sit near the centre, so each arm is a thin needle
      c.beginPath();
      c.moveTo(m, 1); c.quadraticCurveTo(m + 9, m - 9, w - 1, m); c.quadraticCurveTo(m + 9, m + 9, m, h - 1);
      c.quadraticCurveTo(m - 9, m + 9, 1, m); c.quadraticCurveTo(m - 9, m - 9, m, 1); c.fill();
    };
    c.fillStyle = '#fff'; spikes();
    c.save(); c.translate(m, m); c.rotate(Math.PI / 4); c.scale(0.4, 0.4); c.translate(-m, -m); c.globalAlpha = 0.8; spikes(); c.restore();
  });
  const sparks = Array.from({ length: SPARK_N }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false }));
    s.visible = false; s.renderOrder = 12; s.raycast = () => {};
    scene.add(s);
    return s;
  });
  const spA = new Float32Array(SPARK_N), spR = new Float32Array(SPARK_N), spD = new Float32Array(SPARK_N), spZ = new Float32Array(SPARK_N), spP = new Float32Array(SPARK_N);
  const SPARK_GOLD = new THREE.Color(0xffc247);
  const _d = new THREE.Vector3();
  const SKY = new THREE.Vector3(0.2, 3.2, -0.2);
  function jag(line, a, b, amp) {
    const arr = line.geometry.attributes.position.array;
    _d.subVectors(b, a);
    for (let i = 0; i < SEG; i++) {
      const k = i / (SEG - 1), j = i === 0 || i === SEG - 1 ? 0 : amp;
      arr[i * 3] = a.x + _d.x * k + (Math.random() - 0.5) * j;
      arr[i * 3 + 1] = a.y + _d.y * k + (Math.random() - 0.5) * j * 0.6;
      arr[i * 3 + 2] = a.z + _d.z * k + (Math.random() - 0.5) * j;
    }
    line.geometry.attributes.position.needsUpdate = true;
  }

  // seam ring for the stitch animation: one mesh, reused
  const seamTex = canvasTex(256, 16, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.fillStyle = '#fff';
    for (let x = 0; x < w; x += 32) c.fillRect(x, 3, 18, h - 6);
  });
  seamTex.wrapS = THREE.RepeatWrapping; seamTex.repeat.set(3, 1);
  const seam = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 8, 64), new THREE.MeshBasicMaterial({ map: seamTex, color: ACCENT, transparent: true, opacity: 0, blending: T.additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, toneMapped: false }));
  seam.rotation.x = Math.PI / 2; seam.visible = false;
  scene.add(seam);
  const seamS = { on: false, born: 0, ms: 500, radius: 0.3 };

  // mood icon: one sprite, one atlas (heart, dots, Zzz, bang)
  const iconTex = canvasTex(512, 128, (c) => {
    const cell = (i, draw) => {
      c.save(); c.translate(i * 128 + 64, 64);
      c.beginPath(); c.arc(0, 0, 54, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
      c.lineWidth = 3; c.strokeStyle = '#1E1630'; c.stroke();
      draw(); c.restore();
    };
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#1E1630';
    cell(0, () => { c.fillStyle = '#FF7EB6'; c.beginPath(); c.moveTo(0, 22); c.bezierCurveTo(-40, -6, -22, -34, 0, -14); c.bezierCurveTo(22, -34, 40, -6, 0, 22); c.fill(); });
    cell(1, () => { c.fillStyle = '#1E1630'; [-24, 0, 24].forEach((x) => { c.beginPath(); c.arc(x, 4, 7, 0, Math.PI * 2); c.fill(); }); });
    cell(2, () => { c.fillStyle = '#7B4FE0'; c.font = '700 40px Archivo, system-ui, sans-serif'; c.fillText('Zzz', 0, 3); });
    cell(3, () => { c.fillStyle = '#FF7A1A'; c.font = '800 70px Archivo, system-ui, sans-serif'; c.fillText('!', 0, 4); });
  });
  iconTex.repeat.set(0.25, 1);
  const iconSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  iconSprite.visible = false; iconSprite.raycast = () => {};
  scene.add(iconSprite);

  // ---------- emotion: pure state machine (emotion.js) + a pool of sprites that show its icons ----------
  // Icons are 128 px canvas textures, one per ICONS entry. The 12 pool sprites only swap `map` and write position, scale and
  // opacity, so they share the program of iconSprite (no new shader, programs +0). Nothing is created after load.
  const drawIcon = [
    (c) => { c.fillStyle = '#FF7EB6'; c.beginPath(); c.moveTo(0, 24); c.bezierCurveTo(-42, -6, -24, -36, 0, -14); c.bezierCurveTo(24, -36, 42, -6, 0, 24); c.fill(); }, // heart
    (c) => { // wrapped candy
      c.fillStyle = '#7B4FE0'; c.beginPath(); c.moveTo(-14, 0); c.lineTo(-38, -16); c.lineTo(-38, 16); c.closePath(); c.moveTo(14, 0); c.lineTo(38, -16); c.lineTo(38, 16); c.closePath(); c.fill();
      c.fillStyle = '#FF7A1A'; c.beginPath(); c.ellipse(0, 0, 22, 16, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(-8, -14); c.lineTo(-2, 14); c.moveTo(6, -15); c.lineTo(12, 12); c.stroke();
    },
    (c) => { c.fillStyle = '#1E1630'; [-24, 0, 24].forEach((x) => { c.beginPath(); c.arc(x, 4, 7, 0, Math.PI * 2); c.fill(); }); }, // ...
    (c) => { c.fillStyle = '#7B4FE0'; c.font = '800 70px Archivo, system-ui, sans-serif'; c.fillText('?', 0, 4); }, // ?
    (c) => { // rain cloud
      c.fillStyle = '#8A93B8'; c.beginPath(); c.arc(-16, -4, 15, 0, Math.PI * 2); c.arc(4, -14, 19, 0, Math.PI * 2); c.arc(22, -2, 14, 0, Math.PI * 2); c.rect(-16, -4, 38, 14); c.fill();
      c.strokeStyle = '#4FA3FF'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); [-14, 2, 18].forEach((x) => { c.moveTo(x, 18); c.lineTo(x - 4, 30); }); c.stroke();
    },
    (c) => { c.fillStyle = '#7B4FE0'; c.font = '700 40px Archivo, system-ui, sans-serif'; c.fillText('Zzz', 0, 3); }, // Zzz
    (c) => { c.fillStyle = '#9B7BE8'; [[-16, 8, 17], [8, 6, 20], [2, -14, 16], [-20, -8, 12]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }); }, // purple smoke
    (c) => { c.fillStyle = '#F2C230'; c.beginPath(); c.moveTo(8, -34); c.lineTo(-18, 6); c.lineTo(-2, 6); c.lineTo(-10, 34); c.lineTo(20, -8); c.lineTo(3, -8); c.closePath(); c.fill(); }, // bolt
  ];
  const fxTex = ICONS.map((_, i) => canvasTex(128, 128, (c) => {
    c.save(); c.translate(64, 64);
    c.beginPath(); c.arc(0, 0, 58, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
    c.lineWidth = 3; c.strokeStyle = '#1E1630'; c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    drawIcon[i](c);
    c.restore();
  }));
  const fxSprites = Array.from({ length: POOL }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fxTex[0], transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    s.visible = false; s.raycast = () => {}; s.userData.k = -1;
    scene.add(s);
    return s;
  });
  const emo = createEmotion({ idleSleep });
  const emoPose = emo.pose, emoFx = emo.fx;
  const eyeBase = new THREE.Color(), _emoCol = new THREE.Color();
  let emoTintOn = false, idleTimer = 0;
  const nowS = () => performance.now() * 0.001;
  emo.touch(nowS());

  // ---------- characters: the first kinds are built now, later ones when they arrive (ensureKind); a rig is only shown or hidden afterwards ----------
  const bot = new THREE.Group();
  scene.add(bot);
  const shared = { uEye: { value: new THREE.Color(EYE_COLORS[0]) }, uGlow: { value: T.sleepGlow }, uEyeA: { value: 1 }, uEyeE: { value: 1 } }; // uEyeA / uEyeE: the intensity level's share in the eye albedo and emission (eyeLevelGain), 1 at the normal level
  const envGold = (() => {
    const s = new THREE.Scene();
    s.background = new THREE.Color(0x1a0d02);
    const mk = (w, h, pos, hex, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 1, 0); s.add(m); };
    mk(8, 4, [0, 6, 4], '#ffd9a0', 6); mk(6, 6, [-6, 2, 2], '#ff9a3a', 3); mk(6, 6, [6, 2, -2], '#ffe9c0', 4); mk(10, 2, [0, 0.5, -7], '#ff7a1a', 2);
    return pmrem.fromScene(s, 0.03).texture;
  })();

  // Tint: eye glow (and the gold / holo tint) written into the standard shader. Textures stay, so detail is kept.
  // All five finishes of a mesh share one program (customProgramCacheKey), differing only in uniforms and material flags.
  // Eye mask: mode 0 meshes glow where the texel is near white (lum > 0.9, linear). The pumpkin's painted eyes are saturated yellow,
  // whose linear luminance is only about 0.75 to 0.85, so the luminance test alone misses most of them: with the lights off (landing
  // hero) nothing lit them. uYel (pumpkin head only) adds a second test, "yellow-ness" = min(r, g) - b - |r - g|, measured on the
  // linear texels of pumpkin.glb texture 0: eyes about 0.35 to 0.39, lime dots about 0.28 or lower, orange skin negative (about -0.76).
  // The ramp is smoothstep(0.26, 0.32). Same program text for every mesh, only the uniform differs.
  function makeVariants(src, bbox, eyes, mode, yellow, band) {
    const baseM = toPhysical(src);
    const bmin = { value: bbox.min.clone() }, bmax = { value: bbox.max.clone() };
    const useEye = { value: eyes ? 1 : 0 }, modeU = { value: mode }, yelU = { value: yellow ? 1 : 0 };
    const bandU = { value: new THREE.Vector2(band ? band[0] : 0.3, band ? band[1] : 0.55) }; // mode 1: the head height range of the eyes (R25.2.1)
    return FIN.map((F, i) => {
      const m = i === 0 ? baseM : baseM.clone();
      m.clearcoat = F.cc; m.clearcoatRoughness = F.ccr; m.roughness = F.rough; m.metalness = F.metal;
      m.envMap = F.gold ? envGold : null; m.envMapIntensity = F.gold ? 1.6 : 1;
      m.iridescence = F.irid ? 1 : 0; m.iridescenceIOR = 1.6; m.iridescenceThicknessRange = [180, 760];
      m.transparent = !!F.ghost; m.depthWrite = !F.ghost; // the ghost shell is translucent (design 25.2)
      const own = !!F.main;
      const u = {
        uMain: { value: new THREE.Color(own ? F.main : '#ffffff') }, // glow, gold, holo and ghost tint; jelly and vinyl show the original texture (uMix 0)
        uMix: { value: own ? F.mix : 0 },
        uEye: shared.uEye, uGlow: shared.uGlow, uEyeA: shared.uEyeA, uEyeE: shared.uEyeE, uBloomGain: GAIN, uEmitOnly: EMIT,
        uBodyGlow: { value: F.glow }, uDim: { value: F.dim },
        uGlowCol: { value: new THREE.Color(F.glowCol || '#000000') },
        uGhost: { value: F.ghost ? 1 : 0 }, uGhostCol: { value: new THREE.Color('#9a78ff') },
        uBoxMin: bmin, uBoxMax: bmax, uUseEye: useEye, uMode: modeU, uYel: yelU, uEyeBand: bandU,
      };
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;\nuniform vec3 uMain, uEye, uBoxMin, uBoxMax, uGlowCol, uGhostCol;\nuniform vec2 uEyeBand;\nuniform float uMix, uGlow, uEyeA, uEyeE, uUseEye, uMode, uBodyGlow, uDim, uBloomGain, uEmitOnly, uYel, uGhost;')
          .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 nP = (vObjPos - uBoxMin) / max(uBoxMax - uBoxMin, vec3(1e-4));
          float faceF = smoothstep(0.5, 0.62, nP.z);
          float region = faceF * smoothstep(0.25, 0.4, nP.y) * (1.0 - smoothstep(0.78, 0.92, nP.y));
          float band = faceF * smoothstep(uEyeBand.x - 0.04, uEyeBand.x, nP.y) * (1.0 - smoothstep(uEyeBand.y, uEyeBand.y + 0.04, nP.y));
          float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          float bright = max(smoothstep(0.9, 0.96, lum), uYel * smoothstep(0.26, 0.32, min(diffuseColor.r, diffuseColor.g) - diffuseColor.b - abs(diffuseColor.r - diffuseColor.g)));
          float dark = 1.0 - smoothstep(0.1, 0.26, lum);
          float eyeMask = mix(region * bright, band * dark, uMode) * uUseEye;
          float eyeCore = (1.0 - uMode) * smoothstep(0.985, 1.0, lum) * 0.45;
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(uEye, vec3(1.0), eyeCore) * uEyeA, eyeMask);
          diffuseColor.rgb = mix(diffuseColor.rgb, uMain * (0.3 + 1.1 * lum), uMix * (1.0 - eyeMask));
          diffuseColor.rgb *= 1.0 - uDim * (1.0 - eyeMask);`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float ndv = clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
          float rimF = pow(1.0 - ndv, 3.0);
          float fres = pow(1.0 - ndv, 2.2);
          vec3 eyeCol = max(mix(vec3(dot(uEye, vec3(0.3333))), uEye, 1.3), vec3(0.0));
          totalEmissiveRadiance += eyeCol * (uBloomGain * uEyeE * (eyeMask * uGlow * 0.5 + rimF * uMode * uUseEye * uGlow * 0.3));
          totalEmissiveRadiance += uGlowCol * (uBodyGlow * (0.25 + 0.75 * lum)) * (1.0 - eyeMask);
          totalEmissiveRadiance += uGhostCol * (uGhost * (0.35 + 1.4 * fres) * 0.8) * (1.0 - eyeMask);
          diffuseColor.a = mix(diffuseColor.a, mix(0.2 + 0.8 * fres, 1.0, eyeMask), uGhost);`)
          .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, totalEmissiveRadiance, uEmitOnly);\n#include <opaque_fragment>');
      };
      m.customProgramCacheKey = () => 'bol-tint';
      return m;
    });
  }

  // Ghost Vision material: one fresnel shell shared by every mesh while the effect is on.
  const ghostMat = new THREE.ShaderMaterial({
    uniforms: { uOp: { value: 0 }, uCol: { value: new THREE.Color(0x7b4fe0) } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uOp; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2); gl_FragColor = vec4(uCol * (0.35 + 1.4 * f), uOp * (0.18 + 0.82 * f)); }',
    transparent: true, depthWrite: false, blending: LAB ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  const orbGeo = new THREE.SphereGeometry(1, 20, 14);

  // Every wardrobe material (wardrobe.js) and the GLB hat gets the same emissive gain as the bot shader, so bloom sees it.
  function hookGain(m) {
    if (!m || !m.isMeshStandardMaterial || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uBloomGain = GAIN; sh.uniforms.uEmitOnly = EMIT;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uBloomGain, uEmitOnly;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= uBloomGain;')
        .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, totalEmissiveRadiance, uEmitOnly);\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'bol-gain';
  }

  const rigs = []; // the built rigs only (dense, in load order); every loop over them stays valid while kinds arrive later
  const rigAt = KINDS.map(() => null); // rig by kind index, null until that kind is built
  const kstate = KINDS.map(() => ({ s: 'idle', p: 0, promise: null })); // 'idle' | 'loading' | 'ready' | 'failed'
  let pending = null; // { rec, opts }: the latest recipe asked for a kind that is not ready yet (the last request wins)
  const V3 = () => new THREE.Vector3();
  const tr = (v) => new THREE.Matrix4().makeTranslation(v.x, v.y, v.z);

  function makeSlot(rig) {
    // outer = dissect offset, anim = stitch / head pose around the pivot, inner = pivot shift, wrap = the GLB frame
    const outer = new THREE.Group(), anim = new THREE.Group(), inner = new THREE.Group(), wrap = new THREE.Group();
    wrap.matrixAutoUpdate = false;
    inner.add(wrap); anim.add(inner); outer.add(anim); rig.group.add(outer);
    return { outer, anim, inner, wrap, pivot: V3(), has: false, tw: false, sd: 1, dir: V3(), center: V3(), size: V3() };
  }

  // nodes -> clones carrying their original world pose inside the GLB frame
  function cloneNode(node, wrap, rig, eyes, mode) {
    const c = node.clone(true);
    node.matrixWorld.decompose(c.position, c.quaternion, c.scale);
    // a donor node may contain other parts: keep only its own geometry
    const nested = [];
    const own = node.name.replace(/\.\d+$/, '');
    c.traverse((o) => {
      if (o === c || !/^(part_|socket_)/.test(o.name)) return;
      if (o.name.startsWith(own) && !/^socket_/.test(o.name)) return;
      nested.push(o);
    });
    nested.forEach((o) => o.removeFromParent());
    const meshes = [];
    c.traverse((o) => { if (o.isMesh) meshes.push(o); });
    meshes.forEach((o) => {
      o.castShadow = true; o.receiveShadow = true;
      o.geometry.boundingBox || o.geometry.computeBoundingBox();
      const multi = Array.isArray(o.material);
      const fy = ANCHOR_K.faceY[rig.kind] ?? 0.42; // the eyes sit about here, as a fraction of the head's height (also used to place glasses)
      const sets = (multi ? o.material : [o.material]).map((m) => makeVariants(m, o.geometry.boundingBox, eyes, mode, eyes && rig.kind === 'pumpkin', [fy - 0.14, fy + 0.14]));
      o.userData.byFinish = FIN.map((_, f) => (multi ? sets.map((s) => s[f]) : sets[0][f]));
      o.material = o.userData.byFinish[0];
      rig.meshes.push(o);
    });
    wrap.add(c);
  }

  function mountSlot(rig, slot, nodes, T4, pivot, eyes, mode) {
    slot.wrap.matrix.copy(T4);
    slot.wrap.matrixWorldNeedsUpdate = true;
    nodes.forEach((n) => n && cloneNode(n, slot.wrap, rig, eyes, mode));
    slot.pivot.copy(pivot);
    slot.inner.position.copy(pivot).negate();
    slot.anim.position.copy(pivot);
    slot.has = nodes.some(Boolean);
  }

  // ----- wardrobe: every item of the kind is built once (hidden) and parented to the head or body wrap, so emotions and dissect
  // carry it. Shapes live in wardrobe.js; where each item goes is FIT[kind][id] (anchor + fractions of the anchor part's height). -----
  const warnedSock = new Set();
  function anchorsOf(kd) {
    const hb = kd.box.head, bb = kd.box.body, sk = kd.sock, K = ANCHOR_K;
    const hs = hb.getSize(V3()), hc = hb.getCenter(V3()), bs = bb.getSize(V3()), bc = bb.getCenter(V3());
    const noSock = (n) => { if (!warnedSock.has(kd.kind + n)) { warnedSock.add(kd.kind + n); console.warn(`[wardrobe] ${kd.kind}: no ${n} in the model, using a bounding-box estimate`); } };
    const A = (x, y, z, h) => ({ p: new THREE.Vector3(x, y, z), h });
    const sy = headSurfaceY(kd); // real top surface of the head mesh; the bbox top is only the fallback
    const handL = sk.handL || (noSock('socket_hand_L'), new THREE.Vector3(bb.max.x, bc.y, bc.z));
    const back = sk.back || (noSock('socket_back'), new THREE.Vector3(bc.x, bb.min.y + bs.y * 0.62, bb.min.z + bs.z * 0.12));
    return {
      top: sk.hat ? A(sk.hat.x, sk.hat.y, sk.hat.z, hs.y) : A(hc.x, (sy ?? hb.max.y) - hs.y * K.topSink, hc.z, hs.y),
      hatTip: A(hc.x, hb.min.y + hs.y * K.hatTipY, hc.z, hs.y),
      hatBrim: A(hc.x, hb.min.y + hs.y * K.hatBrimY, hc.z, hs.y),
      face: A(hc.x, hb.min.y + hs.y * (K.faceY[kd.kind] ?? 0.42), hb.max.z, hs.y),
      neckC: A(sk.head.x, sk.head.y, sk.head.z, bs.y),
      neck: A(sk.head.x, sk.head.y, sk.head.z + bs.z * K.neckFront, bs.y),
      handL: A(handL.x, handL.y, handL.z, bs.y),
      back: A(back.x, back.y, back.z - bs.z * K.backPush, bs.y),
    };
  }
  function buildWardrobe(rig, kd) {
    rig.anchors = anchorsOf(kd);
    rig.wear = {}; // slot -> array parallel to WARDROBE[kind][slot]: null for 'none' or an item that has no model
    for (const s of SLOTS) {
      rig.wear[s] = WARDROBE[kd.kind][s].map((id, i) => {
        const f = FIT[kd.kind]?.[id], a = f && rig.anchors[f.anchor];
        const g = i && a ? buildItem(id, kd.kind) : null;
        if (!g || !glbReady(id)) return null;
        const holder = new THREE.Group();
        holder.position.set(a.p.x + f.pos[0] * a.h, a.p.y + f.pos[1] * a.h, a.p.z + f.pos[2] * a.h);
        holder.rotation.set(f.rot[0], f.rot[1], f.rot[2]);
        holder.scale.setScalar(f.scale * a.h);
        holder.visible = false;
        holder.add(g);
        rig.slots[s === 'head' || s === 'face' ? 'head' : 'body'].wrap.add(holder);
        return { id, slot: s, holder, g, idle: hasIdle(g), anchor: null };
      });
    }
  }

  // Camera fit that includes what is worn: the bare box united with the boxes of the worn items (same rules as the bare fit).
  // An item part below the bare box's bottom is ignored. Returns a fresh plain object; called on recipe change and snapshots only.
  const _wb = new THREE.Box3();
  function wornFit(rig, rec) {
    if (!rig.bareBox) return { ...rig.fit };
    const u = rig.bareBox.clone();
    // `box` (R28.9, the embed page only): the same union, but an item may reach a little below the feet (a staff tip), by at most 10% of
    // the bare height, so the embed frame can keep it inside. `cy`, `hh` and `hw` stay exactly as before for every other view.
    const ub = rig.bareBox.clone(), lowest = rig.bareBox.min.y - 0.1 * (rig.bareBox.max.y - rig.bareBox.min.y);
    for (const s of SLOTS) {
      const w = rig.wear[s][rec[s]];
      if (!w || !w.box || w.box.max.y <= u.min.y) continue;
      _wb.copy(w.box); _wb.min.y = Math.max(_wb.min.y, lowest); ub.union(_wb);
      _wb.copy(w.box); _wb.min.y = Math.max(_wb.min.y, rig.bareBox.min.y);
      u.union(_wb);
    }
    const sz = u.getSize(V3());
    return { cy: (u.min.y + u.max.y) / 2, hh: Math.max(0.3, sz.y), hw: Math.max(0.3, Math.abs(u.min.x), Math.abs(u.max.x)), box: ub };
  }

  function buildRig(kd, idx) {
    const rig = { idx, kind: kd.kind, kd, group: new THREE.Group(), slots: null, meshes: [], wear: null, anchors: null, fitBare: null, bareBox: null, fit: { cy: 0.5, hh: 1, hw: 0.5 }, headTop: V3(), orbs: [], hit: null };
    rig.group.visible = false;
    bot.add(rig.group);
    rig.slots = { body: makeSlot(rig), armL: makeSlot(rig), armR: makeSlot(rig), head: makeSlot(rig) };
    rig.list = [rig.slots.body, rig.slots.armL, rig.slots.armR, rig.slots.head];
    // body frame: feet on the bench, centred. The head sits on its own socket, so the same frame fits it.
    const bb = kd.box.body;
    const c = bb.getCenter(V3());
    const G = tr(new THREE.Vector3(-c.x, -bb.min.y, -c.z));
    mountSlot(rig, rig.slots.body, [kd.p.body], G, V3(), false, 0);
    mountSlot(rig, rig.slots.armL, [kd.p.armL], G, V3(), false, 0);
    mountSlot(rig, rig.slots.armR, [kd.p.armR], G, V3(), false, 0);
    mountSlot(rig, rig.slots.head, [kd.p.head], G, kd.sock.head.clone().applyMatrix4(G), true, EYE_MODE[kd.kind] ?? 0);

    // measure the bare bot first (bot is at the origin, no pose applied yet); wardrobe items are added afterwards so they never count
    scene.updateMatrixWorld(true);
    const fb = new THREE.Box3();
    Object.values(rig.slots).forEach((s) => {
      if (!s.has) return;
      const sb = new THREE.Box3().setFromObject(s.inner);
      fb.union(sb);
      sb.getCenter(s.center); sb.getSize(s.size);
    });
    const sz = fb.getSize(V3());
    const ok = !fb.isEmpty() && [fb.min, fb.max].every((v) => Number.isFinite(v.x + v.y + v.z)) && sz.y > 0.05 && sz.y < 8 && sz.x < 8;
    if (ok) Object.assign(rig.fit, { cy: (fb.min.y + fb.max.y) / 2, hh: Math.max(0.3, sz.y), hw: Math.max(0.3, Math.abs(fb.min.x), Math.abs(fb.max.x)) });
    rig.fitBare = { ...rig.fit }; // the bare bot's fit; rig.fit stays bare (click target, lever, labels), the camera uses wornFit()
    rig.bareBox = ok ? fb.clone() : null;
    const hs = rig.slots.head;
    rig.headTop.set(hs.center.x, hs.center.y + hs.size.y * 0.5, hs.center.z);
    // arms swing from the shoulder (emotion poses): pivot at the top of each arm, `sd` = which way is outward
    const bodyX = rig.slots.body.has ? rig.slots.body.center.x : 0;
    ['armL', 'armR'].forEach((key, i) => {
      const s = rig.slots[key];
      if (!s.has) return;
      s.pivot.set(s.center.x, s.center.y + s.size.y * 0.38, s.center.z);
      s.inner.position.copy(s.pivot).negate();
      s.anim.position.copy(s.pivot);
      s.sd = Math.abs(s.center.x - bodyX) > 0.01 ? Math.sign(s.center.x - bodyX) : (i ? 1 : -1);
    });
    // where each worn item sits (bot-local), so its dissect label can point at it
    buildWardrobe(rig, kd);
    scene.updateMatrixWorld(true);
    SLOTS.forEach((s) => rig.wear[s].forEach((w) => { // bot-local boxes at rest (Box3.setFromObject ignores `visible`, so the hidden holders measure fine)
      if (!w) return;
      w.box = new THREE.Box3().setFromObject(w.holder);
      w.anchor = w.box.getCenter(V3());
    }));
    // click target: one invisible box around the whole bot (raycast ignores `visible`, and it has 12 triangles)
    const hitM = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    hitM.visible = false;
    hitM.scale.set(Math.max(0.3, sz.x), Math.max(0.3, sz.y), Math.max(0.3, sz.z));
    hitM.position.set((fb.min.x + fb.max.x) / 2, rig.fit.cy, (fb.min.z + fb.max.z) / 2);
    rig.group.add(hitM); rig.hit = hitM;
    // dissect directions
    const bc = rig.slots.body.has ? rig.slots.body.center : new THREE.Vector3(0, rig.fit.cy, 0);
    const side = (s, d) => { const dx = s.center.x - bc.x; return Math.abs(dx) > 0.01 ? Math.sign(dx) : d; };
    rig.slots.head.dir.set(0, 0.4, 0);
    rig.slots.body.dir.set(0, -0.03, 0);
    rig.slots.armL.dir.set(rig.slots.armL.has ? side(rig.slots.armL, -1) * 0.42 : 0, 0.05, 0.08);
    rig.slots.armR.dir.set(rig.slots.armR.has ? side(rig.slots.armR, 1) * 0.42 : 0, 0.05, 0.08);
    // Ghost Vision orbs: a glowing core in the body and in the head
    [['body', ACCENT], ['head', 0x8cff3a]].forEach(([sk, col], i) => {
      const m = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      m.visible = false; m.raycast = () => {};
      const s = rig.slots[sk];
      m.position.copy(s.center); m.scale.setScalar(Math.max(0.03, Math.min(s.size.x, s.size.z) * (i ? 0.12 : 0.13)));
      s.outer.add(m);
      rig.orbs.push({ m, slot: s });
    });
    return rig;
  }
  // Builds a kind's rig from its analysed GLB and registers it. It stays hidden until switchRig shows it.
  function adopt(kd) {
    const idx = KINDS.indexOf(kd.kind);
    const rig = buildRig(kd, idx);
    rigs.push(rig);
    rigAt[idx] = rig;
    kstate[idx].s = 'ready'; kstate[idx].p = 1;
    return rig;
  }
  kdata.forEach(adopt);
  onProgress?.(0.8);

  // ---------- state ----------
  let R = null; // current rig
  let cur = null; // current recipe
  let finishIdx = 0, ghostOn = false;
  let xr = 0, xrGoal = 0; // Ghost Vision amount
  let dxCur = 0, dxGoal = 0; // dissect amount
  let labDirty = false, glowOv = null, glowPulse = 0, bloomK = 1, stageOn = true, eyeMul = 1, glowBoost = 1, blinkT = -1;
  const fit = { cy: 0.5, hh: 1, hw: 0.5 }, fitC = { cy: 0.5, hh: 1, hw: 0.5 }; // goal and eased
  const tweens = []; // part fly-in: slots in `tw` state
  const pops = []; // wardrobe item pops: { obj, t }
  let time = 0, phase = 0, raf = 0, alive = true, running = false, paused = false, lastActive = 0, camDirty = true;
  let yaw = 0, pitch = 0, stepK = 0, stepGoal = 0, popT = 1;
  const STEP_Z = 0.42; // how far the bot steps toward the camera on the claim screen
  let hopY = 0, hopV = 0, landK = 0, flashT = 1, iconA = 0, iconShown = -1;
  let flashLen = 0.4, sparkT = 9; // seconds the flash lasts; seconds since the last sparkle() (9 = none running)
  // flash look. pulse() (lab Surprise me, the Trick's spark): the big purple pop, the same numbers as always. sparkle() (the desktop
  // pet): a small glow on the head, a lighter key and exposure pop, so the bot stays readable and nothing fills the window.
  let flashScale = 1.6, flashAlpha = 0.8, flashKey = 1.2, flashExp = 0.35, flashHdr = 2, flashHead = false;
  const setFlash = (len, scale, alpha, key, exp, hdr, head) => {
    flashLen = len; flashScale = scale; flashAlpha = alpha; flashKey = key; flashExp = exp; flashHead = head;
    flashHdr = hdr; flashSprite.material.color.setScalar(BLOOM_ON ? hdr : 1);
  };
  let chompT = 9; // seconds since the last chomp(); 9 = none running (a chomp lasts 0.5 s)
  let lastClickMs = -1e9; // double click detection
  const MC = new Float32Array(MOOD[0]); // eased mood values
  const gaze = { x: 0, y: 0, touch: false };
  let leverT = 0, leverV = 0, leverOn = true, awake = false, seq = null, resolveSeq = null;
  const labRect = { l: 0, t: 0, w: 1, h: 1 };

  const clock = new THREE.Clock();
  function poke() {
    lastActive = performance.now();
    if (running || paused || !alive || document.hidden) return;
    running = true;
    clock.getDelta();
    raf = requestAnimationFrame(tick);
  }

  // ---------- applying a recipe: uniform writes and material swaps only ----------
  function applyMaterials() {
    if (!R) return;
    const m = ghostOn ? null : finishIdx;
    for (let i = 0; i < R.meshes.length; i++) {
      const o = R.meshes[i];
      o.material = ghostOn ? ghostMat : o.userData.byFinish[m];
    }
  }
  function applyXray() {
    const on = xr > 0.01;
    ghostMat.uniforms.uOp.value = xr;
    if (on !== ghostOn) { ghostOn = on; applyMaterials(); }
    for (let i = 0; i < rigs.length; i++) for (let j = 0; j < rigs[i].orbs.length; j++) {
      const o = rigs[i].orbs[j];
      o.m.visible = on && rigs[i] === R && o.slot.has;
    }
  }
  function startTween(slot) { slot.tw = true; slot.t = 0; slot.anim.scale.setScalar(0.9); slot.anim.position.copy(slot.pivot).y += 0.25; if (tweens.indexOf(slot) < 0) tweens.push(slot); }
  function startSeam(slot) {
    seam.position.copy(slot.pivot);
    seamS.radius = Math.max(0.15, Math.max(slot.size.x, slot.size.z) * 0.45);
    seamS.born = performance.now(); seam.visible = true; seam.material.opacity = 0.9;
    seam.scale.setScalar(seamS.radius * 0.9); seamS.on = true;
  }
  function switchRig(idx, anim) {
    if (R) R.group.visible = false;
    R = rigAt[idx];
    R.group.visible = true;
    Object.assign(fit, R.fit);
    fit.box = R.bareBox ? R.bareBox.clone() : null; // R28.13: the bare box from the first moment the kind is shown; wornFit() replaces it when a worn slot changes
    if (!fitC.ready) { Object.assign(fitC, fit); fitC.ready = true; }
    applyMaterials();
    applyXray();
    iconSprite.position.set(R.headTop.x + R.slots.head.size.x * 0.35, R.headTop.y + R.fit.hh * 0.12, R.headTop.z);
    iconSprite.scale.setScalar(R.fit.hh * 0.2);
    blob.scale.set(R.fit.hw * 2.6, R.fit.hw * 2.6, 1);
    if (pool) pool.material.color.set(STAGE[idx]); // the pool of light takes the kind's stage colour
    R.list.forEach((s) => { s.tw = false; s.anim.scale.setScalar(1); s.anim.position.copy(s.pivot); });
    if (anim) { R.list.forEach((s) => s.has && startTween(s)); startSeam(R.slots.body); emit('stitch'); }
    camDirty = true;
    setLabelsDirty();
  }
  function setRecipe(rec, opts2 = {}) {
    const { animate = true } = opts2;
    const r = sanitize(rec);
    // R22.10.3: a kind that is not built yet keeps the stage as it is (no blank frame) while it loads; the latest request
    // wins and is applied, with its own options, when the kind arrives. A request for a ready kind cancels any pending one.
    if (!rigAt[r.kind]) {
      pending = { rec: r, opts: opts2 };
      ensureKind(r.kind).then((ok) => {
        if (!pending || pending.rec.kind !== r.kind) return; // a newer request replaced this one
        const p = pending; pending = null;
        if (ok) setRecipe(p.rec, p.opts);
      });
      return r;
    }
    pending = null;
    const prev = cur;
    cur = r;
    const anim = animate && !reduced();
    const kindCh = !prev || prev.kind !== r.kind;
    if (kindCh) switchRig(r.kind, anim && !!prev);
    if (kindCh || prev.eye !== r.eye) {
      shared.uEye.value.set(EYE_COLORS[eyeColorOf(r.eye)]);
      eyeBase.copy(shared.uEye.value);
      eyeMul = EYE_LEVELS[eyeLevelOf(r.eye)];
      const lg = eyeLevelGain(eyeLevelOf(r.eye)); // the level also scales the eye albedo and gives the emission a second factor (R27.1)
      shared.uEyeA.value = lg.albedo; shared.uEyeE.value = lg.emission;
      for (let i = 0; i < rigs.length; i++) rigs[i].orbs[1].m.material.color.set(EYE_COLORS[eyeColorOf(r.eye)]);
    }
    if (kindCh || prev.finish !== r.finish) { finishIdx = r.finish; applyMaterials(); }
    if (kindCh || SLOTS.some((s) => prev[s] !== r[s])) {
      let popped = false;
      for (const s of SLOTS) {
        const list = R.wear[s];
        for (let i = 1; i < list.length; i++) if (list[i]) list[i].holder.visible = i === r[s];
        const w = list[r[s]];
        if (!w) continue;
        if (anim && prev && !kindCh && prev[s] !== r[s]) { w.g.scale.setScalar(0.6); pops.push({ obj: w.g, t: 0 }); popped = true; }
        else w.g.scale.setScalar(1);
      }
      if (popped) emit('stitch');
      Object.assign(fit, wornFit(R, r)); // the camera eases (fitC follows fit) to include what is worn
      setLabelsDirty();
    }
    if (kindCh || prev.finish !== r.finish) setLabelsDirty();
    fillLabels();
    camDirty = true;
    poke();
    return r;
  }

  // ---------- dissect ----------
  function stepDissect(rm) {
    const hh = fitC.hh, spread = W / H < 0.9 ? 0.75 : 1;
    const list = R.list;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      s.outer.position.set(s.dir.x * spread, s.dir.y, s.dir.z).multiplyScalar(hh * dxCur);
      if (dxCur > 0 && !rm) s.outer.position.y += Math.sin(time * 1.4 + i * 1.7) * 0.012 * hh * dxCur;
    }
  }

  // ---------- layout and camera ----------
  let insetBottom = 0, insetRight = 0, W = 1, H = 1;
  let topClaim = 0, claimVO = false; // claim sheet on a narrow screen: the lowest pixel of the page's top bar (0 = not used), and whether the view offset below is set
  const LY = { aspect: 1, tanH: 0.25, topInset: 72, lx: 1.25 };
  let oAz = 0, oEl = 0.12, oZ = 1, oAzg = 0, oElg = 0.12, oZg = 1; // orbit: drawn and goal
  function layout() {
    const cw = container.clientWidth, ch = container.clientHeight;
    if (cw < 50 || ch < 50) return; // container not laid out yet; the ResizeObserver calls again
    W = cw; H = ch;
    const aspect = W / H, narrow = aspect < 0.9;
    const mobile = narrow || matchMedia('(max-width: 900px)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
    renderer.setSize(W, H, false);
    if (composer) { [composer, bloomComposer].forEach((c) => { c.setPixelRatio(renderer.getPixelRatio()); c.setSize(W, H); }); }
    if (deskPass) deskPass.uniforms.uSize.value.set(W, H); // CSS pixels, for the edge feather
    camera.fov = narrow ? 34 : 28;
    camera.aspect = aspect;
    LY.aspect = aspect;
    LY.tanH = Math.tan((camera.fov * Math.PI) / 360);
    LY.topInset = embed ? 8 : narrow ? 56 : 72;
    LY.lx = embed ? 0 : narrow ? 0.66 : 1.25;
    const r = cv.getBoundingClientRect();
    labRect.l = r.left; labRect.t = r.top; labRect.w = r.width || 1; labRect.h = r.height || 1;
    lever.position.set(LY.lx, 0, 0.35);
    coils[0].g.position.set(-LY.lx, 0, 0.2);
    coils[1].g.position.set(narrow ? 0.4 : 0.7, 0, -0.65);
    coils.forEach((cc) => cc.top.set(cc.g.position.x, 0.88, cc.g.position.z));
    if (insetRight > 0 && !view) camera.setViewOffset(W, H, insetRight * 0.5, 0, W, H); else if (!view) camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camDirty = true;
    if (lab) lab.dirty = true;
    poke();
  }
  function placeCamera() {
    camDirty = false;
    if (view) { applyView(); return; }
    const { tanH, aspect, topInset, lx } = LY;
    // R28.10: the claim sheet on a narrow screen. The old fit left 56 px at the top and ignored that the bot steps forward (bigger) and
    // that a reaction chip floats above its head, so the hat ran under the page's top bar. Now the box (shifted by the step, plus 20% of
    // its height above the head for the chip) is fitted into the free window between the top bar and the sheet, with a 4% margin,
    // and a view offset moves that window to the middle of the picture. The wide claim layout (side card) does not come here.
    const claimM = !embed && stepGoal === 1 && insetBottom > 0 && topClaim > 0 && fit.box;
    if (claimVO && !claimM) { // leaving it: back to what layout() would set
      claimVO = false;
      if (insetRight > 0) camera.setViewOffset(W, H, insetRight * 0.5, 0, W, H); else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    }
    if (claimM) {
      const b = fit.box, Hr = Math.max(H * 0.25, H - insetBottom - topClaim);
      const f = fitFrame([b.min.x, b.min.y, b.min.z + STEP_Z], [b.max.x, b.max.y + 0.2 * fit.hh, b.max.z + STEP_Z], { tanH: (tanH * Hr) / H, aspect: W / Hr, el: oEl, az: oAz, margin: 0.04 });
      const d = f.dist * oZ, c = Math.cos(oEl);
      camera.position.set(Math.sin(oAz) * c * d, f.ty + Math.sin(oEl) * d, Math.cos(oAz) * c * d);
      camera.lookAt(0, f.ty, 0);
      camera.setViewOffset(W, H, 0, (insetBottom - topClaim) / 2, W, H);
      camera.updateProjectionMatrix();
      claimVO = true;
      return;
    }
    const embBox = embed ? fit.box || (R && R.bareBox) : null; // R28.13: a bare bot (nothing worn, recipe never changed) frames its bare box
    if (embBox) { // R28.9: the embed frames the worn box itself (every corner, with perspective), 7% margin on each side
      const b = embBox, f = fitFrame([b.min.x, b.min.y, b.min.z], [b.max.x, b.max.y, b.max.z], { tanH, aspect, el: oEl, az: oAz });
      const d = f.dist * oZ, c = Math.cos(oEl);
      camera.position.set(Math.sin(oAz) * c * d, f.ty + Math.sin(oEl) * d, Math.cos(oAz) * c * d);
      camera.lookAt(0, f.ty, 0);
      return;
    }
    const usable = Math.max(H * 0.4, H - insetBottom - topInset);
    const halfW = Math.max(fitC.hw, lx + 0.3); // keep lever and coils in frame
    let dist = Math.max((fitC.hh * 1.22 * H / usable) / (2 * tanH), (halfW * 1.1) / (tanH * aspect));
    dist = Math.min(6, Math.max(2.2, dist)) * oZ;
    const upp = (2 * dist * tanH) / H; // world units per pixel at the target
    const ty = fitC.cy - ((insetBottom - topInset) * 0.5) * upp;
    const ce = Math.cos(oEl);
    camera.position.set(Math.sin(oAz) * ce * dist, ty + Math.sin(oEl) * dist, Math.cos(oAz) * ce * dist);
    camera.lookAt(0, ty, 0);
  }

  // ---------- scroll director (landing page): the page sets goals, the loop eases toward them ----------
  const VF = ['az', 'el', 'zoom', 'cx', 'cy', 'dy', 'pr'];
  const vc = { az: 0, el: 0.1, zoom: 1.15, cx: 0.5, cy: 0.5, dy: 0, pr: 1 }; // drawn. pr: 0..1, the lever and the back coil shrink away (copy side of a chapter)
  const vg = { ...vc }; // goal
  let view = false;
  const _tg = new THREE.Vector3();
  function dist0() {
    return Math.max((fit.hh * 1.35) / (2 * LY.tanH), (Math.max(fit.hw, 0.6) * 1.15) / (LY.tanH * (W / H)));
  }
  function applyView() {
    if (!view || W < 2) return;
    const dist = dist0() * vc.zoom;
    _tg.set(0, fit.cy + vc.dy * fit.hh, 0);
    const ce = Math.cos(vc.el);
    camera.position.set(_tg.x + dist * Math.sin(vc.az) * ce, _tg.y + dist * Math.sin(vc.el), _tg.z + dist * Math.cos(vc.az) * ce);
    camera.lookAt(_tg);
    const ps = Math.max(0.001, Math.min(1, vc.pr)); // the lever and the back coil sit on the right of the bot
    lever.scale.setScalar(ps);
    coils[1].g.scale.setScalar(ps);
    camera.setViewOffset(W, H, (0.5 - vc.cx) * W, (0.5 - vc.cy) * H, W, H);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(layout);
  ro.observe(container);

  // ---------- input: no raycast on pointermove. Gaze is plain math; rays are cast on pointerdown only ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const P = { id: -1, mode: 0, x0: 0, y0: 0, x: 0, y: 0, moved: 0, t0: 0, az0: 0, el0: 0, l0: 0 }; // mode: 1 lever, 2 bot, 3 orbit, 4 pinch
  const P2 = { id: -1, x: 0, y: 0 };
  let pinch0 = 1, pinchZ0 = 1;
  const setGaze = (e) => {
    gaze.x = clamp(((e.clientX - labRect.l) / labRect.w) * 2 - 1, -1.5, 1.5);
    gaze.y = clamp(-((e.clientY - labRect.t) / labRect.h) * 2 + 1, -1.5, 1.5);
  };
  function fireLever() { if (!seq && leverOn) powerOn(); }
  function hop() { if (!reduced()) hopV = Math.max(hopV, 2.2); emit('hop'); poke(); }
  function botClick() {
    const now = performance.now();
    const prev = emo.state; // the emotion before this click: it decides the speech context
    const dbl = now - lastClickMs < 380;
    lastClickMs = dbl ? -1e9 : now;
    if (dbl) { emo.setEmotion('startled', now * 0.001); if (!reduced()) hopV = Math.max(hopV, 1.4); emit('hop'); }
    else { emo.setEmotion('happy', now * 0.001); hop(); }
    emit('botclick', { double: dbl, prev });
    poke();
  }
  // any input counts as activity for the idle timer (sleepy after 25 s)
  const onAct = () => emo.touch(nowS());
  function armIdle(retryMs = 0) {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!alive) return;
      const due = emo.idleDue(nowS());
      if (due) poke(); // the loop's next tick turns idle into sleepy
      armIdle(due ? 5000 : 0); // a paused or hidden loop is retried slowly
    }, retryMs || Math.max(500, emo.msToSleep(nowS()) + 50));
  }
  const onDown = (e) => {
    if (embed || !interactive) return;
    poke();
    if (P.id >= 0) { // a second finger starts a pinch
      if (P2.id < 0 && e.pointerType === 'touch') { P2.id = e.pointerId; P2.x = e.clientX; P2.y = e.clientY; pinch0 = Math.hypot(P.x - P2.x, P.y - P2.y) || 1; pinchZ0 = oZg; P.mode = 4; }
      return;
    }
    P.id = e.pointerId; P.x0 = P.x = e.clientX; P.y0 = P.y = e.clientY; P.moved = 0; P.t0 = performance.now(); P.az0 = oAzg; P.el0 = oElg; P.mode = 3;
    if (!view && R) {
      ndc.set(((e.clientX - labRect.l) / labRect.w) * 2 - 1, -((e.clientY - labRect.t) / labRect.h) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (leverOn && !seq && ray.intersectObjects(leverHits, false).length) { P.mode = 1; P.l0 = leverT; leverV = 0; }
      else if (ray.intersectObject(R.hit, false).length) P.mode = 2;
    }
    try { cv.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
  };
  const onMove = (e) => {
    gaze.touch = e.pointerType === 'touch';
    if (!gaze.touch) setGaze(e);
    if (e.pointerId === P2.id) { P2.x = e.clientX; P2.y = e.clientY; }
    else if (e.pointerId === P.id) { P.x = e.clientX; P.y = e.clientY; }
    else { poke(); return; }
    if (P.mode === 4) oZg = clamp((pinchZ0 * pinch0) / (Math.hypot(P.x - P2.x, P.y - P2.y) || 1), 0.6, 1.6);
    else if (e.pointerId === P.id) {
      const dx = P.x - P.x0, dy = P.y - P.y0;
      P.moved = Math.max(P.moved, Math.abs(dx) + Math.abs(dy));
      if (P.mode === 1) { leverT = clamp(P.l0 + dy / 110, -0.05, 1); if (leverT >= 0.85) { P.mode = 0; fireLever(); } }
      else if (P.moved > 6 && !view) { oAzg = P.az0 - dx * 0.008; oElg = clamp(P.el0 + dy * 0.004, -0.05, 0.7); }
    }
    poke();
  };
  const onUp = (e) => {
    if (e.pointerId === P2.id) { P2.id = -1; if (P.mode === 4) P.mode = 3; return; }
    if (e.pointerId !== P.id) return;
    const m = P.mode, moved = P.moved, dt = performance.now() - P.t0;
    P.id = -1; P.mode = 0; P2.id = -1;
    try { cv.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    if (m === 2 && moved <= 6 && dt < 600) botClick();
    poke(); // lever below the threshold springs back in the loop
  };
  const onWheel = (e) => {
    if (embed || !interactive || view) return;
    e.preventDefault();
    oZg = clamp(oZg * (1 + clamp(e.deltaY, -120, 120) * 0.0012), 0.6, 1.6);
    poke();
  };
  const onWinMove = (e) => { if (e.target !== cv) { gaze.touch = e.pointerType === 'touch'; if (!gaze.touch) setGaze(e); poke(); } };
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('pointermove', onWinMove);
  ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach((n) => window.addEventListener(n, onAct, { passive: true, capture: true }));
  armIdle();
  const onVis = () => { if (!document.hidden) poke(); };
  document.addEventListener('visibilitychange', onVis);
  const onRm = () => poke();
  rmq.addEventListener('change', onRm);

  // ---------- power on ----------
  function powerOn() {
    if (seq) return Promise.resolve(false);
    const rm = reduced();
    seq = { t: 0, dur: rm ? 0.6 : 2.2, rm, eye0: shared.uGlow.value, flickerAt: 0, struck: false };
    awake = false; P.mode = P.mode === 1 ? 0 : P.mode;
    emit('phase', 'powering');
    poke();
    return new Promise((res) => { resolveSeq = res; });
  }
  function finishSeq() {
    seq = null; awake = true; leverV = 0;
    resetFx();
    emo.setEmotion('celebrate', nowS());
    emit('wake');
    resolveSeq?.(true); resolveSeq = null;
  }
  function resetFx() {
    key.intensity = base.key; rim.intensity = base.rim; hemi.intensity = base.hemi; fill.intensity = base.fill; lamp.intensity = base.lamp; scene.environmentIntensity = base.env;
    pink.intensity = base.pink; mint.intensity = base.mint;
    renderer.toneMappingExposure = T.exposure; boltMat.opacity = 0; flashSprite.material.opacity = 0; flashSprite.visible = false;
    for (let i = 0; i < bolts.length; i++) bolts[i].visible = false;
    for (let i = 0; i < coils.length; i++) coils[i].orbMat.emissiveIntensity = T.orbE * L.coil;
    seqLift = 0;
  }
  function applyLab() {
    if (seq) return;
    key.intensity = base.key; rim.intensity = base.rim; hemi.intensity = base.hemi; fill.intensity = base.fill; lamp.intensity = base.lamp; scene.environmentIntensity = base.env;
    pink.intensity = base.pink; mint.intensity = base.mint;
    ringMat.emissiveIntensity = T.ringE * L.ring;
    trimMat.emissiveIntensity = LAB ? 0 : T.ringE * L.ring;
    for (let i = 0; i < coils.length; i++) coils[i].orbMat.emissiveIntensity = T.orbE * L.coil;
  }
  let seqLift = 0;
  function stepSeq(dt) {
    seq.t += dt;
    const t = seq.t;
    const glowGoal = eyeMul * MC[5];
    if (seq.rm) {
      leverT = t < 0.3 ? 1 : 0;
      shared.uGlow.value = lerp(seq.eye0, glowGoal, smooth(0.1, 0.6, t));
      if (t >= seq.dur) finishSeq();
      return;
    }
    const goal = t < 1.6 ? smooth(0, 0.45, t) : 1 - smooth(1.6, 2.1, t);
    leverT = lerp(leverT, goal, 1 - Math.exp(-dt * 14));
    const dim = 1 - T.dim * smooth(0.3, 0.7, t) * (1 - smooth(1.9, 2.2, t));
    const coil = smooth(0.4, 1.0, t) * (1 - smooth(1.9, 2.2, t));
    for (let i = 0; i < coils.length; i++) coils[i].orbMat.emissiveIntensity = T.orbE + coil * 3;
    let flash = 0;
    if (t > 1.0 && t < 1.55) {
      if (!seq.struck) { seq.struck = true; emit('strike'); }
      const env = Math.sin(((t - 1.0) / 0.55) * Math.PI);
      flash = (Math.sin(t * 95) > -0.2 ? 1 : 0.25) * (0.5 + 0.5 * env);
      if (t - seq.flickerAt > 0.045) {
        seq.flickerAt = t;
        const ht = R.headTop;
        jag(bolts[0], coils[0].top, ht, 0.28);
        jag(bolts[1], coils[1].top, ht, 0.28);
        jag(bolts[2], SKY, ht, 0.4);
      }
      for (let i = 0; i < bolts.length; i++) bolts[i].visible = true;
      boltMat.opacity = 0.35 + 0.65 * flash;
      flashSprite.visible = true;
      flashSprite.position.copy(R.headTop);
      flashSprite.material.opacity = flash;
      seqLift = Math.max(0, Math.sin(((t - 1.0) / 0.5) * Math.PI)) * 0.035;
    } else {
      for (let i = 0; i < bolts.length; i++) bolts[i].visible = false;
      boltMat.opacity = 0; flashSprite.material.opacity = 0; flashSprite.visible = false; seqLift = 0;
    }
    key.intensity = base.key * (dim + flash * 2.5);
    rim.intensity = base.rim * (dim + flash * 2);
    pink.intensity = base.pink * (dim + flash * 2);
    mint.intensity = base.mint * (dim + flash * 2);
    hemi.intensity = base.hemi * (dim + flash);
    fill.intensity = base.fill * dim;
    lamp.intensity = base.lamp * dim;
    scene.environmentIntensity = base.env * (dim + flash * 3);
    renderer.toneMappingExposure = T.exposure * (1 + flash * 0.6);
    shared.uGlow.value = lerp(seq.eye0, glowGoal, smooth(1.35, 2.0, t));
    if (t >= seq.dur) finishSeq();
  }

  // ---------- dissect labels: leader lines + annotations, copy from i18n (dx.*) ----------
  // head, body and arms as before, then one label slot per wardrobe slot (shown only when that slot wears an item)
  const PARTS = [['head', 'head'], ['body', 'body'], ['arms', 'armR'], ...SLOTS.map((s) => ['item', s])];
  let lab = null;
  let keep = null; // element the dissect cards must stay clear of (the lab's POWER ON button and hint), set with setLabelKeepOut()
  function setLabelsDirty() { if (lab) lab.dirty = true; }
  const wornAt = (slot) => (cur && R ? R.wear[slot][cur[slot]] || null : null); // the worn item that has a model, or null
  function labelKey(part, slot) {
    if (!cur || !R) return null;
    const k = KINDS[cur.kind], f = cur.finish;
    const tag = f === 3 ? 'gold' : f === 4 ? 'holo' : k;
    if (part === 'head') return 'dx.spec.head.' + tag;
    if (part === 'body') return 'dx.spec.body.' + tag;
    if (part === 'arms') return R.slots.armL.has || R.slots.armR.has ? 'dx.spec.arms.' + tag : null;
    if (part === 'item') return wornAt(slot) ? 'dx.spec.item' : null;
    return null;
  }
  function fillLabels() {
    if (!lab) return;
    let n = 0;
    for (let i = 0; i < lab.items.length; i++) {
      const it = lab.items[i];
      const k = labelKey(it.part, it.slotKey);
      it.on = !!k;
      it.el.style.display = k ? '' : 'none';
      if (!k) continue;
      n += 1;
      it.no.textContent = String(n).padStart(2, '0');
      if (it.part === 'item') {
        it.name.textContent = t(it.slotKey === 'head' && cur.kind === 0 ? 'slot.head.pumpkin' : 'slot.' + it.slotKey);
        it.spec.textContent = t(k).replace('{item}', t('item.' + wornAt(it.slotKey).id));
      } else {
        it.name.textContent = t('dx.part.' + it.part);
        it.spec.textContent = t(k);
      }
    }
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
      return { part, slotKey, path, dot, el, no, name, spec, on: false, w: 0, h: 0, ax: 0, ay: 0, ly: 0 };
    });
    host.prepend(svg);
    lab = { host, svg, items, shown: false, dirty: true, act: [], left: [], right: [] };
    svg.style.opacity = '0';
    fillLabels();
  }
  const onLang = () => fillLabels();
  document.addEventListener('langchange', onLang);
  const _lv = new THREE.Vector3(), _hs = new THREE.Vector3();
  const byX = (p, q) => p.ax - q.ax;
  const byY = (p, q) => p.ay - q.ay;
  function updateLabels() {
    if (!lab || !R) return;
    if (dxCur <= 0.02 || W < 2) {
      if (lab.shown) { lab.shown = false; lab.svg.style.opacity = '0'; lab.items.forEach((i) => { i.el.style.opacity = '0'; }); }
      return;
    }
    lab.shown = true;
    const a = smooth(0.55, 1, dxCur);
    const hr = lab.host.getBoundingClientRect();
    const items = lab.items, act = lab.act;
    if (lab.dirty) { for (let i = 0; i < items.length; i++) if (items[i].on) { items[i].w = items[i].el.offsetWidth; items[i].h = items[i].el.offsetHeight; } lab.dirty = false; }
    act.length = 0;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.on) { it.el.style.opacity = '0'; it.path.setAttribute('d', ''); it.dot.setAttribute('r', '0'); continue; }
      if (it.part === 'item') {
        const ao = wornAt(it.slotKey);
        if (!ao) continue;
        _lv.copy(ao.anchor).add(R.slots[ao.slot === 'head' || ao.slot === 'face' ? 'head' : 'body'].outer.position).applyMatrix4(bot.matrixWorld);
      } else {
        const s = it.part === 'arms' && !R.slots.armR.has ? R.slots.armL : R.slots[it.slotKey];
        _lv.copy(s.center).add(s.outer.position).applyMatrix4(bot.matrixWorld);
      }
      _lv.project(camera);
      it.ax = (_lv.x * 0.5 + 0.5) * W + labRect.l - hr.left;
      it.ay = (-_lv.y * 0.5 + 0.5) * H + labRect.t - hr.top;
      act.push(it);
    }
    if (!act.length) return;
    act.sort(byX);
    const half = act.length >> 1;
    const left = lab.left, right = lab.right;
    left.length = 0; right.length = 0;
    for (let i = 0; i < act.length; i++) (i < half ? left : right).push(act[i]);
    const padX = Math.max(34, Math.min(120, H * 0.13));
    const top = 72, bottom = H - insetBottom - 14;
    for (let side = 0; side < 2; side++) {
      const list = side === 0 ? left : right;
      if (!list.length) continue;
      list.sort(byY);
      let maxW = 0, minAx = 1e9, maxAx = -1e9;
      for (let i = 0; i < list.length; i++) { maxW = Math.max(maxW, list[i].w); minAx = Math.min(minAx, list[i].ax); maxAx = Math.max(maxAx, list[i].ax); }
      const colX = side === 0 ? Math.max(maxW + 10, minAx - padX) : Math.min(W - maxW - 10, maxAx + padX);
      // keep-out element (the lab's POWER ON button and its hint): a column that would overlap it starts below it, or ends above it
      let sTop = top, sBottom = bottom;
      if (keep) {
        const k = keep.getBoundingClientRect();
        if (k.width > 0 && k.height > 0) {
          const lx0 = side === 0 ? colX - maxW : colX, lx1 = lx0 + maxW;
          if (lx1 > k.left - hr.left - 8 && lx0 < k.right - hr.left + 8) {
            if ((k.top + k.bottom) / 2 - hr.top < (top + bottom) / 2) sTop = Math.max(top, k.bottom - hr.top + 12);
            else sBottom = Math.min(bottom, k.top - hr.top - 12);
          }
        }
      }
      let y = sTop;
      for (let i = 0; i < list.length; i++) { list[i].ly = Math.max(list[i].ay - 6, y); y = list[i].ly + list[i].h + 12; }
      const over = y - 12 - sBottom;
      if (over > 0) for (let i = 0; i < list.length; i++) list[i].ly = Math.max(sTop, list[i].ly - over);
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        const x = side === 0 ? colX - it.w : colX;
        it.el.dataset.side = side === 0 ? 'l' : 'r';
        it.el.style.transform = `translate(${x.toFixed(1)}px,${it.ly.toFixed(1)}px)`;
        it.el.style.opacity = String(a);
        const ex = colX + (side === 0 ? 24 : -24);
        it.path.setAttribute('d', `M${it.ax.toFixed(1)} ${it.ay.toFixed(1)}L${ex.toFixed(1)} ${it.ly.toFixed(1)}L${colX.toFixed(1)} ${it.ly.toFixed(1)}`);
        it.dot.setAttribute('cx', it.ax.toFixed(1)); it.dot.setAttribute('cy', it.ay.toFixed(1)); it.dot.setAttribute('r', '3');
      }
    }
    lab.svg.style.opacity = String(a);
  }

  // ---------- perf overlay (?perf=1) ----------
  let perfEl = null, perfT = 0, perfFrames = 0, perfFps = 0, progBase = 0, arrivalProgs = 0;
  if (PERF) {
    perfEl = document.createElement('pre');
    perfEl.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;margin:0;padding:6px 8px;font:11px/1.4 ui-monospace,Menlo,monospace;background:#1E1630;color:#8CFF3A;border-radius:6px;pointer-events:none;white-space:pre';
    document.body.append(perfEl);
  }
  function perfDraw(idle) {
    if (!perfEl) return;
    const inf = renderer.info, progs = inf.programs ? inf.programs.length : 0;
    const kinds = KINDS.map((k, i) => `${k}:${kstate[i].s}`).join(' ');
    perfEl.textContent = `${idle ? 'idle (render paused)' : perfFps.toFixed(0) + ' fps'}\ncalls ${inf.render.calls}  tris ${inf.render.triangles}\ngeo ${inf.memory.geometries}  tex ${inf.memory.textures}\nprograms ${progs} (+${progs - progBase} since load, arrivals +${arrivalProgs})\nkinds ${kinds}`;
    window.__perf = { fps: perfFps, idle, calls: inf.render.calls, triangles: inf.render.triangles, programs: progs, programsSinceLoad: progs - progBase, arrivalPrograms: arrivalProgs, kinds: KINDS.map((k, i) => `${k}:${kstate[i].s}`) };
  }

  // ---------- loop ----------
  // Every view: a floating icon (mood, emotion) keeps its top edge inside the canvas.
  // Landing (`view` is set by the scroll director): the fixed header covers the top, so the edge stays below it (84 px narrow, 100 px wide).
  // Elsewhere (lab, companion, embed, verify): 8 px inside the canvas top.
  // Projects the sprite; when its top edge would pass minY from the canvas top, it moves down the missing pixels (converted to world Y).
  const _cv = new THREE.Vector3(), _cu = new THREE.Vector3();
  function clampBelowHeader(sp, size) {
    if (H < 2) return;
    const minY = view ? (W < 761 ? 84 : 100) : 8; // CSS px
    camera.updateMatrixWorld();
    _cv.copy(sp.position).project(camera);
    if (_cv.z > 1) return;
    const d = camera.position.distanceTo(sp.position);
    const pxPerUnit = H / (2 * d * LY.tanH);
    const topPx = (1 - _cv.y) * 0.5 * H - size * 0.5 * pxPerUnit;
    if (topPx >= minY) return;
    _cu.setFromMatrixColumn(camera.matrixWorld, 1);
    sp.position.y -= (minY - topPx) / pxPerUnit / Math.max(0.3, Math.abs(_cu.y));
  }

  function tick(now) {
    raf = 0;
    if (!alive) return;
    if (document.hidden || paused) { running = false; return; }
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;
    const rm = reduced();
    let busy = false;

    if (seq) { stepSeq(dt); busy = true; }
    else if (P.mode !== 1) {
      if (rm) leverT = 0;
      else {
        leverV += (-leverT * 90 - leverV * 9) * dt; // spring back with a little overshoot
        leverT += leverV * dt;
        if (Math.abs(leverT) < 0.002 && Math.abs(leverV) < 0.02) { leverT = 0; leverV = 0; } else busy = true;
      }
    } else busy = true;
    if (labDirty && !seq) { labDirty = false; applyLab(); }
    // mini summon flash (Surprise me): a short key-light and exposure pop, plus the glow sprite
    if (flashT < 1 && !seq && R) {
      flashT = Math.min(1, flashT + dt / flashLen); busy = true;
      const f = (1 - flashT) * (1 - flashT);
      key.intensity = base.key * (1 + f * flashKey);
      renderer.toneMappingExposure = T.exposure * (1 + f * flashExp);
      flashSprite.visible = flashT < 1;
      if (flashHead) flashSprite.position.set(R.headTop.x, R.headTop.y - R.slots.head.size.y * 0.45, R.headTop.z - Math.max(0.15, R.slots.head.size.z * 0.7)); // a halo BEHIND the head: the head occludes it, so it never paints over the face
      else flashSprite.position.copy(R.headTop);
      flashSprite.scale.setScalar(flashScale);
      flashSprite.material.opacity = flashAlpha * f;
      // the head halo would show through a translucent shell (Ghost Vision on or on its way, or the ghost finish): skip it then, the glints stay
      if (flashHead && (xr > 0.05 || xrGoal > 0.05 || finishIdx === 5)) flashSprite.material.opacity = 0;
      if (flashT >= 1) { key.intensity = base.key; renderer.toneMappingExposure = T.exposure; flashSprite.material.opacity = 0; }
    }
    // sparkle burst: glints around the worn-fit box, each one pops in and out over SPARK_LIFE after its own small delay
    if (sparkT < SPARK_S) {
      sparkT += dt; busy = true;
      const hh = fitC.hh, hw = Math.max(fitC.hw, hh * 0.3);
      for (let i = 0; i < SPARK_N; i++) {
        const s = sparks[i], k = (sparkT - spD[i]) / SPARK_LIFE;
        if (k <= 0 || k >= 1) { s.visible = false; continue; }
        const a = spA[i], r = spR[i] * (1 + 0.35 * k), pop = Math.sin(k * Math.PI);
        s.visible = true;
        s.position.set(Math.cos(a) * r * hw * 1.25, fitC.cy + Math.sin(a) * r * hh * 0.55 + 0.08 * hh * k, 0.3);
        s.scale.setScalar(spZ[i] * hh * (0.25 + 0.75 * pop) * (0.85 + 0.15 * Math.sin(sparkT * 40 + spP[i]))); // a quick pop and twinkle
        s.material.opacity = Math.min(1, pop * 1.4);
        s.material.rotation = spP[i] * 0.1 + k * 0.5;
      }
      if (sparkT >= SPARK_S) for (let i = 0; i < SPARK_N; i++) sparks[i].visible = false;
    }
    leverPivot.rotation.x = lerp(-0.55, 0.75, clamp(leverT, -0.1, 1.05));
    knobMat.emissiveIntensity = (awake ? T.knobE * 0.55 : T.knobE + 0.5 * T.knobE * (rm ? 0 : Math.sin(time * 3))) * L.ring;

    // stitch tweens (head pose below skips a slot while it is tweening)
    for (let i = tweens.length - 1; i >= 0; i--) {
      const s = tweens[i];
      s.t += dt; busy = true;
      const k = clamp(s.t / 0.5, 0, 1), e = 1 - Math.pow(1 - k, 3);
      s.anim.position.copy(s.pivot).y += 0.25 * (1 - e);
      s.anim.scale.setScalar(lerp(0.9, 1, e));
      if (k >= 1) { s.tw = false; s.anim.position.copy(s.pivot); s.anim.scale.setScalar(1); tweens.splice(i, 1); }
    }
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i];
      p.t += dt; busy = true;
      const k = clamp(p.t / 0.35, 0, 1), e = 1 - Math.pow(1 - k, 3);
      p.obj.scale.setScalar(lerp(0.6, 1, e) + Math.sin(k * Math.PI) * 0.08);
      if (k >= 1) { p.obj.scale.setScalar(1); pops.splice(i, 1); }
    }
    if (seamS.on) {
      const k = clamp((performance.now() - seamS.born) / seamS.ms, 0, 1);
      seam.scale.setScalar(seamS.radius * (0.9 + 0.5 * k));
      seam.material.opacity = 0.9 * (1 - k) * (1 - k);
      busy = true;
      if (k >= 1) { seamS.on = false; seam.visible = false; }
    }

    if (R) {
      // emotion: state machine writes emoPose / emoFx (numbers only); the renderer reads them below
      emo.tick(dt, nowS(), rm);
      if (emo.busy) busy = true;
      // mood: eased towards the recipe's mood
      const mi = cur ? cur.mood : 0;
      const tgt = MOOD[mi];
      const fm = 1 - Math.exp(-dt * 6);
      for (let i = 0; i < 7; i++) { const d = tgt[i] - MC[i]; if (Math.abs(d) > 0.002) busy = true; MC[i] += d * fm; }
      phase += dt * MC[3];

      // hop (click) and landing squash
      if (hopV !== 0 || hopY > 0) {
        hopV -= 14 * dt; hopY += hopV * dt; busy = true;
        if (hopY <= 0) { hopY = 0; if (hopV < -0.6) landK = 1; hopV = 0; }
      }
      landK = Math.max(0, landK - dt * 5);
      if (landK > 0) busy = true;
      // chomp (desktop pet feeding): a quick head bob that dies away over 0.5 s
      let chomp = 0;
      if (chompT < 0.5) { chomp = 0.16 * Math.abs(Math.sin(chompT * Math.PI * 6)) * (1 - chompT * 2); chompT += dt; busy = true; }

      // claim: bot steps forward, head pops up once and settles (reduced motion: snap)
      stepK = rm ? stepGoal : lerp(stepK, stepGoal, 1 - Math.exp(-dt * 4));
      if (Math.abs(stepK - stepGoal) < 0.002) stepK = stepGoal; else busy = true;
      bot.position.z = STEP_Z * stepK;
      if (popT < 1) { popT = rm ? 1 : Math.min(1, popT + dt); busy = true; }
      const sl = R.slots;
      const bob = rm ? 0 : (0.5 + 0.5 * Math.sin(phase)) * MC[2];
      const hh = R.fit.hh;
      bot.position.y = hopY + seqLift + bob + emoPose.lift * hh;
      bot.rotation.set(0, emoPose.spin, emoPose.sway);
      bot.scale.y = (rm ? 1 : 1 + MC[4] * Math.sin(phase * 1.3) - landK * 0.08) + emoPose.squash;
      bot.scale.x = bot.scale.z = (rm ? 1 : 1 - MC[4] * 0.5 * Math.sin(phase * 1.3) + landK * 0.05) - emoPose.squash * 0.5;
      if (sl.armL.has) sl.armL.anim.rotation.z = emoPose.armL * sl.armL.sd;
      if (sl.armR.has) sl.armR.anim.rotation.z = emoPose.armR * sl.armR.sd;

      // head pose: mood + look. Gaze is plain math on the last pointer position.
      let ty = 0, tp = 0;
      if (!rm) {
        if (awake && !seq && !gaze.touch && (gaze.x !== 0 || gaze.y !== 0)) { ty = clamp(gaze.x * 0.75, -0.61, 0.61); tp = clamp(-gaze.y * 0.3, -0.2, 0.2); }
        else if (!seq) ty = Math.sin(time * 0.5) * 0.35 * MC[6] + (awake ? 0 : Math.sin(time * 0.8) * 0.04);
      }
      const fy = 1 - Math.exp(-dt * 5);
      const yawOld = yaw, pitchOld = pitch;
      yaw = lerp(yaw, ty, fy); pitch = lerp(pitch, tp, fy);
      if (Math.abs(yaw - yawOld) + Math.abs(pitch - pitchOld) > 0.0004) busy = true;
      sl.head.anim.rotation.set(rm ? 0 : pitch + MC[0] + emoPose.pitch + chomp, rm ? 0 : yaw + emoPose.yaw, rm ? 0 : MC[1] + emoPose.roll);
      if (!sl.head.tw) {
        const pop = popT < 1 ? Math.sin(popT * Math.PI) : 0;
        sl.head.anim.scale.setScalar(1 + 0.06 * pop);
        sl.head.anim.position.copy(sl.head.pivot).y += 0.05 * pop;
      }
      // eyes: glow follows intensity level, wake state, mood and emotion; the emotion also shifts the glow colour
      if (!seq) {
        // landing hero: setEyeGlow(v, pulse) pins the glow and breathes it slowly (about 4 s a breath); never under reduced motion
        const breathe = glowOv !== null && glowPulse > 0 && !rm;
        const g = glowOv !== null ? glowOv * (breathe ? 1 + glowPulse * Math.sin(time * 1.5) : 1) : (awake ? 1 : T.sleepGlow) * eyeMul * MC[5] * emoPose.glow * glowBoost;
        if (breathe) busy = true;
        const dg = g - shared.uGlow.value;
        if (Math.abs(dg) > 0.002) { shared.uGlow.value += dg * (1 - Math.exp(-dt * 6)); busy = true; }
        if (blinkT >= 0) { // blink: the painted eyes go dark for 0.14 s, then ease back up with the glow above
          blinkT += dt; busy = true;
          if (blinkT < 0.14) shared.uGlow.value = Math.min(shared.uGlow.value, g * 0.06); else blinkT = -1;
        }
      }
      if (emoPose.tint > 0.002) { emoTintOn = true; _emoCol.setRGB(emoPose.tr, emoPose.tg, emoPose.tb); shared.uEye.value.copy(eyeBase).lerp(_emoCol, emoPose.tint); }
      else if (emoTintOn) { emoTintOn = false; shared.uEye.value.copy(eyeBase); }
      // idle motion of worn items (balloon sway, halo bob); rest pose under reduced motion
      for (let i = 0; i < SLOTS.length; i++) {
        const w = R.wear[SLOTS[i]][cur ? cur[SLOTS[i]] : 0];
        if (w && w.idle) { idleStep(w.g, rm ? 0 : time); if (IDLE_ITEMS_KEEP_RENDERING && !rm) busy = true; }
      }

      // mood icon. It floats above the tallest thing the bot wears (the worn-fit box `fit`), not at a fixed height over the bare head.
      const topY = Math.max(R.headTop.y, fit.cy + fit.hh * 0.5);
      const want = MOOD_ICON[mi];
      const fi = 1 - Math.exp(-dt * 10);
      if (want !== iconShown) {
        iconA += (0 - iconA) * fi;
        if (iconA < 0.05) { iconShown = want; iconA = 0; if (want >= 0) iconTex.offset.x = want * 0.25; }
        busy = true;
      } else {
        const goal = want >= 0 && dxCur < 0.05 && !ghostOn && emo.state === 'idle' ? 1 : 0;
        const di = goal - iconA;
        if (Math.abs(di) > 0.01) { iconA += di * fi; busy = true; } else iconA = goal;
      }
      iconSprite.visible = iconA > 0.02;
      iconSprite.material.opacity = iconA;
      if (iconSprite.visible) {
        const fl = rm ? 0 : Math.sin(phase * 0.7) * R.fit.hh * 0.015;
        iconSprite.position.y = topY + R.fit.hh * 0.12 + fl;
        clampBelowHeader(iconSprite, R.fit.hh * 0.2);
      }

      // emotion icons: pool sprites follow the head (bot-local head top plus the bot's own lift and step)
      const showFx = dxCur < 0.05 && !ghostOn;
      const hz = R.headTop;
      for (let i = 0; i < POOL; i++) {
        const sp = fxSprites[i], k = emoFx.kind[i];
        if (k < 0 || !showFx || (k === ZZZ_FX && iconA > 0.05 && iconShown === MOOD_ICON[3])) { if (sp.visible) sp.visible = false; continue; } // never two Zzz at once: the mood icon wins (R25.5)
        if (sp.userData.k !== k) { sp.userData.k = k; sp.material.map = fxTex[k]; }
        sp.visible = true;
        sp.position.set(hz.x + emoFx.x[i] * hh, topY + bot.position.y + emoFx.y[i] * hh, hz.z + bot.position.z);
        sp.scale.setScalar(emoFx.s[i] * hh);
        sp.material.opacity = emoFx.a[i];
        clampBelowHeader(sp, emoFx.s[i] * hh);
      }

      // dissect and Ghost Vision
      dxCur = rm ? dxGoal : lerp(dxCur, dxGoal, 1 - Math.exp(-dt * 5));
      if (Math.abs(dxCur - dxGoal) < 0.002) dxCur = dxGoal; else busy = true;
      stepDissect(rm);
      xr = rm ? xrGoal : lerp(xr, xrGoal, 1 - Math.exp(-dt * 5));
      if (Math.abs(xr - xrGoal) < 0.002) xr = xrGoal; else busy = true;
      if (xr > 0.01 || ghostOn) {
        applyXray();
        const pulse = rm ? 0 : 0.2 * Math.sin(time * 3);
        for (let j = 0; j < R.orbs.length; j++) R.orbs[j].m.material.opacity = xr * (0.8 + pulse);
      }
    }

    // camera: orbit (lab), eased fit, scroll director (landing)
    const kc = rm ? 1 : 1 - Math.exp(-dt * 10);
    if (Math.abs(oAzg - oAz) + Math.abs(oElg - oEl) + Math.abs(oZg - oZ) > 0.0005) { oAz += (oAzg - oAz) * kc; oEl += (oElg - oEl) * kc; oZ += (oZg - oZ) * kc; camDirty = true; busy = true; }
    const kf = rm ? 1 : 1 - Math.exp(-dt * 6);
    if (Math.abs(fit.cy - fitC.cy) + Math.abs(fit.hh - fitC.hh) + Math.abs(fit.hw - fitC.hw) > 0.0005) { fitC.cy += (fit.cy - fitC.cy) * kf; fitC.hh += (fit.hh - fitC.hh) * kf; fitC.hw += (fit.hw - fitC.hw) * kf; camDirty = true; busy = true; }
    if (view) {
      const k = rm ? 1 : 1 - Math.exp(-dt * 3.2);
      let mv = 0;
      for (let i = 0; i < VF.length; i++) { const f = VF[i]; const d = vg[f] - vc[f]; mv += Math.abs(d); vc[f] += d * k; }
      if (mv > 0.0004) busy = true;
      if (mv > 0.0004 || camDirty) { applyView(); camDirty = false; } // camDirty: a resize or layout() in view mode re-applies the view even when no goal moved (R24.1)
    } else if (camDirty) placeCamera();

    if (W > 1 && H > 1) {
      if (composer) renderBloomed(dt); else renderer.render(scene, camera);
      updateLabels();
      perfFrames++;
    }
    if (PERF) {
      if (now - perfT > 500) { perfFps = (perfFrames * 1000) / Math.max(1, now - perfT); perfT = now; perfFrames = 0; perfDraw(false); }
    }
    if (busy) lastActive = performance.now();
    if (performance.now() - lastActive > IDLE_MS) { running = false; if (PERF) { perfDraw(true); perfT = 0; perfFrames = 0; } return; }
    raf = requestAnimationFrame(tick);
  }

  // ---------- first frame: build everything the loop will ever need, then compile it behind the intro ----------
  // ---------- selective bloom: lists are built once, the loop only swaps references (no traversal, no allocation) ----------
  const BLACK = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const dark = [], hide = [], botMeshes = [];
  let darkSave = [], hideSave = [], botSave = [];
  const bloomOn = (o) => o.layers.enable(BLOOM_LAYER);
  // Registers rigs and classifies everything under `root` for the bloom pass. At load: (scene, every rig). When a kind arrives
  // later: (that rig's group, [that rig]), so the lists grow without a scan of the whole scene.
  function bloomScan(root, rs) {
    rs.forEach((r) => {
      r.meshes.forEach((o) => { bloomOn(o); botMeshes.push(o); }); // eyes and glow finishes live in the bot shader
      r.orbs.forEach((o) => bloomOn(o.m));
    });
    root.traverse((o) => { // anything else with an emissive colour: rivet and ring lights, coil balls, lantern glass, trims
      if (!o.isMesh || o.layers.isEnabled(BLOOM_LAYER)) return;
      if ((Array.isArray(o.material) ? o.material : [o.material]).some((m) => m.isMeshStandardMaterial && (m.emissive.getHex() !== 0 || m.emissiveMap))) bloomOn(o);
    });
    root.traverse((o) => {
      if (o === scene || o === root || o.isLight || o.layers.isEnabled(BLOOM_LAYER)) return;
      if (o.isMesh) {
        if ((Array.isArray(o.material) ? o.material : [o.material]).some((m) => m.transparent)) hide.push(o); // blob, lever hit sphere: not occluders
        else dark.push(o);
      } else if (o.isSprite || o.isLine || o.isPoints) hide.push(o);
    });
    darkSave = new Array(dark.length); hideSave = new Array(hide.length); botSave = new Array(botMeshes.length);
  }
  function setupBloom() {
    if (!composer) return;
    [seam, flashSprite, ...bolts, ...sparks].forEach(bloomOn);
    bloomScan(scene, rigs);
  }
  function renderBloomed(dt) {
    const sm = renderer.shadowMap;
    for (let i = 0; i < dark.length; i++) { darkSave[i] = dark[i].material; dark[i].material = BLACK; }
    for (let i = 0; i < hide.length; i++) { hideSave[i] = hide[i].visible; hide[i].visible = false; }
    if (ghostOn) for (let i = 0; i < botMeshes.length; i++) { botSave[i] = botMeshes[i].material; botMeshes[i].material = BLACK; }
    EMIT.value = 1; sm.autoUpdate = false; // shadows only matter in the normal pass
    try { bloomComposer.render(dt); } finally {
      EMIT.value = 0; sm.autoUpdate = true;
      for (let i = 0; i < dark.length; i++) dark[i].material = darkSave[i];
      for (let i = 0; i < hide.length; i++) hide[i].visible = hideSave[i];
      if (ghostOn) for (let i = 0; i < botMeshes.length; i++) botMeshes[i].material = botSave[i];
    }
    composer.render(dt);
  }

  function warm() {
    fxTex.forEach((x) => renderer.initTexture(x)); // upload the emotion icons now, not on the first click
    scene.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(hookGain); });
    setupBloom();
    const saved = [];
    scene.traverse((o) => {
      if (o === scene) return;
      saved.push([o, o.visible, o.frustumCulled]);
      if (!(embed && props.includes(o))) o.visible = true;
      o.frustumCulled = false;
    });
    props.forEach((p) => p.traverse((o) => { if (embed) o.visible = false; }));
    rigs.forEach((r) => r.orbs.forEach((o) => { o.m.visible = true; }));
    // direct render (snapshots) and composer render (screen) use different program variants: compile both now
    const run = () => { renderer.render(scene, camera); if (composer) renderBloomed(0); };
    // finishes
    for (let f = 0; f < FIN.length; f++) { rigs.forEach((r) => r.meshes.forEach((o) => { o.material = o.userData.byFinish[f]; })); run(); }
    // Ghost Vision
    rigs.forEach((r) => r.meshes.forEach((o) => { o.material = ghostMat; })); run();
    rigs.forEach((r) => r.meshes.forEach((o) => { o.material = o.userData.byFinish[0]; }));
    saved.forEach(([o, v, fc]) => { o.visible = v; o.frustumCulled = fc; });
    scene.updateMatrixWorld(true);
  }

  // ---------- kinds that arrive after load (R22.10) ----------
  const progCount = () => (renderer.info.programs ? renderer.info.programs.length : 0);
  // Prepares a freshly built rig for the loop: emissive gain on its materials, bloom lists, then the same warm-up the first kinds
  // get (every finish, Ghost Vision, direct and composer render), so showing it later costs no compile. Programs this adds are
  // counted as arrival programs and moved out of `since load` (design 22.6): the arrival is the load of that kind.
  function arrive(rig) {
    rig.group.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(hookGain); });
    if (composer) bloomScan(rig.group, [rig]);
    const before = progCount();
    const saved = [];
    rig.group.traverse((o) => { saved.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); // holders and orbs too, so every item compiles
    const run = () => { renderer.render(scene, camera); if (composer) renderBloomed(0); };
    try {
      for (let f = 0; f < FIN.length; f++) { rig.meshes.forEach((o) => { o.material = o.userData.byFinish[f]; }); run(); }
      rig.meshes.forEach((o) => { o.material = ghostMat; }); run();
    } finally {
      rig.meshes.forEach((o) => { o.material = o.userData.byFinish[0]; });
      saved.forEach(([o, v, fc]) => { o.visible = v; o.frustumCulled = fc; });
      scene.updateMatrixWorld(true);
    }
    const added = progCount() - before;
    if (added > 0) { arrivalProgs += added; progBase += added; }
    // the warm-up drew every object at once into the canvas: draw a proper frame in the same task, so it never reaches the screen
    if (W > 1 && H > 1) { if (composer) renderBloomed(0); else renderer.render(scene, camera); }
    poke();
  }

  // Loads, builds and compiles a kind. Resolves true when it is ready (also when it already was), false on failure (never rejects).
  function ensureKind(i) {
    if (!alive || !Number.isInteger(i) || i < 0 || i >= KINDS.length) return Promise.resolve(false);
    const st = kstate[i];
    if (st.s === 'ready') return Promise.resolve(true);
    if (st.s === 'loading') return st.promise;
    st.s = 'loading'; st.p = 0;
    emit('kindloading', { kind: i });
    st.promise = (async () => {
      let rig = null;
      try {
        const kd = await loadKind(loader, i, (p) => { st.p = p; emit('kindprogress', { kind: i, p }); });
        if (!alive) return false;
        rig = adopt(kd);
        st.s = 'loading'; // adopt marks the kind ready; it is only ready once it has been compiled
        arrive(rig);
        st.s = 'ready'; st.p = 1;
        emit('kindready', { kind: i });
        return true;
      } catch (err) {
        console.error('[workshop] could not load', KINDS[i], err);
        if (rig) { rigs.splice(rigs.indexOf(rig), 1); rigAt[i] = null; rig.group.removeFromParent(); }
        st.s = 'failed'; st.p = 0;
        emit('kindfail', { kind: i });
        return false;
      }
    })();
    return st.promise;
  }

  layout();
  if (W < 2) { W = Math.max(2, container.clientWidth || 800); H = Math.max(2, container.clientHeight || 600); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); composer?.setSize(W, H); deskPass?.uniforms.uSize.value.set(W, H); }
  rigs.forEach((r) => { r.group.visible = false; });
  switchRig(rigs[0].idx, false); // the first kind that loaded (normally opts.kinds[0])
  warm();
  onProgress?.(0.95);
  progBase = renderer.info.programs ? renderer.info.programs.length : 0;
  setRecipe({ ...DEFAULT, kind: rigs[0].idx }, { animate: stitchIntro });
  fitC.cy = fit.cy; fitC.hh = fit.hh; fitC.hw = fit.hw;
  placeCamera();
  poke();

  function dispose() {
    alive = false; cancelAnimationFrame(raf); ro.disconnect();
    window.removeEventListener('pointermove', onWinMove);
    ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach((n) => window.removeEventListener(n, onAct, { capture: true }));
    clearTimeout(idleTimer);
    fxTex.forEach((x) => x.dispose()); fxSprites.forEach((s) => s.material.dispose());
    document.removeEventListener('langchange', onLang);
    document.removeEventListener('visibilitychange', onVis);
    rmq.removeEventListener('change', onRm);
    setLabels(null);
    perfEl?.remove();
    rigs.forEach((r) => { r.meshes.forEach((o) => o.userData.byFinish.flat(2).forEach((m) => m.dispose())); });
    ghostMat.dispose(); orbGeo.dispose();
    draco.dispose(); // kept alive since load so later kinds can decode (ensureKind)
    renderer.dispose(); composer?.dispose(); bloomComposer?.dispose(); BLACK.dispose(); pmrem.dispose(); cv.remove();
  }

  // Renders one kind alone into a square transparent canvas, using the live renderer so tone mapping and colours match the screen.
  const _neutral = { head: new THREE.Euler(), sy: 1, z: 0, y: 0, rx: 0, ry: 0, rz: 0, sx: 1, al: 0, ar: 0, glow: 1 };
  function renderRig(rig, size, out) {
    const hidden = [...props, blob, ...bolts, flashSprite, iconSprite, seam, ...fxSprites];
    const was = hidden.map((o) => o.visible);
    hidden.forEach((o) => { o.visible = false; });
    const wasR = rigs.map((r) => r.group.visible);
    rigs.forEach((r) => { r.group.visible = r === rig; });
    const head = rig.slots.head.anim;
    _neutral.head.copy(head.rotation); _neutral.sy = bot.scale.y; _neutral.sx = bot.scale.x; _neutral.z = bot.position.z; _neutral.y = bot.position.y;
    _neutral.rx = bot.rotation.x; _neutral.ry = bot.rotation.y; _neutral.rz = bot.rotation.z;
    _neutral.al = rig.slots.armL.anim.rotation.z; _neutral.ar = rig.slots.armR.anim.rotation.z;
    // snapshots always show the bot at rest: no emotion pose, glow or eye colour shift
    _neutral.glow = shared.uGlow.value;
    shared.uGlow.value = _neutral.glow / Math.max(0.2, emoPose.glow);
    if (emoTintOn) shared.uEye.value.copy(eyeBase);
    head.rotation.set(0, 0, 0); bot.scale.set(1, 1, 1); bot.position.y = 0; bot.rotation.set(0, 0, 0);
    rig.slots.armL.anim.rotation.z = 0; rig.slots.armR.anim.rotation.z = 0;
    const ft = rig === R && cur ? wornFit(rig, cur) : rig.fit; // the current rig's avatar includes what is worn; other rigs stay bare
    const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 60);
    const tanH = Math.tan((cam.fov * Math.PI) / 360);
    const dist = Math.max(ft.hh * 1.15, ft.hw * 2 * 1.15) / (2 * tanH);
    cam.position.set(0, ft.cy + dist * 0.05, dist + bot.position.z);
    cam.lookAt(0, ft.cy, bot.position.z);
    try {
      GAIN.value = 1; // snapshots are drawn without bloom, so no emissive boost
      renderer.setPixelRatio(1);
      renderer.setSize(size, size, false);
      renderer.render(scene, cam);
      out.getContext('2d').drawImage(renderer.domElement, 0, 0, size, size);
    } finally {
      GAIN.value = BLOOM_ON ? BLOOM.gain : 1;
      hidden.forEach((o, i) => { o.visible = was[i]; });
      rigs.forEach((r, i) => { r.group.visible = wasR[i]; });
      head.rotation.copy(_neutral.head); bot.scale.set(_neutral.sx, _neutral.sy, _neutral.sx); bot.position.y = _neutral.y;
      bot.rotation.set(_neutral.rx, _neutral.ry, _neutral.rz);
      rig.slots.armL.anim.rotation.z = _neutral.al; rig.slots.armR.anim.rotation.z = _neutral.ar;
      shared.uGlow.value = _neutral.glow;
      if (emoTintOn) { _emoCol.setRGB(emoPose.tr, emoPose.tg, emoPose.tb); shared.uEye.value.copy(eyeBase).lerp(_emoCol, emoPose.tint); }
      layout();
    }
    poke();
    return out;
  }
  const blank = (size) => { const c = document.createElement('canvas'); c.width = c.height = size; return c; };

  return {
    events,
    // false only for a GLB item (hat_witch) whose file failed to load; every other item is built in code and always ready
    itemReady(id) { return glbReady(id); },
    setRecipe,
    // draws one frame right now (layout, camera, render) without waiting for the rAF loop; used for the first frame of small
    // windows and for hidden documents, where rAF never fires. snap = true also takes the worn-fit camera at once instead of easing
    // to it (the embed page, R28.2: until the loop has run, the eased fit is still the bare bot's)
    renderNow(snap = false) {
      if (!alive) return;
      if (snap) { fitC.cy = fit.cy; fitC.hh = fit.hh; fitC.hw = fit.hw; }
      layout();
      placeCamera();
      if (W > 1 && H > 1) { if (composer) renderBloomed(0); else renderer.render(scene, camera); }
    },
    // plain numbers for ?debug=1 logging
    debugInfo() {
      const p = camera.position, d = Math.hypot(p.x, p.y - fitC.cy, p.z);
      const r3 = (v) => Math.round(v * 1000) / 1000;
      return {
        recipe: cur, kind: cur ? KINDS[cur.kind] : null, rigVisible: R ? R.group.visible : null, W, H, dpr: renderer.getPixelRatio(),
        canvas: [cv.width, cv.height], fit: { cy: r3(fit.cy), hh: r3(fit.hh), hw: r3(fit.hw) }, fitBox: fit.box ? [fit.box.min.toArray().map(r3), fit.box.max.toArray().map(r3)] : null, fitC: { cy: r3(fitC.cy), hh: r3(fitC.hh), hw: r3(fitC.hw) },
        camera: { pos: [r3(p.x), r3(p.y), r3(p.z)], dist: r3(d), fov: camera.fov, aspect: r3(camera.aspect), near: camera.near, far: camera.far },
        running, paused, hidden: document.hidden, bloom: !!composer, items: R ? SLOTS.map((s) => itemId(cur, s)) : [],
        kinds: KINDS.map((k, i) => `${k}:${kstate[i].s}`),
      };
    },
    powerOn,
    isAwake: () => awake,
    isPowering: () => !!seq,
    setBottomInset(px) { insetBottom = Math.max(0, px | 0); camDirty = true; layout(); },
    setRightInset(px) { insetRight = Math.max(0, px | 0); camDirty = true; layout(); },
    // claim screen: the bot steps forward and its head pops up; false steps back
    claim(on) { stepGoal = on ? 1 : 0; if (on) popT = 0; camDirty = true; poke(); },
    // claim sheet on a narrow screen (R28.10): the lowest pixel of the page's top bar, in CSS px; the bot is fitted below it. 0 = off
    setTopInset(px) { const v = Math.max(0, Math.round(+px) || 0); if (v === topClaim) return; topClaim = v; camDirty = true; poke(); },
    // share and embed views: skip the power-on sequence
    wakeNow() { awake = true; poke(); },
    sleepNow() { if (!seq) { awake = false; poke(); } },
    // dissect: v 0..1 floats the parts apart (eased; snaps under reduced motion). Labels need setLabels(host).
    exploded(v) { dxGoal = clamp(v, 0, 1); poke(); },
    get explodedAmount() { return dxCur; },
    setLabels,
    // dissect cards stay clear of this element (build.js passes the POWER ON wrap); null clears it
    setLabelKeepOut(el) { keep = el || null; setLabelsDirty(); poke(); },
    // Ghost Vision: v 0..1
    setXray(v) { xrGoal = clamp(v, 0, 1); poke(); },
    // landing page hooks
    setLab(o) { Object.assign(L, o); labDirty = true; poke(); },
    // v: eye glow multiplier (null = automatic). pulse: breathing depth 0..0.5 around v (ignored under reduced motion)
    setEyeGlow(v, pulse = 0) { glowOv = v; glowPulse = v === null ? 0 : clamp(+pulse || 0, 0, 0.5); poke(); },
    // landing hero: scales the bloom strength so the lit eyes bleed into the dark (1 = the normal look); a uniform write, no new program
    setBloomBoost(k) { bloomK = clamp(+k || 1, 1, 3); if (bloomPass) bloomPass.strength = BLOOM.strength * bloomK; poke(); },
    // desktop companion: multiplies the eye glow (night mode) and closes the eyes for a moment
    setGlowBoost(v) { glowBoost = clamp(+v || 1, 0.2, 3); poke(); },
    blink() { if (!seq) { blinkT = 0; poke(); } },
    setStage(on) { stageOn = !!on; if (!embed) props.forEach((o) => { o.visible = stageOn; }); blob.visible = LAB && stageOn; poke(); },
    // scroll camera: az/el radians, zoom (1 = bot fills about 74% of the height), cx/cy = bot centre as screen fractions, dy = target shift in bot heights
    setView(v) {
      Object.assign(vg, v);
      if (!view) { // first call: snap to the goal and apply it now, so the very first frame is right (R24.1). Later goals ease.
        view = true; Object.assign(vc, vg); layout(); applyView();
        if (W >= 2) camDirty = false;
      } else if (reduced()) { Object.assign(vc, vg); applyView(); }
      poke();
    },
    // zoom/cx/cy that put the bot centre at pixel (x, y) with an apparent height of h pixels
    viewFor({ x, y, h }) {
      return { zoom: clamp((fit.hh * H) / (2 * LY.tanH * dist0() * Math.max(8, h)), 0.3, 14), cx: x / W, cy: y / H };
    },
    // lab hooks
    hop,
    // desktop pet feeding: a short head bob (none under reduced motion)
    chomp() { if (!reduced()) chompT = 0; poke(); },
    pulse() { hop(); setFlash(0.4, 1.6, 0.8, 1.2, 0.35, 2, false); flashT = 0; startSeam(R.slots.body); emit('stitch'); },
    // desktop pet Trick: a burst of small star glints around the bot (warm gold and the eye colour, about 0.8 s) with a light, small
    // flash: a glow about the size of the head (alpha 0.5 at most), a mild key and exposure pop. Nothing under reduced motion
    // (the caller adds its own soft glow). It replaces the flash pulse() may have just started, so the Trick's spark stays readable.
    sparkle() {
      if (!R || reduced()) return;
      for (let i = 0; i < SPARK_N; i++) {
        spA[i] = ((i + Math.random() * 0.8) / SPARK_N) * Math.PI * 2; // spread round the bot
        spR[i] = 0.55 + Math.random() * 0.55;
        spD[i] = Math.random() * (SPARK_S - SPARK_LIFE);
        spZ[i] = 0.04 + Math.random() * 0.04; // size in bot heights: 0.04 to 0.08
        spP[i] = Math.random() * 6.2832;
        sparks[i].material.color.copy(i % 2 ? shared.uEye.value : SPARK_GOLD).multiplyScalar(BLOOM_ON ? 1.5 : 1);
      }
      const head = R.slots.head.size;
      setFlash(0.5, Math.max(0.3, Math.max(head.x, head.y) * 1.9), 0.3, 0.3, 0.08, 1, true); // a halo round the head: alpha 0.3, no HDR push
      sparkT = 0; flashT = 0;
      poke();
    },
    resetView() { oAzg = 0; oElg = 0.12; oZg = 1; if (view) { Object.assign(vc, vg); camDirty = true; } poke(); },
    setLeverEnabled(on) { leverOn = !!on; },
    setPaused(v) { paused = !!v; if (!paused) { emo.touch(nowS()); poke(); } },
    // emotion: idle, happy, thinking, sad, sleepy, startled, celebrate. Returns false for an unknown name.
    emote(name) { const ok = emo.setEmotion(name, nowS()); if (ok) poke(); return ok; },
    get emotion() { return emo.state; },
    // viewport position (px) of the top of the head, written into `out` ({x, y}); used to place the speech bubble
    headScreen(out) {
      if (!R || W < 2) return out;
      _hs.set(R.headTop.x, R.headTop.y + R.fit.hh * 0.04, R.headTop.z).applyMatrix4(bot.matrixWorld).project(camera);
      out.x = (_hs.x * 0.5 + 0.5) * W + labRect.l;
      out.y = (-_hs.y * 0.5 + 0.5) * H + labRect.t;
      return out;
    },
    // desktop pet: the viewport rectangle (px) of the eased worn-fit box, written into `out` ({x, y, w, h}). Read-only, no allocation.
    // The native window uses it as the bot's hit area. It ignores the hop, so callers pad it.
    // fit.hh is the FULL height of the box (wornFit, placeCamera and viewFor all use it that way) and fit.hw the half width.
    botScreen(out) {
      if (!R || W < 2) { out.x = out.y = out.w = out.h = 0; return out; }
      camera.updateMatrixWorld();
      const hw = fitC.hw, zw = fitC.hw * 0.5, y0 = fitC.cy - fitC.hh * 0.5, y1 = fitC.cy + fitC.hh * 0.5;
      let x0 = 1e9, x1 = -1e9, yy0 = 1e9, yy1 = -1e9;
      for (let i = 0; i < 8; i++) {
        _hs.set(i & 1 ? hw : -hw, i & 2 ? y1 : y0, i & 4 ? zw : -zw).project(camera);
        const px = (_hs.x * 0.5 + 0.5) * W + labRect.l, py = (-_hs.y * 0.5 + 0.5) * H + labRect.t;
        if (px < x0) x0 = px; if (px > x1) x1 = px;
        if (py < yy0) yy0 = py; if (py > yy1) yy1 = py;
      }
      out.x = x0; out.y = yy0; out.w = x1 - x0; out.h = yy1 - yy0;
      return out;
    },
    // desktop pet: aim the eyes at a viewport point (it may lie outside the canvas, even outside the window), same clamping as a
    // pointer move. Unlike a pointermove it is not user input, so it does not restart the idle-sleep timer.
    gazeAt(x, y) {
      if (!(Number.isFinite(x) && Number.isFinite(y))) return;
      gaze.touch = false;
      setGaze({ clientX: x, clientY: y });
      poke();
    },
    poke,
    // pre-rendered cards, one transparent canvas per kind that is ready (the lab no longer calls this: its picker uses images)
    thumbnails(size = 320) { return rigs.map((r) => renderRig(r, size, blank(size))); },
    // one ready kind alone (kind index or name), transparent, square; null when that kind is not ready
    thumbnail(kind, size = 360) {
      const i = typeof kind === 'string' ? KINDS.indexOf(kind) : kind;
      const rig = Number.isInteger(i) ? rigAt[i] : null;
      return rig ? renderRig(rig, size, blank(size)) : null;
    },
    // R22.10: kinds on demand. ensureKind resolves true when the kind is built and compiled, false on failure; never rejects.
    ensureKind,
    kindState(i) { return kstate[i] ? kstate[i].s : 'idle'; },
    kindProgress(i) { return kstate[i] ? kstate[i].p : 0; },
    // the current kind alone, transparent, square
    snapshot(size = 1024) { return renderRig(R, size, blank(size)); },
    dispose,
    get renderer() { return renderer; },
  };
}
