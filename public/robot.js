// BT-4（第八版）：同一個 3D 引擎，兩種模式
//   story（index.html）：舞台固定在背後，每個 [data-key] 是鏡頭關鍵格，捲動時在兩格之間內插。
//   play（play.html）：像車廠配置器，自由轉、縮放；燈光場景、光色、透視、拆解、模組都由面板控制。
// 文案在 i18n.js（中／英），切換語言時重畫動態內容。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { market } from './market.js?v=1';
import { t, bot, applyLang, getLang } from './i18n.js?v=3';

const V3 = THREE.Vector3;
const PLAY = document.body.dataset.mode === 'play';
const MOBILE = innerWidth <= (PLAY ? 900 : 760);
const $ = (id) => document.getElementById(id);
const arrow = '<i class="circ" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M6 3l5 5-5 5"/></svg></i>';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let accentHex = 0x19c27f;
// 會被語言切換事件用到的狀態，先宣告（applyLang 會同步觸發 langchange）
let tpsSmooth = 0, coreSpeed = 0.5, playSel = -1, pulseOn = true, autoDemo = null, io = null;
let playTick = () => {}, dockH = 0;

/* ---------- 文案：靜態的交給 i18n，動態的（模組段、規格表、試玩卡片）在這裡依語言重畫 ---------- */
function renderStoryCopy() {
  for (let i = 0; i < 4; i++) {
    const b = bot(i), el = $('m' + i);
    const wasIn = el.querySelector('.copy.in');
    el.innerHTML = `<div class="copy reveal${wasIn ? ' in' : ''}">
      <p class="label"><span class="no">0${i + 1}</span><i class="rule"></i>${esc(b.part)}</p>
      <h2 class="title">${esc(b.name)}</h2>
      <p class="part">${esc(b.where)}</p>
      <p class="body">${esc(b.desc)}</p>
      <dl class="facts"><div><dt>${t('mod.safe')}</dt><dd>${esc(b.safe)}</dd></div><div><dt>${t('mod.price')}</dt><dd class="price">US$5</dd></div></dl>
      <a class="cta" href="${b.url}" target="_blank" rel="noopener"><span>${t('mod.cta')}</span>${arrow}</a>
    </div>`;
    if (io) io.observe(el.firstElementChild);
  }
  $('specTable').innerHTML = `<div class="spec-row head" role="row"><span>${t('specs.no')}</span><span>${t('specs.module')}</span><span>${t('specs.what')}</span><span>${t('specs.safe')}</span><span>${t('specs.price')}</span><span></span></div>`
    + [0, 1, 2, 3].map((i) => { const b = bot(i); return `<div class="spec-row" role="row"><span class="no">0${i + 1}</span><span class="nm">${esc(b.name)}</span>
      <span class="what">${esc(b.desc)}</span><span class="safe">${esc(b.safe)}</span><span class="pr">US$5</span>
      <a href="${b.url}" target="_blank" rel="noopener" aria-label="${esc(t('mod.cta'))} · ${esc(b.name)}">${arrow}</a></div>`; }).join('');
}
function fillCard(i) {
  const b = bot(i);
  setText('pcNo', `0${i + 1}`); setText('pcPart', b.part); setText('pcName', b.name);
  setText('pcWhere', b.where); setText('pcDesc', b.desc); setText('pcSafe', b.safe);
  $('pcLink').href = b.url;
}
function renderModChips() {
  const box = $('modChips');
  if (!box) return;
  box.innerHTML = [0, 1, 2, 3].map((i) => `<button type="button" class="mod-chip" data-mod="${i}" aria-pressed="${i === playSel}"><b>0${i + 1}</b><span>${esc(bot(i).name)}</span></button>`).join('');
}
function setText(id, v) { const el = $(id); if (el) el.textContent = v; }
if (!PLAY) {
  io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.25 });
  document.querySelectorAll('.hero-copy, .scene .copy').forEach((el) => { el.classList.add('reveal'); io.observe(el); });
}
document.addEventListener('langchange', () => {
  if (!PLAY) renderStoryCopy();
  else { renderModChips(); if (playSel >= 0) fillCard(playSel); }
  updateTicker();
});
applyLang();

/* ---------- renderer ---------- */
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);
const camera = new THREE.PerspectiveCamera(MOBILE ? 32 : 24, 1, 0.05, 80);
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);

const canvasTex = (draw, w = 512, h = 512) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  return tx;
};
const radialTex = (stops, size = 512) => canvasTex((g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
}, size, size);

