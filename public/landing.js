// Bot-o-Lantern showcase: scroll progress drives one pinned workshop.js scene (camera, lights, bot state).
// Chapters: 0 hero (lights come on one by one), 1 meet the specimens (seven kinds, one for every night), 2 make it yours (wake + costumes and finishes),
// 3 dissect, 4 take it home, 5 rarity, outro. Each character stays whole: no part swapping.
import { t, applyLang } from './i18n.js?v=24';
import { createWorkshop } from './workshop.js?v=35';
import { KINDS, DEFAULT, COSTUMES, makeEye, applyCostume } from './bots.js?v=9';

const $ = (s, r = document) => r.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const rmq = matchMedia('(prefers-reduced-motion: reduce)');
const nq = matchMedia('(max-width: 760px)');
const tq = matchMedia('(min-width: 761px) and (max-width: 1100px)'); // tablet: the closing copy gets the full width (landing.css)

const chaps = [...document.querySelectorAll('.chap[data-n]')]; // chapters 0..5, each with a pinned frame
const outro = $('#c6');
const SIDE = [...chaps.map((c) => c.dataset.side), outro.dataset.side]; // copy side: the bot takes the other
const ANCHOR = [0, 0.05, 0.6, 0.5, 0.2, 0.55]; // where a rail click lands inside each chapter
const loader = $('#loader'), gv = $('#gv'), state = $('#s2'), stateText = $('#s2t');
const rows = [...document.querySelectorAll('#headRows li')];
const finRows = [...document.querySelectorAll('#finRows li')];
// Curated looks for chapter 02: the pumpkin's three costumes (COSTUMES.pumpkin order), each with eyes (colour * 3 + level)
// and a finish (0 jelly, 1 vinyl, 2 glow).
const LOOKS = [
  { costume: COSTUMES.pumpkin[0].id, eye: makeEye(0, 1), finish: 0 }, // scarecrow, toxic green eyes, jelly gloss
  { costume: COSTUMES.pumpkin[1].id, eye: makeEye(3, 1), finish: 1 }, // wizard, ice blue eyes, vinyl matte
  { costume: COSTUMES.pumpkin[2].id, eye: makeEye(5, 2), finish: 2 }, // gentleman, bright candle-white eyes, glow in the dark
];
const mDesk = $('#mDesk'), mStream = $('#mStream');

let ws = null, tops = [], ranges = [], outroTop = 0, maxScroll = 1;
let wantKind = 0; // the kind chapter 01 wants on stage right now (0 elsewhere)
const kindLoad = $('#kindLoad'), kindLoadTxt = $('#kindLoadTxt');
// Slim bar (R22.10.3): visible only while the kind the scroll position wants is still loading; prefetches show nothing.
function updateKindLoad() {
  if (!ws) return;
  if (ws.kindState(wantKind) === 'loading') {
    kindLoadTxt.textContent = t('pick.loading').replace('{kind}', t('build.kind.' + KINDS[wantKind]));
    kindLoad.style.setProperty('--p', String(ws.kindProgress(wantKind)));
    kindLoad.hidden = false;
  } else kindLoad.hidden = true;
}
let xrayUser = null; // null = automatic, boolean = the visitor pressed the toggle
let mock = 'desk', lastKey = '', q = 0;
const wall = $('#wall');
let wallTop = 0, wallBottom = 0, wallHidden = false; // absolute page positions of the bot wall (R23), and whether the bot is paused behind it

function measure() {
  const y = scrollY;
  tops = chaps.map((c) => c.getBoundingClientRect().top + y);
  ranges = chaps.map((c) => Math.max(1, c.offsetHeight - $('.chap-in', c).offsetHeight));
  outroTop = outro.getBoundingClientRect().top + y;
  if (wall) { const r = wall.getBoundingClientRect(); wallTop = r.top + y; wallBottom = r.bottom + y; }
  maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
}

// Hero: each light stutters on, then stays. Reduced motion: no stutter, each one simply is on past its mark.
const FLICKER = [0, 1, 0.15, 1, 0.4, 1];
function sw(p, a, b) {
  if (p >= b) return 1;
  if (p <= a || rmq.matches) return 0;
  return FLICKER[Math.min(5, Math.floor(((p - a) / (b - a)) * 6))];
}