/* ---------- 燈光場景（試玩可切換；首頁固定用 studio） ---------- */
// bg：背景放射漸層；env：反射用的柔光箱 [寬, 高, 位置, 顏色, 亮度]；key／rim：主燈和輪廓燈；floor／pool：地面顏色和光池
const LIGHTS = {
  studio: {
    bg: [[0, '#1c2c48'], [0.35, '#0d1626'], [0.75, '#05070c'], [1, '#030407']], envBg: '#020306',
    env: [[6, 6, [0, 9, 1.5], '#ffffff', 2.4], [1.4, 7, [-6, 3, 3], '#fff1e0', 1.6], [1.4, 7, [6, 3, -3], '#a9c8ff', 2.2], [6, 1.2, [0, 1.5, -7], '#7f9fd6', 0.8], [4, 1, [2, 0.5, 6], '#ffffff', 0.5]],
    key: ['#fff6ec', 2.2, 6.5], rim: ['#8fb6ff', 2.6], hemi: ['#3a4a66', '#020203', 0.35],
    floor: '#0a0d13', pool: 'rgba(120,160,230,0.32)', shadow: 0.6, exposure: 1.0,
  },
  showroom: {
    bg: [[0, '#fbfbfb'], [0.5, '#e6e7e9'], [1, '#c9ccd0']], envBg: '#b9bcc1',
    env: [[8, 8, [0, 9, 1], '#ffffff', 2.6], [2, 8, [6, 2, 3], '#ffffff', 1.7], [2, 8, [-6, 2, 2], '#ffffff', 1.4], [8, 2, [0, 1, -7], '#ffffff', 1.0]],
    key: ['#ffffff', 1.7, 7], rim: ['#ffffff', 0.7], hemi: ['#ffffff', '#9aa0a8', 0.9],
    floor: '#dfe1e4', pool: 'rgba(255,255,255,0)', shadow: 0.28, exposure: 0.95,
  },
  dusk: {
    bg: [[0, '#4a2a1a'], [0.35, '#1d100b'], [0.75, '#080406'], [1, '#030203']], envBg: '#050304',
    env: [[5, 4, [0, 9, 1], '#ffd9b8', 1.2], [1.6, 7, [-6, 2, 3], '#ff9a52', 2.6], [1.4, 7, [6, 3, -3], '#8f97e0', 1.1], [6, 1, [0, 1, -7], '#5a3a6a', 0.5]],
    key: ['#ffb27a', 2.8, 3.2], rim: ['#9aa2e6', 1.1], hemi: ['#5a3a30', '#050203', 0.3],
    floor: '#120b09', pool: 'rgba(255,150,80,0.26)', shadow: 0.65, exposure: 1.0,
  },
  spot: {
    bg: [[0, '#16181c'], [0.3, '#08090b'], [1, '#000000']], envBg: '#000000',
    env: [[3, 3, [0, 9, 0.5], '#ffffff', 4.2], [1, 6, [-6, 3, 2], '#ffffff', 0.5], [6, 0.6, [0, 1, -7], '#30343c', 0.4]],
    key: ['#ffffff', 3.6, 9], rim: ['#c8d2e0', 1.0], hemi: ['#2a2c30', '#000000', 0.25],
    floor: '#060606', pool: 'rgba(255,255,255,0.42)', shadow: 0.75, exposure: 1.05,
  },
};
const envCache = {}, bgCache = {}, poolCache = {};
function envFor(name) {
  if (envCache[name]) return envCache[name];
  const L = LIGHTS[name], env = new THREE.Scene();
  env.background = new THREE.Color(L.envBg);
  for (const [w, h, p, col, k] of L.env) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...p); m.lookAt(0, 1, 0); env.add(m);
  }
  return (envCache[name] = pmrem.fromScene(env, 0.03).texture);
}
const bgFor = (name) => bgCache[name] || (bgCache[name] = canvasTex((g, w, h) => {
  const gr = g.createRadialGradient(w * 0.46, h * 0.37, 20, w / 2, h / 2, w * 0.74);
  LIGHTS[name].bg.forEach(([o, c]) => gr.addColorStop(o, c));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}, 1024, 1024));
const poolFor = (name) => poolCache[name] || (poolCache[name] = radialTex([[0, LIGHTS[name].pool],
  [name === 'spot' ? 0.38 : 0.5, LIGHTS[name].pool.replace(/[\d.]+\)$/, (m) => (parseFloat(m) * 0.3).toFixed(3) + ')')], [1, 'rgba(0,0,0,0)']]));

const key = new THREE.DirectionalLight(0xffffff, 2);
key.castShadow = true;
key.shadow.mapSize.setScalar(MOBILE ? 1024 : 2048);
Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 3, bottom: -1.6, near: 1, far: 18 });
key.shadow.bias = -0.0005;
key.shadow.radius = 4;
const rim = new THREE.DirectionalLight(0xffffff, 2);
rim.position.set(-3.5, 3.2, -4.5);
const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0.3);
scene.add(key, rim, hemi);

const floorMat = new THREE.MeshStandardMaterial({ color: 0x0a0d13, roughness: 0.55, metalness: 0.2, transparent: true,
  alphaMap: radialTex([[0, '#fff'], [0.45, '#fff'], [1, '#000']]), envMapIntensity: 0.22 });
const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 96), floorMat);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
const poolMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const pool = new THREE.Mesh(new THREE.CircleGeometry(2.2, 64), poolMat);
pool.rotation.x = -Math.PI / 2;
pool.position.y = 0.002;
const shadowMat = new THREE.ShadowMaterial({ opacity: 0.6 });
const shadowCatcher = new THREE.Mesh(new THREE.CircleGeometry(4, 64), shadowMat);
shadowCatcher.rotation.x = -Math.PI / 2;
shadowCatcher.position.y = 0.003;
shadowCatcher.receiveShadow = true;
floor.renderOrder = -2; pool.renderOrder = -1;
scene.add(floor, pool, shadowCatcher);

let lightName = 'studio', keyAngle = 0.7, keyHeight = 6.5;
const placeKey = () => key.position.set(Math.sin(keyAngle) * 4, keyHeight, Math.cos(keyAngle) * 4);
function applyLight(name) {
  const L = LIGHTS[name];
  lightName = name;
  scene.background = bgFor(name);
  scene.environment = envFor(name);
  key.color.set(L.key[0]); key.intensity = L.key[1]; keyHeight = L.key[2];
  rim.color.set(L.rim[0]); rim.intensity = L.rim[1];
  hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2];
  floorMat.color.set(L.floor);
  poolMat.map = poolFor(name); poolMat.needsUpdate = true;
  pool.scale.setScalar(name === 'spot' ? 0.8 : 1);
  shadowMat.opacity = L.shadow;
  renderer.toneMappingExposure = L.exposure;
  document.body.dataset.light = name;
  placeKey();
}
applyLight('studio');

/* ---------- 材質 ---------- */
const M = {
  shell: new THREE.MeshPhysicalMaterial({ color: 0xeeede9, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.18, transparent: true, side: THREE.DoubleSide, envMapIntensity: 1.0 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transmission: 1, thickness: 0.02, ior: 1.47, transparent: true, envMapIntensity: 1.3 }),
  graphite: new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.45, metalness: 0.6, envMapIntensity: 0.9 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xc7cbd1, roughness: 0.32, metalness: 1, envMapIntensity: 1.0 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x8d9299, roughness: 0.42, metalness: 0.9, envMapIntensity: 0.9 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.9 }),
  pcb: new THREE.MeshStandardMaterial({ color: 0x1f2a26, roughness: 0.6, metalness: 0.2 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc9a456, roughness: 0.35, metalness: 1 }),
  lens: new THREE.MeshPhysicalMaterial({ color: 0x0b0e12, roughness: 0.04, clearcoat: 1 }),
  hose: new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.75, metalness: 0.2 }),
  visor: new THREE.MeshPhysicalMaterial({ color: 0x0d1014, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, envMapIntensity: 1.4 }),
};
M.shell2 = M.shell.clone(); M.shell2.color.set(0xb9bcc1); M.shell2.roughness = 0.48;
M.pack = M.shell.clone(); M.pack.color.set(0x8f949b); Object.assign(M.pack, { roughness: 0.4, metalness: 0.35, clearcoat: 0.4 });
const FADE = [M.shell, M.shell2, M.pack];
const accentGlow = new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.5, roughness: 0.4 });
const MATMAP = { shell: M.shell, shell2: M.shell2, pack: M.pack, graphite: M.graphite, chrome: M.chrome, steel: M.steel, rubber: M.rubber,
  glass: M.glass, visor: M.visor, accent: accentGlow, pcb: M.pcb, gold: M.gold, hose: M.hose, lens: M.lens };
const SHELLS = new Set([M.shell, M.shell2, M.pack, M.glass, M.visor]);
const xrayMat = new THREE.ShaderMaterial({ // X 光：外殼邊緣發一圈冷色光（菲涅耳）
  uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color(0x8fb8ff) } },
  vertexShader: `varying vec3 vN; varying vec3 vV;
    void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0);
      vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform float uOpacity; uniform vec3 uColor; varying vec3 vN; varying vec3 vV;
    void main(){ float d = clamp(1.0-abs(dot(normalize(vN),normalize(vV))), 0.0, 1.0);
      gl_FragColor = vec4(uColor, (0.03 + pow(d, 2.2)*0.6)*uOpacity); }`,
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
});

/* ---------- 載入機身（TRELLIS.2 外殼切塊＋Blender 內部零件） ---------- */
const robot = new THREE.Group();
scene.add(robot);
const pickables = [], shells = [], parts = [], modules = [];
const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
const loadBar = $('loadBar');
const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync('models/bt4_tr.glb?v=4', (e) => {
  if (e.total) loadBar.style.setProperty('--p', (e.loaded / e.total).toFixed(3));
});
robot.add(gltf.scene);
const moduleOf = (o) => { while (o && o.userData.module === undefined) o = o.parent; return o; };
gltf.scene.traverse((o) => {
  if (o.userData.module !== undefined) {
    const accent = new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.2, roughness: 0.35, metalness: 0.1 });
    modules[o.userData.module] = { i: o.userData.module, group: o, accent, glow: 0.2 };
  }
});
const meshes = [];
gltf.scene.traverse((o) => o.isMesh && meshes.push(o));
for (const m of meshes) {
  const name = ((m.material && m.material.name) || '').replace(/\.\d+$/, '');
  let mat = MATMAP[name] || M.graphite;
  if (name === 'tr_shell') {
    if (!M.tr) { // AI 生成的外殼：沿用它自己的貼圖，改成雙面、可淡出
      M.tr = m.material;
      Object.assign(M.tr, { side: THREE.DoubleSide, transparent: true, roughness: 0.34, metalness: 0.12, envMapIntensity: 1.0 });
      FADE.push(M.tr);
      SHELLS.add(M.tr);
    }
    mat = M.tr;
  }
  const mod = moduleOf(m);
  if (name === 'accent' && mod) mat = modules[mod.userData.module].accent;
  m.material = mat;
  m.castShadow = mat !== M.glass;
  m.receiveShadow = true;
  pickables.push(m);
  if (SHELLS.has(mat)) {
    m.userData.shell = true;
    shells.push(m);
    const twin = new THREE.Mesh(m.geometry, xrayMat);
    twin.scale.setScalar(1.006);
    twin.renderOrder = 10;
    twin.visible = false;
    m.add(twin);
  }
}
gltf.scene.traverse((o) => {
  const d = o.userData;
  if (d.order === undefined) return;
  o.userData.base = o.position.clone();
  o.userData.baseRot = o.rotation.clone();
  parts.push({ obj: o, order: d.order, off: new V3(...d.off), spin: new V3(...d.spin), e: 0 });
});
const maxOrder = Math.max(...parts.map((p) => p.order));
const byName = (n) => gltf.scene.getObjectByName(n);
const iris = [...Array(10)].map((_, b) => byName('iris' + b)).filter(Boolean);
iris.forEach((b) => (b.userData.bx = b.position.x));
const spinners = [['core_gear', 1], ['core_gear2', -2]].map(([n, k]) => ({ o: byName(n), k })).filter((s) => s.o)
  .map((s) => ({ ...s, q0: s.o.quaternion.clone() }));