// Desktop: the bot stands opposite the copy. Narrow: bot in the top half, copy in the bottom half.
// Chapter 01 camera tables, one entry per kind in KINDS order: base azimuth, and the pull-back that equalises visual height.
const AZ1 = [-0.4, 0.15, -0.15, 0.2, -0.25, 0.1, -0.2];
const PULL1 = [1, 1.4, 1.22, 1.3, 1.2, 1.3, 1.25];
function viewGoal(act, P, narrow) {
  const cx = narrow ? 0.5 : SIDE[act] === 'l' ? 0.68 : 0.32;
  const cy = narrow ? 0.3 : 0.5;
  const R = (d, n) => (narrow ? n : d);
  const p = act <= 5 ? P[act] : 0;
  switch (act) {
    case 0: return { az: 0.15 * (1 - p), el: 0.1, zoom: R(lerp(1.35, 1.1, p), lerp(1.25, 1.0, p)), cx, cy };
    case 1: { // the camera visits each of the seven specimens in turn (weekday order), drifting a little around it
      const n = KINDS.length, s = Math.min(n - 1, Math.floor(p * n));
      const loc = clamp(p * n - s, 0, 1);
      // ghost and bat read larger than the pumpkin at the same zoom, so pull back to equal visual height (desktop).
      // The four R22 kinds (mummy, cat, skeleton, zombie) are first estimates, tuned on a screen (task 1j-15).
      const fit = narrow ? 1 : PULL1[s];
      return { az: AZ1[s] + lerp(-0.3, 0.3, loc), el: 0.12, zoom: (R(1.15, 1.0) - 0.06 * Math.sin(loc * Math.PI)) * fit, cx, cy };
    }
    case 2: return narrow
      ? { az: lerp(0.35, -0.1, p), el: 0.08, zoom: 1.55, cx, cy: 0.27 } // the copy card is tall here: the whole bot stays in the strip above it
      : { az: lerp(0.35, -0.1, p), el: 0.08, zoom: 1.1, cx, cy };
    case 3: return { az: lerp(0.5, -0.4, p), el: 0.14, zoom: R(1.5, 1.6), cx: narrow ? 0.5 : 0.66, cy };
    case 4: {
      const r = (mock === 'desk' ? $('#slotDesk') : $('#slotStream')).getBoundingClientRect();
      const v = ws.viewFor({ x: r.left + r.width / 2, y: r.top + r.height * 0.55, h: r.height * 0.8 });
      return { az: mock === 'desk' ? 0.3 : -0.3, el: 0.08, ...v };
    }
    case 5: return { az: -(1 - smooth(0, 0.7, p)) * Math.PI * 2.5 + lerp(0.2, -0.2, p), el: 0.1, zoom: lerp(2.4, R(1.15, 1.0), smooth(0, 0.6, p)), cx, cy };
    default: { // outro. Tablet width (761 to 1100 px): the copy runs full width along the bottom, so the bot moves up and shrinks, as on a phone
      const tab = !narrow && tq.matches;
      return { az: 0.5 - ((scrollY - outroTop) / innerHeight) * 0.8, el: 0.1, zoom: tab ? 1.0 : R(1.2, 1.05), cx: tab ? 0.5 : cx, cy: tab ? 0.3 : cy };
    }
  }
}