const memBoards = [0, 1, 2, 3].map((k) => byName('mem_board' + k)).filter(Boolean);
memBoards.forEach((b) => (b.userData.baseY = b.position.y));
const dishNode = byName('radar_dish');
const dishQ0 = dishNode ? dishNode.quaternion.clone() : null;
const _q = new THREE.Quaternion(), _ax = new V3();
robot.updateMatrixWorld(true);
const modPos = modules.map((m) => m.group.getWorldPosition(new V3()));

/* ---------- 地上的 BTC 24 小時走勢圈（幣安公開行情） ---------- */
// 一圈＝24 小時（留 10% 缺口分出頭尾），離中心越遠價格越高；最新價停在機身右前方，亮點會呼吸。
const PR_IN = 0.72, PR_OUT = 1.08, PR_END = 1.2, PR_SPAN = Math.PI * 2 * 0.9, PR_W = 0.009;
const prAngle = (i, n) => PR_END - PR_SPAN * (1 - i / Math.max(1, n - 1));
const prMat = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
const prFillMat = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
const prLine = new THREE.Mesh(new THREE.BufferGeometry(), prMat);
const prFill = new THREE.Mesh(new THREE.BufferGeometry(), prFillMat);
prLine.position.y = 0.006; prFill.position.y = 0.005;
const prBase = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xffffff, transparent: true, opacity: 0, dashSize: 0.025, gapSize: 0.04 }));
prBase.position.y = 0.005;
const prDot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 12), new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0 }));
const prPulse = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.036, 32), new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
prPulse.rotation.x = -Math.PI / 2;
[prFill, prBase, prLine, prPulse, prDot].forEach((o, i) => (o.renderOrder = 3 + i)); // 地板是半透明的，要排在它後面畫
scene.add(prLine, prFill, prBase, prDot, prPulse);
const polar = (a, r) => ({ x: Math.sin(a) * r, z: Math.cos(a) * r });
const strip = (inner, outer) => {
  const n = inner.length, pos = new Float32Array(n * 6), idx = [];
  for (let i = 0; i < n; i++) {
    pos.set([inner[i].x, 0, inner[i].z, outer[i].x, 0, outer[i].z], i * 6);
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
};
let prVersion = -1, prShow = 0;
function rebuildPriceRing() {
  const ser = market.series, n = ser.length;
  if (n < 2) return;
  const lo = Math.min(...ser), hi = Math.max(...ser), rng = hi - lo || 1;
  const R = ser.map((v) => PR_IN + ((v - lo) / rng) * (PR_OUT - PR_IN));
  const A = ser.map((_, i) => prAngle(i, n));
  prLine.geometry.dispose();
  prLine.geometry = strip(A.map((a, i) => polar(a, R[i] - PR_W)), A.map((a, i) => polar(a, R[i] + PR_W)));
  prFill.geometry.dispose();
  prFill.geometry = strip(A.map((a) => polar(a, R[0])), A.map((a, i) => polar(a, R[i])));
  const pts = [];
  for (let i = 0; i <= 120; i++) { const p = polar(prAngle(i, 121), R[0]); pts.push(new V3(p.x, 0, p.z)); }
  prBase.geometry.dispose();
  prBase.geometry = new THREE.BufferGeometry().setFromPoints(pts);
  prBase.computeLineDistances();
  const e = polar(A[n - 1], R[n - 1]);
  prDot.position.set(e.x, 0.018, e.z);
  prPulse.position.set(e.x, 0.007, e.z);
}

/* ---------- 光色：模組、走勢圈、介面強調色一起換 ---------- */
function setAccent(hex) {
  accentHex = hex;
  const c = new THREE.Color(hex);
  for (const m of modules) { m.accent.color.copy(c); m.accent.emissive.copy(c); }
  accentGlow.color.copy(c); accentGlow.emissive.copy(c);
  for (const m of [prMat, prFillMat, prDot.material, prPulse.material]) m.color.copy(c);
  document.documentElement.style.setProperty('--accent', '#' + c.getHexString());
}

/* ---------- 行情文字 ---------- */
function fmt(v, d) { return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function fmtChg(c) { return (c >= 0 ? '+' : '−') + Math.abs(c).toFixed(2) + '%'; }
function updateTicker() {
  const st = market.status, rpm = Math.round((coreSpeed * 60) / (Math.PI * 2));
  const tk = $('ticker');
  if (tk) tk.dataset.status = st;
  setText('tkStatus', t(st === 'live' ? 'tk.live' : st === 'offline' ? 'tk.offline' : 'tk.connecting'));
  if (market.btc) {
    const p = fmt(market.btc.price, 1);
    setText('tkBtc', p); setText('tkBtcChg', fmtChg(market.btc.chg)); setText('lvPrice', p); setText('ptPrice', p); setText('plBtc', p);
  }
  if (market.eth) { setText('tkEth', fmt(market.eth.price, 2)); setText('tkEthChg', fmtChg(market.eth.chg)); }
  setText('lvTps', st === 'live' ? tpsSmooth.toFixed(1) : '—');
  setText('lvRpm', rpm); setText('plRpm', rpm);
  if (market.updatedAt) setText('lvTime', new Date(market.updatedAt).toLocaleTimeString('en-GB', { hour12: false }));
}

/* ---------- 狀態：goal 是要去的值，cur 是畫面上的值（帶慣性） ---------- */
// az：水平角（0＝正前方），el：仰角，dist：距離，t*：對準點，ox/oy：機身在畫面上的位移（畫面寬高的比例），x：X 光，u：拆解
const goal = { az: 0.5, el: 0.08, dist: 6.4, tx: 0, ty: 0.98, tz: 0, ox: 0, oy: 0, x: 0, u: 0 };
const cur = { az: 1.4, el: 0.2, dist: 11, tx: 0, ty: 1, tz: 0, ox: 0.14, oy: 0.02, x: 0, u: 0 };
const selW = [0, 0, 0, 0];
let heroW = 0, liveW = 0, autoSpin = 0;
let drag = null, dragAz = 0, dragEl = 0, idle = 99;
const pointers = new Map();

/* ======================= story 模式：捲動關鍵格 ======================= */
const mp = (i, dy = 0) => [modPos[i].x, modPos[i].y + dy, modPos[i].z];
const KF = {
  hero:  { az: 0.5, el: 0.08, dist: 6.4, tgt: [0, 0.98, 0], ox: 0.14, oy: 0.02, x: 0, u: 0, sel: -1 },
  m0:    { az: 0.38, el: 0.04, dist: 1.9, tgt: mp(0, -0.04), ox: -0.17, oy: 0, x: 0, u: 0, sel: 0 },
  m1:    { az: -0.42, el: 0.06, dist: 2.3, tgt: mp(1), ox: 0.17, oy: 0, x: 0, u: 0, sel: 1 },
  m2:    { az: 0.32, el: 0.02, dist: 3.1, tgt: mp(2), ox: -0.21, oy: 0, x: 0.85, u: 0, sel: 2 },
  m3:    { az: Math.PI * 0.82, el: 0.12, dist: 2.5, tgt: mp(3), ox: 0.17, oy: 0, x: 0, u: 0, sel: 3 },
  xray:  { az: 0.22, el: 0.08, dist: 5.8, tgt: [0, 1.0, 0], ox: 0.16, oy: 0.03, x: 1, u: 0, sel: -1 },
  tear0: { az: 0.7, el: 0.12, dist: 6.4, tgt: [0, 1.0, 0], ox: 0.15, oy: 0.03, x: 0, u: 0, sel: -1 },
  tear1: { az: 1.9, el: 0.14, dist: 11, tgt: [0, 1.35, 0], ox: 0.15, oy: 0.03, x: 0, u: 1, sel: -1 },
  live:  { az: 0.95, el: 0.42, dist: 7.6, tgt: [0, 0.72, 0], ox: -0.16, oy: 0.02, x: 0, u: 0, sel: 1 },
  play:  { az: -0.6, el: 0.1, dist: 6.0, tgt: [0, 1.05, 0], ox: 0.16, oy: 0.02, x: 0.5, u: 0.22, sel: -1 },
  specs: { az: -0.9, el: 0.2, dist: 7.2, tgt: [0, 0.9, 0], ox: 0.16, oy: 0.02, x: 0, u: 0, sel: -1 },
};
if (MOBILE) for (const [k, f] of Object.entries(KF)) { // 手機：機身放上半部，文字在下半部
  f.ox = 0;
  f.oy = k === 'hero' ? 0.06 : 0.2;
  f.dist *= k.startsWith('m') ? 1.5 : 1.2;
}
const keyEls = PLAY ? [] : [...document.querySelectorAll('[data-key]')];
let keyTops = [];
const measureKeys = () => { keyTops = keyEls.map((el) => el.getBoundingClientRect().top + scrollY); };
const smooth = (x) => x * x * (3 - 2 * x);
function sampleScroll() {
  const y = scrollY;
  let i = 0;
  while (i < keyTops.length - 2 && y >= keyTops[i + 1]) i++;
  const span = keyTops[i + 1] - keyTops[i] || 1;
  const s = smooth(THREE.MathUtils.clamp((y - keyTops[i]) / span, 0, 1));
  const a = KF[keyEls[i].dataset.key], b = KF[keyEls[i + 1].dataset.key];
  const L = (p, q) => p + (q - p) * s;
  Object.assign(goal, { az: L(a.az, b.az), el: L(a.el, b.el), dist: L(a.dist, b.dist), tx: L(a.tgt[0], b.tgt[0]), ty: L(a.tgt[1], b.tgt[1]),
    tz: L(a.tgt[2], b.tgt[2]), ox: L(a.ox, b.ox), oy: L(a.oy, b.oy), x: L(a.x, b.x), u: L(a.u, b.u) });
  selW.fill(0);
  if (a.sel >= 0) selW[a.sel] += 1 - s;
  if (b.sel >= 0) selW[b.sel] += s;
  const at = (k) => (a === KF[k] ? 1 - s : 0) + (b === KF[k] ? s : 0);
  heroW = at('hero');
  liveW = at('live');
}
let updateChrome = () => {};
if (!PLAY) {
  const railEl = $('rail'), topEl = document.querySelector('.top'), specsSec = $('specs');
  const railSecs = [...document.querySelectorAll('[data-rail]')];
  const railBtns = railSecs.map((s) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<i></i><span>${s.dataset.rail}</span>`;
    b.setAttribute('aria-label', s.dataset.rail);
    b.addEventListener('click', () => s.scrollIntoView({ behavior: 'smooth' }));
    railEl.appendChild(b);
    return b;
  });
  updateChrome = () => { // 頂欄／側欄：蓋到淺色段時換深色字
    const r = specsSec.getBoundingClientRect();
    topEl.classList.toggle('on-paper', r.top < 40 && r.bottom > 40);
    railEl.classList.toggle('on-paper', r.top < innerHeight / 2 && r.bottom > innerHeight / 2);
    let c = 0;
    railSecs.forEach((s, k) => { if (s.getBoundingClientRect().top < innerHeight * 0.5) c = k; });
    railBtns.forEach((b, k) => b.setAttribute('aria-current', k === c));
  };
  $('tearTotal').textContent = parts.length;
  $('notifyForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const form = ev.target, btn = form.querySelector('button'), msg = $('notifyMsg');
    const say = (k, state) => { msg.dataset.i18n = k; msg.textContent = t(k); msg.dataset.state = state || ''; };
    const v = form.email.value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return say('notify.bad', 'err');
    btn.disabled = true; say('notify.sending');
    try {
      const r = await fetch('/api/notify', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: v, lang: getLang(), website: form.website.value }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { say('notify.ok', 'ok'); form.reset(); }
      else say(j.error === 'bad_email' ? 'notify.bad' : 'notify.err', 'err');
    } catch { say('notify.err', 'err'); }
    btn.disabled = false;
  });
}

/* ======================= play 模式：配置器面板 ======================= */
const HOME = { az: 0.55, el: 0.1, dist: 6.2, tx: 0, ty: 0.98, tz: 0 };
const xr = $('plXray'), tr = $('plTear');
function setXray(v) { goal.x = v / 100; if (xr) { xr.value = v; setText('plXrayVal', Math.round(v) + '%'); } }
function setTear(v) { goal.u = v / 1000; if (tr) { tr.value = v; setText('plTearVal', Math.round(v / 10) + '%'); } }
function focusModule(i) {
  playSel = i;
  const card = $('plCard');
  document.body.classList.toggle('card-open', i >= 0);
  renderModChips();
  if (i < 0) { card.hidden = true; Object.assign(goal, HOME); return; }
  fillCard(i);
  card.hidden = false;
  const p = modPos[i];
  Object.assign(goal, { tx: p.x, ty: p.y, tz: p.z, dist: MOBILE ? 3.4 : 2.9, el: 0.06,
    az: i === 3 ? Math.PI * 0.85 : i === 1 ? -0.35 : 0.35 });
  dragAz = 0; dragEl = 0; autoSpin = 0;
  if (i === 2 && goal.x < 0.8) setXray(85); // 記憶陣列在肚子裡，要透視才看得到
  if (goal.u > 0.15) { stopDemo(); setTear(0); }
}
let stopDemo = () => {};
if (PLAY) {
  $('plTotal').textContent = parts.length;
  Object.assign(goal, HOME);
  renderModChips();
  const tabs = [...document.querySelectorAll('.pl-tabs button')];
  const panels = [...document.querySelectorAll('.pl-panel')];
  const dock = document.querySelector('.pl-dock');
  const syncDockH = () => { dockH = dock.offsetHeight; document.documentElement.style.setProperty('--dockH', dockH + 'px'); };
  tabs.forEach((b) => b.addEventListener('click', () => {
    tabs.forEach((x) => x.setAttribute('aria-selected', x === b));
    panels.forEach((p) => (p.hidden = p.dataset.panel !== b.dataset.tab));
    syncDockH();
  }));
  syncDockH();
  addEventListener('resize', syncDockH);
  const press = (box, attr, val) => box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x.dataset[attr] === val));
  const lightSw = $('lightSw'), glowSw = $('glowSw');
  lightSw.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; applyLight(b.dataset.light); press(lightSw, 'light', b.dataset.light); });
  glowSw.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; setAccent(parseInt(b.dataset.glow, 16)); press(glowSw, 'glow', b.dataset.glow); });
  press(lightSw, 'light', 'studio'); press(glowSw, 'glow', '19c27f');
  const ang = $('plAngle');
  const readAngle = () => { keyAngle = THREE.MathUtils.degToRad(+ang.value); placeKey(); };
  ang.addEventListener('input', readAngle);
  readAngle();
  const pulseBtn = $('plPulse');
  pulseBtn.addEventListener('click', () => {
    pulseOn = !pulseOn;
    pulseBtn.setAttribute('aria-pressed', pulseOn);
    pulseBtn.dataset.i18n = pulseOn ? 'pl.on' : 'pl.off';
    pulseBtn.textContent = t(pulseBtn.dataset.i18n);
  });
  xr.addEventListener('input', () => setXray(+xr.value));
  tr.addEventListener('input', () => { stopDemo(); setTear(+tr.value); });
  document.querySelector('.pl-quick').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) setXray(+b.dataset.v); });
  const autoBtn = $('plAuto'), autoLbl = autoBtn.firstElementChild;
  const autoLabel = (k) => { autoLbl.dataset.i18n = k; autoLbl.textContent = t(k); };
  stopDemo = () => { autoDemo = null; autoBtn.setAttribute('aria-pressed', 'false'); autoLabel('pl.auto'); };
  autoBtn.addEventListener('click', () => {
    if (autoDemo) return stopDemo();
    if (playSel >= 0) focusModule(-1);
    autoDemo = { t: goal.u * 6 };
    autoBtn.setAttribute('aria-pressed', 'true');
    autoLabel('pl.stop');
  });
  $('modChips').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) focusModule(+b.dataset.mod === playSel ? -1 : +b.dataset.mod); });
  const spinBtn = $('plSpin');
  let spinOn = true;
  spinBtn.addEventListener('click', () => { spinOn = !spinOn; spinBtn.setAttribute('aria-pressed', spinOn); });
  $('plReset').addEventListener('click', () => { stopDemo(); focusModule(-1); setXray(0); setTear(0); dragAz = dragEl = autoSpin = 0; });
  playTick = (dt) => {
    if (spinOn && playSel < 0 && !drag && idle > 2.5) autoSpin += dt * 0.18;
    if (autoDemo) { // 6 秒拆開、停 1.5 秒、3 秒裝回、停 1 秒
      autoDemo.t = (autoDemo.t + dt) % 11.5;
      const s = autoDemo.t;
      setTear((s < 6 ? s / 6 : s < 7.5 ? 1 : s < 10.5 ? 1 - (s - 7.5) / 3 : 0) * 1000);
    }
  };
}

/* ---------- 拖曳旋轉、縮放、點模組 ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const cv = renderer.domElement;
function pickModule(ev) {
  ndc.set((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  for (const h of ray.intersectObjects(pickables, false)) {
    if (h.object.userData.shell && cur.x > 0.5) continue;
    const o = moduleOf(h.object);
    return o ? o.userData.module : -1;
  }
  return -1;
}
let pinch0 = 0;
cv.addEventListener('pointerdown', (ev) => {
  pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); drag = null; return; }
  drag = { x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY, id: ev.pointerId };
  idle = 0;
});
addEventListener('pointermove', (ev) => {
  if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (PLAY && pointers.size === 2) { // 雙指縮放
    const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch0 && d) goal.dist = THREE.MathUtils.clamp(goal.dist * (pinch0 / d), 1.6, 11);
    pinch0 = d; idle = 0;
    return;
  }
  if (drag && drag.id === ev.pointerId) {
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (PLAY || ev.pointerType !== 'touch' || Math.abs(dx) > Math.abs(dy)) { // 首頁手機上下滑是捲頁，左右滑才是轉
      dragAz -= dx * 0.006;
      if (PLAY || ev.pointerType !== 'touch') dragEl = THREE.MathUtils.clamp(dragEl + dy * 0.003, -0.2, PLAY ? 0.9 : 0.5);
    }
    drag.x = ev.clientX; drag.y = ev.clientY;
    idle = 0;
  } else if (ev.target === cv) cv.style.cursor = pickModule(ev) >= 0 ? 'pointer' : '';
});
const endPointer = (ev) => {
  pointers.delete(ev.pointerId);
  if (pointers.size < 2) pinch0 = 0;
  if (drag && drag.id === ev.pointerId) {
    if (Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 6 && ev.target === cv) {
      const i = pickModule(ev);
      if (PLAY) focusModule(i);
      else if (i >= 0) $('m' + i).scrollIntoView({ behavior: 'smooth' });
    }
    drag = null;
  }
};
addEventListener('pointerup', endPointer);
addEventListener('pointercancel', endPointer);
if (PLAY) {
  cv.style.touchAction = 'none';
  cv.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    goal.dist = THREE.MathUtils.clamp(goal.dist * (1 + ev.deltaY * 0.0012), 1.6, 11);
    idle = 0;
  }, { passive: false });
}

/* ---------- resize ---------- */
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  measureKeys();
}
addEventListener('resize', resize);
addEventListener('load', measureKeys);
resize();

/* ---------- loop ---------- */
const clock = new THREE.Clock();
const tmp = new V3();
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const hotEl = $('hotspot'), hotNo = $('hotNo'), tearCount = $('tearCount'), plParts = $('plParts');
const specsEl = $('specs'), tagEl = $('priceTag');
let irisOpen = 0, gearAng = 0, tkTimer = 0, lastSel = -1, lastCount = -1;

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;
  if (!PLAY) { sampleScroll(); updateChrome(); }
  else {
    playTick(dt);
    for (let i = 0; i < 4; i++) selW[i] = i === playSel ? 1 : 0;
    // 機身放在底部面板上方的空間裡
    const df = dockH / Math.max(1, innerHeight);
    goal.ox = playSel >= 0 && !MOBILE ? -0.13 : 0;
    goal.oy = MOBILE && playSel >= 0 ? 0.34 : df * 0.5 + 0.02; // 手機開卡片時，機身移到卡片上方
  }

  // 拖曳偏移：首頁放手 2.5 秒後回到這一段的角度；試玩模式不回彈
  idle += dt;
  if (!PLAY && !drag && idle > 2.5) { dragAz *= Math.exp(-dt * 1.2); dragEl *= Math.exp(-dt * 1.2); }
  const autoAz = PLAY ? autoSpin : Math.sin(time * 0.13) * 0.45 * heroW;
  const k = (r) => 1 - Math.exp(-dt * r);
  cur.az += (goal.az + dragAz + autoAz - cur.az) * k(3);
  cur.el += (THREE.MathUtils.clamp(goal.el + dragEl, -0.15, 1.2) - cur.el) * k(3);
  for (const n of ['dist', 'tx', 'ty', 'tz', 'ox', 'oy']) cur[n] += (goal[n] - cur[n]) * k(3);
  cur.x += (goal.x - cur.x) * k(4);
  cur.u += (goal.u - cur.u) * k(5);

  // 鏡頭：比 16:10 窄的桌機，鏡頭退後一點、機身再往旁邊讓
  const nar = MOBILE ? 1 : THREE.MathUtils.clamp(1.6 / camera.aspect, 1, 1.5);
  // 試玩：機身要塞進面板上方；拆得越開，鏡頭越往後退、對準點越高（零件會往上飛）
  const pu = PLAY && playSel < 0 ? cur.u : 0;
  const dist = cur.dist * (1 + (nar - 1) * (PLAY ? 0.8 : 1.2)) * (PLAY ? (1 + (dockH / Math.max(1, innerHeight)) * 0.55) * (1 + pu * 0.28) : 1);
  tmp.set(cur.tx, cur.ty + pu * 0.3, cur.tz);
  camera.position.set(
    tmp.x + Math.sin(cur.az) * Math.cos(cur.el) * dist,
    tmp.y + Math.sin(cur.el) * dist,
    tmp.z + Math.cos(cur.az) * Math.cos(cur.el) * dist,
  );
  camera.lookAt(tmp);
  const w = innerWidth, h = innerHeight;
  camera.setViewOffset(w, h, -cur.ox * Math.min(nar, 1.3) * w, cur.oy * h, w, h);

  // X 光
  const op = 1 - 0.95 * cur.x;
  for (const m of FADE) { m.opacity = op; m.depthWrite = op > 0.6; }
  M.visor.opacity = 0.94 * op; M.visor.depthWrite = op > 0.6;
  M.glass.transmission = 1 - cur.x * 0.6;
  xrayMat.uniforms.uOpacity.value = cur.x;
  for (const s of shells) { s.castShadow = op > 0.5 && s.material !== M.glass; s.children[0].visible = cur.x > 0.01; }

  // 拆解：零件依 order 一件一件鬆脫，帶一點弧線和翻轉
  const span = maxOrder + 1.6;
  let loose = 0;
  for (const p of parts) {
    const e = ease(THREE.MathUtils.clamp((cur.u * span - p.order) / 1.4, 0, 1));
    p.e = e;
    if (e > 0.5) loose++;
    const o = p.obj;
    o.position.copy(o.userData.base).addScaledVector(p.off, e);
    o.position.y += Math.sin(e * Math.PI) * 0.06;
    o.rotation.set(o.userData.baseRot.x + p.spin.x * e, o.userData.baseRot.y + p.spin.y * e, o.userData.baseRot.z + p.spin.z * e);
  }
  if (loose !== lastCount) { if (tearCount) tearCount.textContent = loose; if (plParts) plParts.textContent = loose; lastCount = loose; }

  // 模組動態：光圈、核心齒輪（跟著 BTC 成交速度）、記憶板、雷達、光
  const live = market.status === 'live';
  tpsSmooth += ((live ? market.tps : 0) - tpsSmooth) * k(1.5);
  coreSpeed = (live ? 0.25 + Math.min(tpsSmooth, 150) / 150 * 1.6 : 0.5) * (1 + selW[1] * 0.8);
  gearAng += dt * coreSpeed;
  for (const sp of spinners) sp.o.quaternion.copy(sp.q0).premultiply(_q.setFromAxisAngle(_ax.set(0, 0, 1), gearAng * sp.k));
  irisOpen += ((selW[0] > 0.5 || cur.u > 0.3 ? 1 : 0.2) - irisOpen) * k(3);
  iris.forEach((b) => { b.position.x = b.userData.bx * (0.6 + irisOpen * 0.9); b.rotation.z = 0.9 - irisOpen * 0.75; });
  const memPart = modules[2] && parts.find((p) => p.obj === modules[2].group);
  const memE = memPart ? memPart.e : 0;
  memBoards.forEach((b, n) => (b.position.y = b.userData.baseY + n * 0.03 * Math.max(memE, selW[2] * 0.6)));
  if (dishNode) dishNode.quaternion.copy(dishQ0).multiply(_q.setFromAxisAngle(_ax.set(0, 1, 0), time * 0.7));
  modules.forEach((mod, i) => {
    const base = PLAY ? (pulseOn ? 0.45 + Math.sin(time * 2.2 + i * 1.3) * 0.3 : 0.35) : 0.2;
    const g = base + selW[i] * (1.1 + Math.sin(time * 3) * 0.15);
    mod.glow += (g - mod.glow) * k(4);
    mod.accent.emissiveIntensity = mod.glow;
  });
  accentGlow.emissiveIntensity = PLAY && pulseOn ? 0.5 + Math.sin(time * 2.2) * 0.25 : 0.5;

  // 走勢圈：有資料才淡入，拆解時收起來
  if (market.version !== prVersion && market.series.length > 1) { prVersion = market.version; rebuildPriceRing(); }
  const ringGoal = market.series.length > 1 && market.status !== 'offline' ? 1 - cur.u : 0;
  prShow += (ringGoal - prShow) * k(2);
  prMat.opacity = 0.95 * prShow;
  prFillMat.opacity = 0.16 * prShow;
  prBase.material.opacity = (lightName === 'showroom' ? 0 : 0.25) * prShow;
  prDot.material.opacity = prShow;
  const ph = (time * 0.8) % 1;
  prPulse.scale.setScalar(1 + ph * 2.4);
  prPulse.material.opacity = prShow * (1 - ph) * 0.8;
  if ((tkTimer -= dt) <= 0) { tkTimer = 0.5; updateTicker(); }

  // 首頁捲到淺色規格段、整個蓋住舞台時就不畫
  const covered = !PLAY && specsEl.getBoundingClientRect().top <= 0;
  if (!covered && w > 0 && h > 0) renderer.render(scene, camera);

  // 畫面上的標記：目前模組的編號圈、最新價標籤
  let si = -1, sw = 0;
  selW.forEach((v, i) => { if (v > sw) { sw = v; si = i; } });
  if (si >= 0 && liveW < 0.5) {
    if (si !== lastSel) { hotNo.textContent = `0${si + 1}`; lastSel = si; }
    modules[si].group.getWorldPosition(tmp).project(camera);
    hotEl.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * w}px, ${(-tmp.y * 0.5 + 0.5) * h}px)`;
    hotEl.style.opacity = sw > 0.6 && cur.u < 0.2 ? (sw - 0.6) / 0.4 : 0;
  } else hotEl.style.opacity = 0;
  if (tagEl) {
    prDot.getWorldPosition(tmp).project(camera);
    const px = (tmp.x * 0.5 + 0.5) * w, py = (-tmp.y * 0.5 + 0.5) * h, tw = tagEl.offsetWidth;
    const left = px + 14 + tw > w - 12;
    tagEl.style.transform = `translate(${left ? px - 14 - tw : px + 14}px, ${py - 12}px)`;
    tagEl.style.opacity = market.btc && !covered && tmp.z < 1 ? prShow * Math.max(MOBILE ? 0 : heroW, liveW) : 0; // 手機首屏會壓到標題，只在行情段顯示
  }
  requestAnimationFrame(tick);
}
$('loader').classList.add('done');
measureKeys();
tick();
window.__bot = { camera, cur, goal, KF, modules, parts, applyLight, setAccent, focusModule }; // 除錯用，正式版拿掉