function sync() {
  q = 0;
  if (!ws) return;
  const y = scrollY, vh = innerHeight, narrow = nq.matches;
  const P = chaps.map((c, i) => clamp((y - tops[i]) / ranges[i], 0, 1));
  let act = 0;
  for (let k = 1; k < chaps.length; k++) if (y >= tops[k] - vh * 0.5) act = k;
  if (y >= outroTop - vh * 0.5) act = 6;

  // hero: lights switch on one by one
  const h = P[0];
  ws.setLab({ lamp: sw(h, 0.06, 0.18), key: sw(h, 0.22, 0.34), coil: sw(h, 0.38, 0.48), ring: sw(h, 0.5, 0.6), rim: sw(h, 0.62, 0.74), fill: sw(h, 0.76, 0.86), hemi: sw(h, 0.76, 0.86), env: sw(h, 0.8, 0.95) });
  document.body.style.setProperty('--lit', smooth(0.1, 1, h).toFixed(3));
  document.body.style.setProperty('--sp', clamp(y / maxScroll, 0, 1).toFixed(4));

  // 01: each specimen is a whole character, seven in weekday order (KINDS). The kind on stage loads on demand (workshop.js keeps the
  // previous bot until it is ready) and the next one is fetched while this one is shown (not all at once, R22.10.5).
  // 02: the pumpkin cycles its three costumes (with eyes and finish). 05 and the closing: gold finish.
  let kind = 0, pal = 0;
  if (act === 1) { const p = P[1]; kind = Math.min(KINDS.length - 1, Math.floor(p * KINDS.length)); }
  wantKind = kind;
  if (act === 1 && kind + 1 < KINDS.length && ws.kindState(kind + 1) === 'idle' && !navigator.connection?.saveData) ws.ensureKind(kind + 1);
  if (act === 2) { const p = P[2]; pal = p < 0.38 ? 0 : p < 0.7 ? 1 : 2; }
  const look = LOOKS[pal];
  let rec;
  if (act >= 5) rec = { ...DEFAULT, finish: 3 };
  else if (act === 2) rec = applyCostume({ ...DEFAULT, eye: look.eye, finish: look.finish }, look.costume);
  else rec = { ...DEFAULT, kind, eye: LOOKS[0].eye, finish: 0 };
  const key = [rec.kind, rec.eye, rec.finish, rec.head, rec.face, rec.neck, rec.hand, rec.back].join(':');
  if (key !== lastKey) { lastKey = key; ws.setRecipe(rec, { animate: true }); }
  updateKindLoad();
  rows.forEach((li, i) => li.classList.toggle('on', act === 1 && i === kind));
  finRows.forEach((li, i) => li.classList.toggle('on', act === 2 && i === pal));

  // 02: lightning early in the chapter (eye colours only read when awake); scrolling back above it puts the bot to sleep
  const wantAwake = act >= 3 || (act === 2 && P[2] >= 0.12);
  const wantSleep = act < 2 || (act === 2 && P[2] < 0.04);
  if (wantAwake && !ws.isAwake() && !ws.isPowering()) ws.powerOn();
  else if (wantSleep && ws.isAwake() && !ws.isPowering()) ws.sleepNow();
  // Hero eyes (R20.2): at scroll 0 the body is unlit, so the two eyes carry the scene. They glow strongly with a slow breathing pulse
  // and a little extra bloom, and fade back as the lights come on (the pulse is off under reduced motion, inside workshop.js).
  const heroLit = 1 - smooth(0.5, 1, h);
  const eyesAwake = wantAwake || ws.isAwake();
  ws.setEyeGlow(eyesAwake ? null : lerp(0.3, 2.3, heroLit), eyesAwake ? 0 : 0.22 * heroLit);
  ws.setBloomBoost(eyesAwake ? 1 : 1 + 0.8 * heroLit);
  renderState();

  // 03: dissect, then Ghost Vision (automatic near the end, or whatever the visitor chose)
  ws.exploded(smooth(0.06, 0.4, P[3]) * (1 - smooth(0.9, 1, P[3])));
  if (act !== 3) xrayUser = null;
  const auto = P[3] > 0.72 && P[3] < 0.95;
  const gx = xrayUser ?? auto;
  ws.setXray(gx ? 1 : 0);
  gv.setAttribute('aria-pressed', gx);

  // 04: bot shrinks into a mock window, then a stream corner
  if (act === 4) { if (P[4] > 0.54) mock = 'stream'; else if (P[4] < 0.46) mock = 'desk'; }
  mDesk.classList.toggle('is-on', act === 4 && mock === 'desk');
  mStream.classList.toggle('is-on', act === 4 && mock === 'stream');
  ws.setStage(act !== 4);

  // The lever and back coil stand on the right of the bot. In chapter 01 the copy is on the right, so they shrink away there.
  ws.setView({ ...viewGoal(act, P, narrow), pr: act === 1 && !narrow ? 0 : 1 });

  // 06: the bot wall is plain 2D. The pinned bot fades out while it is on screen and comes back for the outro. `act` is not touched,
  // so chapter 05's gold finish and camera are still there when the bot returns. Scroll-linked (no timer), so no reduced-motion branch.
  let onWall = false;
  if (wall) {
    const wTop = wallTop - y, wBot = wallBottom - y;
    const k = clamp(smooth(vh * 0.85, vh * 0.25, wTop), 0, 1) * (1 - clamp(smooth(vh * 0.9, vh * 0.3, wBot), 0, 1));
    document.body.style.setProperty('--wall', k.toFixed(3));
    const hide = k >= 0.98;
    if (hide !== wallHidden) { wallHidden = hide; ws.setPaused(hide); } // nothing of the bot shows: stop rendering it
    onWall = y >= wallTop - vh * 0.5 && y < outroTop - vh * 0.5;
  }

  // rails
  const cur = onWall ? 6 : Math.min(act, 5);
  document.querySelectorAll('#rail button').forEach((b, i) => { if (i === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  $('#progNo').textContent = String(cur).padStart(2, '0');
}

function renderState() {
  const on = ws?.isAwake() && !ws.isPowering();
  state.dataset.awake = on ? '1' : '0';
  stateText.textContent = ws?.isPowering() ? t('lab.powering') : t(on ? 'land.awake' : 'lab.asleep');
}

const req = () => { if (!q) q = requestAnimationFrame(sync); };

function buildRail() {
  const rail = $('#rail');
  chaps.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.i18nAria = c.dataset.rail;
    const dot = document.createElement('i');
    const no = document.createElement('span');
    no.textContent = String(i).padStart(2, '0');
    b.append(dot, no);
    b.addEventListener('click', () => scrollTo({ top: tops[i] + ranges[i] * ANCHOR[i], behavior: rmq.matches ? 'auto' : 'smooth' }));
    rail.append(b);
  });
  // the bot wall is the seventh rail entry, 06 (it is not a pinned chapter, so it has no entry in chaps)
  if (wall) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.i18nAria = 'wall.c';
    const dot = document.createElement('i');
    const no = document.createElement('span');
    no.textContent = '06';
    b.append(dot, no);
    b.addEventListener('click', () => scrollTo({ top: Math.max(0, wallTop - 70), behavior: rmq.matches ? 'auto' : 'smooth' }));
    rail.append(b);
  }
}

async function boot() {
  buildRail();
  applyLang();
  measure();
  document.addEventListener('langchange', renderState);
  try {
    ws = await createWorkshop($('#stage'), { onProgress: (p) => loader.style.setProperty('--p', p), interactive: false, stitchIntro: false, rig: true, kinds: [0] }); // the pumpkin only; chapter 01 fetches the rest as it reaches them
  } catch (err) {
    console.error(err);
    loader.querySelector('.label').textContent = t('lab.err');
    return;
  }
  ['kindloading', 'kindprogress', 'kindready', 'kindfail'].forEach((n) => ws.events.addEventListener(n, updateKindLoad));
  ws.setLabels($('#dxLayer'));
  ws.setLab({ lamp: 0, key: 0, coil: 0, ring: 0, rim: 0, fill: 0, hemi: 0, env: 0 });
  ws.events.addEventListener('wake', req);
  gv.addEventListener('click', () => { xrayUser = gv.getAttribute('aria-pressed') !== 'true'; req(); });
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', () => { measure(); req(); });
  nq.addEventListener('change', () => { measure(); req(); });
  tq.addEventListener('change', () => { measure(); req(); });
  rmq.addEventListener('change', req);
  document.fonts?.ready.then(() => { measure(); req(); });
  addEventListener('load', () => { measure(); req(); });
  sync();
  loader.classList.add('done');
}
// "Build yours": flash white to lilac (the lights come on), then go to the lab. Reduced motion: instant.
const flash = document.createElement('div');
flash.className = 'flash';
flash.setAttribute('aria-hidden', 'true');
document.body.append(flash);
let leaving = false;
document.querySelectorAll('a[href="build.html"]').forEach((a) => a.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  if (leaving) return;
  leaving = true;
  const href = a.href;
  ws?.setLab({ lamp: 1, key: 1, coil: 1, ring: 1, rim: 1, fill: 1, hemi: 1, env: 1 });
  flash.classList.add('go');
  setTimeout(() => { location.href = href; }, rmq.matches ? 0 : 600);
}));
addEventListener('pageshow', (e) => { if (e.persisted) { leaving = false; flash.classList.remove('go'); } });

boot();
